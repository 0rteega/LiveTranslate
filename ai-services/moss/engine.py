"""
LiveTranslate - MOSS TTS Provider Engine
"""

from __future__ import annotations

import importlib.util
import sys
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Optional

import torch
from audio_writer import write_wav
from transformers import AutoModel, AutoTokenizer

from config import (
    CACHE_DIR,
    CODEC_NAME,
    DEVICE,
    MODEL_NAME,
    PROVIDER_NAME,
    VENDOR_DIR,
)
from logs import get_logger


logger = get_logger(__name__)


# -----------------------------------------------------------------------------
# Vendored MOSS imports
# -----------------------------------------------------------------------------

MOSS_PACKAGE_DIR = VENDOR_DIR / "moss_tts_realtime"

if str(MOSS_PACKAGE_DIR) not in sys.path:
    sys.path.insert(0, str(MOSS_PACKAGE_DIR))


from inferencer import MossTTSRealtimeInference  # noqa: E402
from mossttsrealtime.modeling_mossttsrealtime import (  # noqa: E402
    MossTTSRealtime,
)


# -----------------------------------------------------------------------------
# Constants
# -----------------------------------------------------------------------------

CODEC_SAMPLE_RATE = 24_000
CODEC_CHUNK_DURATION = 8

OUTPUT_DIR = CACHE_DIR / "outputs"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


