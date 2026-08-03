from __future__ import annotations

import os
from pathlib import Path


# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------

SERVICE_ROOT = Path(__file__).resolve().parent

MODEL_FOLDER = (
    SERVICE_ROOT
    / "models"
    / "madlad400-3b-mt-int8-ov"
)


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

SERVICE_NAME = "LiveTranslate Translation Service"

PROVIDER_NAME = "madlad"

MODEL_NAME = "google/madlad400-3b-mt"

MODEL_PRECISION = "int8"

HOST = os.getenv(
    "TRANSLATION_HOST",
    "0.0.0.0",
)

PORT = int(
    os.getenv(
        "TRANSLATION_PORT",
        "8006",
    )
)


# ---------------------------------------------------------------------------
# OpenVINO
# ---------------------------------------------------------------------------

DEVICE = os.getenv(
    "TRANSLATION_DEVICE",
    "CPU",
)

AVAILABLE_CPU_THREADS = (
    os.cpu_count()
    or 1
)

WORKER_COUNT = max(
    1,
    int(
        os.getenv(
            "TRANSLATION_WORKERS",
            "3",
        )
    ),
)

THREADS_PER_WORKER = max(
    1,
    AVAILABLE_CPU_THREADS
    // WORKER_COUNT,
)

OV_CONFIG = {
    "PERFORMANCE_HINT": "LATENCY",
    "NUM_STREAMS": "1",
    "INFERENCE_NUM_THREADS": str(
        THREADS_PER_WORKER,
    ),
}


# ---------------------------------------------------------------------------
# Generation
# ---------------------------------------------------------------------------

MAX_NEW_TOKENS = max(
    1,
    int(
        os.getenv(
            "TRANSLATION_MAX_NEW_TOKENS",
            "96",
        )
    ),
)

NUM_BEAMS = max(
    1,
    int(
        os.getenv(
            "TRANSLATION_NUM_BEAMS",
            "1",
        )
    ),
)


# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------

LOG_MAX_ENTRIES = max(
    1,
    int(
        os.getenv(
            "TRANSLATION_LOG_MAX_ENTRIES",
            "1000",
        )
    ),
)


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------

if not MODEL_FOLDER.exists():
    raise FileNotFoundError(
        "MADLAD OpenVINO model folder does not exist: "
        f"{MODEL_FOLDER}"
    )