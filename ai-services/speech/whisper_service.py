from faster_whisper import WhisperModel
from config import MODEL_NAME, DEVICE, COMPUTE_TYPE

import torch
from runtime_config import settings
from runtime_settings import synchronized

_model = None


@synchronized(settings.lock)
def get_model():

    global _model

    if _model is None:

        print("----------------------------------")
        print("Loading Faster Whisper...")

        if DEVICE == "cuda":
            print(f"GPU: {torch.cuda.get_device_name(0)}")

        print(f"Model: {MODEL_NAME}")
        print(f"Device: {DEVICE}")
        print(f"Compute: {COMPUTE_TYPE}")
        print("----------------------------------")

        _model = WhisperModel(
            MODEL_NAME,
            device=DEVICE,
            compute_type=COMPUTE_TYPE,
        )

        print("Whisper loaded successfully.")

    return _model


def is_loaded():

    return _model is not None


def reload_model():
    global _model
    _model = None
    get_model()
