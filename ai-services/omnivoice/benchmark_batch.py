from __future__ import annotations

import argparse
import json
import logging
import math
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Iterable

import numpy as np
import soundfile as sf
import torch

from config import ENABLE_CUDA_GRAPH, ENABLE_FLASHINFER, NUM_STEPS, SAMPLE_RATE
from engine import (
    _get_voice_clone_prompt,
    _normalize_waveform,
    _resolve_reference_audio,
    _sync_cuda,
    get_model,
)
from reference_voices import ReferenceVoice, require_reference_voice

LOGGER = logging.getLogger("omnivoice-benchmark")
DEFAULT_OUTPUT_FOLDER = Path(__file__).resolve().parent / "benchmark-results"
DEFAULT_VOICES = ("es_m1", "en_f1", "fr_f1", "de_f1")
DEFAULT_TEXTS: dict[str, str] = {
    "es_m1": "Guiados por el Espíritu Santo, demostramos misericordia, humildad y amor los unos por los otros.",
    "en_f1": "Guided by the Holy Spirit, we demonstrate mercy, humility, and love toward one another.",
    "fr_f1": "Guidés par le Saint-Esprit, nous faisons preuve de miséricorde, d'humilité et d'amour les uns envers les autres.",
    "de_f1": "Vom Heiligen Geist geführt, zeigen wir einander Barmherzigkeit, Demut und Liebe.",
}


@dataclass(frozen=True)
class BenchmarkSample:
    voice_id: str
    runtime_language: str
    omnivoice_language: str
    text: str
    reference_audio: str
    voice_prompt: Any


@dataclass
class AudioResult:
    voice_id: str
    runtime_language: str
    omnivoice_language: str
    samples: int
    audio_seconds: float
    output_file: str


@dataclass
class RunResult:
    mode: str
    repetition: int
    batch_size: int
    wall_ms: float
    aggregate_audio_seconds: float
    aggregate_rtf: float
    average_ms_per_audio: float
    peak_cuda_allocated_mb: float | None
    peak_cuda_reserved_mb: float | None
    audios: list[AudioResult]
    error: str | None = None


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Compare OmniVoice sequential generation with true model-level batches.",
    )
    parser.add_argument("--voices", nargs="+", default=list(DEFAULT_VOICES))
    parser.add_argument("--repetitions", type=int, default=2)
    parser.add_argument("--output-folder", type=Path, default=DEFAULT_OUTPUT_FOLDER)
    parser.add_argument("--skip-sequential", action="store_true")
    parser.add_argument("--skip-batch-2", action="store_true")
    parser.add_argument("--skip-batch-4", action="store_true")
    return parser.parse_args()


def configure_logging() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )


def runtime_language_from_voice(reference_voice: ReferenceVoice) -> str:
    voice_id = reference_voice.voice_id.lower()
    if voice_id.startswith("pt_br_"):
        return "pt-BR"
    if voice_id.startswith("pt_pt_"):
        return "pt-PT"
    return voice_id.split("_", maxsplit=1)[0]


def prepare_sample(*, model: Any, voice_id: str) -> BenchmarkSample:
    reference_voice = require_reference_voice(voice_id)
    reference_audio = _resolve_reference_audio(reference_voice)
    voice_prompt, cache_hit, prompt_ms = _get_voice_clone_prompt(
        model=model,
        reference_voice=reference_voice,
        reference_audio=reference_audio,
    )
    LOGGER.info(
        "Prepared voice=%s provider_language=%s cache_hit=%s prompt_ms=%.2f",
        reference_voice.voice_id,
        reference_voice.omnivoice_language,
        cache_hit,
        prompt_ms,
    )
    return BenchmarkSample(
        voice_id=reference_voice.voice_id,
        runtime_language=runtime_language_from_voice(reference_voice),
        omnivoice_language=reference_voice.omnivoice_language.strip().lower(),
        text=DEFAULT_TEXTS.get(
            reference_voice.voice_id,
            f"This is a LiveTranslate OmniVoice batching benchmark for voice {reference_voice.voice_id}.",
        ),
        reference_audio=str(reference_audio),
        voice_prompt=voice_prompt,
    )


def chunks(items: list[BenchmarkSample], size: int) -> Iterable[list[BenchmarkSample]]:
    for index in range(0, len(items), size):
        yield items[index:index + size]


def reset_cuda_peak_memory() -> None:
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
        torch.cuda.reset_peak_memory_stats()
        _sync_cuda()


def cuda_peak_memory() -> tuple[float | None, float | None]:
    if not torch.cuda.is_available():
        return None, None
    return (
        round(torch.cuda.max_memory_allocated() / 1024 / 1024, 2),
        round(torch.cuda.max_memory_reserved() / 1024 / 1024, 2),
    )


