from __future__ import annotations

from pydantic import BaseModel, Field


class TranslateRequest(BaseModel):
    """
    Translation request received from the Runtime.

    The Runtime owns session state, listener state, language metadata,
    and chunk sequencing.

    The Translation Service remains conference-agnostic and only uses
    the supplied context for request correlation and structured logs.
    """

    text: str = Field(
        ...,
        min_length=1,
        description="Source text to translate.",
    )

    source_language: str = Field(
        ...,
        min_length=2,
        description="ISO language code of the source text.",
    )

    target_languages: list[str] = Field(
        ...,
        min_length=1,
        description="ISO language codes requested by the Runtime.",
    )

    session_id: str | None = Field(
        default=None,
        description="Stable conference session identifier.",
    )

    session_name: str | None = Field(
        default=None,
        description="Human-readable conference session name.",
    )

    run_id: str | None = Field(
        default=None,
        description=(
            "Identifier for one start-to-stop execution of a session."
        ),
    )

    chunk_sequence: int | None = Field(
        default=None,
        ge=1,
        description=(
            "Audio chunk sequence supplied by the Runtime."
        ),
    )