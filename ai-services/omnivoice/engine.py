from __future__ import annotations

import gc
import logging
import re
import sys
import threading
import time
from pathlib import Path
from typing import Any, Mapping, Sequence

import numpy as np
import torch
from omnivoice import OmniVoice

from config import (
    DEFAULT_REFERENCE_FOLDER,
    DEFAULT_REFERENCE_VOICE,
    DEVICE,
    DTYPE,
    ENABLE_CUDA_GRAPH,
    ENABLE_FLASHINFER,
    LOAD_ASR,
    MODEL_NAME,
    NUM_STEPS,
    PROVIDER_NAME,
    SAMPLE_RATE,
    WARMUP_RUNS,
    WARMUP_TEXT,
)
from reference_voices import (
    REFERENCE_VOICES,
    ReferenceVoice,
    require_reference_voice,
    validate_reference_voice_registry,
)
from voice_result import VoiceResult

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "shared"))
from inference_device import initialize_model


logger = logging.getLogger(__name__)


_MODEL: OmniVoice | None = None

_MODEL_LOCK = threading.Lock()
_GENERATION_LOCK = threading.Lock()

# Fixed duration buckets keep CUDA Graph reuse bounded for LiveTranslate
# instead of capturing one graph for every unique packed sequence shape.
_CUDA_GRAPH_BUCKETS = [2, 4, 6, 8]

# VoiceClonePrompt is intentionally typed as Any because its exact
# import location belongs to the installed OmniVoice package version.
_VOICE_PROMPT_CACHE: dict[str, Any] = {}

_REFERENCE_PROMPTS_READY = False
_REFERENCE_PROMPT_LOAD_MS: float | None = None

_SAFE_VOICE_ID_PATTERN = re.compile(
    r"^[A-Za-z0-9_-]+$",
)


# ============================================================================
# CUDA helpers
# ============================================================================

def _sync_cuda(device=None) -> None:
    if device is None and _MODEL is not None:
        device = _MODEL.device
    if device is not None and str(device).startswith("cuda"):
        torch.cuda.synchronize(device)


# ============================================================================
# Runtime configuration
# ============================================================================

def _resolve_dtype(
    dtype_name: str,
) -> torch.dtype:
    normalized = dtype_name.strip().lower()

    supported_dtypes: dict[str, torch.dtype] = {
        "float16": torch.float16,
        "fp16": torch.float16,
        "half": torch.float16,
        "bfloat16": torch.bfloat16,
        "bf16": torch.bfloat16,
        "float32": torch.float32,
        "fp32": torch.float32,
    }

    dtype = supported_dtypes.get(
        normalized,
    )

    if dtype is None:
        supported = ", ".join(
            sorted(supported_dtypes),
        )

        raise ValueError(
            f"Unsupported OmniVoice dtype '{dtype_name}'. "
            f"Supported values: {supported}."
        )

    return dtype


def _validate_runtime() -> None:
    if not DEFAULT_REFERENCE_FOLDER.exists():
        raise FileNotFoundError(
            "OmniVoice default reference folder does not exist: "
            f"{DEFAULT_REFERENCE_FOLDER}"
        )

    if not DEFAULT_REFERENCE_FOLDER.is_dir():
        raise NotADirectoryError(
            "OmniVoice default reference path is not a directory: "
            f"{DEFAULT_REFERENCE_FOLDER}"
        )

    validate_reference_voice_registry()


# ============================================================================
# Language and voice normalization
# ============================================================================

def _normalize_runtime_language(
    language: str,
) -> str:
    """
    Normalize the language identifier used by LiveTranslate.

    Regional Portuguese listener profiles remain distinguishable in
    the returned VoiceResult, while the provider-specific OmniVoice
    language comes from reference_voices.py.
    """

    normalized = (
        language
        .strip()
        .replace("_", "-")
    )

    if not normalized:
        raise ValueError(
            "Language must not be empty."
        )

    lowered = normalized.lower()

    if lowered == "pt-br":
        return "pt-BR"

    if lowered == "pt-pt":
        return "pt-PT"

    return lowered


