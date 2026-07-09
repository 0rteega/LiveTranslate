import time

from metrics import record

from kokoro_provider import synthesize as kokoro_synthesize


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

    - provider
    - model
    - voice

    The synthesizer simply dispatches the request
    to the appropriate provider.
    """

    start = time.perf_counter()

    provider = provider.lower()

    if provider == "kokoro":

        result = kokoro_synthesize(
            text=text,
            language=language,
            model=model,
            voice=voice,
        )

    else:

        raise ValueError(
            f"Unsupported TTS provider: {provider}"
        )

    processing_ms = int(
        (time.perf_counter() - start) * 1000
    )

    record(processing_ms)

    result["processing_ms"] = processing_ms

    return result