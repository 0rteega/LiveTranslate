from voice_library import get_voice_path


# --------------------------------------------------
# Voice Manager
# --------------------------------------------------
#
# Runtime knows only semantic voice names.
#
# This manager translates Runtime voice requests
# into provider-specific voice identifiers.
#
# It intentionally does NOT return filesystem paths.
#
# The engine decides when it needs to load the
# underlying WAV file.
#
# --------------------------------------------------


def get_language_default_voice(
    language: str,
) -> str:
    """
    Returns the bundled demo voice ID
    for the requested Runtime language.
    """

    if language == "pt":

        return "pt_pt_demo"

    if language == "pt-PT":

        return "pt_pt_demo"

    if language == "pt-BR":

        return "pt_br_demo"

    return f"{language}_demo"


# --------------------------------------------------
# Voice Resolution
# --------------------------------------------------

def resolve_voice_id(
    language: str,
    voice: str,
) -> str | None:
    """
    Resolves a Runtime voice request into
    a provider voice identifier.

    Returns

        None
            Built-in Chatterbox conditionals.

        str
            Bundled voice identifier.
    """

    if voice == "default":

        return None

    if voice == "language_default":

        return get_language_default_voice(
            language
        )

    if voice.endswith("_demo"):

        return voice

    if voice == "speaker":

        raise NotImplementedError(
            "Speaker voice has not been implemented yet."
        )

    if voice == "custom":

        raise NotImplementedError(
            "Custom voices have not been implemented yet."
        )

    raise ValueError(
        f"Unsupported voice '{voice}'."
    )


# --------------------------------------------------
# Convenience
# --------------------------------------------------

def get_voice_file(
    voice_id: str,
):

    return get_voice_path(
        voice_id
    )


# --------------------------------------------------
# Helpers
# --------------------------------------------------

def is_default_voice(
    voice: str,
) -> bool:

    return voice == "default"


def is_language_default_voice(
    voice: str,
) -> bool:

    return voice == "language_default"


def is_demo_voice(
    voice: str,
) -> bool:

    return voice.endswith("_demo")