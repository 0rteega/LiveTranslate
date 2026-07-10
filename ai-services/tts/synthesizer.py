import time

from audio_utils import save_wav
from engines.engine_router import synthesize
from metrics import record


def speak(
    text: str,
    language: str,
    provider: str,
    model: str,
    voice: str,
):
    """
    Runtime entry point for speech synthesis.

    The Runtime already selected:

    - voice engine
    - model
    - voice

    The synthesizer is responsible for:

    - dispatching to the correct Voice Engine
    - measuring execution time
    - recording metrics
    - persisting generated audio
    - building the API response
    """

    start = time.perf_counter()

    # --------------------------------------------------
    # Generate audio using the selected Voice Engine
    # --------------------------------------------------

    result = synthesize(
        provider=provider,
        text=text,
        language=language,
        model=model,
        voice=voice,
    )

    # --------------------------------------------------
    # Save audio
    # --------------------------------------------------

    audio_file = save_wav(
        samples=result.samples,
        sample_rate=result.sample_rate,
    )

    # --------------------------------------------------
    # Runtime metrics
    # --------------------------------------------------

    processing_ms = int(
        (time.perf_counter() - start) * 1000
    )

    record(processing_ms)

    # --------------------------------------------------
    # API response
    # --------------------------------------------------

    return {

        "audio_url":
            audio_file["audio_url"],

        "language":
            result.language,

        "provider":
            result.provider,

        "model":
            result.model,

        "voice":
            result.voice,

        "processing_ms":
            processing_ms,

    }