import json

import requests

from config import (
    SGLANG_MODEL,
    SGLANG_OPTIONS,
    SGLANG_URL,
    TRANSLATION_SYSTEM_PROMPT,
)
from providers.base import TranslationProvider


class SGLangProvider(TranslationProvider):
    @property
    def name(self) -> str:
        return "SGLang"

    @property
    def model(self) -> str:
        return SGLANG_MODEL

    @property
    def endpoint(self) -> str:
        return SGLANG_URL

    def translate(
        self,
        text: str,
        source_language: str,
        target_language: str,
    ) -> str:
        response = requests.post(
            f"{SGLANG_URL}/chat/completions",
            json={
                "model": SGLANG_MODEL,
                "temperature": SGLANG_OPTIONS["temperature"],
                "top_p": SGLANG_OPTIONS["top_p"],
                "top_k": SGLANG_OPTIONS["top_k"],
                "max_tokens": SGLANG_OPTIONS["max_tokens"],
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
                "chat_template_kwargs": {
                    "enable_thinking": SGLANG_OPTIONS[
                        "enable_thinking"
                    ],
                },
            },
            timeout=120,
        )

        response.raise_for_status()

        data = response.json()

        content = (
            data.get("choices", [{}])[0]
            .get("message", {})
            .get("content", "{}")
            .strip()
        )

        try:
            parsed = json.loads(content)

            translation = parsed["translation"]

            if not isinstance(translation, str):
                raise TypeError(
                    "The translation field must contain a string."
                )

            return translation.strip()

        except (
            json.JSONDecodeError,
            KeyError,
            TypeError,
        ) as ex:
            print("Invalid JSON returned by SGLang:")
            print(content)

            raise RuntimeError(
                "SGLang returned an invalid translation response."
            ) from ex