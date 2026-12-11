"""Local translation with serialized inference and automatic device selection."""
from pathlib import Path
import sys
from threading import Lock
from time import perf_counter

import config
from translation_output import clean_translation_output

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "shared"))
from inference_device import initialize_model


class TranslationInputError(ValueError):
    pass


def normalize_language(code):
    code = code.strip().replace("_", "-")
    parts = code.split("-")
    if len(parts) > 2 or not parts[0].isalpha() or len(parts[0]) != 2:
        raise TranslationInputError(f"Invalid language code: {code}")
    if len(parts) == 2 and (len(parts[1]) != 2 or not parts[1].isalpha()):
        raise TranslationInputError(f"Invalid regional language code: {code}")
    return parts[0].lower() + ("-" + parts[1].upper() if len(parts) == 2 else "")


def translation_messages(text, source, target):
    return [{"role": "user", "content": [{"type": "text", "text": text,
             "source_lang_code": normalize_language(source),
             "target_lang_code": normalize_language(target)}]}]


def configure_greedy_generation(model):
    """Match existing greedy calls without inheriting sampling-only settings."""
    generation = model.generation_config
    generation.do_sample = False
    generation.temperature = 1.0
    generation.top_p = 1.0
    generation.top_k = 50
    # Match generate()'s existing EOS fallback, preserving all stop tokens.
    if generation.pad_token_id is None:
        eos = generation.eos_token_id
        generation.pad_token_id = eos[0] if isinstance(eos, list) else eos


