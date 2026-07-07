from metrics import metrics
from logs import logs

from fastapi import APIRouter, UploadFile, File, Form

import time

from audio import save_uploaded_file, delete_temp_file
from cleanup import clean_transcript, is_hallucination
from transcriber import transcribe_file
from whisper_service import get_model, is_loaded

from config import (
    DEVICE,
    MODEL_NAME,
    COMPUTE_TYPE,
    BEAM_SIZE,
    TEMPERATURE,
    VAD_ENABLED,
)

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
            "device": DEVICE,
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
            "device": DEVICE,
            "compute_type": COMPUTE_TYPE,
            "beam_size": BEAM_SIZE,
            "temperature": TEMPERATURE,
            "vad_enabled": VAD_ENABLED,
        },
    }


# --------------------------------------------------
# Load Model
# --------------------------------------------------

@router.get("/load")
def load():

    get_model()

    logs.add(
        "INFO",
        "Whisper model loaded."
    )

    return {
        "success": True,
        "data": {
            "status": "loaded",
        },
    }


# --------------------------------------------------
# Live Transcription
# --------------------------------------------------

@router.post("/transcribe")
async def transcribe(
    audio: UploadFile = File(...),
    language: str = Form("pt"),
):

    start = time.perf_counter()

    temp_path = save_uploaded_file(audio)

    logs.add(
        "INFO",
        f"Audio received ({audio.filename})."
    )

    try:

        result = transcribe_file(
            temp_path,
            language,
        )

        metrics.add(
            result["processing_ms"]
        )

        transcript = clean_transcript(
            result["transcript"]
        )

        if is_hallucination(transcript):
            transcript = ""

        total_time = int(
            (time.perf_counter() - start) * 1000
        )

        logs.add(
            "INFO",
            f"Transcribed in {result['processing_ms']} ms."
        )

        return {
            "success": True,
            "data": {
                "transcript": transcript,
                "processing_ms": result["processing_ms"],
                "total_ms": total_time,
                "language": result["language"],
                "language_probability": result["language_probability"],
            },
        }

    except Exception as ex:

        logs.add(
            "ERROR",
            f"Transcription failed: {str(ex)}"
        )

        raise

    finally:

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
def speech_logs():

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
        "Log history cleared."
    )

    return {
        "success": True,
        "message": "Logs cleared successfully.",
    }