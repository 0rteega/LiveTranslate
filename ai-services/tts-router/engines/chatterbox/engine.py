import sys
import uuid
from pathlib import Path

import soundfile as sf
import torch

# --------------------------------------------------
# Temporary Chatterbox location
#
# Later this will come from config.py
# --------------------------------------------------

CHATTERBOX_ROOT = Path(
    r"C:\AI\vendors\chatterbox"
)

if str(CHATTERBOX_ROOT) not in sys.path:
    sys.path.insert(
        0,
        str(CHATTERBOX_ROOT),
    )

from chatterbox.tts import ChatterboxTTS

from config import (
    GENERATED_FOLDER,
    PUBLIC_URL,
)

# --------------------------------------------------
# Cached model
# --------------------------------------------------

_MODEL = None


def get_model():
    """
    Loads Chatterbox only once.
    """

    global _MODEL

    if _MODEL is None:

        device = (
            "cuda"
            if torch.cuda.is_available()
            else "cpu"
        )

        print(
            f"[Chatterbox] Loading model on {device}..."
        )

        _MODEL = ChatterboxTTS.from_pretrained(
            device=device,
        )

        print(
            "[Chatterbox] Ready."
        )

    return _MODEL


# --------------------------------------------------
# Speech synthesis
# --------------------------------------------------

def synthesize(
    text: str,
    language: str,
    model: str,
    voice: str,
):
    """
    Executes speech synthesis using Chatterbox.

    Current implementation ignores:

    - language
    - model
    - voice

    because the base Chatterbox model is
    single-speaker.

    These parameters are kept for Runtime
    compatibility.
    """

    tts = get_model()

    wav = tts.generate(
        text=text,
    )

    if isinstance(
        wav,
        torch.Tensor,
    ):

        wav = (
            wav.squeeze(0)
            .detach()
            .cpu()
            .numpy()
        )

    filename = f"{uuid.uuid4()}.wav"

    filepath = (
        GENERATED_FOLDER
        / filename
    )

    sf.write(
        filepath,
        wav,
        tts.sr,
    )

    return {

        "audio_url":
            f"{PUBLIC_URL}/generated/{filename}",

        "language":
            language,

        "provider":
            "chatterbox",

        "model":
            model,

        "voice":
            voice,

    }