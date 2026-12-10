from __future__ import annotations

import time
from typing import Any

from whisper_service import get_model
from runtime_config import settings
from runtime_settings import synchronized

from config import (
    MIN_SILENCE_DURATION_MS,
    VAD_ENABLED,
    WORD_TIMESTAMPS,
)


DEFAULT_SPEECH_PAD_MS = 500
DEFAULT_MIN_SPEECH_DURATION_MS = 100

MAX_PROMPT_CHARACTERS = 500
MAX_HOTWORDS_CHARACTERS = 1000


def _normalize_optional_text(
    value: str | None,
    *,
    maximum_characters: int,
) -> str | None:
    if value is None:
        return None

    normalized = " ".join(
        value.strip().split()
    )

    if not normalized:
        return None

    if len(normalized) > maximum_characters:
        normalized = normalized[
            -maximum_characters:
        ]

    return normalized


def _build_vad_parameters() -> dict[str, Any]:
    """
    Build conservative VAD settings for live speech.

    speech_pad_ms preserves additional audio before and after each
    detected speech region. This reduces the chance of trimming the
    beginning or ending of words near pauses.

    It cannot restore audio removed by browser chunk boundaries;
    browser-level overlap will be handled separately.
    """

    return {
        "min_silence_duration_ms": (
            MIN_SILENCE_DURATION_MS
        ),
        "speech_pad_ms": DEFAULT_SPEECH_PAD_MS,
        "min_speech_duration_ms": (
            DEFAULT_MIN_SPEECH_DURATION_MS
        ),
    }


@synchronized(settings.lock)
def transcribe_file(
    audio_path: str,
    language: str = "pt",
    *,
    initial_prompt: str | None = None,
    hotwords: str | None = None,
) -> dict[str, Any]:
    """
    Transcribe one audio file with Faster-Whisper.

    initial_prompt:
        Recent accepted transcript context supplied by the caller.
        This should be maintained per run/session, not globally.

    hotwords:
        Language-specific names, biblical vocabulary, and domain
        terminology supplied by the caller.
    """

    normalized_language = (
        language.strip().lower()
    )

    if not normalized_language:
        raise ValueError(
            "language cannot be empty."
        )

    normalized_prompt = _normalize_optional_text(
        initial_prompt,
        maximum_characters=MAX_PROMPT_CHARACTERS,
    )

    normalized_hotwords = _normalize_optional_text(
        hotwords,
        maximum_characters=MAX_HOTWORDS_CHARACTERS,
    )

    model = get_model()

    started_at = time.perf_counter()

    segments_generator, info = model.transcribe(
        audio_path,
        language=normalized_language,
        task="transcribe",
        beam_size=settings.active["beam_size"],
        temperature=settings.active["temperature"],
        vad_filter=VAD_ENABLED,
        vad_parameters=(
            _build_vad_parameters()
            if VAD_ENABLED
            else None
        ),
        word_timestamps=WORD_TIMESTAMPS,

        # Each uploaded browser chunk should be decoded independently.
        # Cross-chunk context is already supplied explicitly through
        # initial_prompt by the caller.
        condition_on_previous_text=False,

        # Previous accepted transcript/context from the session.
        initial_prompt=normalized_prompt,

        # Domain-specific terminology and proper names.
        hotwords=normalized_hotwords,

        # Keep a light repetition penalty, but do not hard-block
        # legitimate repeated 3-word phrases.
        repetition_penalty=1.05,
        no_repeat_ngram_size=3,
    )

    # Faster-Whisper returns a generator. Materialize it once so we
    # can build both the transcript and diagnostic metadata.
    segments = list(
        segments_generator
    )

    transcript = " ".join(
        segment.text.strip()
        for segment in segments
        if segment.text.strip()
    ).strip()

    processing_ms = round(
        (
            time.perf_counter()
            - started_at
        )
        * 1000
    )

    segment_diagnostics = [
        {
            "start": round(
                float(segment.start),
                3,
            ),
            "end": round(
                float(segment.end),
                3,
            ),
            "text": segment.text.strip(),
            "avg_logprob": round(
                float(segment.avg_logprob),
                4,
            ),
            "no_speech_prob": round(
                float(segment.no_speech_prob),
                4,
            ),
            "compression_ratio": round(
                float(segment.compression_ratio),
                4,
            ),
        }
        for segment in segments
    ]

    average_log_probability = (
        round(
            sum(
                diagnostic["avg_logprob"]
                for diagnostic
                in segment_diagnostics
            )
            / len(segment_diagnostics),
            4,
        )
        if segment_diagnostics
        else None
    )

    highest_no_speech_probability = (
        round(
            max(
                diagnostic["no_speech_prob"]
                for diagnostic
                in segment_diagnostics
            ),
            4,
        )
        if segment_diagnostics
        else None
    )

    return {
        "transcript": transcript,
        "processing_ms": processing_ms,
        "language": info.language,
        "language_probability": round(
            float(info.language_probability),
            4,
        ),
        "segment_count": len(segments),
        "average_log_probability": (
            average_log_probability
        ),
        "highest_no_speech_probability": (
            highest_no_speech_probability
        ),
        "segments": segment_diagnostics,
        "context_applied": (
            normalized_prompt is not None
        ),
        "hotwords_applied": (
            normalized_hotwords is not None
        ),
    }