from __future__ import annotations

import time

import torch
from torch import nn


def benchmark(
    model: nn.Module,
    x: torch.Tensor,
    iterations: int = 200,
) -> float:
    # Warm up the selected execution path.
    for _ in range(10):
        model(x)

    torch.cuda.synchronize()

    start = time.perf_counter()

    for _ in range(iterations):
        model(x)

    torch.cuda.synchronize()

    return time.perf_counter() - start


def main() -> None:
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA is not available.")

    device = torch.device("cuda")

    print("PyTorch:", torch.__version__)
    print("GPU:", torch.cuda.get_device_name(0))
    print("Available compiler backends:", torch.compiler.list_backends())

    model = nn.Sequential(
        nn.Linear(4096, 4096),
        nn.GELU(),
        nn.Linear(4096, 4096),
    ).to(device).eval()

    x = torch.randn(1, 4096, device=device)

    with torch.inference_mode():
        eager_seconds = benchmark(model, x)

        print("\nCreating compiled model...")

        compiled_model = torch.compile(
            model,
            backend="inductor",

        )

        print("Running compilation/warm-up...")
        compiled_seconds = benchmark(compiled_model, x)

    print("\nResults")
    print(f"Eager:    {eager_seconds:.4f} seconds")
    print(f"Compiled: {compiled_seconds:.4f} seconds")

    if compiled_seconds > 0:
        print(f"Speedup:  {eager_seconds / compiled_seconds:.2f}x")


if __name__ == "__main__":
    main()