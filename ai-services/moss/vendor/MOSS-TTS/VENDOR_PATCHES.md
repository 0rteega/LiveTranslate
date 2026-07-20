# MOSS-TTS Vendor Patches

This file records local compatibility changes applied to the vendored MOSS-TTS source used by the LiveTranslate MOSS provider.

Keep this document with the vendored source so the changes can be reviewed and reapplied if the upstream MOSS-TTS snapshot is replaced or updated.

## Vendor location

```text
ai-services/moss/vendor/MOSS-TTS/
```

## Last verified

- Date: 2026-07-20
- Platform: Windows
- Device: NVIDIA CUDA GPU
- Attention backend: SDPA
- Python environment: `ai-services/moss/.venv`

---

## Patch 1: Windows eager-mode fallback

### Purpose

The upstream real-time model may attempt to use `torch.compile` with Triton-backed kernels. Triton is not available in the current Windows environment, so the local implementation falls back to the eager local transformer.

### Expected runtime message

```text
[MossTTSRealtime] Windows detected; using eager local transformer because Triton-backed torch.compile is unavailable.
```

### Reason

Without this fallback, model initialization or inference can fail on Windows when the Triton compiler backend is unavailable.

### Reapply after vendor update

Locate the model compilation or local-transformer initialization path and preserve the following behavior:

- On Windows, do not require Triton-backed `torch.compile`.
- Use the eager local transformer.
- Keep the CUDA model and SDPA attention path enabled.

---

## Patch 2: Do not pass an unset `chunk_duration`

### File

```text
moss_tts_realtime/mossttsrealtime/streaming_mossttsrealtime.py
```

### Class and method

```python
AudioStreamDecoder._decode()
```

### Problem

The decoder previously always called the codec with:

```python
self.codec.decode(
    tokens_t,
    chunk_duration=self.decode_chunk_duration,
)
```

The current Hugging Face MOSS audio-tokenizer implementation treats a supplied non-positive value as invalid:

```text
ValueError: `chunk_duration` must be > 0 when provided.
```

The LiveTranslate streaming wrapper previously used `-1` as a sentinel. The current codec does not accept that convention.

### Local replacement

```python
decode_kwargs = dict(self.decode_kwargs) if self.decode_kwargs else {}

if self.decode_chunk_duration is None:
    decoded = self.codec.decode(
        tokens_t,
        **decode_kwargs,
    )
else:
    decoded = self.codec.decode(
        tokens_t,
        chunk_duration=self.decode_chunk_duration,
        **decode_kwargs,
    )
```

### Additional correction

The original method created `decode_kwargs` but did not pass it to `codec.decode()`. The local patch forwards those keyword arguments in both branches.

### Required wrapper configuration

The LiveTranslate streaming wrapper must construct the decoder with:

```python
decode_chunk_duration=None
```

Do not use:

```python
decode_chunk_duration=-1
```

---

## LiveTranslate-side compatibility changes

The following changes are outside the vendored source but are required by the current integration.

### Correct package import

Use:

```python
from mossttsrealtime.streaming_mossttsrealtime import (
    AudioStreamDecoder,
    MossTTSRealtimeStreamingSession,
    MossTTSRealtimeTextStreamBridge,
)
```

The vendored Python package root is:

```text
vendor/MOSS-TTS/moss_tts_realtime
```

### Reference voice-token shape

The current codec commonly returns encoded voice tokens with this layout:

```text
(codebooks, batch, frames)
```

For a single reference clip, an observed shape is:

```text
(32, 1, 146)
```

Remove the singleton batch dimension before passing the tokens to the MOSS processor or streaming session:

```python
if tokens.ndim == 3 and tokens.shape[1] == 1:
    tokens = tokens.squeeze(1)
elif tokens.ndim == 3 and tokens.shape[0] == 1:
    tokens = tokens.squeeze(0)
```

The resulting shape should be two-dimensional, for example:

```text
(32, 146)
```

---

## Validation command

From:

```text
ai-services/moss
```

run:

```powershell
python streaming_test.py `
  --reference-audio ".\vendor\MOSS-TTS\moss_tts_realtime\audio\prompt_audio1.mp3" `
  --text "This is the first LiveTranslate MOSS streaming test."
```

## Verified baseline result

The first successful Windows CUDA streaming benchmark produced:

```text
Audio chunks:              17
Time to first audio:       7.159 s
Audio duration:            4.080 s
Total wall time:           14.659 s
Real-time factor:          3.593
Peak CUDA allocated:       11.467 GB
Peak CUDA reserved:        11.688 GB
```

Output:

```text
ai-services/moss/cache/outputs/moss-streaming-test.wav
```

These numbers are a functional baseline, not an optimized target. Windows currently uses eager execution rather than the upstream Triton-backed compiled path.

---

## Upgrade checklist

When replacing or updating the vendored MOSS-TTS source:

1. Check whether upstream now supports Windows without Triton.
2. Reapply the eager-mode fallback if still required.
3. Inspect `AudioStreamDecoder._decode()`.
4. Confirm that `chunk_duration` is omitted when its value is `None`.
5. Confirm that `decode_kwargs` are forwarded.
6. Confirm the encoded reference-token layout.
7. Run the validation command.
8. Listen to the generated WAV for continuity, clipping, and voice quality.
9. Record new TTFA, wall time, RTF, and peak GPU memory.
10. Commit the vendor update and compatibility patches together.

---

## Do not edit the Hugging Face cache

The codec implementation may appear in a path similar to:

```text
C:\Users\<user>\.cache\huggingface\modules\transformers_modules\...
```

Do not treat that cache as the authoritative project source and do not rely on manual edits there. Hugging Face can recreate or replace cached modules.

Apply integration fixes in:

- the vendored MOSS-TTS source, or
- the LiveTranslate provider wrapper.

This keeps the project reproducible across machines and clean environments.
