from __future__ import annotations

from dataclasses import dataclass
import time

from engine import translate_one
from metrics import record


# --------------------------------------------------
# Translation Result
# --------------------------------------------------

@dataclass(slots=True)
class TranslationResult:
    language: str
    text: str
    processing_ms: int


# --------------------------------------------------
# Single Translation
# --------------------------------------------------

def translate_language(
    text: str,
    source_language: str,
    target_language: str,
) -> TranslationResult:
    """
    Translate text into one target language using
    the local OpenVINO translation engine.
    """

    started_at = time.perf_counter()

    translation = translate_one(
        text=text,
        source_language=source_language,
        target_language=target_language,
    )

    processing_ms = round(
        (time.perf_counter() - started_at) * 1000
    )

    return TranslationResult(
        language=target_language,
        text=translation,
        processing_ms=processing_ms,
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
    Translate text into multiple target languages.

    OpenVINO translations are executed sequentially
    because all calls currently share one local
    LLMPipeline instance.
    """

    normalized_text = text.strip()

    if not normalized_text:
        raise ValueError(
            "Translation text cannot be empty."
        )

    normalized_targets = [
        language.strip()
        for language in target_languages
        if language.strip()
    ]

    if not normalized_targets:
        raise ValueError(
            "At least one target language is required."
        )

    started_at = time.perf_counter()

    results: list[TranslationResult] = []

    for target_language in normalized_targets:
        result = translate_language(
            text=normalized_text,
            source_language=source_language,
            target_language=target_language,
        )

        results.append(result)

    processing_ms = round(
        (time.perf_counter() - started_at) * 1000
    )

    record(processing_ms)

    translations = {
        result.language: result.text
        for result in results
    }

    language_processing_ms = {
        result.language: result.processing_ms
        for result in results
    }

    return {
        "translations": translations,
        "processing_ms": processing_ms,
        "language_processing_ms": (
            language_processing_ms
        ),
    }