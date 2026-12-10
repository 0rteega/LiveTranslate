from pathlib import Path
import sys

from pydantic import BaseModel, Field

import config

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "shared"))
from runtime_settings import RuntimeSettings


class TranslationSettings(BaseModel):
    temperature: float = Field(gt=0, le=2)
    top_p: float = Field(gt=0, le=1)
    top_k: int = Field(ge=0, le=1000)
    repetition_penalty: float = Field(gt=0, le=3)


settings = RuntimeSettings(
    Path(__file__).with_name("runtime-settings.json"),
    {"temperature": config.TEMPERATURE, "top_p": config.TOP_P,
     "top_k": config.TOP_K, "repetition_penalty": config.REPETITION_PENALTY},
    TranslationSettings,
)
