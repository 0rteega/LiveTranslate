"""
LiveTranslate - MOSS TTS Streaming Benchmark

Standalone benchmark for the experimental MOSS streaming session.

This script:
- starts the shared MOSS engine;
- creates one LiveTranslateMossStreamingSession;
- simulates translated text arriving in small deltas;
- collects incremental PCM chunks;
- saves a WAV file;
- reports TTFA, duration, RTF, chunk count, wall time, and CUDA memory.

Example:

    python streaming_test.py ^
        --reference-audio "C:\\path\\to\\prompt.wav" ^
        --text "Dies ist ein Test der Echtzeit-Sprachausgabe."

The shared model configuration is read from the existing provider config.py.
"""

from __future__ import annotations

import argparse
import json
import time
import wave
from pathlib import Path
from typing import Iterator

import numpy as np
import torch

from engine import CODEC_SAMPLE_RATE, engine
from streaming_session import LiveTranslateMossStreamingSession


DEFAULT_TEXT = (
    "This is a LiveTranslate streaming test. "
    "The text arrives in small pieces while MOSS begins producing audio."
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Benchmark one MOSS-TTS-Realtime streaming session."
    )

    parser.add_argument(
        "--reference-audio",
        required=True,
        help="Path to the reference voice WAV or supported audio file.",
    )
    parser.add_argument(
        "--text",
        default=DEFAULT_TEXT,
        help="Text to synthesize.",
    )
    parser.add_argument(
        "--output",
        default="cache/outputs/moss-streaming-test.wav",
        help="Destination WAV path.",
    )

    parser.add_argument(
        "--delta-chars",
        type=int,
        default=4,
        help="Characters emitted per simulated translation delta.",
    )
    parser.add_argument(
        "--delta-delay",
        type=float,
        default=0.0,
        help="Delay in seconds between simulated text deltas.",
    )

    parser.add_argument(
        "--stream-mode",
        choices=["chars","words"],
        default="words",
        help="How simulated translation text is streamed.",
    )
    parser.add_argument(
        "--drain-step",
        type=int,
        default=1,
        help="Maximum generation steps per drain call.",
    )

    parser.add_argument(
        "--prefill-text-len",
        type=int,
        default=12,
        help="Text tokens required before the initial MOSS prefill.",
    )
    parser.add_argument(
        "--text-buffer-size",
        type=int,
        default=32,
        help="Maximum buffered text size inside the streaming session.",
    )
    parser.add_argument(
        "--min-text-chunk-chars",
        type=int,
        default=8,
        help="Minimum buffered text characters before tokenization.",
    )

    parser.add_argument(
        "--decode-chunk-frames",
        type=int,
        default=3,
        help="Codec frames decoded per normal output chunk.",
    )
    parser.add_argument(
        "--decode-overlap-frames",
        type=int,
        default=0,
        help="Codec overlap frames used between decoded chunks.",
    )
    parser.add_argument(
        "--initial-chunk-frames",
        type=int,
        default=3,
        help="Codec frames decoded for the first audio chunk.",
    )
    parser.add_argument(
        "--codec-chunk-duration",
        type=float,
        default=0.24,
        help="Reference-audio codec encoding chunk duration.",
    )

    parser.add_argument("--temperature", type=float, default=0.8)
    parser.add_argument("--top-p", type=float, default=0.6)
    parser.add_argument("--top-k", type=int, default=30)
    parser.add_argument(
        "--repetition-penalty",
        type=float,
        default=1.1,
    )
    parser.add_argument(
        "--repetition-window",
        type=int,
        default=50,
    )
    parser.add_argument(
        "--no-sample",
        action="store_true",
        help="Use greedy generation instead of sampling.",
    )
    parser.add_argument("--max-length", type=int, default=3000)
    parser.add_argument("--seed", type=int, default=1234)

    return parser.parse_args()