def _normalize_voice_id(
    voice: str | None,
) -> str:
    """
    Resolve the requested semantic reference voice.

    Legacy values such as "standard", "default", and "auto"
    resolve to the configured default reference voice.
    """

    normalized = (
        voice.strip().lower()
        if voice
        else ""
    )

    if normalized in {
        "",
        "standard",
        "default",
        "auto",
    }:
        normalized = (
            DEFAULT_REFERENCE_VOICE
            .strip()
            .lower()
        )

    if not normalized:
        raise ValueError(
            "No OmniVoice reference voice was configured."
        )

    if not _SAFE_VOICE_ID_PATTERN.fullmatch(
        normalized,
    ):
        raise ValueError(
            "Invalid OmniVoice voice identifier "
            f"'{normalized}'. Voice identifiers may contain "
            "only letters, numbers, underscores, and hyphens."
        )

    return normalized


# ============================================================================
# Reference voice resolution
# ============================================================================

def _resolve_reference_audio(
    reference_voice: ReferenceVoice,
) -> Path:
    """
    Resolve a bundled reference voice to its WAV file.
    """

    reference_path = (
        DEFAULT_REFERENCE_FOLDER
        / reference_voice.audio_filename
    ).resolve()

    try:
        reference_path.relative_to(
            DEFAULT_REFERENCE_FOLDER,
        )
    except ValueError as exc:
        raise ValueError(
            "Resolved OmniVoice reference audio escaped "
            "the configured reference folder."
        ) from exc

    if not reference_path.exists():
        raise FileNotFoundError(
            "OmniVoice reference audio was not found for "
            f"voice '{reference_voice.voice_id}': "
            f"{reference_path}"
        )

    if not reference_path.is_file():
        raise FileNotFoundError(
            "OmniVoice reference audio path is not a file: "
            f"{reference_path}"
        )

    return reference_path


# ============================================================================
# Audio normalization
# ============================================================================

def _normalize_waveform(
    audio: Any,
) -> np.ndarray:
    if audio is None:
        raise RuntimeError(
            "OmniVoice returned no audio."
        )

    if isinstance(
        audio,
        (list, tuple),
    ):
        if not audio:
            raise RuntimeError(
                "OmniVoice returned an empty audio list."
            )

        audio = audio[0]

    if isinstance(
        audio,
        torch.Tensor,
    ):
        audio = (
            audio
            .detach()
            .to(dtype=torch.float32)
            .cpu()
            .numpy()
        )

    waveform = np.asarray(
        audio,
        dtype=np.float32,
    ).squeeze()

    if waveform.ndim != 1:
        raise RuntimeError(
            "OmniVoice returned an unsupported waveform shape: "
            f"{waveform.shape}."
        )

    if waveform.size == 0:
        raise RuntimeError(
            "OmniVoice returned an empty waveform."
        )

    if not np.isfinite(waveform).all():
        raise RuntimeError(
            "OmniVoice returned a waveform containing "
            "NaN or infinite values."
        )

    return np.ascontiguousarray(
        waveform,
        dtype=np.float32,
    )


# ============================================================================
# FlashInfer
# ============================================================================

