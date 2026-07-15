from pathlib import Path

# --------------------------------------------------
# Service
# --------------------------------------------------

SERVICE_NAME = "Chatterbox"

HOST = "0.0.0.0"
PORT = 8003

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

PROVIDER_NAME = "Chatterbox"

MODEL_NAME = "chatterbox-multilingual"

# --------------------------------------------------
# Runtime
# --------------------------------------------------

DEFAULT_DEVICE = "auto"