def text_delta_stream(
    text: str,
    *,
    chunk_chars: int,
    delay_seconds: float,
    stream_mode: str="words",
) -> Iterator[str]:
    """Simulate incremental translated text."""

    if delay_seconds < 0:
        raise ValueError("--delta-delay must not be negative.")

    if stream_mode == "words":
        current=""
        for word in text.split():
            if current:
                current+=" "
            current+=word
            if len(current)>=12 or word.endswith((".", "!", "?", ",", ";", ":")):
                if delay_seconds>0:
                    time.sleep(delay_seconds)
                yield current + ("" if current.endswith((".", "!", "?")) else " ")
                current=""
        if current:
            if delay_seconds>0:
                time.sleep(delay_seconds)
            yield current
        return

    if chunk_chars<1:
        raise ValueError("--delta-chars must be at least 1.")

    for start in range(0,len(text),chunk_chars):
        if delay_seconds>0 and start>0:
            time.sleep(delay_seconds)
        yield text[start:start+chunk_chars]


def normalize_chunk(chunk: torch.Tensor) -> np.ndarray:
    """
    Convert a CPU PCM tensor to a flat float32 NumPy array.
    """

    audio = (
        chunk.detach()
        .to(device="cpu", dtype=torch.float32)
        .numpy()
        .reshape(-1)
    )

    return np.asarray(audio, dtype=np.float32)


