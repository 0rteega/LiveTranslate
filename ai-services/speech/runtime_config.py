from pathlib import Path
import sys

from pydantic import BaseModel, Field, model_validator

from config import BEAM_SIZE, TEMPERATURE

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "shared"))
from runtime_settings import RuntimeSettings


class VadProfile(BaseModel):
    threshold: float = Field(gt=0, lt=1)
    silenceTimeoutMs: int = Field(ge=0, le=30000)
    preSpeechBufferMs: int = Field(ge=0, le=30000)
    minimumSpeechMs: int = Field(ge=0, le=30000)
    maximumUtteranceMs: int = Field(gt=0, le=30000)

    @model_validator(mode="after")
    def check_durations(self):
        if max(self.minimumSpeechMs, self.silenceTimeoutMs) > self.maximumUtteranceMs:
            raise ValueError("Minimum speech and silence timeout cannot exceed maximum utterance.")
        return self


class SpeechSettings(BaseModel):
    beam_size: int = Field(ge=1, le=32)
    temperature: float = Field(ge=0, le=1)
    # None delegates to DEFAULT_VAD_PROFILE in the operator.
    vad_profile: VadProfile | None = None


settings = RuntimeSettings(
    Path(__file__).with_name("runtime-settings.json"),
    {"beam_size": BEAM_SIZE, "temperature": TEMPERATURE, "vad_profile": None},
    SpeechSettings,
)
