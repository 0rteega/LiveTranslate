from .kokoro.engine import synthesize as kokoro_synthesize


def synthesize(
    provider: str,
    text: str,
    language: str,
    model: str,
    voice: str,
):
    """
    Routes synthesis requests to the appropriate
    Voice Engine.
    """

    provider = provider.lower()

    if provider == "kokoro":

        return kokoro_synthesize(
            text=text,
            language=language,
            model=model,
            voice=voice,
        )

    raise ValueError(
        f"Unsupported Voice Engine: {provider}"
    )