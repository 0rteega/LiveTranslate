from pydantic import BaseModel


class SpeakRequest(BaseModel):
    text: str
    language: str


class HealthResponse(BaseModel):
    status: str
    service: str