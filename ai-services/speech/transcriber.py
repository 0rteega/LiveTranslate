import time

from whisper_service import get_model

from config import (
    BEAM_SIZE,
    TEMPERATURE,
    VAD_ENABLED,
    MIN_SILENCE_DURATION_MS,
    WORD_TIMESTAMPS,
)


def transcribe_file(audio_path: str, language: str = "pt"):

    model = get_model()

    start = time.perf_counter()

    segments, info = model.transcribe(
        audio_path,

        language=language,

        beam_size=BEAM_SIZE,

        temperature=TEMPERATURE,

        vad_filter=VAD_ENABLED,

        vad_parameters={
            "min_silence_duration_ms": MIN_SILENCE_DURATION_MS
        },

        word_timestamps=WORD_TIMESTAMPS,
    )

    transcript = " ".join(
        segment.text.strip()
        for segment in segments
    ).strip()

    elapsed = int(
        (time.perf_counter() - start) * 1000
    )

    return {
        "transcript": transcript,
        "processing_ms": elapsed,
        "language": info.language,
        "language_probability": round(info.language_probability, 4),
    }