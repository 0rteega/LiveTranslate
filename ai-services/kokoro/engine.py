from kokoro import KPipeline

from voice_result import VoiceResult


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
    # "ko": "j",

    # Portuguese
    "pt": "p",

    # Chinese
    "zh": "z",

    # Dutch (temporary)
    "nl": "a",

    # German (temporary)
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

        print(f"[Kokoro] Loading '{kokoro_language}' pipeline...")

        _PIPELINES[kokoro_language] = KPipeline(
            lang_code=kokoro_language
        )

        print(f"[Kokoro] '{kokoro_language}' pipeline ready.")

    return _PIPELINES[kokoro_language]


# --------------------------------------------------
# Speech synthesis
# --------------------------------------------------

def synthesize(
    text: str,
    language: str,
    model: str,
    voice: str,
) -> VoiceResult:
    """
    Generates speech using Kokoro.

    This engine is responsible only for
    converting text into audio samples.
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

    return VoiceResult(

        samples=audio,

        sample_rate=24000,

        language=language,

        provider="kokoro",

        model=model,

        voice=voice,

    )