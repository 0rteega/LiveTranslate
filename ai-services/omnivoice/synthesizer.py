from __future__ import annotations

import time
from collections.abc import Mapping, Sequence
from typing import Any

from audio_utils import save_wav
from engine import (
    MAX_SYNTHESIS_BATCH_SIZE,
    synthesize,
    synthesize_batch,
)
from metrics import record


def speak(
    text: str,
    language: str,
    provider: str,
    model: str,
    voice: str,
    session_id: str | None = None,
):
    """
    Runtime entry point for one OmniVoice speech-synthesis request.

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
        provider=provider,
        model=model,
        voice=voice,
    )

    # --------------------------------------------------
    # Save audio
    # --------------------------------------------------

    audio_file = save_wav(
        samples=result.samples,
        sample_rate=result.sample_rate,
        session_id=session_id,
    )

    # --------------------------------------------------
    # Runtime metrics
    # --------------------------------------------------

    processing_ms = int(
        (
            time.perf_counter()
            - start
        )
        * 1000
    )

    record(
        processing_ms,
    )

    # --------------------------------------------------
    # API response
    # --------------------------------------------------

    return {
        "audio_url": audio_file[
            "audio_url"
        ],
        "language": result.language,
        "provider": result.provider,
        "model": result.model,
        "voice": result.voice,
        "processing_ms": processing_ms,
    }


def speak_batch(
    requests: Sequence[
        Mapping[str, object]
    ],
) -> dict[str, Any]:
    """
    Generate and persist a batch of OmniVoice audio responses.

    The engine performs one model.generate() call for the complete batch.
    This function then saves each returned waveform independently and
    constructs the API response.

    Every request must contain:

    - text
    - language
    - voice

    The experimental batch size is currently limited to four requests.
    """

    request_items = list(
        requests,
    )

    if not request_items:
        raise ValueError(
            "At least one batch speech request is required."
        )

    if (
        len(request_items)
        > MAX_SYNTHESIS_BATCH_SIZE
    ):
        raise ValueError(
            "OmniVoice batch speech supports at most "
            f"{MAX_SYNTHESIS_BATCH_SIZE} requests per call."
        )

    start = time.perf_counter()

    # --------------------------------------------------
    # Generate all audio waveforms in one model call
    # --------------------------------------------------

    results = synthesize_batch(
        requests=request_items,
    )

    if len(results) != len(
        request_items,
    ):
        raise RuntimeError(
            "OmniVoice returned an unexpected number of "
            "batch synthesis results."
        )

    generation_completed_at = (
        time.perf_counter()
    )

    generation_ms = int(
        (
            generation_completed_at
            - start
        )
        * 1000
    )

    # --------------------------------------------------
    # Save each generated waveform independently
    # --------------------------------------------------

    response_results: list[
        dict[str, Any]
    ] = []

    for index, (
        request,
        result,
    ) in enumerate(
        zip(
            request_items,
            results,
            strict=True,
        ),
        start=1,
    ):
        save_started_at = (
            time.perf_counter()
        )

        audio_file = save_wav(
            samples=result.samples,
            sample_rate=result.sample_rate,
            session_id=request.get("session_id"),
        )

        save_ms = int(
            (
                time.perf_counter()
                - save_started_at
            )
            * 1000
        )

        response_results.append(
            {
                "index": index,
                "audio_url": audio_file[
                    "audio_url"
                ],
                "language": result.language,
                "provider": result.provider,
                "model": result.model,
                "voice": result.voice,
                "save_ms": save_ms,
                "request": {
                    "language": request.get(
                        "language",
                    ),
                    "voice": request.get(
                        "voice",
                    ),
                },
            }
        )

    # --------------------------------------------------
    # Runtime metrics
    # --------------------------------------------------

    processing_ms = int(
        (
            time.perf_counter()
            - start
        )
        * 1000
    )

    save_total_ms = (
        processing_ms
        - generation_ms
    )

    average_processing_ms = round(
        processing_ms
        / len(
            response_results,
        ),
        2,
    )

    average_generation_ms = round(
        generation_ms
        / len(
            response_results,
        ),
        2,
    )

    record(
        processing_ms,
    )

    # --------------------------------------------------
    # API response
    # --------------------------------------------------

    return {
        "batch_size": len(
            response_results,
        ),
        "processing_ms": processing_ms,
        "generation_ms": generation_ms,
        "save_total_ms": save_total_ms,
        "average_processing_ms": (
            average_processing_ms
        ),
        "average_generation_ms": (
            average_generation_ms
        ),
        "results": response_results,
    }