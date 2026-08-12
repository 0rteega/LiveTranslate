from __future__ import annotations

import threading

from worker import TranslationWorker


class TranslationWorkerPool:
    """
    OPUS uses one shared model instance.

    Unlike the MADLAD service, this provider does not create
    multiple model workers for simultaneous target languages.
    One request batches all requested targets into a single
    generate() call.
    """

    def __init__(self) -> None:
        self._worker = TranslationWorker()
        self._lock = threading.Lock()

    @property
    def worker(self) -> TranslationWorker:
        return self._worker

    def load(self) -> None:
        self._worker.load()

    def translate(
        self,
        *,
        text: str,
        target_languages: list[str],
    ) -> tuple[dict[str, str], float]:
        with self._lock:
            return self._worker.translate_batch(
                text=text,
                target_languages=target_languages,
            )
