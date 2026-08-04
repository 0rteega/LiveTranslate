import {
  LANGUAGES,
  type RuntimeLanguage,
} from "@/app/runtime/language-registry";


/* --------------------------------------------------------------------------
 * Listener language profiles
 * ----------------------------------------------------------------------- */

/**
 * Languages and regional voice profiles that listeners may select.
 *
 * Portuguese (Brazil) and Portuguese (Portugal) remain separate because
 * they use different OmniVoice reference voices.
 */
export const SUPPORTED_LANGUAGES =
  LANGUAGES.map((language) => ({
    code: language.code,
    name: language.name,
    flag: language.flag,
    nativeName: language.nativeName,
    displayCode: language.displayCode,
    translationCode: language.translationCode,
  }));

export type LanguageCode =
  RuntimeLanguage["code"];

export const LANGUAGE_MAP =
  Object.fromEntries(
    SUPPORTED_LANGUAGES.map(
      (language) => [
        language.code,
        language,
      ],
    ),
  ) as Record<
    string,
    (typeof SUPPORTED_LANGUAGES)[number]
  >;


/* --------------------------------------------------------------------------
 * Speaker transcription languages
 * ----------------------------------------------------------------------- */

export interface SpeechLanguageOption {
  /**
   * Value stored in Session.sourceLanguage.
   */
  code: string;

  /**
   * Short code displayed on the selection card.
   */
  displayCode: string;

  /**
   * English language name.
   */
  name: string;

  /**
   * Native language name or supporting description.
   */
  nativeName: string;

  /**
   * Presentation-only icon.
   */
  flag: string;
}


/**
 * Speaker-language options used when creating a conference.
 *
 * Regional listener profiles are collapsed into one transcription
 * language. For example, both pt-BR and pt-PT become Portuguese (`pt`)
 * because Faster-Whisper transcribes both using the same language code.
 */
const UNIQUE_SPEECH_LANGUAGES =
  Array.from(
    new Map(
      LANGUAGES.map((language) => [
        language.translationCode,
        {
          code: language.translationCode,
          displayCode:
            language.translationCode === "pt"
              ? "PT"
              : language.displayCode,
          name:
            language.translationCode === "pt"
              ? "Portuguese"
              : language.name,
          nativeName:
            language.translationCode === "pt"
              ? "Português"
              : language.nativeName,
          flag:
            language.translationCode === "pt"
              ? "🇵🇹"
              : language.flag,
        } satisfies SpeechLanguageOption,
      ]),
    ).values(),
  );


export const SPEECH_LANGUAGES:
SpeechLanguageOption[] = [
  {
    code: "auto",
    displayCode: "AUTO",
    name: "Automatic",
    nativeName: "Detect automatically",
    flag: "✨",
  },
  ...UNIQUE_SPEECH_LANGUAGES,
];


export const SPEECH_LANGUAGE_MAP =
  Object.fromEntries(
    SPEECH_LANGUAGES.map(
      (language) => [
        language.code,
        language,
      ],
    ),
  ) as Record<
    string,
    SpeechLanguageOption
  >;