from __future__ import annotations

from time import perf_counter

from fastapi import APIRouter, HTTPException
from pydantic import (
    BaseModel,
    Field,
    field_validator,
)

from config import (
    MODEL_NAME,
    PROVIDER_NAME,
    SERVICE_NAME,
)

from engine import active_device
from logs import (
    add,
    clear as clear_logs,
    get as get_logs,
)

from metrics import get as get_metrics

from schemas import (
    BatchSpeakRequest,
    SpeakRequest,
)

from synthesizer import (
    speak,
    speak_batch,
)


router = APIRouter()


@router.delete("/session-audio/{session_id}")
def delete_session_audio(session_id: str):
    from audio_utils import clear_session_audio
    try:
        clear_session_audio(session_id)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    return {"success": True}





# --------------------------------------------------
# Health
# --------------------------------------------------

@router.get("/health")
def health():

    return {
        "success": True,
        "data": {
            "status": "healthy",
            "service": SERVICE_NAME,
            "provider": PROVIDER_NAME,
            "device": active_device(),
        },
    }


# --------------------------------------------------
# Configuration
# --------------------------------------------------

@router.get("/config")
def config():

    return {
        "success": True,
        "data": {
            "provider": PROVIDER_NAME,
            "device": active_device(),
            "model": MODEL_NAME,
            "batchSynthesis": {
                "supported": True,
                "maxBatchSize": 4,
                "endpoint": "/speak/batch",
            },
        },
    }


# --------------------------------------------------
# Available Voices
# --------------------------------------------------

@router.get("/voices")
def voices():

    return {
        "success": True,
        "data": [
            {
                "id": "default",
                "name": "Default",
                "language": "multi",
            }
        ],
    }


# --------------------------------------------------
# Metrics
# --------------------------------------------------

@router.get("/metrics")
def metrics():

    return {
        "success": True,
        "data": get_metrics(),
    }


# --------------------------------------------------
# Logs
# --------------------------------------------------

@router.get("/logs")
def logs():

    return {
        "success": True,
        "data": get_logs(),
    }


@router.delete("/logs")
def delete_logs():

    clear_logs()

    return {
        "success": True,
    }


# --------------------------------------------------
# Scalar Speech Synthesis
# --------------------------------------------------

@router.post("/speak")
def speak_text(
    request: SpeakRequest,
):

    request_metadata = {
        "provider": request.provider,
        "model": request.model,
        "language": request.language,
        "voice": request.voice,
        "textCharacters": len(
            request.text,
        ),
        "chunkSequence": (
            request.chunk_sequence
        ),
    }

    add(
        SERVICE_NAME,
        "INFO",
        (
            "Synthesis requested "
            f"(language={request.language}, "
            f"provider={request.provider}, "
            f"model={request.model}, "
            f"voice={request.voice})."
        ),
        session_id=request.session_id,
        session_name=request.session_name,
        run_id=request.run_id,
        sequence=(
            request.chunk_sequence
        ),
        metadata=request_metadata,
    )

    started_at = perf_counter()

    try:
        result = speak(
            text=request.text,
            language=request.language,
            provider=request.provider,
            model=request.model,
            voice=request.voice,
            session_id=request.session_id,
        )

        duration_ms = (
            perf_counter()
            - started_at
        ) * 1000

        completion_metadata = {
            **request_metadata,
            "processingMs": round(
                duration_ms,
            ),
        }

        add(
            SERVICE_NAME,
            "INFO",
            "Speech synthesis completed.",
            session_id=request.session_id,
            session_name=(
                request.session_name
            ),
            run_id=request.run_id,
            sequence=(
                request.chunk_sequence
            ),
            duration_ms=duration_ms,
            metadata=(
                completion_metadata
            ),
        )

        return {
            "success": True,
            "data": result,
        }

    except Exception as error:
        duration_ms = (
            perf_counter()
            - started_at
        ) * 1000

        error_metadata = {
            **request_metadata,
            "processingMs": round(
                duration_ms,
            ),
            "errorType": type(
                error,
            ).__name__,
        }

        add(
            SERVICE_NAME,
            "ERROR",
            (
                "Speech synthesis "
                f"failed: {error}"
            ),
            session_id=request.session_id,
            session_name=(
                request.session_name
            ),
            run_id=request.run_id,
            sequence=(
                request.chunk_sequence
            ),
            duration_ms=duration_ms,
            metadata=error_metadata,
        )

        raise


