import json

import requests

from providers.base import TranslationProvider

from config import (
    MODEL_NAME,
    OLLAMA_OPTIONS,
    OLLAMA_URL,
    TRANSLATION_SYSTEM_PROMPT,
)


class OllamaProvider(TranslationProvider):

    @property
    def name(self) -> str:
        return "Ollama"

    @property
    def model(self) -> str:
        return MODEL_NAME

    @property
    def endpoint(self) -> str:
        return OLLAMA_URL

    def translate(
        self,
        text: str,
        source_language: str,
        target_language: str,
    ) -> str:

        response = requests.post(
            f"{OLLAMA_URL}/api/chat",
            json={
                "model": MODEL_NAME,
                "stream": False,
                "think": False,
                "format": "json",
                "options": OLLAMA_OPTIONS,
                "messages": [
                    {
                        "role": "system",
                        "content": TRANSLATION_SYSTEM_PROMPT,
                    },
                    {
                        "role": "user",
                        "content": (
                            f"{source_language}->{target_language}\n\n{text}"
                        ),
                    },
                ],
            },
            timeout=120,
        )

        response.raise_for_status()

        data = response.json()

        content = (
            data.get("message", {})
            .get("content", "{}")
            .strip()
        )

        try:

            parsed = json.loads(content)

            return parsed["translation"]

        except Exception:

            print("Invalid JSON returned by model:")
            print(content)

            raise RuntimeError(
                "Translation model returned invalid JSON."
            )