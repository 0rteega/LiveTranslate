from __future__ import annotations

from time import perf_counter
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from config import (
    CPU_THREADS,
    DEVICE,
    HOST,
    MAX_NEW_TOKENS,
    MODEL_ID,
    NUM_BEAMS,
    LENGTH_PENALTY,
    NO_REPEAT_NGRAM_SIZE,
    EARLY_STOPPING,
    NUM_STREAMS,
    PERFORMANCE_HINT,
    PORT,
    SUPPORTED_SOURCE_LANGUAGES,
    SUPPORTED_TARGET_LANGUAGES,
    WARMUP_RUNS,
    WARMUP_TARGET_LANGUAGES,
    WARMUP_TEXT,
)
from logs import (
    add as add_log,
    clear as clear_logs,
    get as get_logs,
)
from metrics import (
    get as get_metrics,
    record as record_metric,
)
from worker_pool import TranslationWorkerPool


SERVICE_NAME = "LiveTranslate OPUS Translation Service"
PROVIDER_NAME = "opus"
PRECISION = "openvino"

router = APIRouter()
worker_pool = TranslationWorkerPool()


class TranslateRequest(BaseModel):
    text: str = Field(
        ...,
        min_length=1,
    )
    source_language: str = "pt"
    target_languages: list[str] = Field(
        ...,
        min_length=1,
    )
    session_id: str | None = None
    session_name: str | None = None
    run_id: str | None = None
    chunk_sequence: int | None = Field(
        default=None,
        ge=0,
    )


class TranslateResponse(BaseModel):
    translations: dict[str, str]
    processing_ms: float
    provider: str
    model: str
    precision: str
    device: str
    workers_used: list[int]
    worker_assignments: dict[str, int]
    language_processing_ms: dict[str, float]
    language_inference_ms: dict[str, float]
    language_tokenization_ms: dict[str, float]


def _normalize_optional_string(
    value: str | None,
) -> str | None:
    if value is None:
        return None

    normalized = value.strip()
    return normalized or None


def run_startup_warmup() -> None:
    if WARMUP_RUNS <= 0:
        return

    print(
        f"Running {WARMUP_RUNS} OPUS warmup batch(es)...",
        flush=True,
    )

    for index in range(WARMUP_RUNS):
        _, inference_ms = worker_pool.translate(
            text=WARMUP_TEXT,
            target_languages=WARMUP_TARGET_LANGUAGES,
        )

        print(
            f"OPUS warmup {index + 1}/{WARMUP_RUNS}: "
            f"{inference_ms:.1f} ms",
            flush=True,
        )


@router.get("/")
def root() -> dict[str, Any]:
    return {
        "service": SERVICE_NAME,
        "status": "ok",
        "provider": PROVIDER_NAME,
        "model": MODEL_ID,
        "device": DEVICE,
    }


@router.get("/health")
def health() -> dict[str, Any]:
    worker = worker_pool.worker

    ready = worker.model is not None

    return {
        "status": (
            "ok"
            if ready
            else "loading"
        ),
        "service": SERVICE_NAME,
        "ready": ready,
        "provider": PROVIDER_NAME,
        "model": MODEL_ID,
        "precision": PRECISION,
        "device": DEVICE,
        "configured_workers": 1,
        "loaded_workers": (
            1
            if ready
            else 0
        ),
        "pool_load_seconds": (
            worker.load_seconds
        ),
        "supported_source_languages": sorted(
            SUPPORTED_SOURCE_LANGUAGES
        ),
        "supported_target_languages": sorted(
            SUPPORTED_TARGET_LANGUAGES
        ),
    }


@router.get("/config")
def config() -> dict[str, Any]:
    openvino_config: dict[str, str] = {
        "PERFORMANCE_HINT": PERFORMANCE_HINT,
        "NUM_STREAMS": NUM_STREAMS,
    }

    if DEVICE.startswith("CPU"):
        openvino_config[
            "INFERENCE_NUM_THREADS"
        ] = str(CPU_THREADS)

    return {
        "service": SERVICE_NAME,
        "provider": PROVIDER_NAME,
        "model": MODEL_ID,
        "precision": PRECISION,
        "device": DEVICE,
        "host": HOST,
        "port": PORT,
        "configured_workers": 1,
        "available_cpu_threads": (
            CPU_THREADS
        ),
        "threads_per_worker": (
            CPU_THREADS
        ),
        "max_new_tokens": (
            MAX_NEW_TOKENS
        ),
        "num_beams": NUM_BEAMS,
        "length_penalty": LENGTH_PENALTY,
        "no_repeat_ngram_size": NO_REPEAT_NGRAM_SIZE,
        "early_stopping": EARLY_STOPPING,
        "openvino_config": (
            openvino_config
        ),
    }


