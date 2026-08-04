/**
 * LiveTranslate → Speech Engine
 * Faster-Whisper language mapping.
 */

export const SpeechLanguageMap: Record<
  string,
  string
> = {
  en: "en",
  es: "es",
  fr: "fr",
  de: "de",
  it: "it",
  nl: "nl",
  pt: "pt",
  ja: "ja",
  zh: "zh",
  hi: "hi",
  ar: "ar",
  da: "da",
  el: "el",
  fi: "fi",
  he: "he",
  ko: "ko",
  ms: "ms",
  no: "no",
  pl: "pl",
  ru: "ru",
  sv: "sv",
  sw: "sw",
  tr: "tr",

  "pt-BR": "pt",
  "pt-PT": "pt",
};

export function toSpeechLanguage(
  language: string,
): string | undefined {
  const normalizedLanguage =
    language.trim();

  if (
    !normalizedLanguage ||
    normalizedLanguage.toLowerCase() === "auto"
  ) {
    return undefined;
  }

  return (
    SpeechLanguageMap[
      normalizedLanguage
    ] ??
    SpeechLanguageMap[
      normalizedLanguage.toLowerCase()
    ] ??
    normalizedLanguage.toLowerCase()
  );
}