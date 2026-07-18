"""
LiveTranslate - MOSS TTS Provider Configuration
"""

from pathlib import Path
import os

# -----------------------------------------------------------------------------
# Provider Information
# -----------------------------------------------------------------------------

PROVIDER_NAME = "MOSS"
PROVIDER_VERSION = "0.2.0"

# -----------------------------------------------------------------------------
# Network
# -----------------------------------------------------------------------------

HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "8013"))

# -----------------------------------------------------------------------------
# Model Configuration
# -----------------------------------------------------------------------------

MODEL_NAME = os.getenv(
    "MOSS_MODEL",
    "OpenMOSS-Team/MOSS-TTS-Realtime",
)

CODEC_NAME = os.getenv(
    "MOSS_CODEC",
    "OpenMOSS-Team/MOSS-Audio-Tokenizer",
)

# -----------------------------------------------------------------------------
# Paths
# -----------------------------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent

VENDOR_DIR = BASE_DIR / "vendor" / "MOSS-TTS"

CACHE_DIR = BASE_DIR / "cache"
CACHE_DIR.mkdir(exist_ok=True)

LOG_DIR = BASE_DIR / "logs"
LOG_DIR.mkdir(exist_ok=True)

# -----------------------------------------------------------------------------
# Runtime
# -----------------------------------------------------------------------------

DEVICE = os.getenv("DEVICE", "cuda")

USE_WINDOWS_TORCH_COMPILE_WORKAROUND = True

# -----------------------------------------------------------------------------
# Logging
# -----------------------------------------------------------------------------

LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")