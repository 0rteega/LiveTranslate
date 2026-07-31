from __future__ import annotations

import gc
import json
import time
from pathlib import Path
from typing import Any

import soundfile as sf
import torch
from omnivoice import OmniVoice


MODEL_ID = "k2-fsa/OmniVoice"
TEXT = "This is the LiveTranslate OmniVoice baseline benchmark."
NUM_STEPS = 16
SAMPLE_RATE = 24000
MEASURED_RUNS = 5


def sync_cuda() -> None:
    if torch.cuda.is_available():
        torch.cuda.synchronize()


def clear_cuda() -> None:
    gc.collect()

    if torch.cuda.is_available():
        torch.cuda.empty_cache()
        sync_cuda()


def normalize_waveform(audio: Any) -> Any:
    if audio is None:
        raise RuntimeError("OmniVoice returned no audio.")

    if isinstance(audio, (list, tuple)):
        if not audio:
            raise RuntimeError("OmniVoice returned an empty audio list.")

        return audio[0]

    return audio


def load_model() -> tuple[OmniVoice, float]:
    sync_cuda()
    started = time.perf_counter()

    model = OmniVoice.from_pretrained(
        MODEL_ID,
        device_map="cuda:0",
        dtype=torch.float16,
        load_asr=False,
    )

    sync_cuda()
    load_seconds = time.perf_counter() - started

    return model, load_seconds


def benchmark_baseline() -> dict[str, Any]:
    clear_cuda()
    torch.cuda.reset_peak_memory_stats()

    print("\nLoading mode: baseline")
    model, load_seconds = load_model()

    print("Warming up mode: baseline")

    model.generate(
        text=TEXT,
        num_step=NUM_STEPS,
    )

    sync_cuda()

    timings: list[float] = []
    durations: list[float] = []
    rtfs: list[float] = []
    last_waveform = None

    print("Benchmarking mode: baseline")

    for run_index in range(1, MEASURED_RUNS + 1):
        sync_cuda()
        started = time.perf_counter()

        audio = model.generate(
            text=TEXT,
            num_step=NUM_STEPS,
        )

        sync_cuda()
        generation_seconds = time.perf_counter() - started

        waveform = normalize_waveform(audio)
        audio_duration_seconds = len(waveform) / SAMPLE_RATE

        if audio_duration_seconds <= 0:
            raise RuntimeError(
                "OmniVoice generated an invalid zero-length waveform."
            )

        real_time_factor = generation_seconds / audio_duration_seconds

        timings.append(generation_seconds)
        durations.append(audio_duration_seconds)
        rtfs.append(real_time_factor)
        last_waveform = waveform

        print(
            f"  Run {run_index}: "
            f"{generation_seconds:.4f}s, "
            f"audio={audio_duration_seconds:.3f}s, "
            f"RTF={real_time_factor:.4f}"
        )

    if last_waveform is None:
        raise RuntimeError("No waveform was generated.")

    output_path = Path("omnivoice-baseline.wav")

    sf.write(
        output_path,
        last_waveform,
        SAMPLE_RATE,
    )

    result = {
        "mode": "baseline",
        "flashinfer": False,
        "cuda_graph": False,
        "num_step": NUM_STEPS,
        "model_load_seconds": round(load_seconds, 4),
        "runs": MEASURED_RUNS,
        "generation_seconds": {
            "minimum": round(min(timings), 4),
            "average": round(sum(timings) / len(timings), 4),
            "maximum": round(max(timings), 4),
        },
        "audio_duration_seconds": {
            "average": round(sum(durations) / len(durations), 4),
        },
        "real_time_factor": {
            "minimum": round(min(rtfs), 4),
            "average": round(sum(rtfs) / len(rtfs), 4),
            "maximum": round(max(rtfs), 4),
        },
        "peak_cuda_allocated_gb": round(
            torch.cuda.max_memory_allocated() / 1024**3,
            3,
        ),
        "peak_cuda_reserved_gb": round(
            torch.cuda.max_memory_reserved() / 1024**3,
            3,
        ),
        "output_path": str(output_path.resolve()),
    }

    del model
    clear_cuda()

    return result


def main() -> None:
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA is not available.")

    print("=" * 72)
    print("OmniVoice baseline benchmark")
    print("=" * 72)
    print("Device:", torch.cuda.get_device_name(0))
    print("Compute capability:", torch.cuda.get_device_capability(0))
    print("Torch:", torch.__version__)
    print("CUDA:", torch.version.cuda)
    print("Steps:", NUM_STEPS)
    print("Measured runs:", MEASURED_RUNS)

    result = benchmark_baseline()

    report = {
        "model": MODEL_ID,
        "text": TEXT,
        "device": torch.cuda.get_device_name(0),
        "compute_capability": torch.cuda.get_device_capability(0),
        "torch": torch.__version__,
        "cuda": torch.version.cuda,
        "results": [result],
    }

    report_path = Path("baseline-results.json")

    report_path.write_text(
        json.dumps(report, indent=2),
        encoding="utf-8",
    )

    print()
    print("=" * 72)
    print("Final results")
    print("=" * 72)
    print(json.dumps(report, indent=2))
    print(f"\nSaved audio: {result['output_path']}")
    print(f"Saved report: {report_path.resolve()}")


if __name__ == "__main__":
    main()