def _apply_flashinfer(
    model: OmniVoice,
    use_cuda_graph: bool,
) -> None:
    try:
        from omnivoice.models.omnivoice_flashinfer import (
            apply_flashinfer,
        )
    except ImportError as exc:
        raise RuntimeError(
            "FlashInfer is enabled, but OmniVoice's "
            "FlashInfer integration could not be imported."
        ) from exc

    cuda_graph_buckets = (
        _CUDA_GRAPH_BUCKETS
        if use_cuda_graph
        else None
    )

    logger.info(
        "Applying FlashInfer to OmniVoice "
        "(CUDA graph=%s, CUDA graph buckets=%s).",
        use_cuda_graph,
        cuda_graph_buckets,
    )

    started = time.perf_counter()

    apply_flashinfer(
        model,
        enable_cuda_graph=use_cuda_graph,
        cuda_graph_buckets=cuda_graph_buckets,
    )

    _sync_cuda(model.device)

    elapsed_ms = (
        time.perf_counter()
        - started
    ) * 1000

    logger.info(
        "FlashInfer applied in %.2f ms.",
        elapsed_ms,
    )


def _get_cuda_graph_cache_size(
    model: OmniVoice,
) -> int | None:
    cache = getattr(
        model,
        "_fi_graph_cache",
        None,
    )

    if cache is None:
        return None

    try:
        return len(cache)
    except TypeError:
        return None


# ============================================================================
# Base model warm-up
# ============================================================================

def _warm_up_model(
    model: OmniVoice,
) -> None:
    """
    Warm the base OmniVoice generation path before reference prompts
    are prepared.
    """

    if WARMUP_RUNS == 0:
        logger.info(
            "OmniVoice model warm-up is disabled."
        )
        return

    logger.info(
        "Warming up OmniVoice with %s generation run(s).",
        WARMUP_RUNS,
    )

    for run_index in range(
        1,
        WARMUP_RUNS + 1,
    ):
        started = time.perf_counter()

        with torch.inference_mode():
            model.generate(
                text=WARMUP_TEXT,
                num_step=NUM_STEPS,
            )

        _sync_cuda(model.device)

        elapsed_ms = (
            time.perf_counter()
            - started
        ) * 1000

        logger.info(
            "OmniVoice warm-up run %s/%s completed "
            "in %.2f ms.",
            run_index,
            WARMUP_RUNS,
            elapsed_ms,
        )


# ============================================================================
# Reference prompt cache
# ============================================================================

def _get_voice_clone_prompt(
    *,
    model: OmniVoice,
    reference_voice: ReferenceVoice,
    reference_audio: Path,
) -> tuple[Any, bool, float]:
    """
    Return a reusable cached VoiceClonePrompt.

    Bundled reference transcripts are supplied explicitly, so
    OmniVoice must not download or load an ASR model.

    Returns:
        prompt
        cache_hit
        preparation_ms
    """

    voice_id = (
        reference_voice.voice_id
    )

    cached_prompt = (
        _VOICE_PROMPT_CACHE.get(
            voice_id,
        )
    )

    if cached_prompt is not None:
        return (
            cached_prompt,
            True,
            0.0,
        )

    reference_text = (
        reference_voice
        .reference_text
        .strip()
    )

    if not reference_text:
        raise RuntimeError(
            "OmniVoice reference voice "
            f"'{voice_id}' has no transcript. "
            "Automatic ASR is disabled for bundled voices."
        )

    logger.info(
        "Preparing OmniVoice reference prompt: "
        "voice=%s, provider_language=%s, "
        "file=%s, transcript_characters=%s.",
        voice_id,
        reference_voice.omnivoice_language,
        reference_audio.name,
        len(reference_text),
    )

    started = time.perf_counter()

    prompt = model.create_voice_clone_prompt(
        ref_audio=str(
            reference_audio,
        ),
        ref_text=reference_text,
    )

    _sync_cuda(model.device)

    preparation_ms = (
        time.perf_counter()
        - started
    ) * 1000

    _VOICE_PROMPT_CACHE[
        voice_id
    ] = prompt

    logger.info(
        "OmniVoice reference prompt ready: "
        "voice=%s, provider_language=%s, "
        "file=%s, preparation_ms=%.2f, "
        "asr_used=false.",
        voice_id,
        reference_voice.omnivoice_language,
        reference_audio.name,
        preparation_ms,
    )

    return (
        prompt,
        False,
        preparation_ms,
    )


