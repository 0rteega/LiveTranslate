from __future__ import annotations

import time
from threading import Lock
from typing import Any

from config import (
    DEVICE,
    MODEL_NAME,
    MODEL_PRECISION,
    PROVIDER_NAME,
    WORKER_COUNT,
)
from logs import logs
from metrics import record
from worker_pool import (
    TranslationWorkerPool,
    WorkerPoolResult,
)


# ---------------------------------------------------------------------------
# Worker pool lifecycle
# ---------------------------------------------------------------------------

_pool: TranslationWorkerPool | None = None
_pool_lock = Lock()


def initialize_translator() -> TranslationWorkerPool:
    """
    Initialize the MADLAD worker pool once.

    This function is safe to call multiple times. The first call loads
    and compiles the configured OpenVINO worker instances; subsequent
    calls return the existing pool.
    """

    global _pool

    if _pool is not None:
        return _pool

    with _pool_lock:
        if _pool is None:
            logs.add(
                "INFO",
                (
                    "Initializing MADLAD translation "
                    f"worker pool ({WORKER_COUNT} workers)."
                ),
                metadata={
                    "provider": PROVIDER_NAME,
                    "model": MODEL_NAME,
                    "precision": MODEL_PRECISION,
                    "device": DEVICE,
                    "workerCount": WORKER_COUNT,
                },
            )

            started_at = time.perf_counter()

            try:
                pool = TranslationWorkerPool(
                    worker_count=WORKER_COUNT,
                )

            except Exception as error:
                initialization_ms = round(
                    (
                        time.perf_counter()
                        - started_at
                    )
                    * 1000
                )

                logs.add(
                    "ERROR",
                    "Failed to initialize translation worker pool.",
                    duration_ms=initialization_ms,
                    metadata={
                        "provider": PROVIDER_NAME,
                        "model": MODEL_NAME,
                        "precision": MODEL_PRECISION,
                        "device": DEVICE,
                        "workerCount": WORKER_COUNT,
                        "errorType": type(error).__name__,
                        "error": str(error),
                    },
                )

                raise

            _pool = pool

            initialization_ms = round(
                (
                    time.perf_counter()
                    - started_at
                )
                * 1000
            )

            logs.add(
                "INFO",
                "Translation worker pool initialized.",
                duration_ms=initialization_ms,
                metadata={
                    "provider": PROVIDER_NAME,
                    "model": MODEL_NAME,
                    "precision": MODEL_PRECISION,
                    "device": DEVICE,
                    "workerCount": WORKER_COUNT,
                    "poolLoadSeconds": round(
                        pool.load_seconds,
                        4,
                    ),
                },
            )

    return _pool


def get_translator() -> TranslationWorkerPool:
    """
    Return the initialized translation worker pool.

    The pool is initialized lazily if the application startup hook has
    not initialized it yet.
    """

    return initialize_translator()


def translator_ready() -> bool:
    """
    Return whether the translation worker pool is loaded and ready.
    """

    return (
        _pool is not None
        and _pool.ready
    )


def get_translator_status() -> dict[str, Any]:
    """
    Return the current translator lifecycle status.
    """

    pool = _pool

    return {
        "ready": (
            pool is not None
            and pool.ready
        ),
        "provider": PROVIDER_NAME,
        "model": MODEL_NAME,
        "precision": MODEL_PRECISION,
        "device": DEVICE,
        "configured_workers": WORKER_COUNT,
        "loaded_workers": (
            len(pool.workers)
            if pool is not None
            else 0
        ),
        "pool_load_seconds": (
            round(
                pool.load_seconds,
                4,
            )
            if pool is not None
            else None
        ),
    }


# ---------------------------------------------------------------------------
# Request normalization
# ---------------------------------------------------------------------------

def _normalize_source_language(
    source_language: str,
) -> str:
    """
    Normalize the source-language value used for logs and metadata.

    MADLAD detects the source language from the source text, so this
    value is not passed to the model. It remains part of the API
    contract and runtime observability.
    """

    normalized = source_language.strip().lower()

    if not normalized:
        raise ValueError(
            "Source language cannot be empty."
        )

    return normalized


def _normalize_target_languages(
    target_languages: list[str],
) -> list[str]:
    """
    Normalize target-language codes while preserving request order and
    removing duplicates.
    """

    normalized_languages: list[str] = []
    seen_languages: set[str] = set()

    for language in target_languages:
        normalized = language.strip().lower()

        if not normalized:
            continue

        if normalized in seen_languages:
            continue

        normalized_languages.append(
            normalized,
        )

        seen_languages.add(
            normalized,
        )

    if not normalized_languages:
        raise ValueError(
            "At least one target language is required."
        )

    return normalized_languages