class MossEngine:
    """
    Owns the MOSS model, tokenizer, codec, inferencer, and synthesis lifecycle.

    The engine is created once and reused for every provider request.
    """

    def __init__(self) -> None:
        self.device = self._resolve_device()

        self.dtype = (
            torch.bfloat16
            if self.device.type == "cuda"
            else torch.float32
        )

        self.model: Optional[MossTTSRealtime] = None
        self.tokenizer: Optional[Any] = None
        self.codec: Optional[Any] = None
        self.inferencer: Optional[MossTTSRealtimeInference] = None

        self.model_loaded = False

        # MOSS inference mutates generation state and should not run concurrently
        # through the same inferencer instance.
        self._synthesis_lock = threading.Lock()

    # -------------------------------------------------------------------------
    # Startup
    # -------------------------------------------------------------------------

    def startup(self) -> None:
        """
        Load all models and create the reusable MOSS inferencer.
        """

        if self.model_loaded:
            logger.info("MOSS engine is already loaded.")
            return

        logger.info("Starting MOSS provider...")
        logger.info("Target device: %s", self.device)

        self._configure_float32_matmul()

        attention_backend = self._resolve_attention_backend()
        logger.info("Attention backend: %s", attention_backend)

        try:
            logger.info("Loading tokenizer...")

            self.tokenizer = AutoTokenizer.from_pretrained(
                MODEL_NAME,
            )

            logger.info("Loading MOSS model...")

            self.model = MossTTSRealtime.from_pretrained(
                MODEL_NAME,
                attn_implementation=attention_backend,
                torch_dtype=self.dtype,
            )

            self.model = self.model.eval().to(self.device)

            logger.info("Loading audio codec...")

            self.codec = AutoModel.from_pretrained(
                CODEC_NAME,
                trust_remote_code=True,
            )

            self.codec = self.codec.eval().to(self.device)

            logger.info("Creating inferencer...")

            self.inferencer = MossTTSRealtimeInference(
                model=self.model,
                tokenizer=self.tokenizer,
                max_length=5000,
                codec=self.codec,
                codec_sample_rate=CODEC_SAMPLE_RATE,
                codec_encode_kwargs={
                    "chunk_duration": CODEC_CHUNK_DURATION,
                },
            )

            self.model_loaded = True

            logger.info("MOSS model loaded successfully.")

        except Exception:
            logger.exception("Failed to start the MOSS engine.")
            self._clear_models()
            raise

    # -------------------------------------------------------------------------
    # Synthesis
    # -------------------------------------------------------------------------

    def synthesize(
        self,
        *,
        text: str,
        reference_audio_path: Optional[str] = None,
        temperature: float = 0.8,
        top_p: float = 0.6,
        top_k: int = 30,
        do_sample: bool = True,
        repetition_penalty: float = 1.1,
        repetition_window: Optional[int] = 50,
        max_length: int = 5000,
    ) -> dict[str, Any]:
        """
        Generate speech and save the decoded waveform as a WAV file.

        Returns synthesis metadata matching SynthesisResponse.
        """

        self._require_ready()

        normalized_text = text.strip()

        if not normalized_text:
            raise ValueError("Text must not be empty.")

        resolved_reference_path = self._resolve_reference_audio_path(
            reference_audio_path
        )

        output_path = self._create_output_path()

        logger.info(
            "Starting synthesis: characters=%d, reference_audio=%s",
            len(normalized_text),
            resolved_reference_path is not None,
        )

        with self._synthesis_lock:
            self._synchronize_cuda()
            started_at = time.perf_counter()

            try:
                generated_batches = self.inferencer.generate(
                    text=normalized_text,
                    reference_audio_path=(
                        str(resolved_reference_path)
                        if resolved_reference_path is not None
                        else None
                    ),
                    max_length=max_length,
                    temperature=temperature,
                    top_p=top_p,
                    top_k=top_k,
                    do_sample=do_sample,
                    repetition_penalty=repetition_penalty,
                    repetition_window=repetition_window,
                    device=self.device,
                )

                if not generated_batches:
                    raise RuntimeError(
                        "MOSS returned no generated audio tokens."
                    )

                # A single text request should produce one token sequence.
                generated_tokens = generated_batches[0]

                waveform = self._decode_tokens(generated_tokens)

                # ------------------------------------------------------------------
                # Decode completed.
                # Measure disk I/O separately from model inference.
                # ------------------------------------------------------------------

                self._synchronize_cuda()
                decode_finished = time.perf_counter()

                write_wav(
                    waveform=waveform,
                    sample_rate=CODEC_SAMPLE_RATE,
                    output_path=output_path,
                )

                save_finished = time.perf_counter()

                generation_seconds = decode_finished - started_at
                save_seconds = save_finished - decode_finished
                total_seconds = save_finished - started_at

                self._synchronize_cuda()
                generation_seconds = time.perf_counter() - started_at

            except Exception:
                logger.exception("MOSS synthesis failed.")

                if output_path.exists():
                    output_path.unlink(missing_ok=True)

                raise

        duration_seconds = self._calculate_duration_seconds(waveform)

        real_time_factor = (
            generation_seconds / duration_seconds
            if duration_seconds > 0
            else 0.0
        )

        logger.info(
            (
                "Synthesis completed: output=%s, "
                "audio=%.3fs, "
                "generation=%.3fs, "
                "save=%.3fs, "
                "total=%.3fs, "
                "rtf=%.3f"
            ),
            output_path,
            duration_seconds,
            generation_seconds,
            save_seconds,
            total_seconds,
            real_time_factor,
        )

        return {
            "provider": PROVIDER_NAME,
            "output_path": str(output_path.resolve()),
            "sample_rate": CODEC_SAMPLE_RATE,
            "duration_seconds": round(duration_seconds, 3),
            "generation_seconds": round(generation_seconds, 3),
            "save_seconds": round(save_seconds, 3),
            "total_seconds": round(total_seconds, 3),
            "real_time_factor": round(real_time_factor, 3),
            "used_reference_audio": resolved_reference_path is not None,
        }

    # -------------------------------------------------------------------------
    # Decoding
    # -------------------------------------------------------------------------

    def _decode_tokens(self, generated_tokens: Any) -> torch.Tensor:
        """
        Decode generated MOSS audio tokens into a mono waveform.

        MOSS produces token frames shaped [time, channels]. The codec expects
        [channels, time].
        """

        if self.codec is None:
            raise RuntimeError("MOSS codec is not loaded.")

        token_tensor = torch.as_tensor(
            generated_tokens,
            dtype=torch.long,
            device=self.device,
        )

        if token_tensor.ndim != 2:
            raise RuntimeError(
                "Unexpected generated-token shape: "
                f"{tuple(token_tensor.shape)}. Expected [time, channels]."
            )

        if token_tensor.shape[0] == 0:
            raise RuntimeError("MOSS generated an empty audio-token sequence.")

        codec_tokens = token_tensor.permute(1, 0).contiguous()

        with torch.inference_mode():
            decoded = self.codec.decode(
                codec_tokens,
                chunk_duration=CODEC_CHUNK_DURATION,
            )

        waveform = self._extract_waveform(decoded)

        if waveform.ndim == 1:
            waveform = waveform.unsqueeze(0)
        elif waveform.ndim == 2 and waveform.shape[0] > 1:
            waveform = waveform.mean(dim=0, keepdim=True)
        elif waveform.ndim != 2:
            raise RuntimeError(
                "Unexpected decoded waveform shape: "
                f"{tuple(waveform.shape)}."
            )

        return waveform.detach().to(
            device="cpu",
            dtype=torch.float32,
        )

    @staticmethod
    def _extract_waveform(decoded: Any) -> torch.Tensor:
        """
        Normalize supported codec.decode response formats.
        """

        waveform: Any

        if isinstance(decoded, dict):
            if "audio" not in decoded:
                raise RuntimeError(
                    "Codec response does not contain an 'audio' field."
                )

            waveform = decoded["audio"]

            if isinstance(waveform, (list, tuple)):
                if not waveform:
                    raise RuntimeError(
                        "Codec returned an empty audio collection."
                    )

                waveform = waveform[0]

            elif (
                isinstance(waveform, torch.Tensor)
                and waveform.ndim >= 2
                and waveform.shape[0] == 1
            ):
                waveform = waveform[0]

        else:
            waveform = decoded

        if not isinstance(waveform, torch.Tensor):
            waveform = torch.as_tensor(waveform)

        return waveform

    # -------------------------------------------------------------------------
    # Runtime helpers
    # -------------------------------------------------------------------------

    def is_ready(self) -> bool:
        return (
            self.model_loaded
            and self.model is not None
            and self.tokenizer is not None
            and self.codec is not None
            and self.inferencer is not None
        )

    def _require_ready(self) -> None:
        if not self.is_ready():
            raise RuntimeError(
                "MOSS engine is not ready. Start the provider before synthesis."
            )

    def _configure_float32_matmul(self) -> None:
        """
        Enable TensorFloat32 acceleration for supported CUDA operations.

        MOSS primarily runs in bfloat16 on CUDA, but some model and codec
        operations may still use float32 matrix multiplication. TF32 allows
        supported NVIDIA GPUs to accelerate those operations while retaining
        float32 inputs and outputs.
        """

        if self.device.type != "cuda":
            logger.info(
                "Float32 matmul precision: highest (TF32 unavailable on %s).",
                self.device.type,
            )
            return

        torch.set_float32_matmul_precision("high")
        torch.backends.cuda.matmul.allow_tf32 = True
        torch.backends.cudnn.allow_tf32 = True

        logger.info(
            (
                "Float32 matmul configuration: precision=%s, "
                "cuda_matmul_tf32=%s, cudnn_tf32=%s"
            ),
            torch.get_float32_matmul_precision(),
            torch.backends.cuda.matmul.allow_tf32,
            torch.backends.cudnn.allow_tf32,
        )

    @staticmethod
    def _resolve_device() -> torch.device:
        requested_device = DEVICE.strip().lower()

        if requested_device.startswith("cuda"):
            if torch.cuda.is_available():
                return torch.device(requested_device)

            logger.warning(
                "CUDA was requested but is unavailable. Falling back to CPU."
            )
            return torch.device("cpu")

        return torch.device(requested_device)

    def _resolve_attention_backend(self) -> str:
        """
        Select the best available attention implementation.

        FlashAttention 2 is optional. Native Windows normally falls back to
        PyTorch SDPA.
        """

        if self.device.type != "cuda":
            return "eager"

        flash_attention_available = (
            importlib.util.find_spec("flash_attn") is not None
        )

        if flash_attention_available and self.dtype in {
            torch.float16,
            torch.bfloat16,
        }:
            major, _ = torch.cuda.get_device_capability(self.device)

            if major >= 8:
                return "flash_attention_2"

        return "sdpa"

    @staticmethod
    def _resolve_reference_audio_path(
        reference_audio_path: Optional[str],
    ) -> Optional[Path]:
        if reference_audio_path is None:
            return None

        normalized = reference_audio_path.strip()

        if not normalized:
            return None

        path = Path(normalized).expanduser().resolve()

        if not path.exists():
            raise FileNotFoundError(
                f"Reference audio file does not exist: {path}"
            )

        if not path.is_file():
            raise ValueError(
                f"Reference audio path is not a file: {path}"
            )

        return path

    @staticmethod
    def _create_output_path() -> Path:
        filename = f"moss-{uuid.uuid4().hex}.wav"
        return OUTPUT_DIR / filename

    @staticmethod
    def _calculate_duration_seconds(waveform: torch.Tensor) -> float:
        if waveform.numel() == 0:
            return 0.0

        sample_count = waveform.shape[-1]
        return sample_count / CODEC_SAMPLE_RATE

    def _synchronize_cuda(self) -> None:
        if self.device.type == "cuda":
            torch.cuda.synchronize(self.device)

    # -------------------------------------------------------------------------
    # Shutdown
    # -------------------------------------------------------------------------

    def shutdown(self) -> None:
        logger.info("Shutting down MOSS provider...")

        self._clear_models()

        if torch.cuda.is_available():
            torch.cuda.empty_cache()

        logger.info("MOSS provider stopped.")

    def _clear_models(self) -> None:
        self.inferencer = None
        self.codec = None
        self.tokenizer = None
        self.model = None
        self.model_loaded = False


engine = MossEngine()