# --------------------------------------------------
# Batched Speech Synthesis
# --------------------------------------------------

@router.post("/speak/batch")
def speak_text_batch(
    request: BatchSpeakRequest,
):

    batch_size = len(
        request.requests,
    )

    languages = [
        item.language
        for item in request.requests
    ]

    voices = [
        item.voice
        for item in request.requests
    ]

    text_characters = [
        len(
            item.text,
        )
        for item in request.requests
    ]

    total_text_characters = sum(
        text_characters,
    )

    request_metadata = {
        "provider": PROVIDER_NAME,
        "model": MODEL_NAME,
        "batchSize": batch_size,
        "languages": languages,
        "voices": voices,
        "textCharacters": (
            text_characters
        ),
        "totalTextCharacters": (
            total_text_characters
        ),
        "chunkSequence": (
            request.chunk_sequence
        ),
    }

    add(
        SERVICE_NAME,
        "INFO",
        (
            "Batch synthesis requested "
            f"(batch_size={batch_size}, "
            f"languages={languages}, "
            f"voices={voices})."
        ),
        session_id=request.session_id,
        session_name=request.session_name,
        run_id=request.run_id,
        sequence=(
            request.chunk_sequence
        ),
        metadata=request_metadata,
    )

    started_at = perf_counter()

    try:
        result = speak_batch(
            requests=[
                {
                    "session_id": request.session_id,
                    "text": item.text,
                    "language": (
                        item.language
                    ),
                    "voice": item.voice,
                    "provider": (
                        item.provider
                    ),
                    "model": item.model,
                }
                for item in (
                    request.requests
                )
            ],
        )

        duration_ms = (
            perf_counter()
            - started_at
        ) * 1000

        completion_metadata = {
            **request_metadata,
            "processingMs": round(
                duration_ms,
            ),
            "engineProcessingMs": (
                result.get(
                    "processing_ms",
                )
            ),
            "generationMs": (
                result.get(
                    "generation_ms",
                )
            ),
            "saveTotalMs": (
                result.get(
                    "save_total_ms",
                )
            ),
            "averageProcessingMs": (
                result.get(
                    "average_processing_ms",
                )
            ),
            "averageGenerationMs": (
                result.get(
                    "average_generation_ms",
                )
            ),
        }

        add(
            SERVICE_NAME,
            "INFO",
            (
                "Batch speech synthesis "
                "completed."
            ),
            session_id=request.session_id,
            session_name=(
                request.session_name
            ),
            run_id=request.run_id,
            sequence=(
                request.chunk_sequence
            ),
            duration_ms=duration_ms,
            metadata=(
                completion_metadata
            ),
        )

        return {
            "success": True,
            "data": result,
        }

    except Exception as error:
        duration_ms = (
            perf_counter()
            - started_at
        ) * 1000

        error_metadata = {
            **request_metadata,
            "processingMs": round(
                duration_ms,
            ),
            "errorType": type(
                error,
            ).__name__,
        }

        add(
            SERVICE_NAME,
            "ERROR",
            (
                "Batch speech synthesis "
                f"failed: {error}"
            ),
            session_id=request.session_id,
            session_name=(
                request.session_name
            ),
            run_id=request.run_id,
            sequence=(
                request.chunk_sequence
            ),
            duration_ms=duration_ms,
            metadata=error_metadata,
        )

        raise

@router.post("/runtime-reload")
def reload_runtime():
    from engine import reload_model

    reload_model()
    return {"success": True}
