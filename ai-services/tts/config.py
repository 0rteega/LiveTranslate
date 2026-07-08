from pathlib import Path

SERVICE_NAME = "TTS"

HOST = "0.0.0.0"
PORT = 8002

ROOT_DIR = Path(__file__).parent

MODEL_NAME = "Kokoro"

AUDIO_FOLDER = ROOT_DIR / "audio"

AUDIO_FOLDER.mkdir(exist_ok=True)