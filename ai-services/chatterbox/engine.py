from copy import deepcopy

import torch

from vendor.chatterbox.chatterbox.mtl_tts import (
    ChatterboxMultilingualTTS,
    Conditionals,
)

from voice_manager import (
    resolve_voice_id,
    get_voice_file,
)

from voice_result import VoiceResult


# --------------------------------------------------
# Model
# --------------------------------------------------

_MODEL: ChatterboxMultilingualTTS | None = None

# Immutable copy of Chatterbox's built-in conds.pt.
#
# Chatterbox overwrites self.conds whenever
# prepare_conditionals() is called.
#
# We preserve a pristine copy so the Runtime
# "default" voice always behaves deterministically.
#
_BUILTIN_CONDS: Conditionals | None = None


DEVICE = (
    "cuda"
    if torch.cuda.is_available()
    else "cpu"
)


# --------------------------------------------------
# Model Lifecycle
# --------------------------------------------------

def load_model() -> ChatterboxMultilingualTTS:

    global _MODEL
    global _BUILTIN_CONDS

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

    # --------------------------------------------------
    # Preserve built-in conditionals
    # --------------------------------------------------

    if _MODEL.conds is None:

        raise RuntimeError(
            "Chatterbox did not load builtin conditionals."
        )

    _BUILTIN_CONDS = deepcopy(
        _MODEL.conds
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
    global _BUILTIN_CONDS

    _MODEL = None
    _BUILTIN_CONDS = None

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
# Voice Preparation
# --------------------------------------------------

def _prepare_voice(
    chatterbox: ChatterboxMultilingualTTS,
    language: str,
    voice: str,
):

    global _BUILTIN_CONDS

    voice_id = resolve_voice_id(
        language=language,
        voice=voice,
    )

    # --------------------------------------------------
    # Built-in Chatterbox voice
    # --------------------------------------------------

    if voice_id is None:

        chatterbox.conds = deepcopy(
            _BUILTIN_CONDS
        )

        return

    # --------------------------------------------------
    # Language bundled voice
    # --------------------------------------------------

    wav = get_voice_file(
        voice_id
    )

    chatterbox.prepare_conditionals(
        wav,
    )
    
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

    Runtime responsibilities:

    - ensure correct voice conditioning
    - execute inference
    - normalize the response
    """

    chatterbox = get_model()

    # --------------------------------------------------
    # Prepare conditioning
    # --------------------------------------------------

    _prepare_voice(
        chatterbox=chatterbox,
        language=language,
        voice=voice,
    )

    # --------------------------------------------------
    # Generate audio
    # --------------------------------------------------

    audio = chatterbox.generate(

        text=text,

        language_id=language,

    )

    # --------------------------------------------------
    # Response
    # --------------------------------------------------

    return VoiceResult(

        samples=audio.squeeze().cpu().numpy(),

        sample_rate=chatterbox.sr,

        language=language,

        provider="chatterbox",

        model=model,

        voice=voice,

    )