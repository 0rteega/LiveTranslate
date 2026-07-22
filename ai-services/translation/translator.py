from email.mime import text

from providers.ollama import OllamaProvider
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
import json
import time

import requests
provider = OllamaProvider()

from config import (
    MODEL_NAME,
    OLLAMA_OPTIONS,
    OLLAMA_URL,
    TRANSLATION_SYSTEM_PROMPT,
    TRANSLATION_WORKERS,
)

from metrics import record


# --------------------------------------------------
# Translation Result
# --------------------------------------------------

@dataclass(slots=True)
class TranslationResult:

    language: str

    text: str


# --------------------------------------------------
# Ollama
# --------------------------------------------------

def call_qwen(
    source_language: str,
    target_language: str,
    text: str,
) -> str:
    """
    Executes a single translation request against Ollama.
    """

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
                    "content": f"{source_language}->{target_language}\n\n{text}",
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


# --------------------------------------------------
# Single Translation
# --------------------------------------------------

def translate_language(
    text: str,
    source_language: str,
    target_language: str,
) -> TranslationResult:
    """
    Translates one language.
    """

    translation = provider.translate(
            text=text,
            source_language=source_language,
            target_language=target_language,
        )

    return TranslationResult(
        language=target_language,
        text=translation,
    )


# --------------------------------------------------
# Batch Translation
# --------------------------------------------------

def translate_batch(
    text: str,
    source_language: str,
    target_languages: list[str],
):

    start = time.perf_counter()

    workers = min(
        TRANSLATION_WORKERS,
        len(target_languages),
    )

    with ThreadPoolExecutor(
        max_workers=workers
    ) as executor:

        results = list(

            executor.map(

                lambda language: translate_language(
                    text=text,
                    source_language=source_language,
                    target_language=language,
                ),

                target_languages,

            )

        )

    processing_ms = int(
        (time.perf_counter() - start) * 1000
    )

    record(processing_ms)

    translations = {

        result.language: result.text

        for result in results

    }

    return {

        "translations": translations,

        "processing_ms": processing_ms,

    }