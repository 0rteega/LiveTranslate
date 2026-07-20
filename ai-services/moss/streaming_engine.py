"""
LiveTranslate - MOSS TTS Experimental Streaming Engine

This module keeps the existing batch engine untouched and adds a standalone
streaming proof-of-concept that reuses the already-loaded model, tokenizer,
codec, configuration, logging, and output directory.
"""

from __future__ import annotations

import threading
import time
import uuid
from pathlib import Path
from typing import Any, Iterator, Optional

import numpy as np
import soundfile as sf
import torch

from config import CACHE_DIR, PROVIDER_NAME
from engine import CODEC_SAMPLE_RATE, engine
from logs import get_logger
from mossttsrealtime.processing_mossttsrealtime import MossTTSRealtimeProcessor
from mossttsrealtime.streaming_mossttsrealtime import (
    AudioStreamDecoder,
    MossTTSRealtimeInference,
    MossTTSRealtimeStreamingSession,
)

logger = get_logger(__name__)

OUTPUT_DIR = CACHE_DIR / "outputs"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_CODEC_ENCODE_CHUNK_DURATION = 0.24
DEFAULT_DECODE_CHUNK_FRAMES = 3
DEFAULT_DECODE_OVERLAP_FRAMES = 0


class MossStreamingEngine:
    """Experimental single-session streaming wrapper around the shared model."""

    def __init__(self) -> None:
        self._streaming_lock = threading.Lock()

    def startup(self) -> None:
        engine.startup()

    def shutdown(self) -> None:
        logger.info(
            "MOSS streaming engine stopped; shared model lifecycle is unchanged."
        )

    def synthesize(
        self,
        *,
        text: str,
        reference_audio_path: str,
        text_chunk_chars: int = 4,
        text_chunk_delay_seconds: float = 0.0,
        codec_encode_chunk_duration: float = DEFAULT_CODEC_ENCODE_CHUNK_DURATION,
        decode_chunk_frames: int = DEFAULT_DECODE_CHUNK_FRAMES,
        decode_overlap_frames: int = DEFAULT_DECODE_OVERLAP_FRAMES,
        temperature: float = 0.8,
        top_p: float = 0.6,
        top_k: int = 30,
        do_sample: bool = True,
        repetition_penalty: float = 1.1,
        repetition_window: Optional[int] = 50,
        max_length: int = 3000,
        seed: Optional[int] = None,
    ) -> dict[str, Any]:
        """Stream text deltas through MOSS and save the decoded WAV output."""

        self._require_ready()

        normalized_text = text.strip()
        if not normalized_text:
            raise ValueError("Text must not be empty.")
        if text_chunk_chars < 1:
            raise ValueError("text_chunk_chars must be at least 1.")
        if text_chunk_delay_seconds < 0:
            raise ValueError("text_chunk_delay_seconds must not be negative.")
        if codec_encode_chunk_duration <= 0:
            raise ValueError(
                "codec_encode_chunk_duration must be greater than zero."
            )
        if decode_chunk_frames < 1:
            raise ValueError("decode_chunk_frames must be at least 1.")
        if decode_overlap_frames < 0:
            raise ValueError("decode_overlap_frames must not be negative.")

        reference_path = self._resolve_reference_audio_path(
            reference_audio_path
        )
        output_path = self._create_output_path()

        logger.info(
            "Starting streaming synthesis: characters=%d, chunk_chars=%d, reference=%s",
            len(normalized_text),
            text_chunk_chars,
            reference_path,
        )

        with self._streaming_lock:
            self._synchronize_cuda()
            started_at = time.perf_counter()

            try:
                if seed is not None:
                    torch.manual_seed(seed)
                    if torch.cuda.is_available():
                        torch.cuda.manual_seed_all(seed)

                prompt_tokens = self._encode_reference_audio(
                    reference_path,
                    chunk_duration=codec_encode_chunk_duration,
                )

                session, decoder = self._create_session(
                    prompt_tokens=prompt_tokens,
                    codec_encode_chunk_duration=codec_encode_chunk_duration,
                    decode_chunk_frames=decode_chunk_frames,
                    decode_overlap_frames=decode_overlap_frames,
                    temperature=temperature,
                    top_p=top_p,
                    top_k=top_k,
                    do_sample=do_sample,
                    repetition_penalty=repetition_penalty,
                    repetition_window=repetition_window,
                    max_length=max_length,
                )

                setup_finished = time.perf_counter()
                audio_chunks: list[np.ndarray] = []
                first_audio_at: Optional[float] = None

                for chunk in self._run_stream(
                    session=session,
                    decoder=decoder,
                    text_deltas=self._text_delta_stream(
                        normalized_text,
                        chunk_chars=text_chunk_chars,
                        delay_seconds=text_chunk_delay_seconds,
                    ),
                ):
                    if first_audio_at is None:
                        self._synchronize_cuda()
                        first_audio_at = time.perf_counter()

                    audio_chunks.append(
                        np.asarray(chunk, dtype=np.float32).reshape(-1)
                    )

                self._synchronize_cuda()
                generation_finished = time.perf_counter()

                if not audio_chunks:
                    raise RuntimeError(
                        "MOSS streaming synthesis produced no audio chunks."
                    )

                waveform = np.concatenate(audio_chunks)
                self._write_wav(
                    output_path=output_path,
                    waveform=waveform,
                    sample_rate=CODEC_SAMPLE_RATE,
                )
                save_finished = time.perf_counter()

            except Exception:
                logger.exception("MOSS streaming synthesis failed.")
                output_path.unlink(missing_ok=True)
                raise

        setup_seconds = setup_finished - started_at
        generation_seconds = generation_finished - setup_finished
        save_seconds = save_finished - generation_finished
        total_seconds = save_finished - started_at
        time_to_first_audio_seconds = (
            first_audio_at - started_at if first_audio_at is not None else 0.0
        )
        audio_duration_seconds = (
            waveform.shape[0] / CODEC_SAMPLE_RATE if waveform.size > 0 else 0.0
        )
        real_time_factor = (
            generation_seconds / audio_duration_seconds
            if audio_duration_seconds > 0
            else 0.0
        )
        average_chunk_duration_seconds = (
            audio_duration_seconds / len(audio_chunks) if audio_chunks else 0.0
        )

        logger.info(
            (
                "Streaming synthesis completed: output=%s, chunks=%d, "
                "audio=%.3fs, setup=%.3fs, ttfa=%.3fs, generation=%.3fs, "
                "save=%.3fs, total=%.3fs, rtf=%.3f"
            ),
            output_path,
            len(audio_chunks),
            audio_duration_seconds,
            setup_seconds,
            time_to_first_audio_seconds,
            generation_seconds,
            save_seconds,
            total_seconds,
            real_time_factor,
        )

        return {
            "provider": PROVIDER_NAME,
            "mode": "streaming",
            "output_path": str(output_path.resolve()),
            "sample_rate": CODEC_SAMPLE_RATE,
            "chunk_count": len(audio_chunks),
            "audio_duration_seconds": round(audio_duration_seconds, 3),
            "average_chunk_duration_seconds": round(
                average_chunk_duration_seconds, 3
            ),
            "setup_seconds": round(setup_seconds, 3),
            "time_to_first_audio_seconds": round(
                time_to_first_audio_seconds, 3
            ),
            "generation_seconds": round(generation_seconds, 3),
            "save_seconds": round(save_seconds, 3),
            "total_seconds": round(total_seconds, 3),
            "real_time_factor": round(real_time_factor, 3),
            "text_chunk_chars": text_chunk_chars,
            "used_reference_audio": True,
        }

    def _create_session(
        self,
        *,
        prompt_tokens: np.ndarray,
        codec_encode_chunk_duration: float,
        decode_chunk_frames: int,
        decode_overlap_frames: int,
        temperature: float,
        top_p: float,
        top_k: int,
        do_sample: bool,
        repetition_penalty: float,
        repetition_window: Optional[int],
        max_length: int,
    ) -> tuple[MossTTSRealtimeStreamingSession, AudioStreamDecoder]:
        model = engine.model
        tokenizer = engine.tokenizer
        codec = engine.codec

        if model is None or tokenizer is None or codec is None:
            raise RuntimeError("Shared MOSS model components are unavailable.")

        processor = MossTTSRealtimeProcessor(tokenizer)
        inferencer = MossTTSRealtimeInference(
            model,
            tokenizer,
            max_length=max_length,
        )
        inferencer.reset_generation_state(keep_cache=False)

        session = MossTTSRealtimeStreamingSession(
            inferencer,
            processor,
            codec=codec,
            codec_sample_rate=CODEC_SAMPLE_RATE,
            codec_encode_kwargs={
                "chunk_duration": codec_encode_chunk_duration,
            },
            prefill_text_len=processor.delay_tokens_len,
            temperature=temperature,
            top_p=top_p,
            top_k=top_k,
            do_sample=do_sample,
            repetition_penalty=repetition_penalty,
            repetition_window=repetition_window,
        )
        session.set_voice_prompt_tokens(prompt_tokens)

        system_prompt = processor.make_ensemble(prompt_tokens)
        assistant_prefix_ids = tokenizer.encode(
            "<|im_end|>\n<|im_start|>assistant\n"
        )
        assistant_prefix = np.full(
            (len(assistant_prefix_ids), system_prompt.shape[1]),
            fill_value=processor.audio_channel_pad,
            dtype=np.int64,
        )
        assistant_prefix[:, 0] = assistant_prefix_ids
        input_ids = np.concatenate(
            [system_prompt, assistant_prefix], axis=0
        )

        session.reset_turn(
            input_ids=input_ids,
            include_system_prompt=False,
            reset_cache=True,
        )

        decoder = AudioStreamDecoder(
            codec,
            chunk_frames=decode_chunk_frames,
            overlap_frames=decode_overlap_frames,
            decode_kwargs={"chunk_duration": -1},
            device=engine.device,
        )
        return session, decoder

    def _run_stream(
        self,
        *,
        session: MossTTSRealtimeStreamingSession,
        decoder: AudioStreamDecoder,
        text_deltas: Iterator[str],
    ) -> Iterator[np.ndarray]:
        codec = engine.codec
        if codec is None:
            raise RuntimeError("Shared MOSS codec is unavailable.")

        codebook_size = int(
            getattr(getattr(codec, "config", codec), "codebook_size", 1024)
        )
        audio_eos_token = int(
            getattr(session.inferencer, "audio_eos_token", 1026)
        )

        with torch.inference_mode(), codec.streaming(batch_size=1):
            for delta in text_deltas:
                audio_frames = session.push_text(delta)
                yield from self._decode_audio_frames(
                    audio_frames=audio_frames,
                    decoder=decoder,
                    codebook_size=codebook_size,
                    audio_eos_token=audio_eos_token,
                )

            audio_frames = session.end_text()
            yield from self._decode_audio_frames(
                audio_frames=audio_frames,
                decoder=decoder,
                codebook_size=codebook_size,
                audio_eos_token=audio_eos_token,
            )

            while True:
                audio_frames = session.drain(max_steps=1)
                if not audio_frames:
                    break

                yield from self._decode_audio_frames(
                    audio_frames=audio_frames,
                    decoder=decoder,
                    codebook_size=codebook_size,
                    audio_eos_token=audio_eos_token,
                )

                if session.inferencer.is_finished:
                    break

            final_chunk = decoder.flush()
            if final_chunk is not None and final_chunk.numel() > 0:
                yield (
                    final_chunk.detach()
                    .to(device="cpu", dtype=torch.float32)
                    .numpy()
                    .reshape(-1)
                )

    @classmethod
    def _decode_audio_frames(
        cls,
        *,
        audio_frames: list[torch.Tensor],
        decoder: AudioStreamDecoder,
        codebook_size: int,
        audio_eos_token: int,
    ) -> Iterator[np.ndarray]:
        for frame in audio_frames:
            tokens = frame
            if tokens.ndim == 3:
                tokens = tokens[0]
            if tokens.ndim != 2:
                raise RuntimeError(
                    "Expected streaming tokens shaped [time, channels], "
                    f"received {tuple(tokens.shape)}."
                )

            tokens, _ = cls._sanitize_tokens(
                tokens=tokens,
                codebook_size=codebook_size,
                audio_eos_token=audio_eos_token,
            )
            if tokens.numel() == 0:
                continue

            decoder.push_tokens(tokens.detach())
            for waveform in decoder.audio_chunks():
                if waveform.numel() == 0:
                    continue
                yield (
                    waveform.detach()
                    .to(device="cpu", dtype=torch.float32)
                    .numpy()
                    .reshape(-1)
                )

    @staticmethod
    def _sanitize_tokens(
        *,
        tokens: torch.Tensor,
        codebook_size: int,
        audio_eos_token: int,
    ) -> tuple[torch.Tensor, bool]:
        if tokens.ndim == 1:
            tokens = tokens.unsqueeze(0)
        if tokens.numel() == 0:
            return tokens, False

        eos_rows = (tokens[:, 0] == audio_eos_token).nonzero(
            as_tuple=False
        )
        invalid_rows = ((tokens < 0) | (tokens >= codebook_size)).any(
            dim=1
        )
        stop_index: Optional[int] = None

        if eos_rows.numel() > 0:
            stop_index = int(eos_rows[0].item())
        if invalid_rows.any():
            invalid_index = int(
                invalid_rows.nonzero(as_tuple=False)[0].item()
            )
            stop_index = (
                invalid_index
                if stop_index is None
                else min(stop_index, invalid_index)
            )

        if stop_index is not None:
            return tokens[:stop_index], True
        return tokens, False

    def _encode_reference_audio(
        self,
        reference_path: Path,
        *,
        chunk_duration: float,
    ) -> np.ndarray:
        codec = engine.codec
        if codec is None:
            raise RuntimeError("Shared MOSS codec is unavailable.")

        waveform, source_sample_rate = sf.read(
            str(reference_path),
            dtype="float32",
            always_2d=True,
        )
        waveform = waveform.mean(axis=1)

        if source_sample_rate != CODEC_SAMPLE_RATE:
            waveform = self._resample_audio(
                waveform=waveform,
                source_sample_rate=source_sample_rate,
                target_sample_rate=CODEC_SAMPLE_RATE,
            )

        audio_tensor = torch.from_numpy(
            np.ascontiguousarray(waveform)
        ).to(device=engine.device, dtype=torch.float32)
        audio_tensor = audio_tensor.unsqueeze(0).unsqueeze(0)

        with torch.inference_mode():
            encode_result = codec.encode(
                audio_tensor,
                chunk_duration=chunk_duration,
            )

        if not isinstance(encode_result, dict):
            raise RuntimeError(
                "Unexpected codec.encode response type: "
                f"{type(encode_result).__name__}."
            )
        if "audio_codes" not in encode_result:
            raise RuntimeError(
                "Codec encode response does not contain 'audio_codes'."
            )

        audio_codes = encode_result["audio_codes"]
        if not isinstance(audio_codes, torch.Tensor):
            audio_codes = torch.as_tensor(audio_codes)

        prompt_tokens = (
            audio_codes.detach()
            .to(device="cpu", dtype=torch.long)
            .numpy()
            .squeeze(1)
        )
        if prompt_tokens.size == 0:
            raise RuntimeError(
                "Reference audio produced no voice-prompt tokens."
            )
        return prompt_tokens

    @staticmethod
    def _resample_audio(
        *,
        waveform: np.ndarray,
        source_sample_rate: int,
        target_sample_rate: int,
    ) -> np.ndarray:
        if source_sample_rate <= 0 or target_sample_rate <= 0:
            raise ValueError("Audio sample rates must be positive.")
        if waveform.size == 0:
            raise ValueError("Reference audio is empty.")

        try:
            from scipy.signal import resample_poly

            gcd = np.gcd(source_sample_rate, target_sample_rate)
            up = target_sample_rate // gcd
            down = source_sample_rate // gcd
            result = resample_poly(waveform, up, down)
            return np.asarray(result, dtype=np.float32)
        except ImportError:
            logger.warning(
                "SciPy unavailable; using linear interpolation resampling."
            )
            source_length = waveform.shape[0]
            target_length = max(
                1,
                round(
                    source_length
                    * target_sample_rate
                    / source_sample_rate
                ),
            )
            source_positions = np.linspace(
                0.0, 1.0, num=source_length, endpoint=False
            )
            target_positions = np.linspace(
                0.0, 1.0, num=target_length, endpoint=False
            )
            result = np.interp(
                target_positions, source_positions, waveform
            )
            return np.asarray(result, dtype=np.float32)

    @staticmethod
    def _text_delta_stream(
        text: str,
        *,
        chunk_chars: int,
        delay_seconds: float,
    ) -> Iterator[str]:
        for start in range(0, len(text), chunk_chars):
            if delay_seconds > 0 and start > 0:
                time.sleep(delay_seconds)
            yield text[start : start + chunk_chars]

    @staticmethod
    def _resolve_reference_audio_path(
        reference_audio_path: str,
    ) -> Path:
        normalized = reference_audio_path.strip()
        if not normalized:
            raise ValueError(
                "reference_audio_path is required for streaming synthesis."
            )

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
        return OUTPUT_DIR / f"moss-stream-{uuid.uuid4().hex}.wav"

    @staticmethod
    def _write_wav(
        *,
        output_path: Path,
        waveform: np.ndarray,
        sample_rate: int,
    ) -> None:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        audio = np.clip(
            np.asarray(waveform, dtype=np.float32).reshape(-1),
            -1.0,
            1.0,
        )
        sf.write(
            str(output_path),
            audio,
            samplerate=sample_rate,
            subtype="PCM_16",
            format="WAV",
        )

    @staticmethod
    def _synchronize_cuda() -> None:
        if engine.device.type == "cuda":
            torch.cuda.synchronize(engine.device)

    @staticmethod
    def _require_ready() -> None:
        if not engine.is_ready():
            raise RuntimeError(
                "The shared MOSS engine is not ready. "
                "Call streaming_engine.startup() first."
            )


streaming_engine = MossStreamingEngine()
