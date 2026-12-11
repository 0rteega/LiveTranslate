"""Initialize a local inference backend with a CPU fallback."""
import gc
import logging
import os


logger = logging.getLogger(__name__)


def initialize_model(name, gpu_device, gpu_available, load, clear_gpu_cache=None):
    if os.getenv("LIVETRANSLATE_DEVICE", "auto").strip().lower() != "cpu" and gpu_device:
        try:
            if gpu_available():
                return load(gpu_device)
            logger.info("%s: CUDA unavailable, using CPU", name)
        except Exception as error:
            logger.warning("%s: CUDA initialization failed, retrying on CPU: %s", name, error)
            # Collect after the exception scope releases the failed model's traceback.
        else:
            return load("cpu")
        gc.collect()
        if clear_gpu_cache is not None:
            try:
                clear_gpu_cache()
            except Exception:
                logger.debug("%s: could not clear CUDA cache", name, exc_info=True)
    return load("cpu")
