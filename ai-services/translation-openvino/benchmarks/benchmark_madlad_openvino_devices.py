from __future__ import annotations

import argparse
import os
import statistics
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from pathlib import Path
from queue import Queue
from typing import Any

import psutil
from optimum.intel.openvino import OVModelForSeq2SeqLM
from transformers import AutoTokenizer


SERVICE_ROOT = Path(__file__).resolve().parent
MODEL_FOLDER = SERVICE_ROOT / "models" / "madlad400-3b-mt-int8-ov"
MODEL_NAME = "google/madlad400-3b-mt"

DEFAULT_TEXT = (
    "Esta é uma mensagem de teste para medir a latência de tradução "
    "em quatro idiomas durante uma conferência ao vivo."
)

DEFAULT_LANGUAGES = ["es", "en", "de", "fr"]

MAX_NEW_TOKENS = 96
NUM_BEAMS = 1


@dataclass(slots=True)
class TranslationResult:
    language: str
    text: str
    worker_id: int
    processing_ms: float
    tokenization_ms: float
    inference_ms: float


class BenchmarkWorker:
    def __init__(
        self,
        *,
        worker_id: int,
        device: str,
        cpu_threads: int,
    ) -> None:
        self.worker_id = worker_id
        self.device = device.upper()
        self.cpu_threads = cpu_threads

        self.tokenizer: Any | None = None
        self.model: OVModelForSeq2SeqLM | None = None
        self.load_seconds = 0.0

        self._load()

    def _build_ov_config(self) -> dict[str, str]:
        config: dict[str, str] = {
            "PERFORMANCE_HINT": "LATENCY",
            "NUM_STREAMS": "1",
        }

        if self.device.startswith("CPU"):
            config["INFERENCE_NUM_THREADS"] = str(self.cpu_threads)

        return config

    def _load(self) -> None:
        if not MODEL_FOLDER.exists():
            raise FileNotFoundError(
                f"MADLAD OpenVINO model folder does not exist: {MODEL_FOLDER}"
            )

        print(
            f"[Worker {self.worker_id}] Loading tokenizer..."
        )

        tokenizer = AutoTokenizer.from_pretrained(
            MODEL_NAME,
            use_fast=False,
        )

        ov_config = self._build_ov_config()

        print(
            f"[Worker {self.worker_id}] Loading MADLAD on {self.device} "
            f"with config={ov_config}..."
        )

        started_at = time.perf_counter()

        model = OVModelForSeq2SeqLM.from_pretrained(
            MODEL_FOLDER,
            device=self.device,
            compile=True,
            ov_config=ov_config,
        )

        self.load_seconds = time.perf_counter() - started_at
        self.tokenizer = tokenizer
        self.model = model

        print(
            f"[Worker {self.worker_id}] Ready in "
            f"{self.load_seconds:.3f} s."
        )

    @staticmethod
    def _prepare_text(
        *,
        text: str,
        target_language: str,
    ) -> str:
        return f"<2{target_language.strip().lower()}> {text.strip()}"

    def translate(
        self,
        *,
        text: str,
        target_language: str,
    ) -> TranslationResult:
        if self.tokenizer is None or self.model is None:
            raise RuntimeError(
                f"Worker {self.worker_id} is not initialized."
            )

        prepared = self._prepare_text(
            text=text,
            target_language=target_language,
        )

        total_started_at = time.perf_counter()

        tokenization_started_at = time.perf_counter()

        encoded = self.tokenizer(
            prepared,
            return_tensors="pt",
            truncation=False,
        )

        tokenization_ms = (
            time.perf_counter() - tokenization_started_at
        ) * 1000

        inference_started_at = time.perf_counter()

        generated = self.model.generate(
            **encoded,
            max_new_tokens=MAX_NEW_TOKENS,
            num_beams=NUM_BEAMS,
            do_sample=False,
            use_cache=True,
        )

        inference_ms = (
            time.perf_counter() - inference_started_at
        ) * 1000

        translated = self.tokenizer.decode(
            generated[0],
            skip_special_tokens=True,
        ).strip()

        processing_ms = (
            time.perf_counter() - total_started_at
        ) * 1000

        return TranslationResult(
            language=target_language,
            text=translated,
            worker_id=self.worker_id,
            processing_ms=processing_ms,
            tokenization_ms=tokenization_ms,
            inference_ms=inference_ms,
        )


def process_rss_mb() -> float:
    process = psutil.Process(os.getpid())
    return process.memory_info().rss / (1024 * 1024)


