from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from config import (
    DEVICE,
    MODEL_ID,
    SUPPORTED_SOURCE_LANGUAGES,
    SUPPORTED_TARGET_LANGUAGES,
    WARMUP_RUNS,
    WARMUP_TARGET_LANGUAGES,
    WARMUP_TEXT,
)
from worker_pool import TranslationWorkerPool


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


class TranslateResponse(BaseModel):
    source_language: str
    target_languages: list[str]
    translations: dict[str, str]
    inference_ms: float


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
        "service": "LiveTranslate OPUS Translation",
        "status": "ok",
        "model": MODEL_ID,
        "device": DEVICE,
    }


@router.get("/health")
def health() -> dict[str, Any]:
    worker = worker_pool.worker

    return {
        "status": (
            "ok"
            if worker.model is not None
            else "loading"
        ),
        "model": MODEL_ID,
        "device": DEVICE,
        "load_seconds": worker.load_seconds,
        "supported_source_languages": sorted(
            SUPPORTED_SOURCE_LANGUAGES
        ),
        "supported_target_languages": sorted(
            SUPPORTED_TARGET_LANGUAGES
        ),
    }


@router.post(
    "/translate",
    response_model=TranslateResponse,
)
def translate(
    request: TranslateRequest,
) -> TranslateResponse:
    source_language = (
        request.source_language.strip().lower()
    )

    if source_language not in SUPPORTED_SOURCE_LANGUAGES:
        raise HTTPException(
            status_code=400,
            detail=(
                "Unsupported source language: "
                f"{source_language}"
            ),
        )

    target_languages: list[str] = []

    for language in request.target_languages:
        normalized = language.strip().lower()

        if normalized not in SUPPORTED_TARGET_LANGUAGES:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Unsupported target language: "
                    f"{normalized}"
                ),
            )

        if normalized == source_language:
            continue

        if normalized not in target_languages:
            target_languages.append(normalized)

    if not target_languages:
        raise HTTPException(
            status_code=400,
            detail="No valid target languages provided.",
        )

    translations, inference_ms = worker_pool.translate(
        text=request.text,
        target_languages=target_languages,
    )

    return TranslateResponse(
        source_language=source_language,
        target_languages=target_languages,
        translations=translations,
        inference_ms=round(
            inference_ms,
            3,
        ),
    )