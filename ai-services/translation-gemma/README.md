# LiveTranslate TranslateGemma 4B

Local translation service using Google's `google/translategemma-4b-it` and Transformers. CUDA uses bitsandbytes NF4 (4-bit double quantization). CPU uses FP32 weights. Same HTTP response contract as the OPUS service, plus the shared `/ws` transport. Default port: **8008**, bound to loopback.

## Installation

Use a separate environment so the dependencies of Whisper/OmniVoice stay independent:

```bash
cd ~/livetranslate/ai-services/translation-gemma
python3 -m venv .venv
source .venv/bin/activate
python -m pip install torch==2.11.0 --index-url https://download.pytorch.org/whl/cu130
python -m pip install -r requirements.txt
```

The CUDA 13 PyTorch wheel supports the RTX 5070 Ti setup used here. The driver must support CUDA 13. Model files are downloaded to this service's ignored `models/` directory. Downloading the original weights still requires several GB of disk/network even though inference quantizes them to 4 bits.

Accept the [Google model's license](https://huggingface.co/google/translategemma-4b-it) in your Hugging Face account, then authenticate locally with `hf auth login` if needed. Do not put tokens in source files.

## Start

```bash
cd ~/livetranslate/ai-services/translation-gemma
source .venv/bin/activate
python app.py
```

Startup loads and warms the model before accepting requests. Use one process, without `--workers` or `--reload`, to avoid duplicate GPU models. If CUDA initialization fails or CUDA is unavailable, the service loads the model on CPU with FP32 weights. For CPU-only installation, use the PyTorch CPU wheel index in the install command. Each request batches all distinct target languages into one generation call using left padding. Requests remain serialized; concurrent requests queue and expose `queue_ms`. Larger batches require more GPU memory.

The app sends all target languages in one translation request. Responses include `batch_size` (excluding source-language passthrough). Per-language inference and tokenization timings report shared batch durations, not isolated language costs. `generated_tokens` counts each row through its first end token and excludes subsequent batch padding. The whole request fails if any row is truncated or empty.

Run CPU-only batch regression tests without loading model weights:

```bash
.venv/bin/python test_batch_inference.py
```

After the first complete download, start fully offline:

```bash
GEMMA_LOCAL_FILES_ONLY=true HF_HUB_OFFLINE=1 python app.py
```

Whisper and OmniVoice can remain running. Around 4 GB free VRAM is only a starting estimate: actual loading/inference must fit, and idle measurements do not establish the peak during simultaneous speech/TTS generation.

## App integration

After confirming the service starts, set these existing keys in `app/.env`:

```dotenv
TRANSLATION_SERVICE_URL=http://127.0.0.1:8008
NEXT_PUBLIC_TRANSLATION_SERVICE_URL=http://127.0.0.1:8008
NEXT_PUBLIC_TRANSLATION_API=http://127.0.0.1:8008
```

Restart the frontend with `npm run dev`. The gateway allowlist uses these settings; conference preparation, translation and monitoring use the same service. To restore OPUS, change these values back to port 8007. The implementation does not automatically modify the current `.env`.

## Endpoints

- `GET /health`: readiness, load time and current GPU memory.
- `GET /config`: model, NF4 settings and context limits.
- `GET /metrics`: completed request counts and latency summary.
- `GET /logs`, `DELETE /logs`: session/run-correlated logs.
- `POST /translate`: `text`, `source_language`, `target_languages`, optional session/run/chunk metadata.
- `/ws`: the shared request-ID/base64 protocol used by the application.

Translation uses the [official language-aware chat template](https://huggingface.co/google/translategemma-4b-it#usage), greedy decoding and generated-token-only output. Unsupported languages and oversized inputs return 422; token-limit truncation and GPU errors return 503 instead of incomplete or substituted text. The 2048-token context budget includes template and output. No text is silently truncated.

## Benchmark

With the service running:

```bash
source .venv/bin/activate
python benchmarks/benchmark.py --limit 10 --repeats 2 --concurrency 1
python benchmarks/benchmark.py --limit 10 --repeats 2 --concurrency 3
```

This reuses the existing church translation corpus and sends one language per request over WebSocket. The JSON report contains the actual translations, expected terminology, median/p95 latency, queue time, generation time and GPU memory. Connection setup is included in round-trip time. Keywords are review aids, not a quality score. Read the translations before choosing a replacement for OPUS.

Run the same corpus against OPUS using `--endpoint ws://127.0.0.1:8007/ws`. To assess contention, repeat while the app actively transcribes and synthesizes speech. Loaded-but-idle models alone do not test the final end-to-end audio latency.

## Settings

`GEMMA_MODEL_PATH` can point to a local snapshot; `GEMMA_CACHE_DIR` overrides the download directory. `GEMMA_DEVICE_INDEX` defaults to 0, `GEMMA_MAX_NEW_TOKENS` to 256, `GEMMA_WARMUP` to true. `GEMMA_HOST`/`GEMMA_PORT` control the listener. `GEMMA_MODEL_ID` changes model metadata and the default download ID.

## Checks

```bash
python -m unittest discover -s tests -v
```

`requirements-lock.txt` records the tested environment; its CUDA packages use the CUDA 13 PyTorch index shown above.

The tests validate template construction, decoding, input limits, token-limit errors and route behavior without downloading or loading GPU weights. Real quality and latency are measured by the benchmark.

Known leading English/Portuguese translation preambles (for example, “OK, here's your translation:”) are removed before publication. Ordinary acknowledgments and phrases inside the translation remain intact. Cleanup is skipped when source text explicitly mentions translation, to preserve legitimate spoken content. This is a conservative output filter, not a guarantee against every possible model commentary.
