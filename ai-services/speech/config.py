import torch

# ==========================================
# Speech Model
# ==========================================

MODEL_NAME = "large-v3"

# ==========================================
# Transcription Settings
# ==========================================

BEAM_SIZE = 5

TEMPERATURE = 0.0

VAD_ENABLED = True

MIN_SILENCE_DURATION_MS = 300

WORD_TIMESTAMPS = False

# ==========================================
# Hardware
# ==========================================

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

COMPUTE_TYPE = "float16" if DEVICE == "cuda" else "int8"

# ==========================================
# API
# ==========================================

HOST = "0.0.0.0"

PORT = 8000