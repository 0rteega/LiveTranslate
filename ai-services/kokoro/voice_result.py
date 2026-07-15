from dataclasses import dataclass

import numpy as np


@dataclass(slots=True)
class VoiceResult:
    """
    Standard output returned by every
    Voice Engine.

    Voice Engines only generate audio.

    They do not know anything about:

    - files
    - HTTP
    - URLs
    - FastAPI
    - Runtime
    """

    samples: np.ndarray

    sample_rate: int

    language: str

    provider: str

    model: str

    voice: str