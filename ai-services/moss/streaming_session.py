"""
LiveTranslate - MOSS TTS Streaming Session

Experimental first milestone for the MOSS-TTS-Realtime provider.

This module wraps the exact streaming API vendored in the current MOSS
repository while reusing the model, tokenizer, codec, device, configuration,
and lifecycle owned by the existing batch ``engine.py``.

Scope of this milestone:
- one isolated streaming session;
- one reference voice prompt;
- incremental text deltas;
- incremental waveform chunks;
- no FastAPI routes;
- no multi-session scheduler yet.
"""

from __future__ import annotations

import time
from pathlib import Path
from typing import Iterator, Optional

import numpy as np
import soundfile as sf
import torch

from engine import CODEC_SAMPLE_RATE, engine
from logs import get_logger

from mossttsrealtime.processing_mossttsrealtime import (
    MossTTSRealtimeProcessor,
)
from mossttsrealtime.streaming_mossttsrealtime import (
    AudioStreamDecoder,
    MossTTSRealtimeInference,
    MossTTSRealtimeStreamingSession,
    MossTTSRealtimeTextStreamBridge,
)


logger = get_logger(__name__)

DEFAULT_PREFILL_TEXT_LEN = 12
DEFAULT_TEXT_BUFFER_SIZE = 32
DEFAULT_MIN_TEXT_CHUNK_CHARS = 8

DEFAULT_DECODE_CHUNK_FRAMES = 40
DEFAULT_DECODE_OVERLAP_FRAMES = 4
DEFAULT_INITIAL_CHUNK_FRAMES = 8

DEFAULT_CODEC_ENCODE_CHUNK_DURATION = 8