def _preload_reference_voice_prompts(
    model: OmniVoice,
) -> None:
    """
    Prepare and cache every bundled reference voice.

    The service is not considered ready until all registered prompts
    are loaded successfully.
    """

    global _REFERENCE_PROMPTS_READY
    global _REFERENCE_PROMPT_LOAD_MS

    _REFERENCE_PROMPTS_READY = False
    _REFERENCE_PROMPT_LOAD_MS = None

    registered_voice_count = len(
        REFERENCE_VOICES,
    )

    if registered_voice_count == 0:
        raise RuntimeError(
            "No OmniVoice reference voices are registered."
        )

    logger.info(
        "Preloading %s OmniVoice reference voice prompt(s).",
        registered_voice_count,
    )

    preload_started = time.perf_counter()

    try:
        for index, voice_id in enumerate(
            sorted(REFERENCE_VOICES),
            start=1,
        ):
            reference_voice = (
                require_reference_voice(
                    voice_id,
                )
            )

            reference_audio = (
                _resolve_reference_audio(
                    reference_voice,
                )
            )

            (
                _,
                cache_hit,
                preparation_ms,
            ) = _get_voice_clone_prompt(
                model=model,
                reference_voice=reference_voice,
                reference_audio=reference_audio,
            )

            logger.info(
                "OmniVoice reference prompt preload "
                "%s/%s completed: "
                "voice=%s, provider_language=%s, "
                "file=%s, cache_hit=%s, "
                "preparation_ms=%.2f.",
                index,
                registered_voice_count,
                reference_voice.voice_id,
                reference_voice.omnivoice_language,
                reference_audio.name,
                cache_hit,
                preparation_ms,
            )

    except Exception:
        _VOICE_PROMPT_CACHE.clear()

        _REFERENCE_PROMPTS_READY = False
        _REFERENCE_PROMPT_LOAD_MS = None

        logger.exception(
            "OmniVoice reference prompt preloading failed. "
            "The prompt cache was cleared."
        )

        raise

    _sync_cuda(model.device)

    total_ms = (
        time.perf_counter()
        - preload_started
    ) * 1000

    loaded_voice_count = len(
        _VOICE_PROMPT_CACHE,
    )

    if loaded_voice_count != registered_voice_count:
        _VOICE_PROMPT_CACHE.clear()

        raise RuntimeError(
            "OmniVoice reference prompt preload completed "
            "with an unexpected cache size: "
            f"registered={registered_voice_count}, "
            f"loaded={loaded_voice_count}."
        )

    _REFERENCE_PROMPTS_READY = True
    _REFERENCE_PROMPT_LOAD_MS = total_ms

    logger.info(
        "All OmniVoice reference prompts are ready: "
        "loaded=%s, total=%s, total_ms=%.2f, "
        "asr_used=false.",
        loaded_voice_count,
        registered_voice_count,
        total_ms,
    )


def are_reference_prompts_ready() -> bool:
    """
    Return whether all registered reference prompts are cached.
    """

    return (
        _REFERENCE_PROMPTS_READY
        and len(_VOICE_PROMPT_CACHE)
        == len(REFERENCE_VOICES)
    )


def get_reference_prompt_status() -> dict[str, object]:
    """
    Return the current bundled reference prompt status.
    """

    loaded_voices = sorted(
        _VOICE_PROMPT_CACHE,
    )

    return {
        "ready": are_reference_prompts_ready(),
        "registered_voices": len(
            REFERENCE_VOICES,
        ),
        "loaded_voices": len(
            loaded_voices,
        ),
        "load_ms": (
            round(
                _REFERENCE_PROMPT_LOAD_MS,
            )
            if _REFERENCE_PROMPT_LOAD_MS
            is not None
            else None
        ),
        "voices": loaded_voices,
    }


# ============================================================================
# Model lifecycle
# ============================================================================

