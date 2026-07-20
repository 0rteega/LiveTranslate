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



class ProfilingAudioStreamDecoder(AudioStreamDecoder):
    """Audio decoder that reports token batches and decode timings."""

    def __init__(
        self,
        *args,
        on_token_batch=None,
        on_decode_complete=None,
        **kwargs,
    ) -> None:
        super().__init__(*args, **kwargs)
        self._on_token_batch = on_token_batch
        self._on_decode_complete = on_decode_complete

    def push_tokens(self, audio_tokens):
        if self._on_token_batch is not None:
            self._on_token_batch(audio_tokens)
        return super().push_tokens(audio_tokens)

    def _decode(self, tokens: torch.Tensor) -> torch.Tensor:
        started_at = time.perf_counter()
        waveform = super()._decode(tokens)
        completed_at = time.perf_counter()

        if self._on_decode_complete is not None:
            self._on_decode_complete(
                started_at,
                completed_at,
                int(tokens.shape[0]),
            )

        return waveform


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
        self.first_text_at: Optional[float] = None
        self.first_audio_tokens_at: Optional[float] = None
        self.first_decode_started_at: Optional[float] = None
        self.first_decode_completed_at: Optional[float] = None
        self.first_audio_at: Optional[float] = None
        self.finished_at: Optional[float] = None

        self.timings: dict[str, float] = {}

        self._active_phase = "setup"
        self.text_delta_count = 0

        self.phase_metrics: dict[str, dict[str, float | int]] = {
            "push_text": self._new_phase_metrics(),
            "finish": self._new_phase_metrics(),
        }

        self.audio_eos_seen = False
        self.audio_eos_phase: Optional[str] = None
        self.audio_eos_token_index: Optional[int] = None
        self.audio_eos_batch_index: Optional[int] = None

        self.first_audio_tokens_at: Optional[float] = None
        self.first_decode_started_at: Optional[float] = None
        self.first_decode_completed_at: Optional[float] = None
        self.first_decode_frames = 0

        self.decode_call_count = 0
        self.decode_total_seconds = 0.0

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

        stage_started_at = time.perf_counter()
        self.processor = MossTTSRealtimeProcessor(tokenizer=tokenizer)
        self.timings["processor_create_seconds"] = time.perf_counter() - stage_started_at

        stage_started_at = time.perf_counter()
        self.inferencer = MossTTSRealtimeInference(
            model=model,
            tokenizer=tokenizer,
            max_length=self.max_length,
        )
        self.timings["inferencer_create_seconds"] = time.perf_counter() - stage_started_at

        stage_started_at = time.perf_counter()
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
        self.timings["streaming_session_create_seconds"] = time.perf_counter() - stage_started_at

        stage_started_at = time.perf_counter()
        self.reference_audio_tokens = self._encode_reference_audio(
            self.reference_audio_path
        )
        self.timings["reference_prepare_total_seconds"] = time.perf_counter() - stage_started_at

        stage_started_at = time.perf_counter()
        self.session.set_voice_prompt_tokens(
            self.reference_audio_tokens
        )
        self.timings["voice_prompt_set_seconds"] = time.perf_counter() - stage_started_at

        stage_started_at = time.perf_counter()
        initial_input_ids = self._build_initial_input_ids()
        self.timings["prompt_build_seconds"] = time.perf_counter() - stage_started_at

        stage_started_at = time.perf_counter()
        self.session.reset_turn(
            input_ids=initial_input_ids,
            include_system_prompt=False,
            reset_cache=True,
        )
        self._synchronize_cuda()
        self.timings["reset_turn_seconds"] = time.perf_counter() - stage_started_at

        # The current Hugging Face codec rejects non-positive
        # chunk_duration values. None means ordinary frame decoding and is
        # intentionally omitted by the patched vendored decoder.
        stage_started_at = time.perf_counter()
        self.decoder = ProfilingAudioStreamDecoder(
            codec=codec,
            chunk_frames=self.decode_chunk_frames,
            overlap_frames=self.decode_overlap_frames,
            initial_chunk_frames=self.initial_chunk_frames,
            decode_chunk_duration=None,
            device=engine.device,
            on_token_batch=self._record_audio_token_batch,
            on_decode_complete=self._record_decode_call,
        )
        self.timings["decoder_create_seconds"] = time.perf_counter() - stage_started_at

        codebook_size = int(
            getattr(
                getattr(codec, "config", codec),
                "codebook_size",
                1024,
            )
        )

        stage_started_at = time.perf_counter()
        self.bridge = MossTTSRealtimeTextStreamBridge(
            session=self.session,
            decoder=self.decoder,
            codebook_size=codebook_size,
            audio_eos_token=self.inferencer.audio_eos_token,
            batch_size=1,
        )
        self.timings["bridge_create_seconds"] = time.perf_counter() - stage_started_at

        stage_started_at = time.perf_counter()
        self._codec_stream_context = self._make_codec_stream_context(codec)
        self._codec_stream_context.__enter__()
        self.timings["codec_context_enter_seconds"] = time.perf_counter() - stage_started_at

        self._started = True

        self._synchronize_cuda()
        setup_seconds = time.perf_counter() - self.created_at
        self.timings["setup_total_seconds"] = setup_seconds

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

        if self.first_text_at is None:
            self._synchronize_cuda()
            self.first_text_at = time.perf_counter()

        self.text_delta_count += 1
        self._active_phase = "push_text"

        push_started_at = time.perf_counter()
        try:
            for waveform in self.bridge.push_text_delta(delta):
                yield self._record_chunk(waveform)
        finally:
            self._synchronize_cuda()
            elapsed = time.perf_counter() - push_started_at
            self.timings["push_text_total_seconds"] = (
                self.timings.get("push_text_total_seconds", 0.0)
                + elapsed
            )
            self.phase_metrics["push_text"]["wall_seconds"] = (
                float(self.phase_metrics["push_text"]["wall_seconds"])
                + elapsed
            )

    def finish(self, *, drain_step: int = 1) -> Iterator[torch.Tensor]:
        """
        End the text stream, drain remaining generation, and flush decoding.
        """

        self._require_active()

        if drain_step < 1:
            raise ValueError("drain_step must be at least 1.")

        assert self.bridge is not None
        self._active_phase = "finish"
        finish_started_at = time.perf_counter()

        try:
            for waveform in self.bridge.finish(drain_step=drain_step):
                yield self._record_chunk(waveform)

            self._synchronize_cuda()
            self.finished_at = time.perf_counter()
            finish_seconds = self.finished_at - finish_started_at
            self.timings["finish_drain_seconds"] = finish_seconds
            self.phase_metrics["finish"]["wall_seconds"] = finish_seconds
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

    def metrics(self) -> dict[str, object]:
        """Return streaming, timing, and phase-generation measurements."""

        timings = {
            name: round(value, 6)
            for name, value in self.timings.items()
        }
        timings.update(
            {
                "text_to_first_audio_tokens_seconds": round(
                    self._elapsed(
                        self.first_text_at,
                        self.first_audio_tokens_at,
                    ),
                    6,
                ),
                "audio_tokens_to_first_pcm_seconds": round(
                    self._elapsed(
                        self.first_audio_tokens_at,
                        self.first_audio_at,
                    ),
                    6,
                ),
                "text_to_first_pcm_seconds": round(
                    self._elapsed(
                        self.first_text_at,
                        self.first_audio_at,
                    ),
                    6,
                ),
                "first_decode_seconds": round(
                    self._elapsed(
                        self.first_decode_started_at,
                        self.first_decode_completed_at,
                    ),
                    6,
                ),
                "decode_total_seconds": round(
                    self.decode_total_seconds,
                    6,
                ),
            }
        )

        phase_report: dict[str, dict[str, float | int]] = {}
        for phase_name, values in self.phase_metrics.items():
            pcm_samples = int(values["pcm_sample_count"])
            phase_report[phase_name] = {
                "token_batch_count": int(values["token_batch_count"]),
                "audio_token_values": int(values["audio_token_values"]),
                "audio_token_frames": int(values["audio_token_frames"]),
                "decode_call_count": int(values["decode_call_count"]),
                "decode_seconds": round(
                    float(values["decode_seconds"]),
                    6,
                ),
                "pcm_chunk_count": int(values["pcm_chunk_count"]),
                "pcm_sample_count": pcm_samples,
                "pcm_duration_seconds": round(
                    pcm_samples / CODEC_SAMPLE_RATE,
                    6,
                ),
                "wall_seconds": round(
                    float(values["wall_seconds"]),
                    6,
                ),
            }

        total_token_batches = sum(
            int(values["token_batch_count"])
            for values in phase_report.values()
        )
        total_audio_token_values = sum(
            int(values["audio_token_values"])
            for values in phase_report.values()
        )
        total_audio_token_frames = sum(
            int(values["audio_token_frames"])
            for values in phase_report.values()
        )

        return {
            "mode": "streaming",
            "reference_audio_path": str(self.reference_audio_path),
            "started": self._started,
            "finished": self._finished,
            "text_delta_count": self.text_delta_count,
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
            "decode_call_count": self.decode_call_count,
            "first_decode_frames": self.first_decode_frames,
            "total_token_batch_count": total_token_batches,
            "total_audio_token_values": total_audio_token_values,
            "total_audio_token_frames": total_audio_token_frames,
            "audio_eos_seen": self.audio_eos_seen,
            "audio_eos_phase": self.audio_eos_phase,
            "audio_eos_token_index": self.audio_eos_token_index,
            "audio_eos_batch_index": self.audio_eos_batch_index,
            "phases": phase_report,
            "timings": timings,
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

        stage_started_at = time.perf_counter()
        waveform, source_sample_rate = sf.read(
            str(audio_path),
            dtype="float32",
            always_2d=True,
        )
        self.timings["reference_load_audio_seconds"] = time.perf_counter() - stage_started_at

        if waveform.size == 0:
            raise ValueError("Reference audio is empty.")

        # soundfile returns [samples, channels].
        mono = waveform.mean(axis=1)

        if source_sample_rate != CODEC_SAMPLE_RATE:
            stage_started_at = time.perf_counter()
            mono = self._resample(
                mono,
                source_sample_rate=source_sample_rate,
                target_sample_rate=CODEC_SAMPLE_RATE,
            )
            self.timings["reference_resample_seconds"] = time.perf_counter() - stage_started_at
        else:
            self.timings["reference_resample_seconds"] = 0.0

        stage_started_at = time.perf_counter()
        wav_tensor = torch.from_numpy(
            np.ascontiguousarray(mono)
        ).to(
            device=engine.device,
            dtype=torch.float32,
        )

        # Match the existing batch inferencer: [batch, channels, samples].
        wav_tensor = wav_tensor.unsqueeze(0).unsqueeze(0)
        self._synchronize_cuda()
        self.timings["reference_tensor_prepare_seconds"] = time.perf_counter() - stage_started_at

        stage_started_at = time.perf_counter()
        with torch.inference_mode():
            encode_result = codec.encode(
                wav_tensor,
                chunk_duration=self.codec_encode_chunk_duration,
            )
        self._synchronize_cuda()
        self.timings["reference_codec_encode_seconds"] = time.perf_counter() - stage_started_at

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

        sample_count = int(chunk.numel())
        self.chunk_count += 1
        self.sample_count += sample_count

        phase = self._phase()
        metrics = self.phase_metrics[phase]
        metrics["pcm_chunk_count"] = (
            int(metrics["pcm_chunk_count"]) + 1
        )
        metrics["pcm_sample_count"] = (
            int(metrics["pcm_sample_count"]) + sample_count
        )

        return chunk

    @staticmethod
    def _new_phase_metrics() -> dict[str, float | int]:
        return {
            "token_batch_count": 0,
            "audio_token_values": 0,
            "audio_token_frames": 0,
            "decode_call_count": 0,
            "decode_seconds": 0.0,
            "pcm_chunk_count": 0,
            "pcm_sample_count": 0,
            "wall_seconds": 0.0,
        }

    def _phase(self) -> str:
        if self._active_phase in self.phase_metrics:
            return self._active_phase
        return "push_text"

    def _record_audio_token_batch(self, audio_tokens) -> None:
        recorded_at = time.perf_counter()

        if self.first_audio_tokens_at is None:
            self.first_audio_tokens_at = recorded_at

        phase = self._phase()
        metrics = self.phase_metrics[phase]

        tokens = torch.as_tensor(audio_tokens).detach().to(device="cpu")
        token_values = int(tokens.numel())

        if tokens.ndim == 0:
            token_frames = 1
        elif tokens.ndim == 1:
            token_frames = int(tokens.shape[0])
        else:
            # MOSS decoder input is normally [frames, codebooks].
            token_frames = int(tokens.shape[0])

        metrics["token_batch_count"] = int(metrics["token_batch_count"]) + 1
        metrics["audio_token_values"] = (
            int(metrics["audio_token_values"]) + token_values
        )
        metrics["audio_token_frames"] = (
            int(metrics["audio_token_frames"]) + token_frames
        )

        if (
            not self.audio_eos_seen
            and self.inferencer is not None
            and self.inferencer.audio_eos_token is not None
        ):
            eos_token = int(self.inferencer.audio_eos_token)
            flat_tokens = tokens.reshape(-1)
            eos_matches = torch.nonzero(
                flat_tokens == eos_token,
                as_tuple=False,
            )

            if eos_matches.numel() > 0:
                position = int(eos_matches[0].item())
                previous_values = (
                    int(metrics["audio_token_values"]) - token_values
                )
                self.audio_eos_seen = True
                self.audio_eos_phase = phase
                self.audio_eos_token_index = previous_values + position
                self.audio_eos_batch_index = int(
                    metrics["token_batch_count"]
                )

    def _record_decode_call(
        self,
        started_at: float,
        completed_at: float,
        frame_count: int,
    ) -> None:
        self._synchronize_cuda()
        completed_at = time.perf_counter()
        elapsed = completed_at - started_at

        phase = self._phase()
        metrics = self.phase_metrics[phase]
        metrics["decode_call_count"] = (
            int(metrics["decode_call_count"]) + 1
        )
        metrics["decode_seconds"] = (
            float(metrics["decode_seconds"]) + elapsed
        )

        self.decode_call_count += 1
        self.decode_total_seconds += elapsed

        if self.first_decode_started_at is None:
            self.first_decode_started_at = started_at
            self.first_decode_completed_at = completed_at
            self.first_decode_frames = frame_count

    @staticmethod
    def _elapsed(
        started_at: Optional[float],
        completed_at: Optional[float],
    ) -> float:
        if started_at is None or completed_at is None:
            return 0.0
        return max(0.0, completed_at - started_at)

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
