from time import perf_counter

from fastapi import APIRouter

from config import (
    MODEL_NAME,
    PROVIDER_NAME,
    SERVICE_NAME,
)

from logs import (
    add,
    get as get_logs,
    clear as clear_logs,
)

from metrics import get as get_metrics

from schemas import SpeakRequest

from synthesizer import speak

router = APIRouter()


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
            "model": MODEL_NAME,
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
# Speech Synthesis
# --------------------------------------------------

@router.post("/speak")
def speak_text(request: SpeakRequest):

    request_metadata = {
        "provider": request.provider,
        "model": request.model,
        "language": request.language,
        "voice": request.voice,
        "textCharacters": len(request.text),
        "chunkSequence": request.chunk_sequence,
    }

    add(
        SERVICE_NAME,
        "INFO",
        (
            f"Synthesis requested "
            f"(language={request.language}, "
            f"provider={request.provider}, "
            f"model={request.model}, "
            f"voice={request.voice})."
        ),
        session_id=request.session_id,
        session_name=request.session_name,
        run_id=request.run_id,
        sequence=request.chunk_sequence,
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
        )

        duration_ms = (perf_counter() - started_at) * 1000

        completion_metadata = {
            **request_metadata,
            "processingMs": round(duration_ms),
        }

        add(
            SERVICE_NAME,
            "INFO",
            "Speech synthesis completed.",
            session_id=request.session_id,
            session_name=request.session_name,
            run_id=request.run_id,
            sequence=request.chunk_sequence,
            duration_ms=duration_ms,
            metadata=completion_metadata,
        )

        return {
            "success": True,
            "data": result,
        }

    except Exception as error:
        duration_ms = (perf_counter() - started_at) * 1000

        error_metadata = {
            **request_metadata,
            "processingMs": round(duration_ms),
            "errorType": type(error).__name__,
        }

        add(
            SERVICE_NAME,
            "ERROR",
            f"Speech synthesis failed: {error}",
            session_id=request.session_id,
            session_name=request.session_name,
            run_id=request.run_id,
            sequence=request.chunk_sequence,
            duration_ms=duration_ms,
            metadata=error_metadata,
        )

        raise