def _load_on(device: str) -> OmniVoice:
    uses_cuda = device.startswith("cuda")
    use_flashinfer = uses_cuda and ENABLE_FLASHINFER
    use_cuda_graph = use_flashinfer and ENABLE_CUDA_GRAPH
    dtype_name = DTYPE if uses_cuda else "float32"

    dtype = _resolve_dtype(
        dtype_name,
    )

    logger.info(
        "Loading OmniVoice model '%s' "
        "(device=%s, dtype=%s, load_asr=%s).",
        MODEL_NAME,
        device,
        dtype_name,
        LOAD_ASR,
    )

    started = time.perf_counter()

    model = OmniVoice.from_pretrained(
        MODEL_NAME,
        device_map=device,
        dtype=dtype,
        load_asr=LOAD_ASR,
    )

    _sync_cuda(model.device)

    load_ms = (
        time.perf_counter()
        - started
    ) * 1000

    logger.info(
        "OmniVoice model loaded in %.2f ms.",
        load_ms,
    )

    if use_flashinfer:
        _apply_flashinfer(model, use_cuda_graph)

    _warm_up_model(
        model,
    )

    _preload_reference_voice_prompts(
        model,
    )

    if not are_reference_prompts_ready():
        raise RuntimeError(
            "OmniVoice model loaded, but bundled reference "
            "voice prompts are not ready."
        )

    logger.info(
        "OmniVoice is ready "
        "(FlashInfer=%s, CUDA graph=%s, steps=%s, "
        "default_reference_voice=%s, "
        "reference_folder=%s, "
        "reference_prompts=%s/%s, "
        "reference_prompt_load_ms=%s).",
        use_flashinfer,
        use_cuda_graph,
        NUM_STEPS,
        DEFAULT_REFERENCE_VOICE,
        DEFAULT_REFERENCE_FOLDER,
        len(_VOICE_PROMPT_CACHE),
        len(REFERENCE_VOICES),
        (
            round(
                _REFERENCE_PROMPT_LOAD_MS,
            )
            if _REFERENCE_PROMPT_LOAD_MS
            is not None
            else None
        ),
    )

    return model


def _load_model() -> OmniVoice:
    _validate_runtime()
    return initialize_model(
        "OmniVoice", None if DEVICE == "cpu" else DEVICE,
        torch.cuda.is_available, _load_on, _clear_model_cache,
    )


def _clear_model_cache() -> None:
    global _REFERENCE_PROMPTS_READY, _REFERENCE_PROMPT_LOAD_MS
    _REFERENCE_PROMPTS_READY = False
    _REFERENCE_PROMPT_LOAD_MS = None
    _VOICE_PROMPT_CACHE.clear()
    gc.collect()
    if torch.cuda.is_initialized():
        torch.cuda.empty_cache()


def active_device() -> str | None:
    return str(_MODEL.device) if _MODEL is not None else None


def get_model() -> OmniVoice:
    global _MODEL

    if _MODEL is not None:
        return _MODEL

    with _MODEL_LOCK:
        if _MODEL is None:
            _MODEL = _load_model()

    return _MODEL


def reload_model() -> None:
    global _MODEL
    with _GENERATION_LOCK, _MODEL_LOCK:
        _MODEL = None
        _clear_model_cache()
        _MODEL = _load_model()


def is_model_loaded() -> bool:
    """
    Return true only after the model and all bundled prompts
    have completed initialization.
    """

    return (
        _MODEL is not None
        and are_reference_prompts_ready()
    )


# ============================================================================
# Batch synthesis helpers
# ============================================================================

MAX_SYNTHESIS_BATCH_SIZE = 4


