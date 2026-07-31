from pydantic import BaseModel


class SpeakRequest(BaseModel):
    """
    Request received from the Runtime.

    The Runtime is responsible for selecting:
    - provider
    - model
    - voice

    The Runtime may also provide session context
    used for end-to-end logging and correlation.

    The TTS service is responsible only for
    executing the request.
    """

    text: str

    language: str

    provider: str

    model: str

    voice: str

    session_id: str | None = None

    session_name: str | None = None

    run_id: str | None = None

    chunk_sequence: int | None = None