/**
 * LiveTranslate → Translation Engine
 * (Qwen)
 */

export const TranslationLanguageMap: Record<string, string> = {
  "en": "en",
  "es": "es",
  "fr": "fr",
  "de": "de",
  "it": "it",
  "nl": "nl",

  "pt-BR": "pt-BR",
  "pt-PT": "pt-PT",

  "auto": "auto",
};

export function toTranslationLanguage(language: string): string {
  return TranslationLanguageMap[language] ?? language;
}