def run_four_language_case(
    *,
    device: str,
    worker_count: int,
    text: str,
    languages: list[str],
    warmup_runs: int,
    measured_runs: int,
) -> dict[str, Any]:
    available_cpus = os.cpu_count() or 1
    cpu_threads_per_worker = max(
        1,
        available_cpus // max(1, worker_count),
    )

    print()
    print("=" * 90)
    print(
        f"CASE: device={device.upper()} "
        f"workers={worker_count} "
        f"languages={len(languages)}"
    )
    print("=" * 90)

    rss_before_mb = process_rss_mb()

    load_started = time.perf_counter()

    workers = [
        BenchmarkWorker(
            worker_id=index + 1,
            device=device,
            cpu_threads=cpu_threads_per_worker,
        )
        for index in range(worker_count)
    ]

    pool_load_seconds = time.perf_counter() - load_started
    rss_after_load_mb = process_rss_mb()

    print(
        f"[Case] Worker pool loaded in {pool_load_seconds:.3f} s. "
        f"RSS delta: {rss_after_load_mb - rss_before_mb:.1f} MB"
    )

    available_workers: Queue[BenchmarkWorker] = Queue()

    for worker in workers:
        available_workers.put(worker)

    def translate_job(
        *,
        target_language: str,
    ) -> TranslationResult:
        worker = available_workers.get(block=True)

        try:
            return worker.translate(
                text=text,
                target_language=target_language,
            )
        finally:
            available_workers.put(worker)

    def execute_once() -> tuple[float, list[TranslationResult]]:
        started_at = time.perf_counter()

        results: list[TranslationResult] = []

        # Mirror the production TranslationWorkerPool:
        # each model instance handles only one generate() call at a time,
        # while extra language jobs wait for an available worker.
        with ThreadPoolExecutor(
            max_workers=min(worker_count, len(languages)),
            thread_name_prefix="benchmark-translation",
        ) as executor:
            futures = {
                executor.submit(
                    translate_job,
                    target_language=language,
                ): language
                for language in languages
            }

            for future in as_completed(futures):
                results.append(future.result())

        elapsed_ms = (
            time.perf_counter() - started_at
        ) * 1000

        results.sort(
            key=lambda item: languages.index(item.language)
        )

        return elapsed_ms, results

    for warmup_index in range(warmup_runs):
        print(
            f"[Warmup {warmup_index + 1}/{warmup_runs}]"
        )

        elapsed_ms, results = execute_once()

        print(
            f"  total={elapsed_ms:.1f} ms | "
            + ", ".join(
                f"{result.language}={result.processing_ms:.1f} ms"
                for result in results
            )
        )

    measured_totals: list[float] = []
    per_language_inference: dict[str, list[float]] = {
        language: []
        for language in languages
    }

    for run_index in range(measured_runs):
        print(
            f"[Run {run_index + 1}/{measured_runs}]"
        )

        elapsed_ms, results = execute_once()

        measured_totals.append(elapsed_ms)

        for result in results:
            per_language_inference[result.language].append(
                result.inference_ms
            )

        print(
            f"  total={elapsed_ms:.1f} ms"
        )

        for result in results:
            print(
                f"    {result.language}: "
                f"worker={result.worker_id}, "
                f"processing={result.processing_ms:.1f} ms, "
                f"tokenization={result.tokenization_ms:.1f} ms, "
                f"inference={result.inference_ms:.1f} ms"
            )

    rss_after_runs_mb = process_rss_mb()

    summary = {
        "device": device.upper(),
        "workers": worker_count,
        "languages": list(languages),
        "pool_load_seconds": round(pool_load_seconds, 3),
        "rss_before_mb": round(rss_before_mb, 1),
        "rss_after_load_mb": round(rss_after_load_mb, 1),
        "rss_after_runs_mb": round(rss_after_runs_mb, 1),
        "rss_load_delta_mb": round(
            rss_after_load_mb - rss_before_mb,
            1,
        ),
        "total_ms_min": round(min(measured_totals), 1),
        "total_ms_median": round(
            statistics.median(measured_totals),
            1,
        ),
        "total_ms_mean": round(
            statistics.mean(measured_totals),
            1,
        ),
        "total_ms_max": round(max(measured_totals), 1),
        "per_language_inference_median_ms": {
            language: round(
                statistics.median(values),
                1,
            )
            for language, values
            in per_language_inference.items()
        },
    }

    print()
    print("[Summary]")
    for key, value in summary.items():
        print(f"  {key}: {value}")

    return summary


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Benchmark MADLAD OpenVINO CPU vs Intel iGPU "
            "for four-language conference translation."
        ),
    )

    parser.add_argument(
        "--device",
        choices=["CPU", "GPU"],
        required=True,
        help="OpenVINO target device.",
    )

    parser.add_argument(
        "--workers",
        type=int,
        required=True,
        help="Number of independently compiled MADLAD workers.",
    )

    parser.add_argument(
        "--warmup-runs",
        type=int,
        default=1,
        help="Number of warmup four-language runs.",
    )

    parser.add_argument(
        "--runs",
        type=int,
        default=3,
        help="Number of measured four-language runs.",
    )

    parser.add_argument(
        "--text",
        default=DEFAULT_TEXT,
        help="Portuguese source text used for every run.",
    )

    return parser.parse_args()


def main() -> int:
    args = parse_args()

    if args.workers < 1:
        print("--workers must be at least 1.", file=sys.stderr)
        return 2

    run_four_language_case(
        device=args.device,
        worker_count=args.workers,
        text=args.text,
        languages=DEFAULT_LANGUAGES,
        warmup_runs=max(0, args.warmup_runs),
        measured_runs=max(1, args.runs),
    )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())