# LiveTranslate Hy-MT2 (local, batched)

Independent `tencent/Hy-MT2-1.8B` service with CUDA and CPU support on **127.0.0.1:8009**. OPUS and Gemma remain independent. Each request translates one source chunk into all requested target languages with **one generation call**. Requests serialize around one model; queue wait and batch inference timings are returned. This is static target batching, not continuous batching between requests.

## Install once

From this directory, with Python 3.12:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install torch==2.11.0 --index-url https://download.pytorch.org/whl/cu130
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python download_model.py
```

The tested Linux/CUDA dependency versions are recorded in `requirements.lock.txt`. To reproduce that environment, install the lock with the CUDA 13.0 PyTorch index available (for example, add `--extra-index-url https://download.pytorch.org/whl/cu130`). The portable requirements are in `requirements.txt`; the lock is platform-specific.

Provisioning resolves the official model to a commit SHA and writes `models/Hy-MT2-1.8B/provisioned.json`. Pass `--revision COMMIT_SHA` to reproduce a particular release. A completed default provisioning run is skipped on subsequent invocations. Interrupted downloads can resume by rerunning the command. Do not run the installer concurrently with the service.

## Run offline

```bash
.venv/bin/python app.py
```

Startup enables Hugging Face offline mode, loads exclusively from `HYMT_MODEL_PATH` (default: this service's `models/Hy-MT2-1.8B`) with `local_files_only=True` and `trust_remote_code=False`. Missing/incomplete weights fail startup; they never trigger a runtime download. No Git checkout or fork is required: native Transformers includes the model architecture. The model and dependencies must be provisioned during installation, not during every launch.

For an OS installer, package the complete model directory, license, provisioning manifest, and platform-specific Python environment/dependency artifacts. Do not copy a WSL virtualenv to Windows: provision platform-appropriate PyTorch wheels. Retain the service's sibling `../shared/websocket_transport.py`. Dependencies and model together take substantially more disk space than model weights alone. Startup prefers CUDA with BF16 or FP16 and falls back to CPU with BF16. For a CPU-only environment, install PyTorch from the CPU wheel index and use the portable `requirements.txt`.

One process only (no multiple workers or reload); another process duplicates model VRAM. Stop unused GPU translation engines before testing; Speech/TTS share GPU memory. BF16 weights alone occupy roughly 4 GB; batches also need activations and KV cache. Latency and peak VRAM must be measured on your machine.

## App connection

Set all three translation variables in `app/.env` to `http://127.0.0.1:8009`:

- `TRANSLATION_SERVICE_URL`
- `NEXT_PUBLIC_TRANSLATION_SERVICE_URL`
- `NEXT_PUBLIC_TRANSLATION_API`

Fully restart the app after changing providers; inherited shell values can override `.env`. The existing AI Testing translation card, conference preparation and live listener-driven translation all use the selected endpoint. The frontend uses the same-origin Next.js WebSocket gateway; it never contacts this Python service directly. There is no per-test provider selector in this change; switch these variables as with OPUS/Gemma.

## Contract and measurements

- `POST /translate`: `text`, `source_language`, `target_languages`, optional session/run/chunk identifiers.
- `GET /health`, `/config`, `/metrics`, `/logs`; `DELETE /logs`.
- `/ws`: existing shared request-ID transport for those endpoints.

Responses retain app-compatible `translations`, `processing_ms`, provider/model/device metadata and worker/language timing fields. Additional fields: `revision`, `batch_size`, `batch_inference_ms`, `batch_tokenization_ms`, `queue_ms`, `generated_tokens`, `memory`.

Per-language timing fields repeat the shared batch durations, not isolated per-language inference. Source-language passthrough reports zero; duplicate normalized targets share inference. Generated token counts include the first EOS and exclude subsequent batch padding. Any empty or truncated output fails the entire request. Languages outside the supported set return 422, including unresolved `auto`; use the speech-detected language. Portuguese regions normalize to Portuguese.

Generation follows Tencent's documented sampling parameters: temperature 0.7, top-p 0.6, top-k 20, repetition penalty 1.05; one beam. For controlled deterministic comparisons set `HYMT_DO_SAMPLE=false`. Sampling outputs vary between runs. Prompt uses full target language names and the official tokenizer chat template without a JSON/system wrapper.

## Settings

`HYMT_HOST`, `HYMT_PORT` (8009), `HYMT_MODEL_PATH`, `HYMT_DEVICE_INDEX` (0), `HYMT_MAX_NEW_TOKENS` (256), `HYMT_CONTEXT_TOKENS` (2048), `HYMT_MAX_BATCH_SIZE` (8), `HYMT_QUEUE_TIMEOUT` (120 seconds), `HYMT_DO_SAMPLE` (true), `HYMT_WARMUP` (true).

Context/token limits are conservative speech-chunk settings, not the model's theoretical maximum. Input is never silently truncated. Excess targets are rejected instead of silently reverting to sequential calls. Startup warms Portuguese → English; conference preparation exercises the configured listener languages in a batch. Capture complete batch latency and queue buildup under continuous speech, not only tokens per second.

## Tests

```bash
.venv/bin/python -m unittest discover -s tests -v
```

Tests use fake models and CPU tensors: batch ordering, EOS/padding, passthrough, unsupported languages, limits, offline loader flags, HTTP contract and WebSocket transport. Real model/GPU smoke tests are separate; save exported results under `benchmarks/results/` (ignored).

## Upstream

- https://huggingface.co/tencent/Hy-MT2-1.8B
- https://huggingface.co/tencent/Hy-MT2-7B

Official model license: Apache-2.0; retain the bundled license when distributing. This provider currently provisions only 1.8B; switching model size requires a deliberate new snapshot/configuration and memory validation.
