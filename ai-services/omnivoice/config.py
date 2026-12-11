from __future__ import annotations

from importlib.util import find_spec
import os
from pathlib import Path


# ============================================================================
# Helper functions
# ============================================================================

def _get_bool(name: str, default: bool) -> bool:
    value = os.getenv(name)

    if value is None:
        return default

    normalized = value.strip().lower()

    if normalized in {"1", "true", "yes", "on"}:
        return True

    if normalized in {"0", "false", "no", "off"}:
        return False

    raise ValueError(
        f"Environment variable {name} must be one of: "
        "true, false, 1, 0, yes, no, on, off."
    )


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


# ============================================================================
# API service
# ============================================================================

SERVICE_NAME = os.getenv(
    "OMNIVOICE_SERVICE_NAME",
    "LiveTranslate OmniVoice Service",
)

HOST = os.getenv(
    "OMNIVOICE_HOST",
    "127.0.0.1",
)

PORT = _get_int(
    "OMNIVOICE_PORT",
    8004,
    minimum=1,
)

PUBLIC_URL = os.getenv(
    "OMNIVOICE_PUBLIC_URL",
    f"http://{HOST}:{PORT}",
).rstrip("/")


# ============================================================================
# Provider identity
# ============================================================================

PROVIDER_NAME = "omnivoice"

MODEL_NAME = os.getenv(
    "OMNIVOICE_MODEL_NAME",
    "k2-fsa/OmniVoice",
)

DEFAULT_VOICE = os.getenv(
    "OMNIVOICE_DEFAULT_VOICE",
    "standard",
)


# ============================================================================
# Model execution
# ============================================================================

DEVICE = os.getenv(
    "OMNIVOICE_DEVICE",
    "cuda:0",
)

DTYPE = os.getenv(
    "OMNIVOICE_DTYPE",
    "float16",
)

LOAD_ASR = _get_bool(
    "OMNIVOICE_LOAD_ASR",
    False,
)


# ============================================================================
# Audio generation
# ============================================================================

SAMPLE_RATE = _get_int(
    "OMNIVOICE_SAMPLE_RATE",
    24_000,
    minimum=1,
)

NUM_STEPS = _get_int(
    "OMNIVOICE_NUM_STEPS",
    12,
    minimum=1,
)


# ============================================================================
# FlashInfer performance
# ============================================================================

ENABLE_FLASHINFER = _get_bool(
    "OMNIVOICE_ENABLE_FLASHINFER",
    find_spec("flashinfer") is not None,
)

ENABLE_CUDA_GRAPH = _get_bool(
    "OMNIVOICE_ENABLE_CUDA_GRAPH",
    True,
)

WARMUP_RUNS = _get_int(
    "OMNIVOICE_WARMUP_RUNS",
    3 if ENABLE_FLASHINFER and ENABLE_CUDA_GRAPH else 1,
    minimum=0,
)

WARMUP_TEXT = os.getenv(
    "OMNIVOICE_WARMUP_TEXT",
    "This is the LiveTranslate OmniVoice warm-up.",
)


# ============================================================================
# Application folders
# ============================================================================

BASE_DIR = Path(__file__).resolve().parent


# ============================================================================
# Default reference voices
# ============================================================================

DEFAULT_REFERENCE_FOLDER = Path(
    os.getenv(
        "OMNIVOICE_DEFAULT_REFERENCE_FOLDER",
        str(BASE_DIR / "audio" / "Default"),
    )
).resolve()

DEFAULT_REFERENCE_VOICE = os.getenv(
    "OMNIVOICE_DEFAULT_REFERENCE_VOICE",
    "en_f1",
)

if not DEFAULT_REFERENCE_FOLDER.exists():
    raise FileNotFoundError(
        "OmniVoice default reference folder does not exist: "
        f"{DEFAULT_REFERENCE_FOLDER}"
    )


# ============================================================================
# Generated audio storage
# ============================================================================

GENERATED_FOLDER = Path(
    os.getenv(
        "OMNIVOICE_GENERATED_FOLDER",
        str(BASE_DIR / "generated"),
    )
).resolve()

GENERATED_FOLDER.mkdir(
    parents=True,
    exist_ok=True,
)