import time

from audio_utils import save_wav
from engine import synthesize
from metrics import record


def speak(
    text: str,
    language: str,
    provider: str,
    model: str,
    voice: str,
):
    """
    Runtime entry point for OmniVoice speech synthesis.

    The Runtime already selected:

    - provider
    - model
    - voice

    The synthesizer is responsible for:

    - generating audio through OmniVoice
    - measuring execution time
    - recording metrics
    - persisting generated audio
    - building the API response
    """

    start = time.perf_counter()

    # --------------------------------------------------
    # Generate audio
    # --------------------------------------------------

    result = synthesize(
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
        "audio_url": audio_file["audio_url"],
        "language": result.language,
        "provider": result.provider,
        "model": result.model,
        "voice": result.voice,
        "processing_ms": processing_ms,
    }