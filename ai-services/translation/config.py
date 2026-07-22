"""
--------------------------------------------------
Translation Service Configuration
--------------------------------------------------

This file centralizes every configurable aspect
of the Translation Service.

The translator itself should never hardcode:

- provider
- model
- endpoint
- prompt
- generation options
- worker count

This makes benchmarking and tuning much easier.
"""

import os

# --------------------------------------------------
# Translation Provider
# --------------------------------------------------

#
# Active translation provider.
#
# Supported values:
#
# - ollama
# - sglang
#
TRANSLATION_PROVIDER = os.getenv(
    "TRANSLATION_PROVIDER",
    "sglang"
).lower()


# --------------------------------------------------
# SGLang
# --------------------------------------------------

SGLANG_URL = "http://localhost:8005/v1"

SGLANG_MODEL = "Qwen/Qwen3-4B-FP8"

# --------------------------------------------------
# Parallel Translation
# --------------------------------------------------

#
# Number of simultaneous translation jobs.
#
# This can be benchmarked later depending on:
#
# - CPU
# - GPU
# - Provider
# - Model
#
TRANSLATION_WORKERS = 6

# --------------------------------------------------
# Ollama Generation Options
# --------------------------------------------------

#
# Translation should be deterministic.
#
# We prefer:
#
# - speed
# - consistency
#
# instead of creativity.
#

OLLAMA_OPTIONS = {

    # Translation should always be deterministic.
    "temperature": 0,

    # Keep probability focused.
    "top_p": 0.9,

    # Conference sentences are short.
    # No need to allow hundreds of generated tokens.
    "num_predict": 96,

}

# --------------------------------------------------
# SGLang Generation Options
# --------------------------------------------------

SGLANG_OPTIONS = {

    # Deterministic conference translation.
    "temperature": 0.1,

    "top_p": 0.8,

    "top_k": 20,

    "max_tokens": 256,

    "enable_thinking": False,

}

# --------------------------------------------------
# Conference Translation Prompt
# --------------------------------------------------

TRANSLATION_SYSTEM_PROMPT = """
Return ONLY valid JSON.

Format:

{"translation":""}
"""