def write_pcm16_wav(
    output_path: Path,
    *,
    chunks: list[np.ndarray],
    sample_rate: int,
) -> int:
    """
    Concatenate float PCM chunks and save a mono 16-bit WAV file.

    Returns the total number of written samples.
    """

    if not chunks:
        raise RuntimeError("The streaming session produced no audio chunks.")

    waveform = np.concatenate(chunks)
    waveform = np.clip(waveform, -1.0, 1.0)
    pcm16 = (waveform * 32767.0).astype(np.int16)

    output_path.parent.mkdir(parents=True, exist_ok=True)

    with wave.open(str(output_path), "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        wav_file.writeframes(pcm16.tobytes())

    return int(waveform.shape[0])


def reset_cuda_metrics() -> None:
    if engine.device.type != "cuda":
        return

    torch.cuda.empty_cache()
    torch.cuda.reset_peak_memory_stats(engine.device)
    torch.cuda.synchronize(engine.device)


def cuda_memory_metrics() -> dict[str, float]:
    if engine.device.type != "cuda":
        return {
            "gpu_peak_allocated_gb": 0.0,
            "gpu_peak_reserved_gb": 0.0,
        }

    peak_allocated = torch.cuda.max_memory_allocated(engine.device)
    peak_reserved = torch.cuda.max_memory_reserved(engine.device)

    divisor = 1024**3

    return {
        "gpu_peak_allocated_gb": round(peak_allocated / divisor, 3),
        "gpu_peak_reserved_gb": round(peak_reserved / divisor, 3),
    }


def print_report(report: dict[str, object]) -> None:
    print()
    print("=" * 64)
    print("MOSS Streaming Benchmark")
    print("=" * 64)
    print(f"Device:                    {report['device']}")
    print(f"Text characters:           {report['text_characters']}")
    print(f"Text delta size:           {report['delta_chars']} chars")
    print(f"Audio chunks:              {report['chunk_count']}")
    print(
        "Time to first audio:       "
        f"{report['time_to_first_audio_seconds']:.3f} s"
    )
    print(
        "Audio duration:            "
        f"{report['audio_duration_seconds']:.3f} s"
    )
    print(
        "Total wall time:           "
        f"{report['wall_seconds']:.3f} s"
    )
    print(
        "Real-time factor:          "
        f"{report['real_time_factor']:.3f}"
    )
    print(
        "Peak CUDA allocated:       "
        f"{report['gpu_peak_allocated_gb']:.3f} GB"
    )
    print(
        "Peak CUDA reserved:        "
        f"{report['gpu_peak_reserved_gb']:.3f} GB"
    )
    print(f"Output WAV:                {report['output_path']}")
    print()
    print("-" * 64)
    print("Pipeline timings")
    print("-" * 64)

    timings = report.get("timings", {})
    timing_rows = [
        ("Engine startup", report.get("engine_startup_seconds", 0.0)),
        ("Reference load", timings.get("reference_load_audio_seconds", 0.0)),
        ("Reference resample", timings.get("reference_resample_seconds", 0.0)),
        ("Reference tensor", timings.get("reference_tensor_prepare_seconds", 0.0)),
        ("Reference codec encode", timings.get("reference_codec_encode_seconds", 0.0)),
        ("Reference total", timings.get("reference_prepare_total_seconds", 0.0)),
        ("Reset turn / prefill", timings.get("reset_turn_seconds", 0.0)),
        ("Session setup total", timings.get("setup_total_seconds", 0.0)),
        ("Text -> audio tokens", timings.get("text_to_first_audio_tokens_seconds", 0.0)),
        ("First codec decode", timings.get("first_decode_seconds", 0.0)),
        ("Audio tokens -> PCM", timings.get("audio_tokens_to_first_pcm_seconds", 0.0)),
        ("Text -> first PCM", timings.get("text_to_first_pcm_seconds", 0.0)),
        ("Push text total", timings.get("push_text_total_seconds", 0.0)),
        ("Finish / drain", timings.get("finish_drain_seconds", 0.0)),
        ("All codec decodes", timings.get("decode_total_seconds", 0.0)),
        ("WAV write", report.get("wav_write_seconds", 0.0)),
    ]

    for label, value in timing_rows:
        print(f"{label:.<32} {float(value):>9.3f} s")

    print(f"{'Codec decode calls':.<32} {int(report.get('decode_call_count', 0)):>9d}")
    print(f"{'First decode frames':.<32} {int(report.get('first_decode_frames', 0)):>9d}")

    print()
    print("-" * 64)
    print("Generation phase summary")
    print("-" * 64)

    phases = report.get("phases", {})
    for phase_name in ("push_text", "finish"):
        phase = phases.get(phase_name, {})
        heading = "push_text()" if phase_name == "push_text" else "finish()"
        print(heading)
        print(
            f"  Token batches................. "
            f"{int(phase.get('token_batch_count', 0)):>8d}"
        )
        print(
            f"  Audio token frames............ "
            f"{int(phase.get('audio_token_frames', 0)):>8d}"
        )
        print(
            f"  Audio token values............ "
            f"{int(phase.get('audio_token_values', 0)):>8d}"
        )
        print(
            f"  Decoder calls................. "
            f"{int(phase.get('decode_call_count', 0)):>8d}"
        )
        print(
            f"  Decoder time.................. "
            f"{float(phase.get('decode_seconds', 0.0)):>8.3f} s"
        )
        print(
            f"  PCM chunks.................... "
            f"{int(phase.get('pcm_chunk_count', 0)):>8d}"
        )
        print(
            f"  PCM duration.................. "
            f"{float(phase.get('pcm_duration_seconds', 0.0)):>8.3f} s"
        )
        print(
            f"  Phase wall time............... "
            f"{float(phase.get('wall_seconds', 0.0)):>8.3f} s"
        )
        print()

    eos_seen = bool(report.get("audio_eos_seen", False))
    print("EOS")
    print(f"  Seen.......................... {'Yes' if eos_seen else 'No'}")
    print(f"  Phase......................... {report.get('audio_eos_phase')}")
    print(
        f"  Token-value index............. "
        f"{report.get('audio_eos_token_index')}"
    )
    print(
        f"  Token-batch index............. "
        f"{report.get('audio_eos_batch_index')}"
    )
    print("=" * 64)
    print()
    print(json.dumps(report, indent=2))


def main() -> None:
    args = parse_args()

    normalized_text = args.text.strip()
    if not normalized_text:
        raise ValueError("--text must not be empty.")

    if args.drain_step < 1:
        raise ValueError("--drain-step must be at least 1.")

    repetition_window = args.repetition_window
    if repetition_window is not None and repetition_window <= 0:
        repetition_window = None

    output_path = Path(args.output).expanduser().resolve()

    session: LiveTranslateMossStreamingSession | None = None
    audio_chunks: list[np.ndarray] = []
    engine_startup_seconds = 0.0
    wav_write_seconds = 0.0

    try:
        print("[1/4] Starting shared MOSS engine...")
        stage_started_at = time.perf_counter()
        engine.startup()
        if engine.device.type == "cuda":
            torch.cuda.synchronize(engine.device)
        engine_startup_seconds = time.perf_counter() - stage_started_at

        reset_cuda_metrics()

        print("[2/4] Creating streaming session...")
        session = LiveTranslateMossStreamingSession(
            reference_audio_path=args.reference_audio,
            prefill_text_len=args.prefill_text_len,
            text_buffer_size=args.text_buffer_size,
            min_text_chunk_chars=args.min_text_chunk_chars,
            decode_chunk_frames=args.decode_chunk_frames,
            decode_overlap_frames=args.decode_overlap_frames,
            initial_chunk_frames=args.initial_chunk_frames,
            codec_encode_chunk_duration=args.codec_chunk_duration,
            temperature=args.temperature,
            top_p=args.top_p,
            top_k=args.top_k,
            do_sample=not args.no_sample,
            repetition_penalty=args.repetition_penalty,
            repetition_window=repetition_window,
            max_length=args.max_length,
            seed=args.seed,
        )

        session.start()

        print("[3/4] Streaming text and collecting audio...")
        print("Text: ", end="", flush=True)

        for delta in text_delta_stream(
            normalized_text,
            chunk_chars=args.delta_chars,
            delay_seconds=args.delta_delay,
            stream_mode=args.stream_mode,
        ):
            print(delta, end="", flush=True)

            for chunk in session.push_text(delta):
                if chunk.numel() > 0:
                    audio_chunks.append(normalize_chunk(chunk))

        for chunk in session.finish(drain_step=args.drain_step):
            if chunk.numel() > 0:
                audio_chunks.append(normalize_chunk(chunk))

        print()

        print("[4/4] Writing benchmark WAV...")
        stage_started_at = time.perf_counter()
        written_samples = write_pcm16_wav(
            output_path,
            chunks=audio_chunks,
            sample_rate=CODEC_SAMPLE_RATE,
        )
        wav_write_seconds = time.perf_counter() - stage_started_at

        metrics = session.metrics()
        memory = cuda_memory_metrics()

        audio_duration = written_samples / CODEC_SAMPLE_RATE
        wall_seconds = float(metrics["wall_seconds"])

        report: dict[str, object] = {
            "provider": "moss",
            "mode": "streaming-benchmark",
            "device": str(engine.device),
            "output_path": str(output_path),
            "reference_audio_path": str(
                Path(args.reference_audio).expanduser().resolve()
            ),
            "text": normalized_text,
            "text_characters": len(normalized_text),
            "delta_chars": args.delta_chars,
            "delta_delay_seconds": args.delta_delay,
            "chunk_count": len(audio_chunks),
            "sample_count": written_samples,
            "sample_rate": CODEC_SAMPLE_RATE,
            "audio_duration_seconds": round(audio_duration, 3),
            "time_to_first_audio_seconds": float(
                metrics["time_to_first_audio_seconds"]
            ),
            "wall_seconds": wall_seconds,
            "real_time_factor": (
                round(wall_seconds / audio_duration, 3)
                if audio_duration > 0
                else 0.0
            ),
            "engine_startup_seconds": round(engine_startup_seconds, 3),
            "wav_write_seconds": round(wav_write_seconds, 6),
            "decode_call_count": metrics["decode_call_count"],
            "first_decode_frames": metrics["first_decode_frames"],
            "text_delta_count": metrics["text_delta_count"],
            "total_token_batch_count": metrics[
                "total_token_batch_count"
            ],
            "total_audio_token_values": metrics[
                "total_audio_token_values"
            ],
            "total_audio_token_frames": metrics[
                "total_audio_token_frames"
            ],
            "audio_eos_seen": metrics["audio_eos_seen"],
            "audio_eos_phase": metrics["audio_eos_phase"],
            "audio_eos_token_index": metrics[
                "audio_eos_token_index"
            ],
            "audio_eos_batch_index": metrics[
                "audio_eos_batch_index"
            ],
            "phases": metrics["phases"],
            "timings": metrics["timings"],
            **memory,
        }

        print_report(report)

    finally:
        if session is not None:
            session.close()

        engine.shutdown()


if __name__ == "__main__":
    main()
