from __future__ import annotations

import time
from typing import Any

from optimum.intel.openvino import OVModelForSeq2SeqLM
from transformers import AutoTokenizer

from config import (
    CPU_THREADS,
    DEVICE,
    MAX_NEW_TOKENS,
    MODEL_DIR,
    MODEL_ID,
    NUM_BEAMS,
    LENGTH_PENALTY,
    NO_REPEAT_NGRAM_SIZE,
    EARLY_STOPPING,
    NUM_STREAMS,
    PERFORMANCE_HINT,
    TARGET_LANGUAGE_CODES,
)


class TranslationWorker:
    def __init__(self) -> None:
        self.tokenizer: Any | None = None
        self.model: Any | None = None
        self.load_seconds: float | None = None

    def load(self) -> None:
        started = time.perf_counter()

        self.tokenizer = AutoTokenizer.from_pretrained(
            MODEL_ID,
            use_fast=False,
        )

        ov_config: dict[str, str] = {
            "PERFORMANCE_HINT": PERFORMANCE_HINT,
            "NUM_STREAMS": NUM_STREAMS,
        }

        if DEVICE.startswith("CPU"):
            ov_config["INFERENCE_NUM_THREADS"] = str(
                CPU_THREADS
            )

        if MODEL_DIR.exists():
            self.model = (
                OVModelForSeq2SeqLM.from_pretrained(
                    MODEL_DIR,
                    device=DEVICE,
                    compile=True,
                    ov_config=ov_config,
                )
            )
        else:
            MODEL_DIR.parent.mkdir(
                parents=True,
                exist_ok=True,
            )

            self.model = (
                OVModelForSeq2SeqLM.from_pretrained(
                    MODEL_ID,
                    export=True,
                    device=DEVICE,
                    compile=True,
                    ov_config=ov_config,
                )
            )

            self.model.save_pretrained(
                MODEL_DIR
            )

        self.load_seconds = (
            time.perf_counter() - started
        )

    def translate_batch(
        self,
        *,
        text: str,
        target_languages: list[str],
    ) -> tuple[dict[str, str], float]:
        if self.tokenizer is None or self.model is None:
            raise RuntimeError(
                "Translation worker is not loaded."
            )

        prepared = [
            (
                f">>{TARGET_LANGUAGE_CODES[language]}<< "
                f"{text.strip()}"
            )
            for language in target_languages
        ]

        encoded = self.tokenizer(
            prepared,
            return_tensors="pt",
            padding=True,
            truncation=False,
        )

        started = time.perf_counter()

        generated = self.model.generate(
            **encoded,
            max_new_tokens=MAX_NEW_TOKENS,
            num_beams=NUM_BEAMS,
            length_penalty=LENGTH_PENALTY,
            no_repeat_ngram_size=NO_REPEAT_NGRAM_SIZE,
            early_stopping=EARLY_STOPPING,
            do_sample=False,
            use_cache=True,
        )

        inference_ms = (
            time.perf_counter() - started
        ) * 1000

        decoded = self.tokenizer.batch_decode(
            generated,
            skip_special_tokens=True,
        )

        translations = {
            language: translation.strip()
            for language, translation in zip(
                target_languages,
                decoded,
            )
        }

        return translations, inference_ms
