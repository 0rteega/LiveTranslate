export const API = {
  speech:
    process.env.NEXT_PUBLIC_SPEECH_API ??
    "http://127.0.0.1:8000",

  translation:
    process.env.NEXT_PUBLIC_TRANSLATION_API ??
    "http://127.0.0.1:8001",
};