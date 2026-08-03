from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query

from logs import logs
from metrics import get as get_metrics
from schemas import (
    ClearLogsResponse,
    HealthResponse,
    LogsResponse,
    MetricsResponse,
    TranslationRequest,
    TranslationResponse,
)
from translator import (
    get_translator_status,
    translate_batch,
)
from config import (
    DEVICE,
    MODEL_NAME,
    MODEL_PRECISION,
    PROVIDER_NAME,
    SERVICE_NAME,
    WORKER_COUNT,
)

router = APIRouter()


@router.get(
    "/health",
    response_model=HealthResponse,
)
async def health() -> HealthResponse:
    translator_status = get_translator_status()

    ready = bool(
        translator_status["ready"]
    )

    return HealthResponse(
        status=(
            "healthy"
            if ready
            else "starting"
        ),
        service=SERVICE_NAME,
        ready=ready,
        provider=PROVIDER_NAME,
        model=MODEL_NAME,
        precision=MODEL_PRECISION,
        device=DEVICE,
        configured_workers=WORKER_COUNT,
        loaded_workers=int(
            translator_status[
                "loaded_workers"
            ]
        ),
        pool_load_seconds=(
            translator_status[
                "pool_load_seconds"
            ]
        ),
    )


@router.get(
    "/metrics",
    response_model=MetricsResponse,
)
async def metrics() -> MetricsResponse:
    metric_values = get_metrics()

    return MetricsResponse(
        **metric_values,
    )
@router.get(
    "/logs",
    response_model=LogsResponse,
)
async def get_logs(
    session_id: Annotated[
        str | None,
        Query(
            description="Filter logs by session ID.",
        ),
    ] = None,
    run_id: Annotated[
        str | None,
        Query(
            description="Filter logs by run ID.",
        ),
    ] = None,
    level: Annotated[
        str | None,
        Query(
            description="Filter logs by level.",
        ),
    ] = None,
) -> LogsResponse:
    entries = logs.get(
        session_id=(
            session_id.strip()
            if session_id
            else None
        ),
        run_id=(
            run_id.strip()
            if run_id
            else None
        ),
        level=(
            level.strip()
            if level
            else None
        ),
    )

    return LogsResponse(
        logs=entries,
        count=len(entries),
    )


@router.delete(
    "/logs",
    response_model=ClearLogsResponse,
)
async def clear_logs(
    session_id: Annotated[
        str | None,
        Query(
            description="Clear logs for this session ID.",
        ),
    ] = None,
    run_id: Annotated[
        str | None,
        Query(
            description="Clear logs for this run ID.",
        ),
    ] = None,
) -> ClearLogsResponse:
    removed = logs.clear(
        session_id=(
            session_id.strip()
            if session_id
            else None
        ),
        run_id=(
            run_id.strip()
            if run_id
            else None
        ),
    )

    remaining = len(
        logs.get()
    )

    return ClearLogsResponse(
        removed=removed,
        remaining=remaining,
    )   

@router.post(
    "/translate",
    response_model=TranslationResponse,
)
def translate(
    request: TranslationRequest,
) -> TranslationResponse:
    """
    Translate one source text into one or more target languages.
    """

    try:
        result = translate_batch(
            text=request.text,
            source_language=request.source_language,
            target_languages=request.target_languages,
            session_id=request.session_id,
            session_name=request.session_name,
            run_id=request.run_id,
            chunk_sequence=request.chunk_sequence,
        )


        logs.add(
            level="INFO",
            message="Translation completed.",
            metadata={
                "sessionId": request.session_id,
                "runId": request.run_id,
                "chunkSequence": request.chunk_sequence,
                "sourceLanguage": request.source_language,
                "targetLanguages": request.target_languages,
                "processingMs": result["processing_ms"],
                "workersUsed": result["workers_used"],
            },
        )

        return TranslationResponse(**result)

    except Exception as error:

        logs.add(
            level="ERROR",
            message="Translation failed.",
            metadata={
                "sessionId": request.session_id,
                "runId": request.run_id,
                "chunkSequence": request.chunk_sequence,
                "error": str(error),
                "errorType": type(error).__name__,
            },
        )

        raise HTTPException(
            status_code=500,
            detail=str(error),
        )