class Translator:
    def __init__(self):
        self.model = self.processor = self.torch = None
        self.lock = Lock()
        self.load_seconds = None
        self.device = self.precision = None

    @property
    def ready(self):
        return self.model is not None and self.processor is not None

    def load(self, warmup=False):
        import torch
        from transformers import AutoProcessor, Gemma3ForConditionalGeneration, BitsAndBytesConfig
        started = perf_counter()
        processor = AutoProcessor.from_pretrained(config.MODEL_PATH, local_files_only=config.LOCAL_FILES_ONLY, cache_dir=config.CACHE_DIR, use_fast=False)

        def load_on(device):
            options = {}
            dtype = torch.float32
            if device != "cpu":
                with torch.cuda.device(device):
                    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
                options["quantization_config"] = BitsAndBytesConfig(
                    load_in_4bit=True, bnb_4bit_quant_type="nf4",
                    bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=dtype,
                )
            model = Gemma3ForConditionalGeneration.from_pretrained(
                config.MODEL_PATH, device_map={"": device}, dtype=dtype,
                attn_implementation="sdpa", local_files_only=config.LOCAL_FILES_ONLY,
                cache_dir=config.CACHE_DIR, **options,
            ).eval()
            configure_greedy_generation(model)
            processor.tokenizer.padding_side = "left"
            if processor.tokenizer.pad_token_id is None:
                processor.tokenizer.pad_token_id = model.generation_config.pad_token_id
            self.processor, self.model, self.torch = processor, model, torch
            self.device = device
            self.precision = "fp32" if device == "cpu" else "nf4"
            if warmup:
                try:
                    self.translate("Bom dia. Bem-vindos à conferência.", "pt", ["en"])
                except Exception:
                    self.model = self.processor = None
                    self.device = self.precision = None
                    raise

        initialize_model(
            "TranslateGemma", f"cuda:{config.DEVICE_INDEX}", torch.cuda.is_available,
            load_on, torch.cuda.empty_cache,
        )
        self.load_seconds = round(perf_counter() - started, 3)

    @property
    def uses_cuda(self):
        return self.device is not None and self.device.startswith("cuda:")

    def memory(self):
        if not self.ready or not self.uses_cuda:
            return {}
        torch = self.torch
        free, total = torch.cuda.mem_get_info(config.DEVICE_INDEX)
        mb = 1024 * 1024
        return {"allocated_mb": round(torch.cuda.memory_allocated(config.DEVICE_INDEX) / mb, 2),
                "reserved_mb": round(torch.cuda.memory_reserved(config.DEVICE_INDEX) / mb, 2),
                "peak_allocated_mb": round(torch.cuda.max_memory_allocated(config.DEVICE_INDEX) / mb, 2),
                "gpu_free_mb": round(free / mb, 2), "gpu_total_mb": round(total / mb, 2)}

    def translate(self, text, source, targets):
        if not self.ready:
            raise RuntimeError("Translation model is not loaded")
        started = perf_counter()
        source = normalize_language(source)
        targets = list(dict.fromkeys(normalize_language(code) for code in targets))
        with self.lock:
            acquired = perf_counter()
            batch_targets = [target for target in targets if target != source]
            translations = {source: text} if source in targets else {}
            timings, inference, tokenization, generated_tokens = {}, {}, {}, {}
            if source in targets:
                timings[source] = inference[source] = tokenization[source] = 0.0
                generated_tokens[source] = 0
            torch = self.torch
            if self.uses_cuda:
                torch.cuda.reset_peak_memory_stats(config.DEVICE_INDEX)
            if batch_targets:
                token_started = perf_counter()
                try:
                    inputs = self.processor.apply_chat_template(
                        [translation_messages(text, source, target) for target in batch_targets],
                        tokenize=True, padding=True, add_generation_prompt=True,
                        return_dict=True, return_tensors="pt",
                    )
                except (ValueError, TypeError) as error:
                    raise TranslationInputError(str(error)) from error
                # Left-padded decoder-only batches share the same prompt width.
                input_length = inputs["input_ids"].shape[-1]
                if input_length > config.MAX_INPUT_TOKENS:
                    raise TranslationInputError("Input exceeds the model context budget; send a shorter completed sentence")
                tokenization_ms = round((perf_counter() - token_started) * 1000, 2)
                inputs = inputs.to(self.model.device)
                if self.uses_cuda:
                    torch.cuda.synchronize(config.DEVICE_INDEX)
                inference_started = perf_counter()
                with torch.inference_mode():
                    output = self.model.generate(**inputs, max_new_tokens=config.MAX_NEW_TOKENS,
                                                 do_sample=False, num_beams=1, use_cache=True)
                if self.uses_cuda:
                    torch.cuda.synchronize(config.DEVICE_INDEX)
                inference_ms = round((perf_counter() - inference_started) * 1000, 2)
                eos = self.model.generation_config.eos_token_id
                eos = eos if isinstance(eos, list) else [eos]
                for index, target in enumerate(batch_targets):
                    tokens = output[index, input_length:]
                    # Finished rows are padded while longer translations continue.
                    # Count through the first EOS, excluding padding after it.
                    token_ids = tokens.tolist()
                    end = next((i + 1 for i, token in enumerate(token_ids) if token in eos), None)
                    if end is None:
                        raise RuntimeError("Translation reached its token limit; shorten the input or increase GEMMA_MAX_NEW_TOKENS")
                    tokens = tokens[:end]
                    generated_tokens[target] = end
                    translated = clean_translation_output(
                        self.processor.decode(tokens, skip_special_tokens=True), text
                    )
                    if not translated:
                        raise RuntimeError(f"Model returned an empty translation for {target}")
                    translations[target] = translated
                    # These are shared batch durations, not individual GPU timings.
                    tokenization[target] = tokenization_ms
                    inference[target] = inference_ms
                    timings[target] = round(tokenization_ms + inference_ms, 2)
                del output, inputs
            return {"translations": translations, "processing_ms": round((perf_counter() - started) * 1000, 2),
                    "queue_ms": round((acquired - started) * 1000, 2), "batch_size": len(batch_targets),
                    "provider": config.PROVIDER, "model": config.MODEL_ID, "precision": self.precision,
                    "device": self.device, "workers_used": [0],
                    "worker_assignments": {target: 0 for target in targets},
                    "language_processing_ms": timings, "language_inference_ms": inference,
                    "language_tokenization_ms": tokenization, "generated_tokens": generated_tokens,
                    "memory": self.memory()}


translator = Translator()
