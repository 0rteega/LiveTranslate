import logging

import ctranslate2
from faster_whisper import WhisperModel
import numpy as np

from config import MODEL_NAME
from runtime_config import settings
from inference_device import initialize_model
from runtime_settings import synchronized


logger = logging.getLogger(__name__)
_model = None
runtime = (None, None)


def _load_model(device):
    compute_type = "float16" if device == "cuda" else "int8"
    model = WhisperModel(MODEL_NAME, device=device, compute_type=compute_type)
    if device == "cuda":
        # Run inference to catch CUDA libraries that are loaded on first use.
        segments, _ = model.transcribe(
            np.zeros(16000, dtype=np.float32), language="en", beam_size=1,
        )
        list(segments)
    return model, (device, compute_type)


@synchronized(settings.lock)
def get_model():
    global _model, runtime
    if _model is None:
        _model, runtime = initialize_model(
            "Faster Whisper", "cuda",
            lambda: "float16" in ctranslate2.get_supported_compute_types("cuda"),
            _load_model,
        )
        logger.info("Faster Whisper ready on %s (%s)", *runtime)
    return _model


def is_loaded():
    return _model is not None


@synchronized(settings.lock)
def reload_model():
    global _model, runtime
    _model = None
    runtime = (None, None)
    get_model()
