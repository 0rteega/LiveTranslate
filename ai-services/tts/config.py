from pathlib import Path

# --------------------------------------------------
# Service
# --------------------------------------------------

SERVICE_NAME = "TTS"

HOST = "0.0.0.0"
PORT = 8002

# Public URL used by the frontend to retrieve
# generated audio files.
#
# In production this will become something like:
# https://api.livetranslate.app
#
PUBLIC_URL = "http://localhost:8002"

# --------------------------------------------------
# Paths
# --------------------------------------------------

ROOT_DIR = Path(__file__).parent

AUDIO_FOLDER = ROOT_DIR / "audio"
AUDIO_FOLDER.mkdir(exist_ok=True)

GENERATED_FOLDER = ROOT_DIR / "generated"
GENERATED_FOLDER.mkdir(exist_ok=True)

# --------------------------------------------------
# AI Provider
# --------------------------------------------------

PROVIDER_NAME = "Kokoro"

MODEL_NAME = "kokoro-82m"