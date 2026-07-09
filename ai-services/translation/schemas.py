from pydantic import BaseModel


class TranslateRequest(BaseModel):
    """
    Translation request received from the Runtime.

    The Runtime owns language metadata.

    The Translation Service only receives
    ISO language codes.
    """

    text: str

    source_language: str

    target_languages: list[str]