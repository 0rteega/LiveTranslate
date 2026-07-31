# LiveTranslate OmniVoice Provider

## Environment

- Python 3.12
- PyTorch 2.11.0
- CUDA 13.0
- FlashInfer 0.6.16
- OmniVoice 0.2.1 from pinned local source
- Tested GPU: NVIDIA GeForce RTX 5070 Ti Laptop GPU
- Compute capability: SM 12.0

## CUDA environment

```bash
export CUDA_HOME=/usr/local/cuda-13.0
export CUDA_PATH=/usr/local/cuda-13.0
export PATH="$CUDA_HOME/bin:$PATH"
export LD_LIBRARY_PATH="$CUDA_HOME/lib64:${LD_LIBRARY_PATH:-}"
export CUDA_VERSION=13.0
export FLASHINFER_CUDA_VERSION=13.0