class LiveTranslateMossStreamingSession:
    """
    Own one independent MOSS streaming conversation.

    The underlying model, tokenizer, and codec remain shared and are owned by
    ``engine.py``. Each instance creates its own streaming inferencer, KV cache,
    text state, audio decoder, and bridge.

    This class deliberately does not add concurrency control. The first test
    will use one session only. Shared-model concurrency will be benchmarked in
    a later milestone before any production scheduler is introduced.
    """

    def __init__(
        self,
        *,
        reference_audio_path: str,
        prefill_text_len: int = DEFAULT_PREFILL_TEXT_LEN,
        text_buffer_size: int = DEFAULT_TEXT_BUFFER_SIZE,
        min_text_chunk_chars: int = DEFAULT_MIN_TEXT_CHUNK_CHARS,
        decode_chunk_frames: int = DEFAULT_DECODE_CHUNK_FRAMES,
        decode_overlap_frames: int = DEFAULT_DECODE_OVERLAP_FRAMES,
        initial_chunk_frames: Optional[int] = (
            DEFAULT_INITIAL_CHUNK_FRAMES
        ),
        codec_encode_chunk_duration: float = (
            DEFAULT_CODEC_ENCODE_CHUNK_DURATION
        ),
        temperature: float = 0.8,
        top_p: float = 0.6,
        top_k: int = 30,
        do_sample: bool = True,
        repetition_penalty: float = 1.1,
        repetition_window: Optional[int] = 50,
        max_length: int = 3000,
        seed: Optional[int] = None,
    ) -> None:
        self._require_shared_engine_ready()

        self.reference_audio_path = self._resolve_audio_path(
            reference_audio_path
        )

        self.prefill_text_len = self._positive_int(
            "prefill_text_len",
            prefill_text_len,
        )
        self.text_buffer_size = self._positive_int(
            "text_buffer_size",
            text_buffer_size,
        )
        self.min_text_chunk_chars = self._positive_int(
            "min_text_chunk_chars",
            min_text_chunk_chars,
        )
        self.decode_chunk_frames = self._positive_int(
            "decode_chunk_frames",
            decode_chunk_frames,
        )
        self.decode_overlap_frames = self._non_negative_int(
            "decode_overlap_frames",
            decode_overlap_frames,
        )

        if initial_chunk_frames is not None:
            initial_chunk_frames = self._positive_int(
                "initial_chunk_frames",
                initial_chunk_frames,
            )

        if codec_encode_chunk_duration <= 0:
            raise ValueError(
                "codec_encode_chunk_duration must be greater than zero."
            )

        if max_length < 1:
            raise ValueError("max_length must be at least 1.")

        self.initial_chunk_frames = initial_chunk_frames
        self.codec_encode_chunk_duration = float(
            codec_encode_chunk_duration
        )
        self.temperature = float(temperature)
        self.top_p = float(top_p)
        self.top_k = int(top_k)
        self.do_sample = bool(do_sample)
        self.repetition_penalty = float(repetition_penalty)
        self.repetition_window = repetition_window
        self.max_length = int(max_length)
        self.seed = seed

        self.processor: Optional[MossTTSRealtimeProcessor] = None
        self.inferencer: Optional[MossTTSRealtimeInference] = None
        self.session: Optional[MossTTSRealtimeStreamingSession] = None
        self.decoder: Optional[AudioStreamDecoder] = None
        self.bridge: Optional[MossTTSRealtimeTextStreamBridge] = None

        self.reference_audio_tokens: Optional[np.ndarray] = None

        self.created_at: Optional[float] = None
        self.first_audio_at: Optional[float] = None
        self.finished_at: Optional[float] = None

        self.chunk_count = 0
        self.sample_count = 0
        self._started = False
        self._finished = False
        self._codec_stream_context = None

    def start(self) -> None:
        """
        Encode the reference voice and initialize one streaming turn.
        """

        if self._started:
            raise RuntimeError("This streaming session is already started.")

        if self.seed is not None:
            torch.manual_seed(self.seed)
            if torch.cuda.is_available():
                torch.cuda.manual_seed_all(self.seed)

        model = engine.model
        tokenizer = engine.tokenizer
        codec = engine.codec

        if model is None or tokenizer is None or codec is None:
            raise RuntimeError(
                "Shared MOSS model components are unavailable."
            )

        self._synchronize_cuda()
        self.created_at = time.perf_counter()

        self.processor = MossTTSRealtimeProcessor(tokenizer=tokenizer)

        self.inferencer = MossTTSRealtimeInference(
            model=model,
            tokenizer=tokenizer,
            max_length=self.max_length,
        )

        self.session = MossTTSRealtimeStreamingSession(
            inferencer=self.inferencer,
            processor=self.processor,
            codec=codec,
            codec_sample_rate=CODEC_SAMPLE_RATE,
            codec_encode_kwargs={
                "chunk_duration": self.codec_encode_chunk_duration,
            },
            prefill_text_len=self.prefill_text_len,
            text_buffer_size=self.text_buffer_size,
            min_text_chunk_chars=self.min_text_chunk_chars,
            temperature=self.temperature,
            top_p=self.top_p,
            top_k=self.top_k,
            do_sample=self.do_sample,
            repetition_penalty=self.repetition_penalty,
            repetition_window=self.repetition_window,
        )

        self.reference_audio_tokens = self._encode_reference_audio(
            self.reference_audio_path
        )
        self.session.set_voice_prompt_tokens(
            self.reference_audio_tokens
        )

        initial_input_ids = self._build_initial_input_ids()
        self.session.reset_turn(
            input_ids=initial_input_ids,
            include_system_prompt=False,
            reset_cache=True,
        )

        # The current Hugging Face codec rejects non-positive
        # chunk_duration values. None means ordinary frame decoding and is
        # intentionally omitted by the patched vendored decoder.
        self.decoder = AudioStreamDecoder(
            codec=codec,
            chunk_frames=self.decode_chunk_frames,
            overlap_frames=self.decode_overlap_frames,
            initial_chunk_frames=self.initial_chunk_frames,
            decode_chunk_duration=None,
            device=engine.device,
        )

        codebook_size = int(
            getattr(
                getattr(codec, "config", codec),
                "codebook_size",
                1024,
            )
        )

        self.bridge = MossTTSRealtimeTextStreamBridge(
            session=self.session,
            decoder=self.decoder,
            codebook_size=codebook_size,
            audio_eos_token=self.inferencer.audio_eos_token,
            batch_size=1,
        )

        self._codec_stream_context = self._make_codec_stream_context(codec)
        self._codec_stream_context.__enter__()

        self._started = True

        self._synchronize_cuda()
        setup_seconds = time.perf_counter() - self.created_at

        logger.info(
            (
                "MOSS streaming session started: reference=%s, "
                "prefill_tokens=%d, first_decode_frames=%s, "
                "decode_frames=%d, setup=%.3fs"
            ),
            self.reference_audio_path,
            self.prefill_text_len,
            self.initial_chunk_frames,
            self.decode_chunk_frames,
            setup_seconds,
        )

    def push_text(self, delta: str) -> Iterator[torch.Tensor]:
        """
        Push one incremental text delta and yield newly decoded audio chunks.

        Each yielded tensor is mono float32 PCM on the CPU.
        """

        self._require_active()

        if not delta:
            return

        assert self.bridge is not None

        for waveform in self.bridge.push_text_delta(delta):
            yield self._record_chunk(waveform)

    def finish(self, *, drain_step: int = 1) -> Iterator[torch.Tensor]:
        """
        End the text stream, drain remaining generation, and flush decoding.
        """

        self._require_active()

        if drain_step < 1:
            raise ValueError("drain_step must be at least 1.")

        assert self.bridge is not None

        try:
            for waveform in self.bridge.finish(drain_step=drain_step):
                yield self._record_chunk(waveform)

            self._synchronize_cuda()
            self.finished_at = time.perf_counter()
            self._finished = True

            logger.info(
                (
                    "MOSS streaming session finished: chunks=%d, "
                    "audio=%.3fs, ttfa=%.3fs, wall=%.3fs"
                ),
                self.chunk_count,
                self.audio_duration_seconds,
                self.time_to_first_audio_seconds,
                self.wall_seconds,
            )

        finally:
            self._close_codec_stream_context()

    def stream_text(
        self,
        deltas: Iterator[str],
        *,
        drain_step: int = 1,
    ) -> Iterator[torch.Tensor]:
        """
        Consume a complete delta iterator and yield audio until completion.
        """

        self._require_active()

        for delta in deltas:
            yield from self.push_text(delta)

        yield from self.finish(drain_step=drain_step)

    def close(self) -> None:
        """
        Release this session's state without unloading the shared model.
        """

        self._close_codec_stream_context()

        self.bridge = None
        self.decoder = None
        self.session = None
        self.inferencer = None
        self.processor = None
        self.reference_audio_tokens = None

        self._started = False

    @property
    def audio_duration_seconds(self) -> float:
        return self.sample_count / CODEC_SAMPLE_RATE

    @property
    def setup_seconds(self) -> float:
        if self.created_at is None:
            return 0.0

        end = self.first_audio_at or self.finished_at
        if end is None:
            return 0.0

        return end - self.created_at

    @property
    def time_to_first_audio_seconds(self) -> float:
        if self.created_at is None or self.first_audio_at is None:
            return 0.0

        return self.first_audio_at - self.created_at

    @property
    def wall_seconds(self) -> float:
        if self.created_at is None:
            return 0.0

        end = self.finished_at or time.perf_counter()
        return end - self.created_at

    @property
    def real_time_factor(self) -> float:
        duration = self.audio_duration_seconds
        if duration <= 0:
            return 0.0

        return self.wall_seconds / duration

    def metrics(self) -> dict[str, float | int | bool | str]:
        """
        Return current streaming measurements.
        """

        return {
            "mode": "streaming",
            "reference_audio_path": str(self.reference_audio_path),
            "started": self._started,
            "finished": self._finished,
            "chunk_count": self.chunk_count,
            "sample_count": self.sample_count,
            "sample_rate": CODEC_SAMPLE_RATE,
            "audio_duration_seconds": round(
                self.audio_duration_seconds,
                3,
            ),
            "time_to_first_audio_seconds": round(
                self.time_to_first_audio_seconds,
                3,
            ),
            "wall_seconds": round(self.wall_seconds, 3),
            "real_time_factor": round(self.real_time_factor, 3),
        }

    def _build_initial_input_ids(self) -> np.ndarray:
        """
        Build the first-turn prompt expected by the streaming session.

        The processor builds the system and optional voice-clone context.
        We then append the assistant prefix. Incoming translated text is supplied
        incrementally after ``reset_turn``.
        """

        if (
            self.processor is None
            or self.reference_audio_tokens is None
            or engine.tokenizer is None
        ):
            raise RuntimeError(
                "Streaming prompt components are not initialized."
            )

        system_prompt = self.processor.make_ensemble(
            self.reference_audio_tokens
        )

        assistant_prefix_ids = engine.tokenizer.encode(
            "<|im_end|>\n<|im_start|>assistant\n",
            add_special_tokens=False,
        )

        assistant_prefix = np.full(
            (
                len(assistant_prefix_ids),
                self.processor.channels + 1,
            ),
            fill_value=self.processor.audio_channel_pad,
            dtype=np.int64,
        )
        assistant_prefix[:, 0] = assistant_prefix_ids

        return np.concatenate(
            [system_prompt, assistant_prefix],
            axis=0,
        )

    def _encode_reference_audio(self, audio_path: Path) -> np.ndarray:
        """
        Load reference audio without torchaudio and encode it with the codec.
        """

        codec = engine.codec
        if codec is None:
            raise RuntimeError("Shared MOSS codec is unavailable.")

        waveform, source_sample_rate = sf.read(
            str(audio_path),
            dtype="float32",
            always_2d=True,
        )

        if waveform.size == 0:
            raise ValueError("Reference audio is empty.")

        # soundfile returns [samples, channels].
        mono = waveform.mean(axis=1)

        if source_sample_rate != CODEC_SAMPLE_RATE:
            mono = self._resample(
                mono,
                source_sample_rate=source_sample_rate,
                target_sample_rate=CODEC_SAMPLE_RATE,
            )

        wav_tensor = torch.from_numpy(
            np.ascontiguousarray(mono)
        ).to(
            device=engine.device,
            dtype=torch.float32,
        )

        # Match the existing batch inferencer: [batch, channels, samples].
        wav_tensor = wav_tensor.unsqueeze(0).unsqueeze(0)

        with torch.inference_mode():
            encode_result = codec.encode(
                wav_tensor,
                chunk_duration=self.codec_encode_chunk_duration,
            )

        audio_codes = self._extract_audio_codes(encode_result)

        tokens = (
            audio_codes.detach()
            .to(device="cpu", dtype=torch.long)
            .numpy()
        )

        # The current MOSS audio codec returns [codebooks, batch, frames],
        # commonly (32, 1, N). Remove only the singleton batch dimension.
        if isinstance(tokens, torch.Tensor):
            tokens = tokens.detach().cpu().numpy()

        if tokens.ndim == 3 and tokens.shape[1] == 1:
            tokens = tokens.squeeze(1)
        elif tokens.ndim == 3 and tokens.shape[0] == 1:
            tokens = tokens.squeeze(0)

        if tokens.ndim != 2:
            raise RuntimeError(
                "Unexpected encoded voice-token shape after squeeze: "
                f"{tokens.shape}."
            )

        return tokens

    @staticmethod
    def _extract_audio_codes(encode_result) -> torch.Tensor:
        if isinstance(encode_result, dict):
            if "audio_codes" in encode_result:
                result = encode_result["audio_codes"]
            elif "codes_list" in encode_result:
                result = encode_result["codes_list"][0]
            else:
                raise RuntimeError(
                    "Codec encode result contains neither 'audio_codes' "
                    "nor 'codes_list'."
                )
        elif hasattr(encode_result, "audio_codes"):
            result = encode_result.audio_codes
        else:
            result = encode_result

        if not isinstance(result, torch.Tensor):
            result = torch.as_tensor(result)

        return result

    @staticmethod
    def _resample(
        waveform: np.ndarray,
        *,
        source_sample_rate: int,
        target_sample_rate: int,
    ) -> np.ndarray:
        if source_sample_rate <= 0 or target_sample_rate <= 0:
            raise ValueError("Audio sample rates must be positive.")

        try:
            from scipy.signal import resample_poly

            divisor = int(
                np.gcd(source_sample_rate, target_sample_rate)
            )
            up = target_sample_rate // divisor
            down = source_sample_rate // divisor

            return np.asarray(
                resample_poly(waveform, up, down),
                dtype=np.float32,
            )

        except ImportError:
            logger.warning(
                "SciPy is unavailable; using linear interpolation resampling."
            )

            target_length = max(
                1,
                round(
                    waveform.shape[0]
                    * target_sample_rate
                    / source_sample_rate
                ),
            )

            source_positions = np.linspace(
                0.0,
                1.0,
                num=waveform.shape[0],
                endpoint=False,
            )
            target_positions = np.linspace(
                0.0,
                1.0,
                num=target_length,
                endpoint=False,
            )

            return np.asarray(
                np.interp(
                    target_positions,
                    source_positions,
                    waveform,
                ),
                dtype=np.float32,
            )

    @staticmethod
    def _make_codec_stream_context(codec):
        if hasattr(codec, "streaming"):
            return codec.streaming(batch_size=1)

        from contextlib import nullcontext

        return nullcontext()

    def _record_chunk(self, waveform: torch.Tensor) -> torch.Tensor:
        chunk = waveform.detach().to(
            device="cpu",
            dtype=torch.float32,
        )

        if chunk.ndim > 1:
            chunk = chunk.squeeze()

        if chunk.ndim != 1:
            raise RuntimeError(
                "Unexpected streaming waveform shape: "
                f"{tuple(chunk.shape)}."
            )

        if chunk.numel() == 0:
            return chunk

        if self.first_audio_at is None:
            self._synchronize_cuda()
            self.first_audio_at = time.perf_counter()

        self.chunk_count += 1
        self.sample_count += int(chunk.numel())

        return chunk

    def _close_codec_stream_context(self) -> None:
        context = self._codec_stream_context
        self._codec_stream_context = None

        if context is not None:
            context.__exit__(None, None, None)

    def _require_active(self) -> None:
        if not self._started:
            raise RuntimeError(
                "Start the streaming session before pushing text."
            )

        if self._finished:
            raise RuntimeError(
                "This streaming session has already finished."
            )

    @staticmethod
    def _require_shared_engine_ready() -> None:
        if not engine.is_ready():
            raise RuntimeError(
                "The shared MOSS engine is not ready. "
                "Call engine.startup() before creating a streaming session."
            )

    @staticmethod
    def _resolve_audio_path(value: str) -> Path:
        normalized = value.strip()

        if not normalized:
            raise ValueError("reference_audio_path must not be empty.")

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
    def _positive_int(name: str, value: int) -> int:
        result = int(value)

        if result < 1:
            raise ValueError(f"{name} must be at least 1.")

        return result

    @staticmethod
    def _non_negative_int(name: str, value: int) -> int:
        result = int(value)

        if result < 0:
            raise ValueError(f"{name} must not be negative.")

        return result

    @staticmethod
    def _synchronize_cuda() -> None:
        if engine.device.type == "cuda":
            torch.cuda.synchronize(engine.device)
