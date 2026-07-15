from pathlib import Path

from voice_library import get_voice_path

# --------------------------------------------------
# Voice Manager
# --------------------------------------------------
#
# Runtime knows only semantic voice names:
#
#     default
#     speaker
#     custom
#     fr_demo
#     pt_br_demo
#
# The Chatterbox provider translates those
# semantic names into reference audio files.
#
# IMPORTANT
#
# "default" does NOT resolve to a WAV file.
#
# It uses the built-in Chatterbox conditionals
# (conds.pt), therefore this manager returns None.
#
# --------------------------------------------------


def resolve_voice(
    voice: str = "default",
) -> Path | None:
    """
    Resolves a Runtime voice request.

    Returns:

        None
            Use Chatterbox built-in voice.

        Path
            Use the specified reference audio.
    """

    # --------------------------------------------------
    # Built-in Chatterbox voice
    # --------------------------------------------------

    if voice == "default":

        return None

    # --------------------------------------------------
    # Bundled demo voices
    # --------------------------------------------------

    if voice.endswith("_demo"):

        return get_voice_path(voice)

    # --------------------------------------------------
    # Future:
    #
    # speaker
    # custom
    # conference
    # cached conditionals
    #
    # --------------------------------------------------

    raise ValueError(
        f"Unsupported voice '{voice}'."
    )


# --------------------------------------------------
# Helpers
# --------------------------------------------------


def is_default_voice(
    voice: str,
) -> bool:

    return voice == "default"


def is_demo_voice(
    voice: str,
) -> bool:

    return voice.endswith("_demo")