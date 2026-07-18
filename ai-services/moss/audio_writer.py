"""
LiveTranslate - Audio Writing Utilities

Keeps disk output separate from MOSS inference so the engine can later support
in-memory responses and streaming audio without changing model-generation code.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf
import torch


def write_wav(
    *,
    waveform: Any,
    sample_rate: int,
    output_path: str | Path,
) -> Path:
    """
    Write a mono or multi-channel waveform to a PCM-16 WAV file.

    Accepted waveform shapes:
        [samples]
        [channels, samples]

    Returns:
        Resolved path to the written WAV file.
    """

    if sample_rate <= 0:
        raise ValueError("Sample rate must be greater than zero.")

    path = Path(output_path).expanduser().resolve()
    path.parent.mkdir(parents=True, exist_ok=True)

    audio = _to_numpy(waveform)

    if audio.ndim == 1:
        # SoundFile expects [samples] for mono.
        pass
    elif audio.ndim == 2:
        # Model output uses [channels, samples].
        # SoundFile expects [samples, channels].
        audio = audio.T
    else:
        raise ValueError(
            "Waveform must have shape [samples] or [channels, samples]. "
            f"Received shape: {audio.shape}"
        )

    if audio.size == 0:
        raise ValueError("Cannot write an empty waveform.")

    if not np.isfinite(audio).all():
        raise ValueError("Waveform contains NaN or infinite values.")

    # Prevent clipping before PCM-16 conversion.
    audio = np.clip(audio, -1.0, 1.0)

    sf.write(
        file=str(path),
        data=audio,
        samplerate=sample_rate,
        subtype="PCM_16",
        format="WAV",
    )

    return path


def _to_numpy(waveform: Any) -> np.ndarray:
    """
    Convert a Torch tensor or array-like waveform into contiguous float32 PCM.
    """

    if isinstance(waveform, torch.Tensor):
        waveform = waveform.detach().to(
            device="cpu",
            dtype=torch.float32,
        ).numpy()
    else:
        waveform = np.asarray(waveform, dtype=np.float32)

    return np.ascontiguousarray(waveform)