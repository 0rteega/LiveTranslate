import json
import requests

from config import (
    MODEL_NAME,
    OLLAMA_URL,
)


def translate_batch(
    text: str,
    source_language: str,
    target_languages: list[dict],
):

    response = requests.post(
        f"{OLLAMA_URL}/api/chat",
        json={
            "model": MODEL_NAME,
            "stream": False,
            "format": "json",
            "messages": [
                {
                    "role": "system",
                    "content": """
You are a professional real-time conference interpreter.

Translate the user's text into ALL requested languages.

Rules:

- Return ONLY valid JSON.
- Do not wrap JSON in markdown.
- Remove filler words.
- Preserve names.
- Preserve brands.
- Preserve technical terms.
- Keep translations short, natural and suitable for conferences.
""",
                },
                {
                    "role": "user",
                    "content": f"""
Translate this text from {source_language}

Target languages:

{chr(10).join(
    f"{lang['code']} ({lang['name']})"
    for lang in target_languages
)}

Text:

{text}
""",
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
        return json.loads(content)

    except Exception:

        print(content)

        return {}