def _normalize_batch_waveforms(
    audios: Any,
    *,
    expected_count: int,
) -> list[np.ndarray]:
    """
    Normalize a batched OmniVoice response into one waveform per request.

    OmniVoice normally returns a list for variable-length batched audio.
    Tensor and NumPy batch outputs are also accepted when the first
    dimension represents the batch.
    """

    if expected_count < 1:
        raise ValueError(
            "Expected batch size must be at least 1."
        )

    if expected_count == 1:
        return [
            _normalize_waveform(
                audios,
            )
        ]

    candidates: list[Any]

    if isinstance(
        audios,
        torch.Tensor,
    ):
        if audios.ndim < 2:
            raise RuntimeError(
                "OmniVoice returned a tensor that does not contain "
                f"a batch dimension: shape={tuple(audios.shape)}."
            )

        candidates = [
            audios[index]
            for index in range(
                audios.shape[0],
            )
        ]

    elif isinstance(
        audios,
        np.ndarray,
    ):
        if audios.ndim < 2:
            raise RuntimeError(
                "OmniVoice returned a NumPy array that does not contain "
                f"a batch dimension: shape={audios.shape}."
            )

        candidates = [
            audios[index]
            for index in range(
                audios.shape[0],
            )
        ]

    elif isinstance(
        audios,
        (list, tuple),
    ):
        candidates = list(
            audios,
        )

    else:
        raise RuntimeError(
            "OmniVoice returned an unsupported batched audio type: "
            f"{type(audios).__name__}."
        )

    if len(candidates) != expected_count:
        raise RuntimeError(
            "OmniVoice returned an unexpected number of batched audios: "
            f"expected={expected_count}, received={len(candidates)}."
        )

    return [
        _normalize_waveform(
            candidate,
        )
        for candidate in candidates
    ]


def _require_batch_string(
    request: Mapping[str, object],
    *,
    field: str,
    request_index: int,
) -> str:
    value = request.get(
        field,
    )

    if not isinstance(
        value,
        str,
    ):
        raise ValueError(
            f"Batch request {request_index} field '{field}' "
            "must be a string."
        )

    normalized = value.strip()

    if not normalized:
        raise ValueError(
            f"Batch request {request_index} field '{field}' "
            "must not be empty."
        )

    return normalized


# ============================================================================
# Speech synthesis
# ============================================================================

def synthesize(
    *,
    text: str,
    language: str,
    provider: str | None = None,
    model: str | None = None,
    voice: str | None = None,
) -> VoiceResult:
    normalized_text = (
        text.strip()
    )

    if not normalized_text:
        raise ValueError(
            "Text must not be empty."
        )

    runtime_language = (
        _normalize_runtime_language(
            language,
        )
    )

    selected_voice = (
        _normalize_voice_id(
            voice,
        )
    )

    reference_voice = (
        require_reference_voice(
            selected_voice,
        )
    )

    omnivoice_language = (
        reference_voice
        .omnivoice_language
        .strip()
        .lower()
    )

    if not omnivoice_language:
        raise RuntimeError(
            "Reference voice "
            f"'{selected_voice}' has no "
            "OmniVoice language identifier."
        )

    reference_audio = (
        _resolve_reference_audio(
            reference_voice,
        )
    )


    with _GENERATION_LOCK:
        model_instance = get_model()

        (
            voice_prompt,
            cache_hit,
            prompt_ms,
        ) = _get_voice_clone_prompt(
            model=model_instance,
            reference_voice=reference_voice,
            reference_audio=reference_audio,
        )

        if not cache_hit:
            logger.warning(
                "OmniVoice prompt '%s' was unexpectedly absent "
                "after startup preloading and had to be rebuilt.",
                reference_voice.voice_id,
            )

        _sync_cuda()

        started = time.perf_counter()

        with torch.inference_mode():
            audio = model_instance.generate(
                text=normalized_text,
                language=omnivoice_language,
                voice_clone_prompt=voice_prompt,
                num_step=NUM_STEPS,
            )

        _sync_cuda()

        generation_ms = (
            time.perf_counter()
            - started
        ) * 1000

    waveform = _normalize_waveform(
        audio,
    )

    audio_duration_seconds = (
        waveform.size
        / SAMPLE_RATE
    )

    if audio_duration_seconds <= 0:
        raise RuntimeError(
            "OmniVoice generated a zero-length waveform."
        )

    real_time_factor = (
        generation_ms / 1000
    ) / audio_duration_seconds

    logger.info(
        "OmniVoice synthesis completed: "
        "generation_ms=%.2f, "
        "prompt_ms=%.2f, "
        "prompt_cache_hit=%s, "
        "samples=%s, "
        "audio_seconds=%.3f, "
        "rtf=%.4f, "
        "runtime_language=%s, "
        "omnivoice_language=%s, "
        "voice=%s, "
        "reference_audio=%s, "
        "cuda_graph_cache_size=%s, "
        "reference_audio_used=true, "
        "reference_asr_used=false.",
        generation_ms,
        prompt_ms,
        cache_hit,
        waveform.size,
        audio_duration_seconds,
        real_time_factor,
        runtime_language,
        omnivoice_language,
        reference_voice.voice_id,
        reference_audio.name,
        _get_cuda_graph_cache_size(
            model_instance,
        ),
    )

    return VoiceResult(
        samples=waveform,
        sample_rate=SAMPLE_RATE,
        language=runtime_language,
        provider=PROVIDER_NAME,
        model=MODEL_NAME,
        voice=reference_voice.voice_id,
    )


