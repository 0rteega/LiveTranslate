from __future__ import annotations

import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from optimum.intel.openvino import OVModelForSeq2SeqLM
from transformers import AutoTokenizer


# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------

PROJECT_ROOT = Path(__file__).resolve().parent.parent

if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(
        0,
        str(PROJECT_ROOT),
    )


# ---------------------------------------------------------------------------
# Model configuration
# ---------------------------------------------------------------------------

MODEL_NAME = "google/madlad400-3b-mt"

MODEL_FOLDER = (
    PROJECT_ROOT
    / "models"
    / "madlad400-3b-mt-int8-ov"
)

DEVICE = "CPU"

SOURCE_LANGUAGE = "pt"

MAX_NEW_TOKENS = 96
NUM_BEAMS = 1
WARM_RUNS = 3


# ---------------------------------------------------------------------------
# CPU configuration
# ---------------------------------------------------------------------------

AVAILABLE_CPU_THREADS = (
    os.cpu_count()
    or 1
)

WORKER_COUNT = 3

THREADS_PER_MODEL = max(
    1,
    AVAILABLE_CPU_THREADS
    // WORKER_COUNT,
)

OV_CONFIG = {
    "PERFORMANCE_HINT": "LATENCY",
    "NUM_STREAMS": "1",
    "INFERENCE_NUM_THREADS": str(
        THREADS_PER_MODEL,
    ),
}


# ---------------------------------------------------------------------------
# Benchmark data
# ---------------------------------------------------------------------------

TEXTS = [
    (
        "Guiados pelo Espírito Santo, demonstrando misericórdia, "
        "humildade e amor uns pelos outros."
    ),
    "Santo é o seu nome.",
]

LANGUAGE_NAMES = {
    "es": "Spanish",
    "fr": "French",
    "de": "German",
    "it": "Italian",
    "nl": "Dutch",
    "en": "English",
}

# Each model instance processes three languages sequentially.
# Both groups run concurrently.
LANGUAGE_GROUPS = [
    [
        "fr",
        "en",
    ],
    [
        "it",
        "nl",
    ],
    [
        "de",
        "es",
    ],
]

TARGET_LANGUAGES = [
    language
    for group in LANGUAGE_GROUPS
    for language in group
]


# ---------------------------------------------------------------------------
# Results
# ---------------------------------------------------------------------------

RESULTS_FOLDER = (
    PROJECT_ROOT
    / "benchmarks"
    / "results"
)

RESULTS_FOLDER.mkdir(
    parents=True,
    exist_ok=True,
)


# ---------------------------------------------------------------------------
# Model loading
# ---------------------------------------------------------------------------

def load_tokenizer() -> Any:
    """
    Load the original MADLAD SentencePiece tokenizer.

    The exported OpenVINO folder does not contain a
    usable tokenizer model for the pinned Transformers
    version, so the tokenizer is loaded from the original
    Hugging Face model.
    """

    print(
        "[Benchmark] Loading MADLAD tokenizer..."
    )

    return AutoTokenizer.from_pretrained(
        MODEL_NAME,
        use_fast=False,
    )


def load_model(
    model_index: int,
) -> tuple[
    OVModelForSeq2SeqLM,
    float,
]:
    """
    Load and compile one independent OpenVINO model.
    """

    if not MODEL_FOLDER.exists():
        raise FileNotFoundError(
            "Model folder does not exist: "
            f"{MODEL_FOLDER}"
        )

    print(
        f"[Benchmark] Loading model instance "
        f"{model_index}..."
    )

    started_at = time.perf_counter()

    model = OVModelForSeq2SeqLM.from_pretrained(
        MODEL_FOLDER,
        device=DEVICE,
        compile=True,
        ov_config=OV_CONFIG,
    )

    load_seconds = (
        time.perf_counter()
        - started_at
    )

    print(
        f"[Benchmark] Model instance "
        f"{model_index} ready in "
        f"{load_seconds:.3f} seconds."
    )

    return (
        model,
        load_seconds,
    )


# ---------------------------------------------------------------------------
# Translation
# ---------------------------------------------------------------------------

def build_source_text(
    *,
    text: str,
    target_language: str,
) -> str:
    """
    MADLAD selects the target language using a prefix
    such as <2en>, <2de>, or <2fr>.
    """

    return (
        f"<2{target_language}> "
        f"{text}"
    )


def translate_language(
    *,
    model: OVModelForSeq2SeqLM,
    tokenizer: Any,
    text: str,
    target_language: str,
) -> dict[str, Any]:
    """
    Translate one source sentence into one language.
    """

    prepared_text = build_source_text(
        text=text,
        target_language=target_language,
    )

    encoded = tokenizer(
        prepared_text,
        return_tensors="pt",
    )

    started_at = time.perf_counter()

    generated_tokens = model.generate(
        **encoded,
        max_new_tokens=MAX_NEW_TOKENS,
        num_beams=NUM_BEAMS,
        do_sample=False,
        use_cache=True,
    )

    processing_seconds = (
        time.perf_counter()
        - started_at
    )

    translation = tokenizer.batch_decode(
        generated_tokens,
        skip_special_tokens=True,
    )[0].strip()

    return {
        "language": target_language,
        "language_name": (
            LANGUAGE_NAMES[target_language]
        ),
        "translation": translation,
        "processing_ms": round(
            processing_seconds
            * 1000,
        ),
    }


