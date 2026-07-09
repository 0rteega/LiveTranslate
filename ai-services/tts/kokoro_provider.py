import uuid

import soundfile as sf

from kokoro import KPipeline

from config import (
    GENERATED_FOLDER,
    PUBLIC_URL,
)

# --------------------------------------------------
# Kokoro language mapping
#
# Runtime language -> Kokoro language
# --------------------------------------------------

KOKORO_LANGUAGE_CODES = {

    # English
    "en": "a",

    # Spanish
    "es": "e",

    # French
    "fr": "f",

    # Hindi
    "hi": "h",

    # Italian
    "it": "i",

    # Japanese
    "ja": "j",

  # Korean
  # Temporary until native Korean support
  #  "ko": "j",

    # Portuguese
    "pt": "p",

    # Chinese
    "zh": "z",

    # Dutch
    # Temporary
    "nl": "a",

    # German
    # Temporary
    "de": "a",

}

# --------------------------------------------------
# Cached pipelines
# --------------------------------------------------

_PIPELINES = {}


def get_pipeline(language: str):
    """
    Returns a cached Kokoro pipeline
    for the requested Runtime language.
    """

    if language not in KOKORO_LANGUAGE_CODES:

        raise ValueError(
            f"Unsupported language '{language}' "
            "for Kokoro."
        )

    kokoro_language = KOKORO_LANGUAGE_CODES[language]

    if kokoro_language not in _PIPELINES:

        _PIPELINES[kokoro_language] = KPipeline(
            lang_code=kokoro_language
        )

    return _PIPELINES[kokoro_language]


# --------------------------------------------------
# Speech synthesis
# --------------------------------------------------

def synthesize(
    text: str,
    language: str,
    model: str,
    voice: str,
):
    """
    Executes speech synthesis using Kokoro.

    The Runtime already selected:

    - provider
    - model
    - voice

    This provider is responsible only
    for executing the request.
    """

    pipeline = get_pipeline(language)

    generator = pipeline(
        text,
        voice=voice,
    )

    audio = None

    for _, _, samples in generator:

        audio = samples
        break

    if audio is None:

        raise RuntimeError(
            "Kokoro did not generate audio."
        )

    filename = f"{uuid.uuid4()}.wav"

    filepath = GENERATED_FOLDER / filename

    sf.write(
        filepath,
        audio,
        24000,
    )

    return {

        "audio_url": (
            f"{PUBLIC_URL}/generated/{filename}"
        ),

        "language": language,

        "provider": "kokoro",

        "model": model,

        "voice": voice,

    }