"""
--------------------------------------------------
Translation Service Configuration
--------------------------------------------------

This file centralizes every configurable aspect
of the Translation Service.

The translator itself should never hardcode:

- model
- endpoint
- prompt
- generation options
- worker count

This makes benchmarking and tuning much easier.
"""

# --------------------------------------------------
# Ollama
# --------------------------------------------------

OLLAMA_URL = "http://localhost:11434"

MODEL_NAME = "qwen3:14b"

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
# - Ollama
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
# Conference Translation Prompt
# --------------------------------------------------

TRANSLATION_SYSTEM_PROMPT = """
Return ONLY valid JSON.

Format:

{"translation":""}
"""