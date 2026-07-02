from pydantic import BaseModel


class TranslateRequest(BaseModel):
    text: str
    source_language: str
    target_languages: list[dict]


class TranslateResponse(BaseModel):
    success: bool
    translations: dict


class HealthResponse(BaseModel):
    status: str
    service: str