from faster_whisper import WhisperModel
from pathlib import Path
import time

# -------------------------------------------------------
# Configuration
# -------------------------------------------------------

AUDIO_FILE = "/mnt/c/Users/carlo/Downloads/JEZABEL MUDOU DE ESTRATÉGIA - Pastora Tânia Tereza.mp3"

MODEL = "large-v3"

DEVICE = "cuda"

COMPUTE_TYPE = "float16"

LANGUAGE = "pt"

BEAM_SIZE = 8

# -------------------------------------------------------

print("Loading Whisper model...")

model = WhisperModel(
    MODEL,
    device=DEVICE,
    compute_type=COMPUTE_TYPE,
)

print("Model loaded.\n")

start = time.time()

segments, info = model.transcribe(
    AUDIO_FILE,
    language=LANGUAGE,
    beam_size=BEAM_SIZE,
    vad_filter=True,
)

segments = list(segments)

elapsed = time.time() - start

print(f"Language detected : {info.language}")
print(f"Probability       : {info.language_probability:.3f}")
print(f"Segments          : {len(segments)}")
print(f"Elapsed           : {elapsed:.2f}s")

audio = Path(AUDIO_FILE)

txt_file = audio.with_suffix(".txt")
srt_file = audio.with_suffix(".srt")

# -------------------------------------------------------
# TXT
# -------------------------------------------------------

with open(txt_file, "w", encoding="utf-8") as f:

    for seg in segments:
        f.write(seg.text.strip())
        f.write("\n")

# -------------------------------------------------------
# SRT
# -------------------------------------------------------

def fmt(seconds):

    ms = int((seconds % 1) * 1000)

    h = int(seconds // 3600)

    m = int((seconds % 3600) // 60)

    s = int(seconds % 60)

    return f"{h:02}:{m:02}:{s:02},{ms:03}"

with open(srt_file, "w", encoding="utf-8") as f:

    for i, seg in enumerate(segments, start=1):

        f.write(f"{i}\n")

        f.write(
            f"{fmt(seg.start)} --> {fmt(seg.end)}\n"
        )

        f.write(seg.text.strip())

        f.write("\n\n")

print()
print("Done.")
print(txt_file)
print(srt_file)