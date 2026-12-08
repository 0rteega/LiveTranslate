import uuid
import re
import shutil

from pathlib import Path

import soundfile as sf

from config import (
    GENERATED_FOLDER,
    PUBLIC_URL,
)


def save_wav(
    samples,
    sample_rate: int = 24000,
    session_id: str | None = None,
):
    """
    Saves synthesized audio and returns
    the generated file information.
    """

    filename = f"{uuid.uuid4()}.wav"

    folder = session_folder(session_id) if session_id else GENERATED_FOLDER
    folder.mkdir(parents=True, exist_ok=True)
    filepath = folder / filename

    sf.write(
        filepath,
        samples,
        sample_rate,
    )

    return {
        "filename": filename,
        "filepath": filepath,
        "audio_url": f"{PUBLIC_URL}/generated/{session_id + '/' if session_id else ''}{filename}",
    }

def session_folder(session_id: str) -> Path:
    if not re.fullmatch(r"[A-Za-z0-9_-]+", session_id):
        raise ValueError("Invalid session ID")
    return GENERATED_FOLDER / session_id


def clear_session_audio(session_id: str) -> None:
    folder = session_folder(session_id)
    if folder.exists():
        shutil.rmtree(folder)
