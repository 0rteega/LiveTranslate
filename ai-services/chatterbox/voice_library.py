from pathlib import Path

# --------------------------------------------------
# Voice Library
# --------------------------------------------------
#
# This module contains every bundled reference voice
# shipped with the Chatterbox Provider.
#
# IMPORTANT
#
# Chatterbox already includes a built-in voice
# (conds.pt).
#
# Therefore:
#
#     voice="default"
#
# does NOT resolve to a WAV file.
#
# It uses the built-in Chatterbox conditionals.
#
# The voices defined here are optional reference
# voices used for:
#
# - AI testing
# - Speaker cloning
# - Future Enhanced Mode
#
# --------------------------------------------------

VOICE_FOLDER = Path(__file__).parent / "voices" / "default"

VOICE_LIBRARY = {

    # --------------------------------------------------
    # Built-in Chatterbox Default
    # --------------------------------------------------

    "default": None,

    # --------------------------------------------------
    # Demo Voices
    # --------------------------------------------------

    "ar_demo": "ar_m1.wav",
    "da_demo": "da_m1.wav",
    "de_demo": "de_f1.wav",
    "el_demo": "el_m1.wav",
    "en_demo": "en_f1.wav",
    "es_demo": "es_m1.wav",
    "fi_demo": "fi_m1.wav",
    "fr_demo": "fr_f1.wav",
    "he_demo": "he_m1.wav",
    "hi_demo": "hi_m1.wav",
    "it_demo": "it_m1.wav",
    "ja_demo": "ja_f1.wav",
    "ko_demo": "ko_f1.wav",
    "ms_demo": "ms_f1.wav",
    "nl_demo": "nl_m1.wav",
    "no_demo": "no_f1.wav",
    "pl_demo": "pl_m1.wav",
    "pt_pt_demo": "pt_pt_m1.wav",
    "pt_br_demo": "pt_br_f2.wav",
    "ru_demo": "ru_m1.wav",
    "sv_demo": "sv_f1.wav",
    "sw_demo": "sw_m1.wav",
    "tr_demo": "tr_m1.wav",
    "zh_demo": "zh_f1.wav",

}


# --------------------------------------------------
# Helpers
# --------------------------------------------------

def get_voice_path(voice: str):

    """
    Returns the local reference voice.

    Returns None when using the built-in
    Chatterbox default voice.
    """

    if voice not in VOICE_LIBRARY:

        raise ValueError(
            f"Unknown voice '{voice}'."
        )

    filename = VOICE_LIBRARY[voice]

    if filename is None:

        return None

    path = VOICE_FOLDER / filename

    if not path.exists():

        raise FileNotFoundError(path)

    return path


def get_available_voices():

    return sorted(VOICE_LIBRARY.keys())