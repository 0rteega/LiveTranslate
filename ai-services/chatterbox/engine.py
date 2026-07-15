from pathlib import Path

import torch

from chatterbox.mtl_tts import ChatterboxMultilingualTTS

from voice_manager import resolve_voice
from voice_result import VoiceResult

# --------------------------------------------------
# Model
# --------------------------------------------------

_MODEL: ChatterboxMultilingualTTS | None = None

DEVICE = (
    "cuda"
    if torch.cuda.is_available()
    else "cpu"
)


# --------------------------------------------------
# Model Lifecycle
# --------------------------------------------------

def load_model() -> ChatterboxMultilingualTTS:
    """
    Loads the multilingual Chatterbox model.

    During development we intentionally use
    from_pretrained() so Chatterbox downloads
    the required model automatically.

    In production this will be replaced by
    from_local() after the model is vendored
    into the LiveTranslate repository.
    """

    global _MODEL

    if _MODEL is not None:

        return _MODEL

    print()

    print("----------------------------------------")
    print("Loading Chatterbox Multilingual...")
    print(f"Device : {DEVICE}")
    print("----------------------------------------")

    _MODEL = ChatterboxMultilingualTTS.from_pretrained(
        device=DEVICE,
    )

    print()

    print("----------------------------------------")
    print("Chatterbox Ready")
    print("----------------------------------------")

    return _MODEL


def get_model() -> ChatterboxMultilingualTTS:

    if _MODEL is None:

        return load_model()

    return _MODEL


def unload_model():

    global _MODEL

    _MODEL = None

    if torch.cuda.is_available():

        torch.cuda.empty_cache()


# --------------------------------------------------
# Information
# --------------------------------------------------

def is_loaded() -> bool:

    return _MODEL is not None


def device_name() -> str:

    if DEVICE == "cuda":

        return torch.cuda.get_device_name(0)

    return "CPU"


# --------------------------------------------------
# Speech Synthesis
# --------------------------------------------------

def synthesize(
    text: str,
    language: str,
    model: str,
    voice: str,
) -> VoiceResult:
    """
    Generates multilingual speech.
    """

    chatterbox = get_model()

    audio_prompt = resolve_voice(
        voice=voice,
    )

    kwargs = dict(

        text=text,

        language_id=language,

    )

    if audio_prompt is not None:

        kwargs["audio_prompt_path"] = str(audio_prompt)

    audio = chatterbox.generate(**kwargs)

    return VoiceResult(

        samples=audio.squeeze().cpu().numpy(),

        sample_rate=chatterbox.sr,

        language=language,

        provider="chatterbox",

        model=model,

        voice=voice,

    )