def normalize_batch_output(output: Any, expected_count: int) -> list[np.ndarray]:
    if expected_count == 1:
        return [_normalize_waveform(output)]

    if isinstance(output, torch.Tensor):
        if output.ndim < 2:
            raise RuntimeError(f"Unsupported batched tensor shape: {tuple(output.shape)}")
        candidates = [output[index] for index in range(output.shape[0])]
    elif isinstance(output, (list, tuple)):
        candidates = list(output)
    else:
        array = np.asarray(output)
        if array.ndim < 2:
            raise RuntimeError(f"Unsupported batched array shape: {array.shape}")
        candidates = [array[index] for index in range(array.shape[0])]

    if len(candidates) != expected_count:
        raise RuntimeError(
            f"OmniVoice returned {len(candidates)} audio items for a batch of {expected_count}.",
        )
    return [_normalize_waveform(candidate) for candidate in candidates]


def save_audio_results(
    *,
    waveforms: list[np.ndarray],
    samples: list[BenchmarkSample],
    mode: str,
    repetition: int,
    group_index: int,
    output_folder: Path,
) -> list[AudioResult]:
    results: list[AudioResult] = []
    for item_index, (sample, waveform) in enumerate(zip(samples, waveforms, strict=True), start=1):
        filename = (
            f"{mode}-run-{repetition:02d}-group-{group_index:02d}"
            f"-item-{item_index:02d}-{sample.voice_id}.wav"
        )
        output_path = output_folder / filename
        sf.write(output_path, waveform, SAMPLE_RATE)
        results.append(
            AudioResult(
                voice_id=sample.voice_id,
                runtime_language=sample.runtime_language,
                omnivoice_language=sample.omnivoice_language,
                samples=int(waveform.size),
                audio_seconds=round(waveform.size / SAMPLE_RATE, 4),
                output_file=str(output_path),
            ),
        )
    return results


def generate_group(*, model: Any, samples: list[BenchmarkSample]) -> list[np.ndarray]:
    if len(samples) == 1:
        sample = samples[0]
        output = model.generate(
            text=sample.text,
            language=sample.omnivoice_language,
            voice_clone_prompt=sample.voice_prompt,
            num_step=NUM_STEPS,
        )
    else:
        output = model.generate(
            text=[sample.text for sample in samples],
            language=[sample.omnivoice_language for sample in samples],
            voice_clone_prompt=[sample.voice_prompt for sample in samples],
            num_step=NUM_STEPS,
        )
    _sync_cuda()
    return normalize_batch_output(output, expected_count=len(samples))


def run_mode(
    *,
    model: Any,
    samples: list[BenchmarkSample],
    mode: str,
    batch_size: int,
    repetition: int,
    output_folder: Path,
) -> RunResult:
    reset_cuda_peak_memory()
    started = time.perf_counter()
    audio_results: list[AudioResult] = []
    try:
        for group_index, group in enumerate(chunks(samples, batch_size), start=1):
            LOGGER.info(
                "Running mode=%s repetition=%s group=%s voices=%s",
                mode,
                repetition,
                group_index,
                [sample.voice_id for sample in group],
            )
            waveforms = generate_group(model=model, samples=group)
            audio_results.extend(
                save_audio_results(
                    waveforms=waveforms,
                    samples=group,
                    mode=mode,
                    repetition=repetition,
                    group_index=group_index,
                    output_folder=output_folder,
                ),
            )

        wall_ms = (time.perf_counter() - started) * 1000
        aggregate_audio_seconds = sum(item.audio_seconds for item in audio_results)
        aggregate_rtf = (
            (wall_ms / 1000) / aggregate_audio_seconds
            if aggregate_audio_seconds > 0
            else math.inf
        )
        peak_allocated_mb, peak_reserved_mb = cuda_peak_memory()
        return RunResult(
            mode=mode,
            repetition=repetition,
            batch_size=batch_size,
            wall_ms=round(wall_ms, 2),
            aggregate_audio_seconds=round(aggregate_audio_seconds, 4),
            aggregate_rtf=round(aggregate_rtf, 4),
            average_ms_per_audio=round(wall_ms / len(audio_results), 2),
            peak_cuda_allocated_mb=peak_allocated_mb,
            peak_cuda_reserved_mb=peak_reserved_mb,
            audios=audio_results,
        )
    except Exception as exc:
        _sync_cuda()
        wall_ms = (time.perf_counter() - started) * 1000
        peak_allocated_mb, peak_reserved_mb = cuda_peak_memory()
        LOGGER.exception("Benchmark mode failed: mode=%s repetition=%s", mode, repetition)
        return RunResult(
            mode=mode,
            repetition=repetition,
            batch_size=batch_size,
            wall_ms=round(wall_ms, 2),
            aggregate_audio_seconds=0.0,
            aggregate_rtf=math.inf,
            average_ms_per_audio=0.0,
            peak_cuda_allocated_mb=peak_allocated_mb,
            peak_cuda_reserved_mb=peak_reserved_mb,
            audios=audio_results,
            error=f"{type(exc).__name__}: {exc}",
        )


