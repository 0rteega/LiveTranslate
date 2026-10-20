"""TranslateGemma settings; isolated from OPUS, Whisper and OmniVoice."""
import os
from pathlib import Path

SERVICE_NAME = "LiveTranslate TranslateGemma Translation Service"
PROVIDER = "translategemma"
MODEL_ID = os.getenv("GEMMA_MODEL_ID", "google/translategemma-4b-it")
MODEL_PATH = os.getenv("GEMMA_MODEL_PATH", MODEL_ID)
CACHE_DIR = Path(os.getenv("GEMMA_CACHE_DIR", str(Path(__file__).resolve().parent / "models")))
HOST = os.getenv("GEMMA_HOST", "127.0.0.1")
PORT = int(os.getenv("GEMMA_PORT", "8008"))
DEVICE_INDEX = int(os.getenv("GEMMA_DEVICE_INDEX", "0"))
MAX_NEW_TOKENS = int(os.getenv("GEMMA_MAX_NEW_TOKENS", "256"))
CONTEXT_TOKENS = 2048
MAX_INPUT_TOKENS = CONTEXT_TOKENS - MAX_NEW_TOKENS
LOCAL_FILES_ONLY = os.getenv("GEMMA_LOCAL_FILES_ONLY", "false").lower() == "true"
WARMUP = os.getenv("GEMMA_WARMUP", "true").lower() == "true"
if not 1 <= MAX_NEW_TOKENS < CONTEXT_TOKENS:
    raise ValueError("GEMMA_MAX_NEW_TOKENS must be between 1 and 2047")
