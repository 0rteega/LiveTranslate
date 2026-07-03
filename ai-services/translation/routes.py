from fastapi import APIRouter

from config import (
    MODEL_NAME,
    OLLAMA_URL,
)

from metrics import get
from schemas import TranslateRequest
from translator import translate_batch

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
            "service": "translation",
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
            "model": MODEL_NAME,
            "provider": "Ollama",
            "endpoint": OLLAMA_URL,
        },
    }


# --------------------------------------------------
# Metrics
# --------------------------------------------------

@router.get("/metrics")
def metrics():

    return {
        "success": True,
        "data": get(),
    }


# --------------------------------------------------
# Translation
# --------------------------------------------------

@router.post("/translate")
def translate(request: TranslateRequest):

    translations = translate_batch(
        request.text,
        request.source_language,
        request.target_languages,
    )

    return {
        "success": True,
        "translations": translations,
    }