"""
LiveTranslate - MOSS TTS Provider Schemas
"""

from __future__ import annotations

from pathlib import Path
from typing import Optional

from pydantic import BaseModel, Field, field_validator


class HealthResponse(BaseModel):
    status: str
    provider: str
    version: str
    device: str
    model_loaded: bool


class ProviderInfoResponse(BaseModel):
    provider: str
    version: str
    description: str
    device: str
    model_loaded: bool


class SynthesisRequest(BaseModel):
    text: str = Field(
        ...,
        min_length=1,
        description="Text to synthesize.",
        examples=["Welcome to LiveTranslate."],
    )

    reference_audio_path: Optional[str] = Field(
        default=None,
        description=(
            "Optional local path to reference audio used for voice conditioning."
        ),
        examples=["C:/AI/voices/speaker.wav"],
    )

    temperature: float = Field(
        default=0.8,
        ge=0.0,
        le=2.0,
        description="Sampling temperature. Use 0 for deterministic generation.",
    )

    top_p: float = Field(
        default=0.6,
        gt=0.0,
        le=1.0,
        description="Nucleus sampling probability.",
    )

    top_k: int = Field(
        default=30,
        ge=1,
        le=1024,
        description="Maximum number of candidate tokens considered per step.",
    )

    do_sample: bool = Field(
        default=True,
        description="Whether token generation should use sampling.",
    )

    repetition_penalty: float = Field(
        default=1.1,
        gt=0.0,
        le=5.0,
        description="Penalty applied to recently generated audio tokens.",
    )

    repetition_window: Optional[int] = Field(
        default=50,
        ge=1,
        description="Number of recent generation steps used for repetition control.",
    )

    max_length: int = Field(
        default=5000,
        ge=1,
        le=10000,
        description="Maximum number of generated audio-token frames.",
    )

    @field_validator("text")
    @classmethod
    def validate_text(cls, value: str) -> str:
        normalized = value.strip()

        if not normalized:
            raise ValueError("Text must not be empty or whitespace only.")

        return normalized

    @field_validator("reference_audio_path")
    @classmethod
    def validate_reference_audio_path(
        cls,
        value: Optional[str],
    ) -> Optional[str]:
        if value is None:
            return None

        normalized = value.strip()

        if not normalized:
            return None

        path = Path(normalized).expanduser()

        if not path.exists():
            raise ValueError(
                f"Reference audio file does not exist: {path}"
            )

        if not path.is_file():
            raise ValueError(
                f"Reference audio path is not a file: {path}"
            )

        return str(path.resolve())


class SynthesisResponse(BaseModel):
    provider: str
    output_path: str
    sample_rate: int
    duration_seconds: float
    generation_seconds: float
    real_time_factor: float
    used_reference_audio: bool


class ErrorResponse(BaseModel):
    detail: str