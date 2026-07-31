from __future__ import annotations

import time
from typing import Any

from fastapi import APIRouter

from logs import logs
from metrics import get
from schemas import TranslateRequest
from translator import provider, translate_batch


router = APIRouter()


# --------------------------------------------------
# Helpers
# --------------------------------------------------

def _build_log_metadata(
    request: TranslateRequest,
    *,
    processing_ms: int | float | None = None,
    total_ms: int | float | None = None,
) -> dict[str, Any]:
    metadata: dict[str, Any] = {
        "provider": provider.name,
        "model": provider.model,
        "endpoint": provider.endpoint,
        "sourceLanguage": request.source_language,
        "targetLanguages": request.target_languages,
        "targetLanguageCount": len(request.target_languages),
        "textCharacters": len(request.text),
    }

    session_id = getattr(request, "session_id", None)
    session_name = getattr(request, "session_name", None)
    run_id = getattr(request, "run_id", None)
    chunk_sequence = getattr(request, "chunk_sequence", None)

    if session_id:
        metadata["sessionId"] = session_id

    if session_name:
        metadata["sessionName"] = session_name

    if run_id:
        metadata["runId"] = run_id

    if chunk_sequence is not None:
        metadata["chunkSequence"] = chunk_sequence

    if processing_ms is not None:
        metadata["processingMs"] = round(
            float(processing_ms),
            2,
        )

    if total_ms is not None:
        metadata["totalMs"] = round(
            float(total_ms),
            2,
        )

    return metadata


# --------------------------------------------------
# Health
# --------------------------------------------------

@router.get("/health")
def health():
    logs.add(
        "INFO",
        "Health check requested.",
    )

    return {
        "success": True,
        "data": {
            "status": "healthy",
            "service": "translation",
        },
    }


# --------------------------------------------------
# Configuration
# --------------------------------------------------

@router.get("/config")
def config():
    logs.add(
        "INFO",
        "Configuration requested.",
        metadata={
            "provider": provider.name,
            "model": provider.model,
            "endpoint": provider.endpoint,
        },
    )

    return {
        "success": True,
        "data": {
            "provider": provider.name,
            "model": provider.model,
            "endpoint": provider.endpoint,
        },
    }


# --------------------------------------------------
# Metrics
# --------------------------------------------------

@router.get("/metrics")
def metrics():
    logs.add(
        "INFO",
        "Metrics requested.",
    )

    return {
        "success": True,
        "data": get(),
    }


# --------------------------------------------------
# Translation
# --------------------------------------------------

@router.post("/translate")
def translate(request: TranslateRequest):
    request_started_at = time.perf_counter()

    session_id = getattr(request, "session_id", None)
    session_name = getattr(request, "session_name", None)
    run_id = getattr(request, "run_id", None)
    chunk_sequence = getattr(request, "chunk_sequence", None)

    languages = ", ".join(
        request.target_languages
    )

    logs.add(
        "INFO",
        (
            "Translation requested "
            f"({request.source_language} → {languages})."
        ),
        session_id=session_id,
        session_name=session_name,
        run_id=run_id,
        metadata=_build_log_metadata(request),
    )

    try:
        translation_started_at = time.perf_counter()

        result = translate_batch(
            text=request.text,
            source_language=request.source_language,
            target_languages=request.target_languages,
        )

        measured_processing_ms = round(
            (
                time.perf_counter()
                - translation_started_at
            )
            * 1000,
            2,
        )

        processing_ms = result.get(
            "processing_ms",
            measured_processing_ms,
        )

        total_ms = round(
            (
                time.perf_counter()
                - request_started_at
            )
            * 1000,
            2,
        )

        translations = result["translations"]

        logs.add(
            "INFO",
            (
                "Translation completed "
                f"({len(request.target_languages)} languages)."
            ),
            session_id=session_id,
            session_name=session_name,
            run_id=run_id,
            duration_ms=processing_ms,
            metadata={
                **_build_log_metadata(
                    request,
                    processing_ms=processing_ms,
                    total_ms=total_ms,
                ),
                "measuredProcessingMs": measured_processing_ms,
                "translationsReturned": len(translations),
            },
        )

        return {
            "success": True,
            "data": {
                "translations": translations,
                "processing_ms": processing_ms,
                "total_ms": total_ms,
                "session_id": session_id,
                "session_name": session_name,
                "run_id": run_id,
                "chunk_sequence": chunk_sequence,
                "timings": {
                    "processing_ms": processing_ms,
                    "measured_processing_ms": (
                        measured_processing_ms
                    ),
                    "total_ms": total_ms,
                },
            },
        }

    except Exception as ex:
        total_ms = round(
            (
                time.perf_counter()
                - request_started_at
            )
            * 1000,
            2,
        )

        logs.add(
            "ERROR",
            f"Translation failed: {str(ex)}",
            session_id=session_id,
            session_name=session_name,
            run_id=run_id,
            duration_ms=total_ms,
            metadata={
                **_build_log_metadata(
                    request,
                    total_ms=total_ms,
                ),
                "errorType": type(ex).__name__,
            },
        )

        raise


# --------------------------------------------------
# Logs
# --------------------------------------------------

@router.get("/logs")
def translation_logs(
    session_id: str | None = None,
    run_id: str | None = None,
    level: str | None = None,
):
    return {
        "success": True,
        "data": logs.get(
            session_id=session_id,
            run_id=run_id,
            level=level,
        ),
    }


# --------------------------------------------------
# Clear Logs
# --------------------------------------------------

@router.delete("/logs")
def clear_logs(
    session_id: str | None = None,
    run_id: str | None = None,
):
    removed_entries = logs.clear(
        session_id=session_id,
        run_id=run_id,
    )

    logs.add(
        "INFO",
        "Log history cleared.",
        session_id=session_id,
        run_id=run_id,
        metadata={
            "removedEntries": removed_entries,
        },
    )

    return {
        "success": True,
        "message": "Logs cleared successfully.",
        "data": {
            "removed_entries": removed_entries,
        },
    }