def translate_group(
    *,
    model_index: int,
    model: OVModelForSeq2SeqLM,
    tokenizer: Any,
    text: str,
    target_languages: list[str],
) -> dict[str, Any]:
    """
    Translate one assigned group sequentially through
    one dedicated model instance.
    """

    started_at = time.perf_counter()

    translations: list[
        dict[str, Any]
    ] = []

    for target_language in target_languages:
        translations.append(
            translate_language(
                model=model,
                tokenizer=tokenizer,
                text=text,
                target_language=target_language,
            )
        )

    elapsed_seconds = (
        time.perf_counter()
        - started_at
    )

    return {
        "model_index": model_index,
        "target_languages": target_languages,
        "processing_seconds": round(
            elapsed_seconds,
            4,
        ),
        "processing_ms": round(
            elapsed_seconds
            * 1000,
        ),
        "translations": translations,
    }


# ---------------------------------------------------------------------------
# One parallel benchmark run
# ---------------------------------------------------------------------------

def run_parallel_batch(
    *,
    models: list[OVModelForSeq2SeqLM],
    tokenizer: Any,
    text: str,
    text_index: int,
    run_name: str,
) -> dict[str, Any]:
    """
    Execute both language groups concurrently.
    """

    started_at = time.perf_counter()

    with ThreadPoolExecutor(
        max_workers=WORKER_COUNT,
        thread_name_prefix="madlad-worker",
    ) as executor:
        futures = [
            executor.submit(
                translate_group,
                model_index=model_index,
                model=model,
                tokenizer=tokenizer,
                text=text,
                target_languages=language_group,
            )
            for (
                model_index,
                model,
                language_group,
            ) in zip(
                range(
                    1,
                    WORKER_COUNT + 1,
                ),
                models,
                LANGUAGE_GROUPS,
                strict=True,
            )
        ]

        group_results = [
            future.result()
            for future in futures
        ]

    elapsed_seconds = (
        time.perf_counter()
        - started_at
    )

    translations_by_language: dict[
        str,
        dict[str, Any],
    ] = {}

    for group_result in group_results:
        for translation_result in (
            group_result["translations"]
        ):
            language = (
                translation_result["language"]
            )

            translations_by_language[
                language
            ] = translation_result

    print()
    print("=" * 72)
    print(
        f"Text {text_index} — {run_name}: "
        f"{elapsed_seconds:.3f} seconds"
    )
    print("=" * 72)

    print()
    print("Source:")
    print(text)

    print()
    print("Worker timings:")

    for group_result in group_results:
        print(
            f"  Model {group_result['model_index']}: "
            f"{group_result['processing_seconds']:.3f}s "
            f"({', '.join(group_result['target_languages'])})"
        )

    for language in TARGET_LANGUAGES:
        result = translations_by_language[
            language
        ]

        print()
        print(
            f"{result['language_name']}:"
        )
        print(
            result["translation"]
        )
        print(
            "Latency:",
            f"{result['processing_ms']} ms",
        )

    return {
        "text_index": text_index,
        "source_text": text,
        "run": run_name,
        "processing_seconds": round(
            elapsed_seconds,
            4,
        ),
        "processing_ms": round(
            elapsed_seconds
            * 1000,
        ),
        "group_results": group_results,
        "translations": {
            LANGUAGE_NAMES[language]: (
                translations_by_language[
                    language
                ]["translation"]
            )
            for language in TARGET_LANGUAGES
        },
        "language_processing_ms": {
            LANGUAGE_NAMES[language]: (
                translations_by_language[
                    language
                ]["processing_ms"]
            )
            for language in TARGET_LANGUAGES
        },
    }


# ---------------------------------------------------------------------------
# Benchmark one source text
# ---------------------------------------------------------------------------

