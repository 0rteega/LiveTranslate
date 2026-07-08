from fileinput import filename
import time
import uuid
from pathlib import Path

import soundfile as sf
from kokoro import KPipeline


# --------------------------------------------------
# Global Pipeline
# --------------------------------------------------

_pipeline = None


def get_pipeline():

    global _pipeline

    if _pipeline is None:

        print("Loading Kokoro pipeline...")

        _pipeline = KPipeline(lang_code="a")

        print("Kokoro ready.")

    return _pipeline


# --------------------------------------------------
# Speech Synthesis
# --------------------------------------------------

def synthesize(
    text: str,
    language: str,
):

    pipeline = get_pipeline()

    start = time.perf_counter()

    output_dir = Path("generated")

    output_dir.mkdir(exist_ok=True)

    filename = f"{uuid.uuid4()}.wav"

    output_file = output_dir / filename

    generator = pipeline(
        text,
        voice="af_heart",
    )

    for _, _, audio in generator:

        sf.write(
            output_file,
            audio,
            24000,
        )

    elapsed = round(
        (time.perf_counter() - start) * 1000,
        2,
    )

    return {
    "audio_url": f"http://localhost:8002/generated/{filename}",
    "processing_ms": elapsed,
    "language": language,
}