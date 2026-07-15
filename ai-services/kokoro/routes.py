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
    )

    result = speak(
        text=request.text,
        language=request.language,
        provider=request.provider,
        model=request.model,
        voice=request.voice,
    )

    add(
        SERVICE_NAME,
        "INFO",
        "Speech synthesis completed.",
    )

    return {
        "success": True,
        "data": result,
    }