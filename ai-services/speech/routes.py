from __future__ import annotations

import time
from typing import Any

from fastapi import APIRouter, File, Form, UploadFile

from audio import delete_temp_file, save_uploaded_file
from cleanup import clean_transcript, is_hallucination
from config import (
    MODEL_NAME,
    VAD_ENABLED,
)
from logs import logs
from metrics import metrics
from transcriber import transcribe_file
import whisper_service
from whisper_service import get_model, is_loaded, reload_model
from runtime_config import SpeechSettings, settings


router = APIRouter()


# --------------------------------------------------
# Helpers
# --------------------------------------------------

def _build_log_metadata(
    *,
    filename: str | None = None,
    language: str | None = None,
    chunk_sequence: int | None = None,
    processing_ms: int | float | None = None,
    total_ms: int | float | None = None,
    language_probability: float | None = None,
) -> dict[str, Any]:
    metadata: dict[str, Any] = {
        "model": MODEL_NAME,
        "device": whisper_service.runtime[0],
        "computeType": whisper_service.runtime[1],
        "beamSize": settings.active["beam_size"],
        "temperature": settings.active["temperature"],
        "vadEnabled": VAD_ENABLED,
    }

    if filename:
        metadata["filename"] = filename

    if language:
        metadata["requestedLanguage"] = language

    if chunk_sequence is not None:
        metadata["chunkSequence"] = chunk_sequence

    if processing_ms is not None:
        metadata["processingMs"] = round(float(processing_ms), 2)

    if total_ms is not None:
        metadata["totalMs"] = round(float(total_ms), 2)

    if language_probability is not None:
        metadata["languageProbability"] = round(
            float(language_probability),
            4,
        )

    return metadata


# --------------------------------------------------
# Health
# --------------------------------------------------

@router.get("/health")
def health():
    return {
        "success": True,
        "data": {
            "status": "healthy",
            "device": whisper_service.runtime[0],
            "model_loaded": is_loaded(),
        },
    }


# --------------------------------------------------
# Engine Configuration
# --------------------------------------------------

@router.get("/config")
def config():
    return {
        "success": True,
        "data": {
            "model": MODEL_NAME,
            "device": whisper_service.runtime[0],
            "compute_type": whisper_service.runtime[1],
            "beam_size": settings.active["beam_size"],
            "temperature": settings.active["temperature"],
            "vad_enabled": VAD_ENABLED,
        },
    }


# --------------------------------------------------
# Load Model
# --------------------------------------------------

@router.get("/load")
def load():
    load_started_at = time.perf_counter()

    try:
        get_model()

        load_duration_ms = round(
            (time.perf_counter() - load_started_at) * 1000,
            2,
        )

        logs.add(
            "INFO",
            "Whisper model loaded.",
            duration_ms=load_duration_ms,
            metadata={
                "model": MODEL_NAME,
                "device": whisper_service.runtime[0],
                "computeType": whisper_service.runtime[1],
            },
        )

        return {
            "success": True,
            "data": {
                "status": "loaded",
                "duration_ms": load_duration_ms,
            },
        }

    except Exception as ex:
        load_duration_ms = round(
            (time.perf_counter() - load_started_at) * 1000,
            2,
        )

        logs.add(
            "ERROR",
            f"Whisper model loading failed: {str(ex)}",
            duration_ms=load_duration_ms,
            metadata={
                "model": MODEL_NAME,
                "device": whisper_service.runtime[0],
                "computeType": whisper_service.runtime[1],
            },
        )

        raise


# --------------------------------------------------
# Live Transcription
# --------------------------------------------------

