from pydantic import BaseModel, Field, field_validator


class TranslateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=12000)
    source_language: str = Field(min_length=2, max_length=16)
    target_languages: list[str] = Field(min_length=1, max_length=16)
    session_id: str | None = None
    session_name: str | None = None
    run_id: str | None = None
    chunk_sequence: int | None = Field(default=None, ge=0)

    @field_validator("text")
    @classmethod
    def clean_text(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("Translation text cannot be empty")
        return value
