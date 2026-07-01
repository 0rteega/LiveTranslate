from fastapi import APIRouter, UploadFile, File, Form

import os
import shutil
import tempfile
import time

from cleanup import clean_transcript, is_hallucination
from transcriber import transcribe_file


router = APIRouter(prefix="/developer", tags=["Developer"])


@router.post("/transcribe-file")
async def transcribe_uploaded_file(
    audio: UploadFile = File(...),
    language: str = Form("pt"),
):

    start = time.perf_counter()

    suffix = os.path.splitext(audio.filename)[1] or ".wav"

    with tempfile.NamedTemporaryFile(
        delete=False,
        suffix=suffix,
    ) as temp_file:

        shutil.copyfileobj(audio.file, temp_file)

        temp_path = temp_file.name

    try:

        result = transcribe_file(
            temp_path,
            language
        )

        transcript = clean_transcript(
            result["transcript"]
        )

        if is_hallucination(transcript):
            transcript = ""

        total_ms = int(
            (time.perf_counter() - start) * 1000
        )

        file_size = os.path.getsize(temp_path)

        return {

            "success": True,

            "data": {

                "transcript": transcript,

                "language": result["language"],

                "language_probability": result["language_probability"],

                "processing_ms": result["processing_ms"],

                "total_ms": total_ms,

                "file_size_bytes": file_size

            }

        }

    finally:

        if os.path.exists(temp_path):
            os.remove(temp_path)