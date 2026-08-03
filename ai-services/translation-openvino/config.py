from __future__ import annotations

import os
from pathlib import Path


def _get_int(
    name: str,
    default: int,
    *,
    minimum: int | None = None,
) -> int:
    raw_value = os.getenv(name)

    if raw_value is None:
        value = default
    else:
        try:
            value = int(raw_value)
        except ValueError as exc:
            raise ValueError(
                f"Environment variable {name} must be an integer."
            ) from exc

    if minimum is not None and value < minimum:
        raise ValueError(
            f"Environment variable {name} must be at least {minimum}."
        )

    return value


# ---------------------------------------------------------------------------
# Service identity
# ---------------------------------------------------------------------------

SERVICE_NAME = "LiveTranslate OpenVINO Translation Service"

PROVIDER_NAME = "openvino"

MODEL_NAME = os.getenv(
    "OPENVINO_TRANSLATION_MODEL_NAME",
    "OpenVINO/Qwen3-1.7B-int4-ov",
)


# ---------------------------------------------------------------------------
# Network
# ---------------------------------------------------------------------------

HOST = os.getenv(
    "OPENVINO_TRANSLATION_HOST",
    "127.0.0.1",
)

PORT = _get_int(
    "OPENVINO_TRANSLATION_PORT",
    8006,
    minimum=1,
)


# ---------------------------------------------------------------------------
# Model
# ---------------------------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent

MODEL_FOLDER = Path(
    os.getenv(
        "OPENVINO_TRANSLATION_MODEL_FOLDER",
        str(
            BASE_DIR
            / "models"
            / "qwen3-1.7b-int4-ov"
        ),
    )
).resolve()

DEVICE = os.getenv(
    "OPENVINO_TRANSLATION_DEVICE",
    "CPU",
)


# ---------------------------------------------------------------------------
# Generation
# ---------------------------------------------------------------------------

MAX_NEW_TOKENS = _get_int(
    "OPENVINO_TRANSLATION_MAX_NEW_TOKENS",
    96,
    minimum=1,
)

WARMUP_TEXT = os.getenv(
    "OPENVINO_TRANSLATION_WARMUP_TEXT",
    "Hello. This is a LiveTranslate translation warm-up request.",
)

WARMUP_SOURCE_LANGUAGE = os.getenv(
    "OPENVINO_TRANSLATION_WARMUP_SOURCE_LANGUAGE",
    "English",
)

WARMUP_TARGET_LANGUAGE = os.getenv(
    "OPENVINO_TRANSLATION_WARMUP_TARGET_LANGUAGE",
    "Spanish",
)
