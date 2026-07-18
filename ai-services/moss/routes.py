"""
LiveTranslate - MOSS Provider Routes
"""

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool

from config import DEVICE, PROVIDER_NAME, PROVIDER_VERSION
from engine import engine
from schemas import (
    HealthResponse,
    ProviderInfoResponse,
    SynthesisRequest,
    SynthesisResponse,
)

router = APIRouter()


@router.get(
    "/health",
    response_model=HealthResponse,
    tags=["System"],
)
async def health():
    """
    Provider health endpoint.
    """

    return HealthResponse(
        status="ok",
        provider=PROVIDER_NAME,
        version=PROVIDER_VERSION,
        device=DEVICE,
        model_loaded=engine.is_ready(),
    )


@router.get(
    "/provider",
    response_model=ProviderInfoResponse,
    tags=["System"],
)
async def provider():
    """
    Provider information.
    """

    return ProviderInfoResponse(
        provider=PROVIDER_NAME,
        version=PROVIDER_VERSION,
        device=DEVICE,
        model_loaded=engine.is_ready(),
    )


@router.post(
    "/synthesize",
    response_model=SynthesisResponse,
    tags=["Synthesis"],
)
async def synthesize(request: SynthesisRequest):
    """
    Generate speech using the loaded MOSS model.
    """

    if not engine.is_ready():
        raise HTTPException(
            status_code=503,
            detail="MOSS engine is not ready.",
        )

    try:
        result = await run_in_threadpool(
            engine.synthesize,
            text=request.text,
            reference_audio_path=request.reference_audio_path,
            temperature=request.temperature,
            top_p=request.top_p,
            top_k=request.top_k,
            do_sample=request.do_sample,
            repetition_penalty=request.repetition_penalty,
            repetition_window=request.repetition_window,
            max_length=request.max_length,
        )

        return SynthesisResponse(**result)

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=str(exc),
        ) from exc