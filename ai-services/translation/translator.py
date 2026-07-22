from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
import time

from config import TRANSLATION_WORKERS
from metrics import record
from providers.factory import create_provider


# --------------------------------------------------
# Translation Provider
# --------------------------------------------------

provider = create_provider()


# --------------------------------------------------
# Translation Result
# --------------------------------------------------

@dataclass(slots=True)
class TranslationResult:
    language: str
    text: str


# --------------------------------------------------
# Single Translation
# --------------------------------------------------

def translate_language(
    text: str,
    source_language: str,
    target_language: str,
) -> TranslationResult:
    """
    Translates text into one target language using
    the configured translation provider.
    """

    translation = provider.translate(
        text=text,
        source_language=source_language,
        target_language=target_language,
    )

    return TranslationResult(
        language=target_language,
        text=translation,
    )


# --------------------------------------------------
# Batch Translation
# --------------------------------------------------

def translate_batch(
    text: str,
    source_language: str,
    target_languages: list[str],
) -> dict:
    """
    Translates text into multiple target languages
    concurrently.
    """

    start = time.perf_counter()

    workers = min(
        TRANSLATION_WORKERS,
        len(target_languages),
    )

    with ThreadPoolExecutor(
        max_workers=workers,
    ) as executor:
        results = list(
            executor.map(
                lambda language: translate_language(
                    text=text,
                    source_language=source_language,
                    target_language=language,
                ),
                target_languages,
            )
        )

    processing_ms = int(
        (time.perf_counter() - start) * 1000
    )

    record(processing_ms)

    translations = {
        result.language: result.text
        for result in results
    }

    return {
        "translations": translations,
        "processing_ms": processing_ms,
    }