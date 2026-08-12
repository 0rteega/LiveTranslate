from __future__ import annotations

import os
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent

MODEL_ID = (
    "Helsinki-NLP/"
    "opus-mt-tc-bible-big-mul-deu_eng_fra_por_spa"
)

MODEL_DIR = Path(
    os.getenv(
        "OPUS_MODEL_DIR",
        str(
            BASE_DIR
            / "models"
            / "opus-mt-tc-bible-big-mul-deu_eng_fra_por_spa-ov"
        ),
    )
)

HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "8007"))

DEVICE = os.getenv("OPUS_DEVICE", "CPU").upper()

CPU_THREADS = int(
    os.getenv(
        "OPUS_CPU_THREADS",
        str(os.cpu_count() or 1),
    )
)

PERFORMANCE_HINT = os.getenv(
    "OPUS_PERFORMANCE_HINT",
    "LATENCY",
)

NUM_STREAMS = os.getenv(
    "OPUS_NUM_STREAMS",
    "1",
)

MAX_NEW_TOKENS = int(
    os.getenv(
        "OPUS_MAX_NEW_TOKENS",
        "96",
    )
)

NUM_BEAMS = int(
    os.getenv(
        "OPUS_NUM_BEAMS",
        "1",
    )
)

WARMUP_RUNS = int(
    os.getenv(
        "OPUS_WARMUP_RUNS",
        "2",
    )
)

WARMUP_TEXT = os.getenv(
    "OPUS_WARMUP_TEXT",
    "Somos salvos pela graça, mediante a fé em Jesus Cristo.",
)

WARMUP_TARGET_LANGUAGES = [
    "es",
    "fr",
    "de",
    "en",
]

TARGET_LANGUAGE_CODES: dict[str, str] = {
    "es": "spa",
    "fr": "fra",
    "de": "deu",
    "en": "eng",
}

SUPPORTED_SOURCE_LANGUAGES = {
    "pt",
}

SUPPORTED_TARGET_LANGUAGES = set(
    TARGET_LANGUAGE_CODES.keys()
)