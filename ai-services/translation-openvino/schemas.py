from __future__ import annotations

from typing import Dict, List, Optional

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Translation Request
# ---------------------------------------------------------------------------

class TranslationRequest(BaseModel):
    """
    Translation request received from LiveTranslate.
    """

    text: str = Field(
        min_length=1,
    )

    source_language: str

    target_languages: List[str]

    session_id: Optional[str] = None

    session_name: Optional[str] = None

    run_id: Optional[str] = None

    chunk_sequence: Optional[int] = None


# ---------------------------------------------------------------------------
# Translation Response
# ---------------------------------------------------------------------------

class TranslationResponse(BaseModel):
    """
    Successful translation response.
    """

    success: bool = True

    data: Dict[str, str]


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

class HealthResponse(BaseModel):

    success: bool = True

    data: dict


# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

class ConfigResponse(BaseModel):

    success: bool = True

    data: dict


# ---------------------------------------------------------------------------
# Metrics
# ---------------------------------------------------------------------------

class MetricsResponse(BaseModel):

    success: bool = True

    data: dict