/**
 * LiveTranslate → Speech Engine
 * (Faster Whisper)
 */

export const SpeechLanguageMap: Record<string, string> = {
  "en": "en",
  "es": "es",
  "fr": "fr",
  "de": "de",
  "it": "it",
  "nl": "nl",

  "pt-BR": "pt",
  "pt-PT": "pt",

  "auto": "auto",
};

export function toSpeechLanguage(language: string): string {
  return SpeechLanguageMap[language] ?? language;
}