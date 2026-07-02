from fastapi import APIRouter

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