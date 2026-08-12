from __future__ import annotations

import argparse
import json
import os
import statistics
import time
from pathlib import Path
from typing import Any

import psutil
from optimum.intel.openvino import OVModelForSeq2SeqLM
from transformers import AutoTokenizer


ROOT = Path(__file__).resolve().parent

MODEL_ID = (
    "Helsinki-NLP/"
    "opus-mt-tc-bible-big-mul-deu_eng_fra_por_spa"
)

MODEL_FOLDER = (
    ROOT
    / "models"
    / "opus-mt-tc-bible-big-mul-deu_eng_fra_por_spa-ov"
)

SOURCE_TEXT = (
    "Somos salvos pela graça, mediante a fé em Jesus Cristo."
)

TARGETS = [
    ("es", "spa"),
    ("fr", "fra"),
    ("de", "deu"),
    ("en", "eng"),
]

MAX_NEW_TOKENS = 96


def rss_mb() -> float:
    return (
        psutil.Process(os.getpid()).memory_info().rss
        / (1024 * 1024)
    )


def load_or_export_model(
    *,
    device: str,
    cpu_threads: int,
) -> tuple[Any, Any, float]:
    print(f"Loading tokenizer: {MODEL_ID}", flush=True)

    tokenizer = AutoTokenizer.from_pretrained(
        MODEL_ID,
        use_fast=False,
    )

    ov_config: dict[str, str] = {
        "PERFORMANCE_HINT": "LATENCY",
        "NUM_STREAMS": "1",
    }

    if device.upper().startswith("CPU"):
        ov_config["INFERENCE_NUM_THREADS"] = str(cpu_threads)

    started = time.perf_counter()

    if MODEL_FOLDER.exists():
        print(
            f"Loading existing OpenVINO model: {MODEL_FOLDER}",
            flush=True,
        )
        model = OVModelForSeq2SeqLM.from_pretrained(
            MODEL_FOLDER,
            device=device,
            compile=True,
            ov_config=ov_config,
        )
    else:
        print(
            "No local OpenVINO export found.",
            flush=True,
        )
        print(
            f"Exporting {MODEL_ID} to OpenVINO...",
            flush=True,
        )

        model = OVModelForSeq2SeqLM.from_pretrained(
            MODEL_ID,
            export=True,
            device=device,
            compile=True,
            ov_config=ov_config,
        )

        MODEL_FOLDER.parent.mkdir(
            parents=True,
            exist_ok=True,
        )
        model.save_pretrained(MODEL_FOLDER)

        print(
            f"Saved OpenVINO model to: {MODEL_FOLDER}",
            flush=True,
        )

    load_seconds = time.perf_counter() - started

    return tokenizer, model, load_seconds


def run_batch(
    tokenizer: Any,
    model: Any,
) -> dict[str, Any]:
    prepared = [
        f">>{target_code}<< {SOURCE_TEXT}"
        for _, target_code in TARGETS
    ]

    encoded = tokenizer(
        prepared,
        return_tensors="pt",
        padding=True,
        truncation=False,
    )

    started = time.perf_counter()

    generated = model.generate(
        **encoded,
        max_new_tokens=MAX_NEW_TOKENS,
        num_beams=1,
        do_sample=False,
        use_cache=True,
    )

    total_ms = (
        time.perf_counter() - started
    ) * 1000

    translations = tokenizer.batch_decode(
        generated,
        skip_special_tokens=True,
    )

    return {
        "total_ms": total_ms,
        "translations": {
            language: text.strip()
            for (language, _), text
            in zip(TARGETS, translations)
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description=(
            "WSL vs Windows OPUS Bible batch=4 speed benchmark."
        )
    )

    parser.add_argument(
        "--device",
        default="CPU",
    )

    parser.add_argument(
        "--cpu-threads",
        type=int,
        default=os.cpu_count() or 1,
    )

    parser.add_argument(
        "--warmup-runs",
        type=int,
        default=1,
    )

    parser.add_argument(
        "--runs",
        type=int,
        default=5,
    )

    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / "opus_bible_wsl_batch4_results.json",
    )

    args = parser.parse_args()

    print("=" * 80)
    print("OPUS Bible WSL batch=4 benchmark")
    print(f"Device: {args.device}")
    print(f"CPU threads: {args.cpu_threads}")
    print("Targets: ES + FR + DE + EN")
    print(f"Source: {SOURCE_TEXT}")
    print(f"RSS before load: {rss_mb():.1f} MB")
    print("=" * 80)

    tokenizer, model, load_seconds = load_or_export_model(
        device=args.device,
        cpu_threads=args.cpu_threads,
    )

    rss_after_load = rss_mb()

    print(
        f"Model ready in {load_seconds:.3f}s",
        flush=True,
    )
    print(
        f"RSS after load: {rss_after_load:.1f} MB",
        flush=True,
    )

    warmups: list[dict[str, Any]] = []

    for i in range(args.warmup_runs):
        result = run_batch(tokenizer, model)
        warmups.append(result)

        print(
            f"\nWarmup {i + 1}: "
            f"{result['total_ms']:.1f} ms",
            flush=True,
        )

        for language, translation in result[
            "translations"
        ].items():
            print(
                f"  {language.upper()}: {translation}",
                flush=True,
            )

    measured: list[dict[str, Any]] = []

    for i in range(args.runs):
        result = run_batch(tokenizer, model)
        measured.append(result)

        print(
            f"\nRun {i + 1}: "
            f"{result['total_ms']:.1f} ms",
            flush=True,
        )

    totals = [
        result["total_ms"]
        for result in measured
    ]

    summary = {
        "median_total_ms": statistics.median(totals),
        "mean_total_ms": statistics.mean(totals),
        "min_total_ms": min(totals),
        "max_total_ms": max(totals),
        "rss_after_load_mb": rss_after_load,
        "rss_after_runs_mb": rss_mb(),
    }

    print()
    print("=" * 80)
    print("SUMMARY")
    print(
        f"Median total: {summary['median_total_ms']:.1f} ms"
    )
    print(
        f"Mean total:   {summary['mean_total_ms']:.1f} ms"
    )
    print(
        f"Min total:    {summary['min_total_ms']:.1f} ms"
    )
    print(
        f"Max total:    {summary['max_total_ms']:.1f} ms"
    )
    print(
        f"RSS after runs: "
        f"{summary['rss_after_runs_mb']:.1f} MB"
    )
    print("=" * 80)

    output = {
        "benchmark": (
            "LiveTranslate OPUS Bible "
            "WSL single-model batch=4 benchmark"
        ),
        "model": MODEL_ID,
        "device": args.device,
        "cpu_threads": args.cpu_threads,
        "source": SOURCE_TEXT,
        "languages": [
            language
            for language, _ in TARGETS
        ],
        "load_seconds": load_seconds,
        "warmup_runs": warmups,
        "measured_runs": measured,
        "summary": summary,
    }

    with args.output.open(
        "w",
        encoding="utf-8",
    ) as handle:
        json.dump(
            output,
            handle,
            ensure_ascii=False,
            indent=2,
        )

    print(
        f"Saved: {args.output.resolve()}",
        flush=True,
    )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())