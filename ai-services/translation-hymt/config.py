"""Local-only Hy-MT2 provider; downloads are an explicit provisioning step."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SERVICE_NAME = "LiveTranslate Hy-MT2 Translation Service"
PROVIDER = "hymt"
MODEL_ID = "tencent/Hy-MT2-1.8B"
MODEL_PATH = Path(os.getenv("HYMT_MODEL_PATH", str(ROOT / "models" / "Hy-MT2-1.8B"))).resolve()
HOST = os.getenv("HYMT_HOST", "127.0.0.1")
PORT = int(os.getenv("HYMT_PORT", "8009"))
DEVICE_INDEX = int(os.getenv("HYMT_DEVICE_INDEX", "0"))
MAX_NEW_TOKENS = int(os.getenv("HYMT_MAX_NEW_TOKENS", "256"))
CONTEXT_TOKENS = int(os.getenv("HYMT_CONTEXT_TOKENS", "2048"))
MAX_BATCH_SIZE = int(os.getenv("HYMT_MAX_BATCH_SIZE", "8"))
QUEUE_TIMEOUT = float(os.getenv("HYMT_QUEUE_TIMEOUT", "120"))
DO_SAMPLE = os.getenv("HYMT_DO_SAMPLE", "true").lower() == "true"
WARMUP = os.getenv("HYMT_WARMUP", "true").lower() == "true"
TEMPERATURE = 0.7
TOP_P = 0.6
TOP_K = 20
REPETITION_PENALTY = 1.05
if not 0 < MAX_NEW_TOKENS < CONTEXT_TOKENS or MAX_BATCH_SIZE < 1 or QUEUE_TIMEOUT <= 0:
    raise ValueError("Invalid Hy-MT2 context, batch or queue settings")

LANGUAGES = {
    "zh": "Chinese", "en": "English", "fr": "French", "pt": "Portuguese",
    "es": "Spanish", "ja": "Japanese", "tr": "Turkish", "ru": "Russian",
    "ar": "Arabic", "ko": "Korean", "th": "Thai", "it": "Italian",
    "de": "German", "vi": "Vietnamese", "ms": "Malay", "id": "Indonesian",
    "tl": "Filipino", "hi": "Hindi", "zh-hant": "Traditional Chinese",
    "pl": "Polish", "cs": "Czech", "nl": "Dutch", "km": "Khmer",
    "my": "Burmese", "fa": "Persian", "gu": "Gujarati", "ur": "Urdu",
    "te": "Telugu", "mr": "Marathi", "he": "Hebrew", "bn": "Bengali",
    "ta": "Tamil", "uk": "Ukrainian", "bo": "Tibetan", "kk": "Kazakh",
    "mn": "Mongolian", "ug": "Uyghur", "yue": "Cantonese",
}
