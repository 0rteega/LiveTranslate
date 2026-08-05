from __future__ import annotations

from pydantic import (
    BaseModel,
    Field,
    field_validator,
)

from config import (
    MODEL_NAME,
    PROVIDER_NAME,
)


class SpeakRequest(BaseModel):
    """
    Request received from the Runtime.

    The Runtime is responsible for selecting:

    - provider
    - model
    - voice

    The Runtime may also provide session context used for
    end-to-end logging and correlation.

    The TTS service is responsible only for executing the request.
    """

    text: str = Field(
        min_length=1,
    )

    language: str = Field(
        min_length=1,
    )

    provider: str = Field(
        min_length=1,
    )

    model: str = Field(
        min_length=1,
    )

    voice: str = Field(
        min_length=1,
    )

    session_id: str | None = None

    session_name: str | None = None

    run_id: str | None = None

    chunk_sequence: int | None = Field(
        default=None,
        ge=0,
    )

    @field_validator(
        "text",
        "language",
        "provider",
        "model",
        "voice",
    )
    @classmethod
    def normalize_required_string(
        cls,
        value: str,
    ) -> str:
        normalized = value.strip()

        if not normalized:
            raise ValueError(
                "Value must not be empty."
            )

        return normalized

    @field_validator(
        "session_id",
        "session_name",
        "run_id",
    )
    @classmethod
    def normalize_optional_string(
        cls,
        value: str | None,
    ) -> str | None:
        if value is None:
            return None

        normalized = value.strip()

        return normalized or None


class BatchSpeakItem(BaseModel):
    """
    One synthesis item inside an OmniVoice batch.

    Every item may target a different language and reference voice,
    while all items are executed in one model.generate() call.
    """

    text: str = Field(
        min_length=1,
    )

    language: str = Field(
        min_length=1,
    )

    voice: str = Field(
        min_length=1,
    )

    provider: str = Field(
        default=PROVIDER_NAME,
        min_length=1,
    )

    model: str = Field(
        default=MODEL_NAME,
        min_length=1,
    )

    @field_validator(
        "text",
        "language",
        "voice",
        "provider",
        "model",
    )
    @classmethod
    def normalize_required_string(
        cls,
        value: str,
    ) -> str:
        normalized = value.strip()

        if not normalized:
            raise ValueError(
                "Value must not be empty."
            )

        return normalized


class BatchSpeakRequest(BaseModel):
    """
    Batched OmniVoice request received from the Runtime.

    The batch should contain only the active listener languages
    that currently require generated audio.

    The current experimental provider limit is four items.
    """

    requests: list[
        BatchSpeakItem
    ] = Field(
        min_length=1,
        max_length=4,
    )

    session_id: str | None = None

    session_name: str | None = None

    run_id: str | None = None

    chunk_sequence: int | None = Field(
        default=None,
        ge=0,
    )

    @field_validator(
        "session_id",
        "session_name",
        "run_id",
    )
    @classmethod
    def normalize_optional_string(
        cls,
        value: str | None,
    ) -> str | None:
        if value is None:
            return None

        normalized = value.strip()

        return normalized or None