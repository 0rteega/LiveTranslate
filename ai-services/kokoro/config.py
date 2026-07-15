from pathlib import Path

# --------------------------------------------------
# Service
# --------------------------------------------------

SERVICE_NAME = "Kokoro"

HOST = "0.0.0.0"
PORT = 8002

PUBLIC_URL = f"http://localhost:{PORT}"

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