def print_summary(results: list[RunResult]) -> None:
    print()
    print("=" * 100)
    print("OMNIVOICE BATCH BENCHMARK SUMMARY")
    print("=" * 100)
    print(
        f"{'Mode':<14}{'Run':>6}{'Batch':>8}{'Wall ms':>14}{'Avg/audio':>14}"
        f"{'Audio sec':>14}{'RTF':>10}{'Peak alloc':>14}{'Peak reserve':>15}"
    )
    print("-" * 100)
    for result in results:
        allocated = (
            f"{result.peak_cuda_allocated_mb:.0f} MB"
            if result.peak_cuda_allocated_mb is not None
            else "n/a"
        )
        reserved = (
            f"{result.peak_cuda_reserved_mb:.0f} MB"
            if result.peak_cuda_reserved_mb is not None
            else "n/a"
        )
        status = "FAILED" if result.error else ""
        print(
            f"{result.mode:<14}{result.repetition:>6}{result.batch_size:>8}"
            f"{result.wall_ms:>14.2f}{result.average_ms_per_audio:>14.2f}"
            f"{result.aggregate_audio_seconds:>14.3f}{result.aggregate_rtf:>10.4f}"
            f"{allocated:>14}{reserved:>15}  {status}"
        )
        if result.error:
            print(f"  Error: {result.error}")
    print("=" * 100)


def main() -> int:
    configure_logging()
    args = parse_args()
    if args.repetitions < 1:
        raise ValueError("--repetitions must be at least 1.")

    voice_ids = list(dict.fromkeys(voice.strip().lower() for voice in args.voices if voice.strip()))
    if not voice_ids:
        raise ValueError("At least one voice is required.")

    output_folder = args.output_folder.expanduser().resolve()
    output_folder.mkdir(parents=True, exist_ok=True)

    LOGGER.info(
        "Starting benchmark voices=%s repetitions=%s FlashInfer=%s CUDA_graph=%s num_steps=%s",
        voice_ids,
        args.repetitions,
        ENABLE_FLASHINFER,
        ENABLE_CUDA_GRAPH,
        NUM_STEPS,
    )

    model = get_model()
    samples = [prepare_sample(model=model, voice_id=voice_id) for voice_id in voice_ids]

    modes: list[tuple[str, int]] = []
    if not args.skip_sequential:
        modes.append(("sequential", 1))
    if not args.skip_batch_2 and len(samples) >= 2:
        modes.append(("batch-2", 2))
    if not args.skip_batch_4 and len(samples) >= 4:
        modes.append(("batch-4", 4))
    if not modes:
        raise RuntimeError("No benchmark modes remain enabled.")

    results: list[RunResult] = []
    for mode, batch_size in modes:
        for repetition in range(1, args.repetitions + 1):
            results.append(
                run_mode(
                    model=model,
                    samples=samples,
                    mode=mode,
                    batch_size=batch_size,
                    repetition=repetition,
                    output_folder=output_folder,
                ),
            )

    timestamp = time.strftime("%Y%m%d-%H%M%S")
    report_path = output_folder / f"omnivoice-benchmark-{timestamp}.json"
    report = {
        "configuration": {
            "voices": voice_ids,
            "repetitions": args.repetitions,
            "num_steps": NUM_STEPS,
            "sample_rate": SAMPLE_RATE,
            "flashinfer": ENABLE_FLASHINFER,
            "cuda_graph": ENABLE_CUDA_GRAPH,
            "torch_version": torch.__version__,
            "cuda_version": torch.version.cuda,
            "cuda_available": torch.cuda.is_available(),
            "cuda_device": torch.cuda.get_device_name(0) if torch.cuda.is_available() else None,
        },
        "results": [asdict(result) for result in results],
    }
    report_path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False),
        encoding="utf-8",
    )

    print_summary(results)
    print()
    print("JSON report:", report_path)
    print("Generated WAV files:", output_folder)
    print()
    print(
        "Listen to every WAV before accepting a faster mode. "
        "The benchmark must preserve the correct voice for every language.",
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())