@router.get("/metrics")
def metrics() -> dict[str, int | float | None]:
    return get_metrics()


@router.get("/logs")
def logs() -> dict[str, list[dict[str, Any]]]:
    return {
        "logs": get_logs(),
    }


@router.delete("/logs")
def delete_logs() -> dict[str, Any]:
    removed_entries = clear_logs()

    add_log(
        SERVICE_NAME,
        "INFO",
        "Log history cleared.",
        metadata={
            "removedEntries": removed_entries,
        },
    )

    return {
        "success": True,
        "removedEntries": removed_entries,
    }


@router.post(
    "/translate",
    response_model=TranslateResponse,
)
def translate(
    request: TranslateRequest,
) -> TranslateResponse:
    started_at = perf_counter()

    source_language = (
        request.source_language.strip().lower()
    )

    target_languages: list[str] = []

    for language in request.target_languages:
        normalized = language.strip().lower()

        if normalized not in target_languages:
            target_languages.append(normalized)

    session_id = _normalize_optional_string(
        request.session_id,
    )
    session_name = _normalize_optional_string(
        request.session_name,
    )
    run_id = _normalize_optional_string(
        request.run_id,
    )
    chunk_sequence = request.chunk_sequence

    request_metadata = {
        "provider": PROVIDER_NAME,
        "model": MODEL_ID,
        "precision": PRECISION,
        "device": DEVICE,
        "sourceLanguage": source_language,
        "targetLanguages": target_languages,
        "targetLanguageCount": len(
            target_languages,
        ),
        "textCharacters": len(
            request.text,
        ),
        "chunkSequence": chunk_sequence,
    }

    add_log(
        SERVICE_NAME,
        "INFO",
        (
            "Translation requested "
            f"({source_language} → "
            f"{', '.join(target_languages)})."
        ),
        session_id=session_id,
        session_name=session_name,
        run_id=run_id,
        sequence=chunk_sequence,
        metadata=request_metadata,
    )

    try:
        if (
            source_language
            not in SUPPORTED_SOURCE_LANGUAGES
        ):
            raise HTTPException(
                status_code=400,
                detail=(
                    "Unsupported source language: "
                    f"{source_language}"
                ),
            )

        validated_targets: list[str] = []

        for language in target_languages:
            if (
                language
                not in SUPPORTED_TARGET_LANGUAGES
            ):
                raise HTTPException(
                    status_code=400,
                    detail=(
                        "Unsupported target language: "
                        f"{language}"
                    ),
                )

            if language == source_language:
                continue

            validated_targets.append(
                language,
            )

        if not validated_targets:
            raise HTTPException(
                status_code=400,
                detail=(
                    "No valid target languages provided."
                ),
            )

        translations, inference_ms = (
            worker_pool.translate(
                text=request.text,
                target_languages=validated_targets,
            )
        )

        duration_ms = (
            perf_counter() - started_at
        ) * 1000

        record_metric(duration_ms)

        completion_metadata = {
            **request_metadata,
            "targetLanguages": validated_targets,
            "targetLanguageCount": len(
                validated_targets,
            ),
            "processingMs": round(
                duration_ms,
                3,
            ),
            "inferenceMs": round(
                inference_ms,
                3,
            ),
        }

        add_log(
            SERVICE_NAME,
            "INFO",
            (
                "Translation completed "
                f"({len(validated_targets)} languages)."
            ),
            session_id=session_id,
            session_name=session_name,
            run_id=run_id,
            sequence=chunk_sequence,
            duration_ms=duration_ms,
            metadata=completion_metadata,
        )

        return TranslateResponse(
            translations=translations,
            processing_ms=round(
                duration_ms,
                3,
            ),
            provider=PROVIDER_NAME,
            model=MODEL_ID,
            precision=PRECISION,
            device=DEVICE,
            workers_used=[1],
            worker_assignments={
                language: 1
                for language in validated_targets
            },
            # OPUS executes all requested targets in one
            # shared model batch. There is no truthful
            # per-language timing boundary, so these maps
            # intentionally remain empty rather than
            # inventing per-language timings.
            language_processing_ms={},
            language_inference_ms={},
            language_tokenization_ms={},
        )

    except Exception as error:
        duration_ms = (
            perf_counter() - started_at
        ) * 1000

        error_metadata = {
            **request_metadata,
            "processingMs": round(
                duration_ms,
                3,
            ),
            "errorType": type(
                error,
            ).__name__,
        }

        add_log(
            SERVICE_NAME,
            "ERROR",
            f"Translation failed: {error}",
            session_id=session_id,
            session_name=session_name,
            run_id=run_id,
            sequence=chunk_sequence,
            duration_ms=duration_ms,
            metadata=error_metadata,
        )

        raise