@router.post("/transcribe")
async def transcribe(
    audio: UploadFile = File(...),
    language: str = Form("pt"),
    session_id: str | None = Form(None),
    session_name: str | None = Form(None),
    run_id: str | None = Form(None),
    chunk_sequence: int | None = Form(None),
    hotwords: str | None = Form(None),
):
    request_started_at = time.perf_counter()
    temp_path = None

    filename = audio.filename or "audio"

    logs.add(
        "INFO",
        f"Audio received ({filename}).",
        session_id=session_id,
        session_name=session_name,
        run_id=run_id,
        metadata=_build_log_metadata(
            filename=filename,
            language=language,
            chunk_sequence=chunk_sequence,
        ),
    )

    try:
        save_started_at = time.perf_counter()

        temp_path = save_uploaded_file(audio)

        save_duration_ms = round(
            (time.perf_counter() - save_started_at) * 1000,
            2,
        )

        inference_started_at = time.perf_counter()

        result = transcribe_file(
            temp_path,
            language,
            hotwords=hotwords,
        )

        measured_inference_ms = round(
            (time.perf_counter() - inference_started_at) * 1000,
            2,
        )

        processing_ms = result.get(
            "processing_ms",
            measured_inference_ms,
        )

        metrics.add(processing_ms)

        transcript = clean_transcript(
            result["transcript"]
        )

        hallucination_detected = is_hallucination(transcript)

        if hallucination_detected:
            transcript = ""

        total_ms = round(
            (time.perf_counter() - request_started_at) * 1000,
            2,
        )

        logs.add(
            "INFO",
            f"Transcribed in {processing_ms} ms.",
            session_id=session_id,
            session_name=session_name,
            run_id=run_id,
            duration_ms=processing_ms,
            metadata={
                **_build_log_metadata(
                    filename=filename,
                    language=language,
                    chunk_sequence=chunk_sequence,
                    processing_ms=processing_ms,
                    total_ms=total_ms,
                    language_probability=result.get(
                        "language_probability"
                    ),
                ),
                "saveDurationMs": save_duration_ms,
                "measuredInferenceMs": measured_inference_ms,
                "detectedLanguage": result.get("language"),
                "hallucinationDetected": hallucination_detected,
                "transcriptCharacters": len(transcript),
                "hotwordsApplied": result.get(
                    "hotwords_applied",
                    False,
                ),
                "hotwordsCharacters": (
                    len(hotwords)
                    if hotwords
                    else 0
                ),
            },
        )

        return {
            "success": True,
            "data": {
                "transcript": transcript,
                "processing_ms": processing_ms,
                "total_ms": total_ms,
                "language": result["language"],
                "language_probability": result[
                    "language_probability"
                ],
                "session_id": session_id,
                "session_name": session_name,
                "run_id": run_id,
                "chunk_sequence": chunk_sequence,
                "hotwords_applied": result.get(
                    "hotwords_applied",
                    False,
                ),
                "timings": {
                    "save_ms": save_duration_ms,
                    "inference_ms": measured_inference_ms,
                    "processing_ms": processing_ms,
                    "total_ms": total_ms,
                },
            },
        }

    except Exception as ex:
        total_ms = round(
            (time.perf_counter() - request_started_at) * 1000,
            2,
        )

        logs.add(
            "ERROR",
            f"Transcription failed: {str(ex)}",
            session_id=session_id,
            session_name=session_name,
            run_id=run_id,
            duration_ms=total_ms,
            metadata={
                **_build_log_metadata(
                    filename=filename,
                    language=language,
                    chunk_sequence=chunk_sequence,
                    total_ms=total_ms,
                ),
                "errorType": type(ex).__name__,
            },
        )

        raise

    finally:
        if temp_path is not None:
            delete_temp_file(temp_path)


# --------------------------------------------------
# Metrics
# --------------------------------------------------

@router.get("/metrics")
def speech_metrics():
    return {
        "success": True,
        "data": {
            "requests": metrics.requests,
            "last_processing_ms": metrics.last_processing_ms,
            "average_processing_ms": metrics.average_processing_ms,
            "fastest_ms": metrics.fastest_ms,
            "slowest_ms": metrics.slowest_ms,
        },
    }


# --------------------------------------------------
# Logs
# --------------------------------------------------

@router.get("/logs")
def speech_logs(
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


@router.get("/runtime-settings")
def runtime_settings():
    return settings.describe()


@router.put("/runtime-settings")
def save_runtime_settings(values: SpeechSettings):
    return settings.save(values.model_dump())


@router.delete("/runtime-settings")
def restore_runtime_settings():
    return settings.save(settings.defaults)


@router.post("/runtime-reload")
def reload_runtime():
    return settings.reload(reload_model)
