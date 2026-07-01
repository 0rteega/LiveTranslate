from pydantic import BaseModel


class TranscribeRequest(BaseModel):
    audio: str
    mime_type: str = "audio/webm"
    language: str = "pt"


class TranscribeResponse(BaseModel):
    transcript: str
    processing_ms: int


class HealthResponse(BaseModel):
    status: str
    device: str
    model_loaded: bool