def benchmark_text(
    *,
    models: list[OVModelForSeq2SeqLM],
    tokenizer: Any,
    text: str,
    text_index: int,
) -> dict[str, Any]:
    runs: list[dict[str, Any]] = []

    runs.append(
        run_parallel_batch(
            models=models,
            tokenizer=tokenizer,
            text=text,
            text_index=text_index,
            run_name="cold",
        )
    )

    for run_index in range(
        1,
        WARM_RUNS + 1,
    ):
        runs.append(
            run_parallel_batch(
                models=models,
                tokenizer=tokenizer,
                text=text,
                text_index=text_index,
                run_name=f"warm-{run_index}",
            )
        )

    warm_times = [
        run["processing_seconds"]
        for run in runs[1:]
    ]

    return {
        "text_index": text_index,
        "source_text": text,
        "runs": runs,
        "warm_summary": {
            "runs": len(
                warm_times,
            ),
            "minimum_seconds": round(
                min(warm_times),
                4,
            ),
            "average_seconds": round(
                sum(warm_times)
                / len(warm_times),
                4,
            ),
            "maximum_seconds": round(
                max(warm_times),
                4,
            ),
        },
    }


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> None:
    print("=" * 72)
    print(
        "LiveTranslate MADLAD-400 3B "
        "Three-Worker OpenVINO Benchmark"
    )
    print("=" * 72)

    print("Model:", MODEL_NAME)
    print("Model folder:", MODEL_FOLDER)
    print("Device:", DEVICE)
    print("Precision:", "int8")
    print("Source language:", SOURCE_LANGUAGE)
    print(
        "Target languages:",
        ", ".join(
            TARGET_LANGUAGES,
        ),
    )
    print("Worker count:", WORKER_COUNT)
    print(
        "Available CPU threads:",
        AVAILABLE_CPU_THREADS,
    )
    print(
        "Threads per model:",
        THREADS_PER_MODEL,
    )
    print(
        "Language groups:",
        LANGUAGE_GROUPS,
    )
    print("Beam size:", NUM_BEAMS)
    print(
        "Maximum new tokens:",
        MAX_NEW_TOKENS,
    )

    tokenizer = load_tokenizer()

    models: list[
        OVModelForSeq2SeqLM
    ] = []

    model_load_times: list[
        float
    ] = []

    # Load sequentially to avoid peak compilation pressure.
    for model_index in range(
        1,
        WORKER_COUNT + 1,
    ):
        model, load_seconds = load_model(
            model_index,
        )

        models.append(
            model,
        )

        model_load_times.append(
            load_seconds,
        )

    text_results: list[
        dict[str, Any]
    ] = []

    for text_index, text in enumerate(
        TEXTS,
        start=1,
    ):
        text_results.append(
            benchmark_text(
                models=models,
                tokenizer=tokenizer,
                text=text,
                text_index=text_index,
            )
        )

    all_warm_times = [
        run["processing_seconds"]
        for text_result in text_results
        for run in text_result["runs"][1:]
    ]

    report = {
        "model": MODEL_NAME,
        "model_folder": str(
            MODEL_FOLDER,
        ),
        "device": DEVICE,
        "precision": "int8",
        "mode": "two_model_instances",
        "worker_count": WORKER_COUNT,
        "available_cpu_threads": (
            AVAILABLE_CPU_THREADS
        ),
        "threads_per_model": (
            THREADS_PER_MODEL
        ),
        "ov_config": OV_CONFIG,
        "language_groups": (
            LANGUAGE_GROUPS
        ),
        "source_language": (
            SOURCE_LANGUAGE
        ),
        "target_languages": (
            TARGET_LANGUAGES
        ),
        "texts": TEXTS,
        "num_beams": NUM_BEAMS,
        "max_new_tokens": (
            MAX_NEW_TOKENS
        ),
        "model_load_seconds": [
            round(
                load_time,
                4,
            )
            for load_time in model_load_times
        ],
        "total_model_load_seconds": round(
            sum(
                model_load_times,
            ),
            4,
        ),
        "text_results": text_results,
        "overall_warm_summary": {
            "runs": len(
                all_warm_times,
            ),
            "minimum_seconds": round(
                min(
                    all_warm_times
                ),
                4,
            ),
            "average_seconds": round(
                sum(
                    all_warm_times
                )
                / len(
                    all_warm_times
                ),
                4,
            ),
            "maximum_seconds": round(
                max(
                    all_warm_times
                ),
                4,
            ),
        },
    }

    output_path = (
        RESULTS_FOLDER
        / "madlad400-3b-int8-three-worker-benchmark.json"
    )

    output_path.write_text(
        json.dumps(
            report,
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    print()
    print("=" * 72)
    print("Final summary")
    print("=" * 72)

    print(
        "Model load times:",
        ", ".join(
            f"{value:.3f}s"
            for value in model_load_times
        ),
    )

    for text_result in text_results:
        summary = (
            text_result["warm_summary"]
        )

        print()
        print(
            f"Text {text_result['text_index']}:"
        )
        print(
            "Warm minimum:",
            f"{summary['minimum_seconds']:.3f}s",
        )
        print(
            "Warm average:",
            f"{summary['average_seconds']:.3f}s",
        )
        print(
            "Warm maximum:",
            f"{summary['maximum_seconds']:.3f}s",
        )

    print()
    print(
        "Overall warm average:",
        (
            f"{report['overall_warm_summary']['average_seconds']:.3f}s"
        ),
    )

    print(
        "Saved report:",
        output_path.resolve(),
    )


if __name__ == "__main__":
    main()