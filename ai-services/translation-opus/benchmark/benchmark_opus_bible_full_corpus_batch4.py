from __future__ import annotations

import argparse
import csv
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

DEFAULT_MODEL_FOLDER = (
    ROOT
    / "models"
    / "opus-mt-tc-bible-big-mul-deu_eng_fra_por_spa-ov"
)

DEFAULT_CORPUS = (
    ROOT
    / "church_translation_quality_corpus_v1.json"
)

TARGET_LANGUAGE_CODES = {
    "es": "spa",
    "fr": "fra",
    "de": "deu",
    "en": "eng",
}

DEFAULT_LANGUAGES = ["es", "fr", "de", "en"]

MAX_NEW_TOKENS = 96
NUM_BEAMS = 1


def rss_mb() -> float:
    process = psutil.Process(os.getpid())
    return process.memory_info().rss / (1024 * 1024)


def load_corpus(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def load_model(
    *,
    model_folder: Path,
    device: str,
    cpu_threads: int,
) -> tuple[Any, Any, float]:
    print(f"Loading tokenizer ({MODEL_ID})...", flush=True)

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

    print(
        f"Loading one OpenVINO model on {device} "
        f"with {ov_config}...",
        flush=True,
    )

    started = time.perf_counter()

    model = OVModelForSeq2SeqLM.from_pretrained(
        model_folder,
        device=device,
        compile=True,
        ov_config=ov_config,
    )

    load_seconds = time.perf_counter() - started

    print(
        f"Model ready in {load_seconds:.3f}s",
        flush=True,
    )

    return tokenizer, model, load_seconds


def count_generated_tokens(
    generated_row: Any,
    pad_token_id: int | None,
) -> int:
    token_ids = generated_row.tolist()

    if pad_token_id is None:
        return len(token_ids)

    return sum(
        1
        for token_id in token_ids
        if token_id != pad_token_id
    )


def run_batch(
    *,
    tokenizer: Any,
    model: Any,
    text: str,
    languages: list[str],
) -> dict[str, Any]:
    prepared = [
        f">>{TARGET_LANGUAGE_CODES[language]}<< "
        f"{text.strip()}"
        for language in languages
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
        num_beams=NUM_BEAMS,
        do_sample=False,
        use_cache=True,
    )

    total_ms = (
        time.perf_counter() - started
    ) * 1000

    decoded = tokenizer.batch_decode(
        generated,
        skip_special_tokens=True,
    )

    pad_token_id = tokenizer.pad_token_id

    results: list[dict[str, Any]] = []

    for index, language in enumerate(languages):
        generated_tokens = count_generated_tokens(
            generated[index],
            pad_token_id,
        )

        results.append(
            {
                "language": language,
                "translation": decoded[index].strip(),
                "generated_tokens": generated_tokens,
            }
        )

    return {
        "total_ms": total_ms,
        "results": results,
    }


def percentile(values: list[float], p: float) -> float:
    ordered = sorted(values)

    if len(ordered) == 1:
        return ordered[0]

    position = (len(ordered) - 1) * p
    lower = int(position)
    upper = min(lower + 1, len(ordered) - 1)
    fraction = position - lower

    return (
        ordered[lower]
        + (ordered[upper] - ordered[lower]) * fraction
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Benchmark the complete LiveTranslate church corpus "
            "using one OPUS Bible OpenVINO model with a batch of "
            "ES/FR/DE/EN for every Portuguese source sentence."
        )
    )

    parser.add_argument(
        "--device",
        default="CPU",
        help="OpenVINO device, e.g. CPU or GPU.0.",
    )

    parser.add_argument(
        "--cpu-threads",
        type=int,
        default=os.cpu_count() or 1,
        help=(
            "CPU inference threads for the single model. "
            "Default: all logical CPUs."
        ),
    )

    parser.add_argument(
        "--warmup-runs",
        type=int,
        default=2,
        help=(
            "Warmup batches before the corpus benchmark. "
            "Uses the first corpus sentence."
        ),
    )

    parser.add_argument(
        "--model-folder",
        type=Path,
        default=DEFAULT_MODEL_FOLDER,
    )

    parser.add_argument(
        "--corpus",
        type=Path,
        default=DEFAULT_CORPUS,
    )

    parser.add_argument(
        "--languages",
        nargs="+",
        default=DEFAULT_LANGUAGES,
        choices=sorted(TARGET_LANGUAGE_CODES),
    )

    parser.add_argument(
        "--output-json",
        type=Path,
        default=(
            ROOT
            / "opus_bible_full_corpus_batch4_results.json"
        ),
    )

    parser.add_argument(
        "--output-csv",
        type=Path,
        default=(
            ROOT
            / "opus_bible_full_corpus_batch4_results.csv"
        ),
    )

    args = parser.parse_args()

    if not args.model_folder.exists():
        raise FileNotFoundError(
            f"OpenVINO model folder not found: "
            f"{args.model_folder}"
        )

    if not args.corpus.exists():
        raise FileNotFoundError(
            f"Corpus not found: {args.corpus}"
        )

    corpus = load_corpus(args.corpus)
    items = corpus["items"]

    if not items:
        raise ValueError("Corpus contains no items.")

    print("=" * 80)
    print("OPUS Bible full-corpus batch benchmark")
    print(f"Device: {args.device}")
    print(f"Languages: {args.languages}")
    print(f"CPU threads: {args.cpu_threads}")
    print(f"Corpus items: {len(items)}")
    print(
        f"Total translations: "
        f"{len(items) * len(args.languages)}"
    )
    print(
        f"RSS before load: {rss_mb():.1f} MB"
    )
    print("=" * 80)

    tokenizer, model, load_seconds = load_model(
        model_folder=args.model_folder,
        device=args.device,
        cpu_threads=args.cpu_threads,
    )

    rss_after_load = rss_mb()

    print(
        f"RSS after load: {rss_after_load:.1f} MB",
        flush=True,
    )

    warmup_results: list[dict[str, Any]] = []

    for index in range(args.warmup_runs):
        result = run_batch(
            tokenizer=tokenizer,
            model=model,
            text=items[0]["source"],
            languages=args.languages,
        )

        warmup_results.append(result)

        print(
            f"Warmup {index + 1}: "
            f"{result['total_ms']:.1f} ms",
            flush=True,
        )

    benchmark_started = time.perf_counter()

    batch_results: list[dict[str, Any]] = []
    csv_rows: list[dict[str, Any]] = []

    for index, item in enumerate(items, start=1):
        result = run_batch(
            tokenizer=tokenizer,
            model=model,
            text=item["source"],
            languages=args.languages,
        )

        batch_record = {
            "id": item["id"],
            "category": item["category"],
            "source": item["source"],
            "ambiguous": bool(
                item.get("ambiguous", False)
            ),
            "batch_total_ms": round(
                result["total_ms"],
                1,
            ),
            "translations": result["results"],
        }

        batch_results.append(batch_record)

        print(
            f"[{index:02d}/{len(items):02d}] "
            f"{item['id']}: "
            f"{result['total_ms']:.1f} ms",
            flush=True,
        )

        for translation in result["results"]:
            language = translation["language"]

            expected_keywords = (
                item
                .get("keywords", {})
                .get(language, [])
            )

            print(
                f"  {language.upper()}: "
                f"{translation['translation']}",
                flush=True,
            )

            csv_rows.append(
                {
                    "id": item["id"],
                    "category": item["category"],
                    "source_pt": item["source"],
                    "batch_total_ms": round(
                        result["total_ms"],
                        1,
                    ),
                    "target_language": language,
                    "translation": (
                        translation["translation"]
                    ),
                    "generated_tokens": (
                        translation["generated_tokens"]
                    ),
                    "expected_keywords": (
                        " | ".join(expected_keywords)
                    ),
                    "ambiguous": bool(
                        item.get("ambiguous", False)
                    ),
                }
            )

    benchmark_seconds = (
        time.perf_counter() - benchmark_started
    )

    batch_times = [
        item["batch_total_ms"]
        for item in batch_results
    ]

    rss_after_runs = rss_mb()

    summary = {
        "batch_count": len(batch_times),
        "translations_completed": (
            len(batch_times) * len(args.languages)
        ),
        "median_batch_ms": statistics.median(
            batch_times
        ),
        "mean_batch_ms": statistics.mean(
            batch_times
        ),
        "p90_batch_ms": percentile(
            batch_times,
            0.90,
        ),
        "p95_batch_ms": percentile(
            batch_times,
            0.95,
        ),
        "min_batch_ms": min(batch_times),
        "max_batch_ms": max(batch_times),
        "total_corpus_seconds": benchmark_seconds,
        "rss_after_load_mb": rss_after_load,
        "rss_after_runs_mb": rss_after_runs,
    }

    sorted_slowest = sorted(
        batch_results,
        key=lambda item: item["batch_total_ms"],
        reverse=True,
    )

    slowest_five = [
        {
            "id": item["id"],
            "category": item["category"],
            "batch_total_ms": item["batch_total_ms"],
            "source": item["source"],
        }
        for item in sorted_slowest[:5]
    ]

    print()
    print("=" * 80)
    print("SUMMARY")
    print(
        f"Median batch: "
        f"{summary['median_batch_ms']:.1f} ms"
    )
    print(
        f"Mean batch:   "
        f"{summary['mean_batch_ms']:.1f} ms"
    )
    print(
        f"P90 batch:    "
        f"{summary['p90_batch_ms']:.1f} ms"
    )
    print(
        f"P95 batch:    "
        f"{summary['p95_batch_ms']:.1f} ms"
    )
    print(
        f"Min batch:    "
        f"{summary['min_batch_ms']:.1f} ms"
    )
    print(
        f"Max batch:    "
        f"{summary['max_batch_ms']:.1f} ms"
    )
    print(
        f"Corpus time:  "
        f"{summary['total_corpus_seconds']:.3f} s"
    )
    print(
        f"RSS after runs: "
        f"{summary['rss_after_runs_mb']:.1f} MB"
    )

    print()
    print("Slowest 5 batches:")

    for item in slowest_five:
        print(
            f"  {item['id']}: "
            f"{item['batch_total_ms']:.1f} ms "
            f"({item['category']})"
        )

    print("=" * 80)

    output = {
        "benchmark": (
            "LiveTranslate OPUS Bible "
            "full church corpus single-model batch benchmark"
        ),
        "model": MODEL_ID,
        "device": args.device,
        "cpu_threads": args.cpu_threads,
        "languages": args.languages,
        "max_new_tokens": MAX_NEW_TOKENS,
        "num_beams": NUM_BEAMS,
        "load_seconds": round(
            load_seconds,
            3,
        ),
        "warmup_runs": warmup_results,
        "batches": batch_results,
        "summary": summary,
        "slowest_five": slowest_five,
    }

    with args.output_json.open(
        "w",
        encoding="utf-8",
    ) as handle:
        json.dump(
            output,
            handle,
            ensure_ascii=False,
            indent=2,
        )

    with args.output_csv.open(
        "w",
        encoding="utf-8-sig",
        newline="",
    ) as handle:
        fieldnames = [
            "id",
            "category",
            "source_pt",
            "batch_total_ms",
            "target_language",
            "translation",
            "generated_tokens",
            "expected_keywords",
            "ambiguous",
        ]

        writer = csv.DictWriter(
            handle,
            fieldnames=fieldnames,
        )

        writer.writeheader()
        writer.writerows(csv_rows)

    print(
        f"JSON: {args.output_json.resolve()}",
        flush=True,
    )
    print(
        f"CSV:  {args.output_csv.resolve()}",
        flush=True,
    )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())