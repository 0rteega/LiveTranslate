import uuid

from pathlib import Path

import soundfile as sf

from config import (
    GENERATED_FOLDER,
    PUBLIC_URL,
)


def save_wav(
    samples,
    sample_rate: int = 24000,
):
    """
    Saves synthesized audio and returns
    the generated file information.
    """

    filename = f"{uuid.uuid4()}.wav"

    filepath = GENERATED_FOLDER / filename

    sf.write(
        filepath,
        samples,
        sample_rate,
    )

    return {

        "filename": filename,

        "filepath": filepath,

        "audio_url":
            f"{PUBLIC_URL}/generated/{filename}",

    }