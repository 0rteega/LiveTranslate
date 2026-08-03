from __future__ import annotations

import re
import time
from threading import Lock

import openvino_genai as ov_genai

from config import (
    DEVICE,
    MAX_NEW_TOKENS,
    MODEL_FOLDER,
    MODEL_NAME,
)


_PIPELINE: ov_genai.LLMPipeline | None = None
_PIPELINE_LOCK = Lock()

_MODEL_LOAD_SECONDS: float | None = None


def _strip_thinking(
    text: str,
) -> str:
    """
    Removes Qwen thinking blocks if they are emitted
    despite non-thinking mode being requested.
    """

    cleaned = re.sub(
        r"<think>.*?</think>",
        "",
        text,
        flags=re.DOTALL | re.IGNORECASE,
    )

    cleaned = cleaned.replace(
        "<think>",
        "",
    )

    cleaned = cleaned.replace(
        "</think>",
        "",
    )

    return cleaned.strip()


def _build_messages(
    *,
    text: str,
    source_language: str,
    target_language: str,
) -> list[dict[str, str]]:
    """
    Builds the chat conversation expected by Qwen3.
    """

    system_message = (
        "You are a professional real-time conference translator. "
        "Translate accurately and concisely. "
        "Return only the translated text. "
        "Never explain, analyze, summarize, or reveal reasoning."
    )

    user_message = (
        f"Translate the text below from "
        f"{source_language} to {target_language}.\n"
        "Return only the translation.\n\n"
        f"{text}\n\n"
        "/no_think"
    )

    return [
        {
            "role": "system",
            "content": system_message,
        },
        {
            "role": "user",
            "content": user_message,
        },
    ]


def get_pipeline() -> ov_genai.LLMPipeline:
    """
    Loads and caches the OpenVINO GenAI pipeline.
    """

    global _PIPELINE
    global _MODEL_LOAD_SECONDS

    if _PIPELINE is not None:
        return _PIPELINE

    with _PIPELINE_LOCK:
        if _PIPELINE is not None:
            return _PIPELINE

        if not MODEL_FOLDER.exists():
            raise FileNotFoundError(
                "OpenVINO model folder does not exist: "
                f"{MODEL_FOLDER}"
            )

        print(
            "[OpenVINO Translation] Loading "
            f"{MODEL_NAME} on {DEVICE}..."
        )

        started_at = time.perf_counter()

        pipeline = ov_genai.LLMPipeline(
            str(MODEL_FOLDER),
            DEVICE,
        )

        _MODEL_LOAD_SECONDS = (
            time.perf_counter()
            - started_at
        )

        _PIPELINE = pipeline

        print(
            "[OpenVINO Translation] Model ready "
            f"in {_MODEL_LOAD_SECONDS:.3f} seconds."
        )

        return _PIPELINE


def get_model_load_seconds() -> float | None:
    """
    Returns the cached model-load duration.
    """

    return _MODEL_LOAD_SECONDS


def translate_one(
    *,
    text: str,
    source_language: str,
    target_language: str,
) -> str:
    """
    Translates one text into one target language
    using Qwen3 non-thinking mode.
    """

    normalized_text = text.strip()

    if not normalized_text:
        raise ValueError(
            "Translation text cannot be empty."
        )

    pipeline = get_pipeline()

    tokenizer = pipeline.get_tokenizer()

    messages = _build_messages(
        text=normalized_text,
        source_language=source_language,
        target_language=target_language,
    )

    prompt = tokenizer.apply_chat_template(
        messages,
        add_generation_prompt=True,
        extra_context={
            "enable_thinking": False,
        },
    )

    generation_config = (
        ov_genai.GenerationConfig()
    )

    generation_config.max_new_tokens = (
        MAX_NEW_TOKENS
    )

    generation_config.do_sample = False

    started_at = time.perf_counter()

    result = pipeline.generate(
        prompt,
        generation_config,
    )

    generation_seconds = (
        time.perf_counter()
        - started_at
    )

    translated_text = _strip_thinking(
        str(result)
    )

    if not translated_text:
        raise RuntimeError(
            "OpenVINO returned an empty translation."
        )

    print(
        "[OpenVINO Translation] "
        f"{source_language} -> {target_language} "
        "completed in "
        f"{generation_seconds:.3f} seconds."
    )

    return translated_text