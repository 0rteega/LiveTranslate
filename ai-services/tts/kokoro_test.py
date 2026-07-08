from kokoro import KPipeline
import soundfile as sf

pipeline = KPipeline(lang_code="a")

generator = pipeline(
    "Hello Carlos this is me Heart! I am a text to speech model that can generate audio from text. I can speak in different languages and voices. I hope you enjoy listening to me!",
    voice="af_heart",
)

for i, (gs, ps, audio) in enumerate(generator):
    sf.write(f"output_{i}.wav", audio, 24000)

print("Done!")