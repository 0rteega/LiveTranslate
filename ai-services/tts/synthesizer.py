import time

from metrics import record

from kokoro_provider import synthesize


def speak(
    text: str,
    language: str,
):

    start = time.perf_counter()

    result = synthesize(
        text=text,
        language=language,
    )

    processing_ms = round(
        (time.perf_counter() - start) * 1000,
        2,
    )

    record(processing_ms)

    result["processing_ms"] = processing_ms

    return result