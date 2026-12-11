"""Local translation with serialized inference and automatic device selection."""
import json
import logging
from threading import Lock
from time import perf_counter

import config
from runtime_config import settings
from inference_device import initialize_model

logger = logging.getLogger("uvicorn.error")


class TranslationInputError(ValueError):
    pass


def normalize_language(code):
    code = code.strip().replace("_", "-").lower()
    if code in {"pt-br", "pt-pt"}:
        code = "pt"
    if code not in config.LANGUAGES:
        raise TranslationInputError(f"Unsupported language: {code}")
    return code


def translation_messages(text, target):
    return [{"role": "user", "content":
             f"Translate the following text into {config.LANGUAGES[target]}. "
             "Note that you should only output the translated result without any additional explanation:\n"
             + text}]


class Translator:
    def __init__(self):
        self.model = self.tokenizer = self.torch = None
        self.lock = Lock()
        self.load_seconds = None
        self.device = self.precision = None
        self.revision = None

    @property
    def ready(self):
        return self.model is not None and self.tokenizer is not None

    def load(self, warmup=False):
        if not (config.MODEL_PATH / "provisioned.json").is_file():
            raise RuntimeError(f"Local Hy-MT2 snapshot missing at {config.MODEL_PATH}. Run download_model.py once before starting.")
        import torch
        from transformers import AutoTokenizer, AutoModelForCausalLM
        started = perf_counter()
        revision = json.loads((config.MODEL_PATH / "provisioned.json").read_text())["revision"]
        tokenizer = AutoTokenizer.from_pretrained(
            config.MODEL_PATH, local_files_only=True, trust_remote_code=False,
            clean_up_tokenization_spaces=False,
        )
        tokenizer.padding_side = "left"
        if tokenizer.pad_token_id is None:
            tokenizer.pad_token = tokenizer.eos_token

        def load_on(device):
            dtype = torch.bfloat16
            precision = "bf16"
            if device != "cpu":
                with torch.cuda.device(device):
                    bf16 = torch.cuda.is_bf16_supported(including_emulation=False)
                dtype = torch.bfloat16 if bf16 else torch.float16
                precision = "bf16" if bf16 else "fp16"
            logger.info("Loading Hy-MT2 on %s (%s)", device, precision)
            model = AutoModelForCausalLM.from_pretrained(
                config.MODEL_PATH, local_files_only=True, trust_remote_code=False,
                dtype=dtype, device_map={"": device}, attn_implementation="sdpa",
            ).eval()
            model.generation_config.pad_token_id = tokenizer.pad_token_id
            self.revision = revision
            self.tokenizer, self.model, self.torch = tokenizer, model, torch
            self.device = device
            self.precision = precision
            if warmup:
                try:
                    self.translate("Bom dia. Bem-vindos à conferência.", "pt", ["en"])
                except Exception:
                    self.model = self.tokenizer = None
                    self.device = self.precision = None
                    raise

        initialize_model(
            "Hy-MT2", f"cuda:{config.DEVICE_INDEX}", torch.cuda.is_available,
            load_on, torch.cuda.empty_cache,
        )
        self.load_seconds = round(perf_counter() - started, 3)

    def reload(self):
        with self.lock:
            self.model = self.tokenizer = None
            if self.uses_cuda:
                self.torch.cuda.empty_cache()
            self.device = self.precision = None
            return settings.reload(self.load)

    @property
    def uses_cuda(self):
        return self.device is not None and self.device.startswith("cuda:")

    def memory(self):
        if not self.ready or not self.uses_cuda:
            return {}
        cuda = self.torch.cuda
        free, total = cuda.mem_get_info(config.DEVICE_INDEX)
        mb = 1024 * 1024
        return {"allocated_mb": round(cuda.memory_allocated(config.DEVICE_INDEX) / mb, 2),
                "reserved_mb": round(cuda.memory_reserved(config.DEVICE_INDEX) / mb, 2),
                "peak_allocated_mb": round(cuda.max_memory_allocated(config.DEVICE_INDEX) / mb, 2),
                "gpu_free_mb": round(free / mb, 2), "gpu_total_mb": round(total / mb, 2)}

    def translate(self, text, source, targets):
        started = perf_counter()
        source = normalize_language(source)
        # Preserve regional request keys while normalizing the language for inference.
        targets = list(dict.fromkeys(targets))
        normalized = {target: normalize_language(target) for target in targets}
        batch_languages = list(dict.fromkeys(lang for lang in normalized.values() if lang != source))
        if len(batch_languages) > config.MAX_BATCH_SIZE:
            raise TranslationInputError(f"At most {config.MAX_BATCH_SIZE} distinct translation targets per batch")
        if not self.lock.acquire(timeout=config.QUEUE_TIMEOUT):
            raise RuntimeError("Hy-MT2 inference queue is full; try again later")
        try:
            if not self.ready:
                raise RuntimeError("Hy-MT2 model is not loaded")
            acquired = perf_counter()
            options_overrides = settings.active
            translations = {target: text for target, lang in normalized.items() if lang == source}
            counts = {target: 0 for target in translations}
            tokenization_ms = inference_ms = 0.0
            torch = self.torch
            if self.uses_cuda:
                torch.cuda.reset_peak_memory_stats(config.DEVICE_INDEX)
            if batch_languages:
                tick = perf_counter()
                try:
                    inputs = self.tokenizer.apply_chat_template(
                        [translation_messages(text, lang) for lang in batch_languages],
                        tokenize=True, padding=True, truncation=False, add_generation_prompt=True,
                        return_dict=True, return_tensors="pt",
                    )
                except (ValueError, TypeError) as error:
                    raise TranslationInputError(str(error)) from error
                width = inputs["input_ids"].shape[-1]
                if width + config.MAX_NEW_TOKENS > config.CONTEXT_TOKENS:
                    raise TranslationInputError("Input exceeds context budget; send a shorter speech chunk")
                tokenization_ms = round((perf_counter() - tick) * 1000, 2)
                inputs = inputs.to(self.model.device)
                if self.uses_cuda:
                    torch.cuda.synchronize(config.DEVICE_INDEX)
                tick = perf_counter()
                options = dict(max_new_tokens=config.MAX_NEW_TOKENS, do_sample=config.DO_SAMPLE,
                               num_beams=1, repetition_penalty=options_overrides["repetition_penalty"], use_cache=True)
                if config.DO_SAMPLE:
                    options.update(temperature=options_overrides["temperature"], top_p=options_overrides["top_p"], top_k=options_overrides["top_k"])
                with torch.inference_mode():
                    output = self.model.generate(**inputs, **options)
                if self.uses_cuda:
                    torch.cuda.synchronize(config.DEVICE_INDEX)
                inference_ms = round((perf_counter() - tick) * 1000, 2)
                eos = self.model.generation_config.eos_token_id
                eos = eos if isinstance(eos, list) else [eos]
                for index, lang in enumerate(batch_languages):
                    ids = output[index, width:]
                    end = next((i + 1 for i, token in enumerate(ids.tolist()) if token in eos), None)
                    if end is None:
                        raise RuntimeError(f"Translation for {lang} reached its token limit; shorten the speech chunk")
                    translated = self.tokenizer.decode(ids[:end], skip_special_tokens=True).strip()
                    if not translated:
                        raise RuntimeError(f"Empty translation for {lang}")
                    for target in targets:
                        if normalized[target] == lang:
                            translations[target] = translated
                            counts[target] = end
                del output, inputs
            return {"translations": translations, "processing_ms": round((perf_counter() - started) * 1000, 2),
                    "queue_ms": round((acquired - started) * 1000, 2), "batch_size": len(batch_languages),
                    "batch_inference_ms": inference_ms, "batch_tokenization_ms": tokenization_ms,
                    "provider": config.PROVIDER, "model": config.MODEL_ID, "revision": self.revision,
                    "precision": self.precision, "device": self.device, "workers_used": [0],
                    "worker_assignments": {target: 0 for target in targets}, "generated_tokens": counts,
                    "language_processing_ms": {target: tokenization_ms + inference_ms if normalized[target] != source else 0 for target in targets},
                    "language_inference_ms": {target: inference_ms if normalized[target] != source else 0 for target in targets},
                    "language_tokenization_ms": {target: tokenization_ms if normalized[target] != source else 0 for target in targets},
                    "memory": self.memory()}
        finally:
            self.lock.release()


translator = Translator()