def synthesize_batch(
    *,
    requests: Sequence[
        Mapping[str, object]
    ],
) -> list[VoiceResult]:
    """
    Synthesize between one and four voice requests with one model.generate call.

    Each request must contain:
        text
        language
        voice

    Optional provider/model values are intentionally accepted by callers but
    are not required by the OmniVoice engine because this module already owns
    the configured provider and model.
    """

    request_items = list(
        requests,
    )

    if not request_items:
        raise ValueError(
            "At least one batch synthesis request is required."
        )

    if (
        len(request_items)
        > MAX_SYNTHESIS_BATCH_SIZE
    ):
        raise ValueError(
            "OmniVoice batch synthesis supports at most "
            f"{MAX_SYNTHESIS_BATCH_SIZE} requests per call."
        )


    prepared_items: list[
        dict[str, object]
    ] = []

    for request_index, request in enumerate(
        request_items,
        start=1,
    ):
        if not isinstance(
            request,
            Mapping,
        ):
            raise ValueError(
                f"Batch request {request_index} must be a mapping."
            )

        normalized_text = (
            _require_batch_string(
                request,
                field="text",
                request_index=request_index,
            )
        )

        runtime_language = (
            _normalize_runtime_language(
                _require_batch_string(
                    request,
                    field="language",
                    request_index=request_index,
                )
            )
        )

        raw_voice = request.get(
            "voice",
        )

        if (
            raw_voice is not None
            and not isinstance(
                raw_voice,
                str,
            )
        ):
            raise ValueError(
                f"Batch request {request_index} field 'voice' "
                "must be a string or null."
            )

        selected_voice = (
            _normalize_voice_id(
                raw_voice,
            )
        )

        reference_voice = (
            require_reference_voice(
                selected_voice,
            )
        )

        omnivoice_language = (
            reference_voice
            .omnivoice_language
            .strip()
            .lower()
        )

        if not omnivoice_language:
            raise RuntimeError(
                "Reference voice "
                f"'{selected_voice}' has no "
                "OmniVoice language identifier."
            )

        reference_audio = (
            _resolve_reference_audio(
                reference_voice,
            )
        )

        prepared_items.append(
            {
                "text": normalized_text,
                "runtime_language": runtime_language,
                "omnivoice_language": omnivoice_language,
                "reference_voice": reference_voice,
                "reference_audio": reference_audio,
            }
        )

    with _GENERATION_LOCK:
        model_instance = get_model()

        voice_prompts: list[Any] = []
        prompt_ms_total = 0.0
        all_prompts_cached = True

        for prepared_item in prepared_items:
            reference_voice = prepared_item[
                "reference_voice"
            ]

            reference_audio = prepared_item[
                "reference_audio"
            ]

            (
                voice_prompt,
                cache_hit,
                prompt_ms,
            ) = _get_voice_clone_prompt(
                model=model_instance,
                reference_voice=reference_voice,
                reference_audio=reference_audio,
            )

            if not cache_hit:
                all_prompts_cached = False

                logger.warning(
                    "OmniVoice prompt '%s' was unexpectedly absent "
                    "after startup preloading and had to be rebuilt.",
                    reference_voice.voice_id,
                )

            prompt_ms_total += (
                prompt_ms
            )

            voice_prompts.append(
                voice_prompt,
            )

        _sync_cuda()

        generation_started = (
            time.perf_counter()
        )

        with torch.inference_mode():
            audios = model_instance.generate(
                text=[
                    prepared_item["text"]
                    for prepared_item in prepared_items
                ],
                language=[
                    prepared_item[
                        "omnivoice_language"
                    ]
                    for prepared_item in prepared_items
                ],
                voice_clone_prompt=voice_prompts,
                num_step=NUM_STEPS,
            )

        _sync_cuda()

        generation_ms = (
            time.perf_counter()
            - generation_started
        ) * 1000

    waveforms = (
        _normalize_batch_waveforms(
            audios,
            expected_count=len(
                prepared_items,
            ),
        )
    )

    results: list[
        VoiceResult
    ] = []

    audio_durations: list[
        float
    ] = []

    for prepared_item, waveform in zip(
        prepared_items,
        waveforms,
        strict=True,
    ):
        audio_duration_seconds = (
            waveform.size
            / SAMPLE_RATE
        )

        if audio_duration_seconds <= 0:
            reference_voice = prepared_item[
                "reference_voice"
            ]

            raise RuntimeError(
                "OmniVoice generated a zero-length waveform "
                f"for voice '{reference_voice.voice_id}'."
            )

        audio_durations.append(
            audio_duration_seconds,
        )

        reference_voice = prepared_item[
            "reference_voice"
        ]

        results.append(
            VoiceResult(
                samples=waveform,
                sample_rate=SAMPLE_RATE,
                language=prepared_item[
                    "runtime_language"
                ],
                provider=PROVIDER_NAME,
                model=MODEL_NAME,
                voice=reference_voice.voice_id,
            )
        )

    total_audio_seconds = sum(
        audio_durations,
    )

    aggregate_rtf = (
        (generation_ms / 1000)
        / total_audio_seconds
    )

    average_generation_ms = (
        generation_ms
        / len(results)
    )

    logger.info(
        "OmniVoice batch synthesis completed: "
        "batch_size=%s, "
        "generation_ms=%.2f, "
        "average_generation_ms=%.2f, "
        "prompt_ms_total=%.2f, "
        "all_prompts_cached=%s, "
        "total_audio_seconds=%.3f, "
        "aggregate_rtf=%.4f, "
        "runtime_languages=%s, "
        "omnivoice_languages=%s, "
        "voices=%s, "
        "cuda_graph_cache_size=%s, "
        "reference_audio_used=true, "
        "reference_asr_used=false.",
        len(results),
        generation_ms,
        average_generation_ms,
        prompt_ms_total,
        all_prompts_cached,
        total_audio_seconds,
        aggregate_rtf,
        [
            prepared_item[
                "runtime_language"
            ]
            for prepared_item in prepared_items
        ],
        [
            prepared_item[
                "omnivoice_language"
            ]
            for prepared_item in prepared_items
        ],
        [
            result.voice
            for result in results
        ],
        _get_cuda_graph_cache_size(
            model_instance,
        ),
    )

    return results