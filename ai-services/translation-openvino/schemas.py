from __future__ import annotations

from typing import Any

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
)


class TranslationRequest(BaseModel):
    """
    Request accepted by POST /translate.
    """

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    text: str = Field(
        min_length=1,
        description="Source text to translate.",
        examples=[
            (
                "Guiados pelo Espírito Santo, "
                "demonstrando misericórdia, humildade "
                "e amor uns pelos outros."
            )
        ],
    )

    source_language: str = Field(
        min_length=1,
        description=(
            "Source-language code used for request metadata. "
            "MADLAD detects the source language from the text."
        ),
        examples=["pt"],
    )

    target_languages: list[str] = Field(
        min_length=1,
        description=(
            "Ordered target-language codes. Duplicate and empty "
            "values are removed before translation."
        ),
        examples=[
            [
                "en",
                "fr",
                "de",
            ]
        ],
    )

    session_id: str | None = Field(
        default=None,
        description="Optional LiveTranslate session identifier.",
    )

    session_name: str | None = Field(
        default=None,
        description="Optional human-readable session name.",
    )

    run_id: str | None = Field(
        default=None,
        description=(
            "Optional pipeline or benchmark execution identifier."
        ),
    )

    chunk_sequence: int | None = Field(
        default=None,
        ge=0,
        description=(
            "Optional source audio or transcript chunk sequence."
        ),
    )

    @field_validator("text")
    @classmethod
    def validate_text(
        cls,
        value: str,
    ) -> str:
        normalized = value.strip()

        if not normalized:
            raise ValueError(
                "text cannot be empty."
            )

        return normalized

    @field_validator("source_language")
    @classmethod
    def normalize_source_language(
        cls,
        value: str,
    ) -> str:
        normalized = value.strip().lower()

        if not normalized:
            raise ValueError(
                "source_language cannot be empty."
            )

        return normalized

    @field_validator("target_languages")
    @classmethod
    def normalize_target_languages(
        cls,
        values: list[str],
    ) -> list[str]:
        normalized_languages: list[str] = []
        seen_languages: set[str] = set()

        for value in values:
            normalized = value.strip().lower()

            if not normalized:
                continue

            if normalized in seen_languages:
                continue

            normalized_languages.append(
                normalized,
            )

            seen_languages.add(
                normalized,
            )

        if not normalized_languages:
            raise ValueError(
                "target_languages must contain at least "
                "one non-empty language code."
            )

        return normalized_languages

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


class TranslationResponse(BaseModel):
    """
    Response returned by POST /translate.
    """

    model_config = ConfigDict(
        extra="forbid",
    )

    translations: dict[str, str]

    processing_ms: int = Field(
        ge=0,
    )

    provider: str

    model: str

    precision: str

    device: str

    workers_used: list[int]

    worker_assignments: dict[
        str,
        int,
    ]

    language_processing_ms: dict[
        str,
        int,
    ]

    language_inference_ms: dict[
        str,
        int,
    ]

    language_tokenization_ms: dict[
        str,
        int,
    ]


class HealthResponse(BaseModel):
    """
    Response returned by GET /health.
    """

    model_config = ConfigDict(
        extra="forbid",
    )

    status: str

    service: str

    ready: bool

    provider: str

    model: str

    precision: str

    device: str

    configured_workers: int

    loaded_workers: int

    pool_load_seconds: float | None


class ConfigResponse(BaseModel):
    """
    Response returned by GET /config.
    """

    model_config = ConfigDict(
        extra="forbid",
    )

    service: str

    provider: str

    model: str

    precision: str

    device: str

    host: str

    port: int

    configured_workers: int

    available_cpu_threads: int

    threads_per_worker: int

    max_new_tokens: int

    num_beams: int

    openvino_config: dict[
        str,
        str,
    ]


class MetricsResponse(BaseModel):
    """
    Response returned by GET /metrics.
    """

    model_config = ConfigDict(
        extra="allow",
    )

    requests: int = Field(
        ge=0,
    )

    last_processing_ms: int = Field(
        ge=0,
    )

    average_processing_ms: int | float = Field(
        ge=0,
    )

    fastest_ms: int | float | None = Field(
        default=None,
        ge=0,
    )

    slowest_ms: int | float = Field(
        ge=0,
    )


class LogEntry(BaseModel):
    """
    One in-memory translation-service log entry.
    """

    model_config = ConfigDict(
        extra="allow",
    )

    id: str

    timestamp: str

    service: str

    level: str

    message: str

    sessionId: str | None = None

    sessionName: str | None = None

    runId: str | None = None

    sequence: int | None = None

    durationMs: float | None = None

    metadata: dict[
        str,
        Any,
    ] | None = None


class LogsResponse(BaseModel):
    """
    Response returned by GET /logs.
    """

    model_config = ConfigDict(
        extra="forbid",
    )

    logs: list[
        LogEntry,
    ]

    count: int = Field(
        ge=0,
    )


class ClearLogsResponse(BaseModel):
    """
    Response returned by DELETE /logs.
    """

    model_config = ConfigDict(
        extra="forbid",
    )

    removed: int = Field(
        ge=0,
    )

    remaining: int = Field(
        ge=0,
    )


class ErrorResponse(BaseModel):
    """
    Standard error response.
    """

    model_config = ConfigDict(
        extra="forbid",
    )

    detail: str