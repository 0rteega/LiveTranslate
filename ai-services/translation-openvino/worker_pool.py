from __future__ import annotations

import time
from concurrent.futures import (
    Future,
    ThreadPoolExecutor,
    as_completed,
)
from dataclasses import dataclass
from queue import Queue
from threading import Lock

from config import WORKER_COUNT
from worker import (
    TranslationWorker,
    WorkerTranslationResult,
)


@dataclass(slots=True)
class WorkerPoolResult:
    """
    Result of translating one source text into multiple
    target languages through the dynamic worker pool.
    """

    translations: dict[str, str]

    worker_results: dict[
        str,
        WorkerTranslationResult,
    ]

    processing_ms: int

    requested_language_count: int

    workers_used: list[int]


class TranslationWorkerPool:
    """
    Dynamic pool of independently compiled MADLAD workers.

    Workers do not own specific languages. Each available worker
    takes the next pending target-language job.

    Examples:

        1 active language:
            one worker is used

        3 active languages:
            three workers execute concurrently

        6 active languages:
            three workers start immediately and take additional
            jobs as they become available
    """

    def __init__(
        self,
        worker_count: int = WORKER_COUNT,
    ) -> None:
        if worker_count < 1:
            raise ValueError(
                "worker_count must be greater than zero."
            )

        self.worker_count = worker_count

        self._workers: list[
            TranslationWorker
        ] = []

        self._available_workers: Queue[
            TranslationWorker
        ] = Queue()

        self._state_lock = Lock()

        self._ready = False

        self._load_seconds = 0.0

        self._load_workers()

    @property
    def ready(self) -> bool:
        """
        Return whether every configured worker loaded successfully.
        """

        with self._state_lock:
            return self._ready

    @property
    def load_seconds(self) -> float:
        """
        Return total elapsed time used to create the worker pool.
        """

        return self._load_seconds

    @property
    def workers(self) -> tuple[
        TranslationWorker,
        ...,
    ]:
        """
        Return an immutable view of the loaded workers.
        """

        return tuple(
            self._workers,
        )

    def _load_workers(self) -> None:
        """
        Load workers sequentially.

        Sequential loading avoids unnecessary peak CPU and memory
        pressure while OpenVINO compiles the model instances.
        """

        print(
            "[Translation Pool] Loading "
            f"{self.worker_count} workers..."
        )

        started_at = time.perf_counter()

        loaded_workers: list[
            TranslationWorker
        ] = []

        try:
            for worker_id in range(
                1,
                self.worker_count + 1,
            ):
                worker = TranslationWorker(
                    worker_id=worker_id,
                )

                loaded_workers.append(
                    worker,
                )

                self._available_workers.put(
                    worker,
                )

        except Exception:
            with self._state_lock:
                self._ready = False

            raise

        self._workers = loaded_workers

        self._load_seconds = (
            time.perf_counter()
            - started_at
        )

        with self._state_lock:
            self._ready = all(
                worker.ready
                for worker in self._workers
            )

        if not self._ready:
            raise RuntimeError(
                "One or more translation workers "
                "failed to initialize."
            )

        print(
            "[Translation Pool] Ready with "
            f"{len(self._workers)} workers in "
            f"{self._load_seconds:.3f} seconds."
        )

    @staticmethod
    def _normalize_languages(
        target_languages: list[str],
    ) -> list[str]:
        """
        Normalize target-language codes while preserving order
        and removing duplicates.
        """

        normalized_languages: list[str] = []

        seen_languages: set[str] = set()

        for language in target_languages:
            normalized_language = (
                language
                .strip()
                .lower()
            )

            if not normalized_language:
                continue

            if normalized_language in seen_languages:
                continue

            normalized_languages.append(
                normalized_language,
            )

            seen_languages.add(
                normalized_language,
            )

        if not normalized_languages:
            raise ValueError(
                "At least one target language is required."
            )

        return normalized_languages

    def _translate_job(
        self,
        *,
        text: str,
        target_language: str,
    ) -> WorkerTranslationResult:
        """
        Acquire the next available worker, execute one language
        job, and always return the worker to the pool.
        """

        worker = self._available_workers.get(
            block=True,
        )

        try:
            return worker.translate(
                text=text,
                target_language=target_language,
            )

        finally:
            self._available_workers.put(
                worker,
            )

    def translate(
        self,
        *,
        text: str,
        target_languages: list[str],
    ) -> WorkerPoolResult:
        """
        Translate one source text into all requested languages.

        The number of execution threads is dynamically limited to
        the smaller of:

        - available workers;
        - requested target languages.

        Additional language jobs remain queued until a worker
        becomes available.
        """

        if not self.ready:
            raise RuntimeError(
                "Translation worker pool is not ready."
            )

        normalized_text = text.strip()

        if not normalized_text:
            raise ValueError(
                "Translation text cannot be empty."
            )

        normalized_languages = (
            self._normalize_languages(
                target_languages,
            )
        )

        active_executor_workers = min(
            self.worker_count,
            len(normalized_languages),
        )

        started_at = time.perf_counter()

        completed_results: dict[
            str,
            WorkerTranslationResult,
        ] = {}

        futures: dict[
            Future[WorkerTranslationResult],
            str,
        ] = {}

        with ThreadPoolExecutor(
            max_workers=active_executor_workers,
            thread_name_prefix=(
                "translation-worker"
            ),
        ) as executor:
            for target_language in (
                normalized_languages
            ):
                future = executor.submit(
                    self._translate_job,
                    text=normalized_text,
                    target_language=target_language,
                )

                futures[future] = (
                    target_language
                )

            try:
                for future in as_completed(
                    futures
                ):
                    target_language = (
                        futures[future]
                    )

                    completed_results[
                        target_language
                    ] = future.result()

            except Exception:
                for pending_future in futures:
                    pending_future.cancel()

                raise

        processing_ms = round(
            (
                time.perf_counter()
                - started_at
            )
            * 1000
        )

        # Rebuild results using the request order rather than
        # completion order.
        ordered_worker_results = {
            language: completed_results[
                language
            ]
            for language in normalized_languages
        }

        translations = {
            language: result.text
            for language, result
            in ordered_worker_results.items()
        }

        workers_used = sorted(
            {
                result.worker_id
                for result
                in ordered_worker_results.values()
            }
        )

        return WorkerPoolResult(
            translations=translations,
            worker_results=(
                ordered_worker_results
            ),
            processing_ms=processing_ms,
            requested_language_count=len(
                normalized_languages,
            ),
            workers_used=workers_used,
        )