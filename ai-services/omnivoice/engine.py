from __future__ import annotations

import logging
import threading
import time
from typing import Any

import numpy as np
import torch
from omnivoice import OmniVoice

from config import (
    DEFAULT_VOICE,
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
from voice_result import VoiceResult


logger = logging.getLogger(__name__)


_MODEL: OmniVoice | None = None

_MODEL_LOCK = threading.Lock()
_GENERATION_LOCK = threading.Lock()


def _sync_cuda() -> None:
    if torch.cuda.is_available():
        torch.cuda.synchronize()


def _resolve_dtype(dtype_name: str) -> torch.dtype:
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

    dtype = supported_dtypes.get(normalized)

    if dtype is None:
        supported = ", ".join(sorted(supported_dtypes))

        raise ValueError(
            f"Unsupported OmniVoice dtype '{dtype_name}'. "
            f"Supported values: {supported}."
        )

    return dtype


def _validate_runtime() -> None:
    if DEVICE.startswith("cuda") and not torch.cuda.is_available():
        raise RuntimeError(
            f"OmniVoice is configured to use '{DEVICE}', "
            "but CUDA is not available."
        )

    if ENABLE_CUDA_GRAPH and not ENABLE_FLASHINFER:
        raise RuntimeError(
            "OMNIVOICE_ENABLE_CUDA_GRAPH cannot be enabled when "
            "OMNIVOICE_ENABLE_FLASHINFER is disabled."
        )


def _normalize_waveform(audio: Any) -> np.ndarray:
    if audio is None:
        raise RuntimeError("OmniVoice returned no audio.")

    if isinstance(audio, (list, tuple)):
        if not audio:
            raise RuntimeError(
                "OmniVoice returned an empty audio list."
            )

        audio = audio[0]

    if isinstance(audio, torch.Tensor):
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


def _apply_flashinfer(model: OmniVoice) -> None:
    if not ENABLE_FLASHINFER:
        logger.info(
            "FlashInfer is disabled for OmniVoice."
        )
        return

    try:
        from omnivoice.models.omnivoice_flashinfer import (
            apply_flashinfer,
        )
    except ImportError as exc:
        raise RuntimeError(
            "FlashInfer is enabled, but OmniVoice's FlashInfer "
            "integration could not be imported."
        ) from exc

    logger.info(
        "Applying FlashInfer to OmniVoice "
        "(CUDA graph=%s).",
        ENABLE_CUDA_GRAPH,
    )

    started = time.perf_counter()

    apply_flashinfer(
        model,
        enable_cuda_graph=ENABLE_CUDA_GRAPH,
    )

    _sync_cuda()

    elapsed_ms = (
        time.perf_counter() - started
    ) * 1000

    logger.info(
        "FlashInfer applied in %.2f ms.",
        elapsed_ms,
    )


def _warm_up_model(model: OmniVoice) -> None:
    if WARMUP_RUNS == 0:
        logger.info(
            "OmniVoice model warm-up is disabled."
        )
        return

    logger.info(
        "Warming up OmniVoice with %s generation run(s).",
        WARMUP_RUNS,
    )

    for run_index in range(1, WARMUP_RUNS + 1):
        started = time.perf_counter()

        model.generate(
            text=WARMUP_TEXT,
            num_step=NUM_STEPS,
        )

        _sync_cuda()

        elapsed_ms = (
            time.perf_counter() - started
        ) * 1000

        logger.info(
            "OmniVoice warm-up run %s/%s completed "
            "in %.2f ms.",
            run_index,
            WARMUP_RUNS,
            elapsed_ms,
        )


def _load_model() -> OmniVoice:
    _validate_runtime()

    dtype = _resolve_dtype(DTYPE)

    logger.info(
        "Loading OmniVoice model '%s' "
        "(device=%s, dtype=%s, load_asr=%s).",
        MODEL_NAME,
        DEVICE,
        DTYPE,
        LOAD_ASR,
    )

    started = time.perf_counter()

    model = OmniVoice.from_pretrained(
        MODEL_NAME,
        device_map=DEVICE,
        dtype=dtype,
        load_asr=LOAD_ASR,
    )

    _sync_cuda()

    load_ms = (
        time.perf_counter() - started
    ) * 1000

    logger.info(
        "OmniVoice model loaded in %.2f ms.",
        load_ms,
    )

    _apply_flashinfer(model)
    _warm_up_model(model)

    logger.info(
        "OmniVoice is ready "
        "(FlashInfer=%s, CUDA graph=%s, steps=%s).",
        ENABLE_FLASHINFER,
        ENABLE_CUDA_GRAPH,
        NUM_STEPS,
    )

    return model


def get_model() -> OmniVoice:
    global _MODEL

    if _MODEL is not None:
        return _MODEL

    with _MODEL_LOCK:
        if _MODEL is None:
            _MODEL = _load_model()

    return _MODEL


def is_model_loaded() -> bool:
    return _MODEL is not None


def synthesize(
    *,
    text: str,
    language: str,
    provider: str | None = None,
    model: str | None = None,
    voice: str | None = None,
) -> VoiceResult:
    normalized_text = text.strip()

    if not normalized_text:
        raise ValueError(
            "Text must not be empty."
        )

    normalized_language = language.strip()

    if not normalized_language:
        raise ValueError(
            "Language must not be empty."
        )

    model_instance = get_model()

    with _GENERATION_LOCK:
        _sync_cuda()

        started = time.perf_counter()

        audio = model_instance.generate(
            text=normalized_text,
            num_step=NUM_STEPS,
        )

        _sync_cuda()

        generation_ms = (
            time.perf_counter() - started
        ) * 1000

    waveform = _normalize_waveform(audio)

    audio_duration_seconds = (
        waveform.size / SAMPLE_RATE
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
        "generation_ms=%.2f, samples=%s, "
        "audio_seconds=%.3f, rtf=%.4f, "
        "language=%s.",
        generation_ms,
        waveform.size,
        audio_duration_seconds,
        real_time_factor,
        normalized_language,
    )

    return VoiceResult(
        samples=waveform,
        sample_rate=SAMPLE_RATE,
        language=normalized_language,
        provider=PROVIDER_NAME,
        model=MODEL_NAME,
        voice=DEFAULT_VOICE,
    )