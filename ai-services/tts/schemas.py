from pydantic import BaseModel


class SpeakRequest(BaseModel):
    """
    Request received from the Runtime.

    The Runtime is responsible for selecting:
    - provider
    - model
    - voice

    The TTS service is responsible only for
    executing the request.
    """

    text: str

    language: str

    provider: str

    model: str

    voice: str