# ---------------------------------------------------------------------------
# Translation
# ---------------------------------------------------------------------------

def translate_batch(
    *,
    text: str,
    source_language: str,
    target_languages: list[str],
    session_id: str | None = None,
    session_name: str | None = None,
    run_id: str | None = None,
    chunk_sequence: int | None = None,
) -> dict[str, Any]:
    """
    Translate one source text into all requested active languages.

    Languages are dynamically assigned to the next available MADLAD
    worker. No worker owns a fixed language.

    The result includes the public translations and detailed internal
    timing information for logging, diagnostics, and pipeline
    benchmarks.
    """

    normalized_text = text.strip()

    if not normalized_text:
        raise ValueError(
            "Translation text cannot be empty."
        )

    normalized_source_language = (
        _normalize_source_language(
            source_language,
        )
    )

    normalized_target_languages = (
        _normalize_target_languages(
            target_languages,
        )
    )

    request_metadata: dict[str, Any] = {
        "provider": PROVIDER_NAME,
        "model": MODEL_NAME,
        "precision": MODEL_PRECISION,
        "device": DEVICE,
        "sourceLanguage": normalized_source_language,
        "targetLanguages": normalized_target_languages,
        "targetLanguageCount": len(
            normalized_target_languages,
        ),
        "configuredWorkers": WORKER_COUNT,
        "textCharacters": len(
            normalized_text,
        ),
    }

    if chunk_sequence is not None:
        request_metadata["chunkSequence"] = (
            chunk_sequence
        )

    logs.add(
        "INFO",
        (
            "Translation requested "
            f"({normalized_source_language} → "
            f"{', '.join(normalized_target_languages)})."
        ),
        session_id=session_id,
        session_name=session_name,
        run_id=run_id,
        metadata=request_metadata,
    )

    started_at = time.perf_counter()

    try:
        pool = get_translator()

        pool_result = pool.translate(
            text=normalized_text,
            target_languages=(
                normalized_target_languages
            ),
        )

    except Exception as error:
        processing_ms = round(
            (
                time.perf_counter()
                - started_at
            )
            * 1000
        )

        logs.add(
            "ERROR",
            "Translation failed.",
            session_id=session_id,
            session_name=session_name,
            run_id=run_id,
            duration_ms=processing_ms,
            metadata={
                **request_metadata,
                "processingMs": processing_ms,
                "errorType": type(error).__name__,
                "error": str(error),
            },
        )

        raise

    processing_ms = round(
        (
            time.perf_counter()
            - started_at
        )
        * 1000
    )

    record(
        processing_ms,
    )

    language_processing_ms = {
        language: result.processing_ms
        for language, result
        in pool_result.worker_results.items()
    }

    language_inference_ms = {
        language: result.inference_ms
        for language, result
        in pool_result.worker_results.items()
    }

    language_tokenization_ms = {
        language: result.tokenization_ms
        for language, result
        in pool_result.worker_results.items()
    }

    worker_assignments = {
        language: result.worker_id
        for language, result
        in pool_result.worker_results.items()
    }

    completion_metadata: dict[str, Any] = {
        **request_metadata,
        "processingMs": processing_ms,
        "poolProcessingMs": (
            pool_result.processing_ms
        ),
        "workersUsed": (
            pool_result.workers_used
        ),
        "workerAssignments": (
            worker_assignments
        ),
        "languageProcessingMs": (
            language_processing_ms
        ),
        "languageInferenceMs": (
            language_inference_ms
        ),
        "languageTokenizationMs": (
            language_tokenization_ms
        ),
        "translationCharacters": {
            language: len(translation)
            for language, translation
            in pool_result.translations.items()
        },
    }

    logs.add(
        "INFO",
        (
            "Translation completed "
            f"({pool_result.requested_language_count} languages)."
        ),
        session_id=session_id,
        session_name=session_name,
        run_id=run_id,
        duration_ms=processing_ms,
        metadata=completion_metadata,
    )

    return {
        "translations": (
            pool_result.translations
        ),
        "processing_ms": processing_ms,
        "provider": PROVIDER_NAME,
        "model": MODEL_NAME,
        "precision": MODEL_PRECISION,
        "device": DEVICE,
        "workers_used": (
            pool_result.workers_used
        ),
        "worker_assignments": (
            worker_assignments
        ),
        "language_processing_ms": (
            language_processing_ms
        ),
        "language_inference_ms": (
            language_inference_ms
        ),
        "language_tokenization_ms": (
            language_tokenization_ms
        ),
    }