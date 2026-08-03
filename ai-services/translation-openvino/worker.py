from __future__ import annotations

import time
from dataclasses import dataclass
from threading import Lock
from typing import Any

from optimum.intel.openvino import OVModelForSeq2SeqLM
from transformers import AutoTokenizer

from config import (
    DEVICE,
    MAX_NEW_TOKENS,
    MODEL_FOLDER,
    MODEL_NAME,
    NUM_BEAMS,
    OV_CONFIG,
)


@dataclass(slots=True)
class WorkerTranslationResult:
    """
    Result produced by one MADLAD translation worker.
    """

    language: str
    text: str
    worker_id: int
    processing_ms: int
    tokenization_ms: int
    inference_ms: int


class TranslationWorker:
    """
    One independently compiled MADLAD OpenVINO model instance.

    A worker can translate into any MADLAD-supported target
    language. Languages are assigned dynamically by the worker
    pool rather than being permanently associated with individual
    workers.

    Each worker processes only one translation job at a time.
    """

    def __init__(
        self,
        worker_id: int,
    ) -> None:
        if worker_id < 1:
            raise ValueError(
                "worker_id must be greater than zero."
            )

        self.worker_id = worker_id

        self._lock = Lock()

        self._tokenizer: Any | None = None

        self._model: OVModelForSeq2SeqLM | None = None

        self._load_seconds = 0.0

        self._load()

    @property
    def load_seconds(self) -> float:
        """
        Return the time required to load and compile this worker.
        """

        return self._load_seconds

    @property
    def ready(self) -> bool:
        """
        Return whether both tokenizer and model are available.
        """

        return (
            self._tokenizer is not None
            and self._model is not None
        )

    def _load(self) -> None:
        """
        Load the verified MADLAD tokenizer and compile one
        independent OpenVINO model instance.
        """

        if not MODEL_FOLDER.exists():
            raise FileNotFoundError(
                "MADLAD model folder does not exist: "
                f"{MODEL_FOLDER}"
            )

        print(
            f"[Translation Worker {self.worker_id}] "
            "Loading tokenizer..."
        )

        tokenizer = self._load_tokenizer()

        print(
            f"[Translation Worker {self.worker_id}] "
            f"Loading MADLAD on {DEVICE}..."
        )

        started_at = time.perf_counter()

        model = OVModelForSeq2SeqLM.from_pretrained(
            MODEL_FOLDER,
            device=DEVICE,
            compile=True,
            ov_config=OV_CONFIG,
        )

        load_seconds = (
            time.perf_counter()
            - started_at
        )

        self._tokenizer = tokenizer

        self._model = model

        self._load_seconds = load_seconds

        print(
            f"[Translation Worker {self.worker_id}] "
            "Ready in "
            f"{load_seconds:.3f} seconds."
        )

    def _load_tokenizer(self) -> Any:
        """
        Load MADLAD's original slow SentencePiece tokenizer.

        The tokenizer artifacts inside the exported OpenVINO folder
        produced incorrect token mappings in production tests. The
        verified tokenizer is therefore loaded from the original
        MADLAD model repository.
        """

        return AutoTokenizer.from_pretrained(
            MODEL_NAME,
            use_fast=False,
        )

    @staticmethod
    def _prepare_text(
        *,
        text: str,
        target_language: str,
    ) -> str:
        """
        Add MADLAD's required target-language prefix.

        Examples:
            <2en> Texto em português.
            <2de> Texto em português.
        """

        normalized_text = text.strip()

        normalized_language = (
            target_language
            .strip()
            .lower()
        )

        if not normalized_text:
            raise ValueError(
                "Translation text cannot be empty."
            )

        if not normalized_language:
            raise ValueError(
                "Target language cannot be empty."
            )

        return (
            f"<2{normalized_language}> "
            f"{normalized_text}"
        )

    def translate(
        self,
        *,
        text: str,
        target_language: str,
    ) -> WorkerTranslationResult:
        """
        Translate one text into one target language.

        The lock guarantees that this model instance handles only
        one generation request at a time. Parallelism is provided
        by the worker pool through multiple independent workers.
        """

        if not self.ready:
            raise RuntimeError(
                f"Translation worker {self.worker_id} "
                "is not ready."
            )

        normalized_language = (
            target_language
            .strip()
            .lower()
        )

        prepared_text = self._prepare_text(
            text=text,
            target_language=normalized_language,
        )

        tokenizer = self._tokenizer

        model = self._model

        if tokenizer is None or model is None:
            raise RuntimeError(
                f"Translation worker {self.worker_id} "
                "was not initialized correctly."
            )

        with self._lock:
            total_started_at = (
                time.perf_counter()
            )

            tokenization_started_at = (
                time.perf_counter()
            )

            encoded = tokenizer(
                prepared_text,
                return_tensors="pt",
                truncation=False,
            )

            tokenization_ms = round(
                (
                    time.perf_counter()
                    - tokenization_started_at
                )
                * 1000
            )

            inference_started_at = (
                time.perf_counter()
            )

            generated_tokens = model.generate(
                **encoded,
                max_new_tokens=MAX_NEW_TOKENS,
                num_beams=NUM_BEAMS,
                do_sample=False,
                use_cache=True,
            )

            inference_ms = round(
                (
                    time.perf_counter()
                    - inference_started_at
                )
                * 1000
            )

            translation = tokenizer.decode(
                generated_tokens[0],
                skip_special_tokens=True,
            ).strip()

            processing_ms = round(
                (
                    time.perf_counter()
                    - total_started_at
                )
                * 1000
            )

        if not translation:
            raise RuntimeError(
                f"Translation worker {self.worker_id} "
                "returned an empty translation for "
                f"language '{normalized_language}'."
            )

        return WorkerTranslationResult(
            language=normalized_language,
            text=translation,
            worker_id=self.worker_id,
            processing_ms=processing_ms,
            tokenization_ms=tokenization_ms,
            inference_ms=inference_ms,
        )