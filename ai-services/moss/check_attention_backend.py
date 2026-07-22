"""
LiveTranslate - Attention Backend Diagnostic

Run from the MOSS provider virtual environment:

    python check_attention_backend.py

This script does not modify the environment or model files. It checks:
- PyTorch and CUDA versions
- GPU capability
- Whether the external flash_attn package is installed
- Whether PyTorch SDPA can execute its native Flash Attention backend
"""

from __future__ import annotations

import importlib.util
import sys
import time

import torch
import torch.nn.functional as F
from torch.nn.attention import SDPBackend, sdpa_kernel


def synchronize() -> None:
    if torch.cuda.is_available():
        torch.cuda.synchronize()


def benchmark_backend(
    name: str,
    backend: SDPBackend,
    query: torch.Tensor,
    key: torch.Tensor,
    value: torch.Tensor,
    *,
    iterations: int = 100,
    warmup: int = 20,
) -> None:
    try:
        with sdpa_kernel(backend):
            for _ in range(warmup):
                F.scaled_dot_product_attention(
                    query,
                    key,
                    value,
                    is_causal=True,
                )

            synchronize()
            started_at = time.perf_counter()

            for _ in range(iterations):
                F.scaled_dot_product_attention(
                    query,
                    key,
                    value,
                    is_causal=True,
                )

            synchronize()
            elapsed = time.perf_counter() - started_at

        print(
            f"{name:<24} supported=yes  "
            f"total={elapsed:.4f}s  "
            f"average={(elapsed * 1000.0 / iterations):.4f}ms"
        )
    except Exception as exc:
        print(
            f"{name:<24} supported=no   "
            f"error={type(exc).__name__}: {exc}"
        )


def main() -> int:
    print("=" * 72)
    print("LiveTranslate Attention Backend Diagnostic")
    print("=" * 72)
    print(f"Python:                    {sys.version.split()[0]}")
    print(f"PyTorch:                   {torch.__version__}")
    print(f"CUDA available:            {torch.cuda.is_available()}")

    if not torch.cuda.is_available():
        print("CUDA is unavailable; GPU attention backends cannot be tested.")
        return 1

    device = torch.device("cuda")
    properties = torch.cuda.get_device_properties(device)
    major, minor = torch.cuda.get_device_capability(device)

    print(f"CUDA runtime:              {torch.version.cuda}")
    print(f"GPU:                       {properties.name}")
    print(f"Compute capability:        {major}.{minor}")
    print(
        "BF16 supported:            "
        f"{torch.cuda.is_bf16_supported()}"
    )

    flash_attn_spec = importlib.util.find_spec("flash_attn")
    print(
        "External flash_attn:        "
        f"{'installed' if flash_attn_spec is not None else 'not installed'}"
    )

    if flash_attn_spec is not None:
        try:
            import flash_attn  # type: ignore

            version = getattr(flash_attn, "__version__", "unknown")
            print(f"External flash_attn version:{version}")
        except Exception as exc:
            print(
                "External flash_attn import: "
                f"failed ({type(exc).__name__}: {exc})"
            )

    print()
    print("Testing PyTorch native SDPA kernels")
    print("-" * 72)

    # Representative causal-attention shape. This is a backend capability
    # diagnostic, not a direct MOSS end-to-end performance benchmark.
    batch_size = 1
    heads = 16
    sequence_length = 512
    head_dimension = 64
    dtype = torch.bfloat16

    query = torch.randn(
        batch_size,
        heads,
        sequence_length,
        head_dimension,
        device=device,
        dtype=dtype,
    )
    key = torch.randn_like(query)
    value = torch.randn_like(query)

    benchmark_backend(
        "PyTorch Flash SDPA",
        SDPBackend.FLASH_ATTENTION,
        query,
        key,
        value,
    )
    benchmark_backend(
        "Memory-efficient SDPA",
        SDPBackend.EFFICIENT_ATTENTION,
        query,
        key,
        value,
    )
    benchmark_backend(
        "Math SDPA",
        SDPBackend.MATH,
        query,
        key,
        value,
    )

    print()
    print("Interpretation")
    print("-" * 72)
    print(
        "If 'PyTorch Flash SDPA' is supported, your current "
        "attn_implementation='sdpa' may already dispatch suitable attention "
        "operations to a fused Flash Attention kernel without installing the "
        "external flash_attn package."
    )
    print(
        "The external flash_attn package is only required for Hugging Face's "
        "attn_implementation='flash_attention_2' path."
    )
    print("=" * 72)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
