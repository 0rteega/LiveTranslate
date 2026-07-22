from fastapi import APIRouter

from logs import logs
from metrics import get
from schemas import TranslateRequest
from translator import provider, translate_batch

router = APIRouter()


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
    languages = ", ".join(
        request.target_languages
    )

    logs.add(
        "INFO",
        (
            "Translation requested "
            f"({request.source_language} → {languages})."
        ),
    )

    try:
        result = translate_batch(
            text=request.text,
            source_language=request.source_language,
            target_languages=request.target_languages,
        )

        logs.add(
            "INFO",
            (
                "Translation completed "
                f"({len(request.target_languages)} languages)."
            ),
        )

        return {
            "success": True,
            "data": {
                "translations": result["translations"],
                "processing_ms": result["processing_ms"],
            },
        }

    except Exception as ex:
        logs.add(
            "ERROR",
            f"Translation failed: {str(ex)}",
        )

        raise


# --------------------------------------------------
# Logs
# --------------------------------------------------

@router.get("/logs")
def translation_logs():
    return {
        "success": True,
        "data": logs.get(),
    }


# --------------------------------------------------
# Clear Logs
# --------------------------------------------------

@router.delete("/logs")
def clear_logs():
    logs.clear()

    logs.add(
        "INFO",
        "Log history cleared.",
    )

    return {
        "success": True,
        "message": "Logs cleared successfully.",
    }