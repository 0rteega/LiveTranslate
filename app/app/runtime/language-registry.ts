/*
|--------------------------------------------------------------------------
| Runtime Language Registry
|--------------------------------------------------------------------------
|
| This registry is the single source of truth for every listener language
| profile supported by LiveTranslate.
|
| It is used by:
|
| - Operator Console
| - Listener Experience
| - AI Testing
| - Runtime Pipeline
| - Audience Runtime
| - Future Control Center
|
| Runtime language codes remain independent from provider-specific language
| identifiers. For example, Portuguese (Brazil) and Portuguese (Portugal)
| remain distinct listener profiles, while both use "pt" for translation.
|
*/


/* --------------------------------------------------------------------------
 * TTS provider configuration
 * ----------------------------------------------------------------------- */

export interface RuntimeTTSProvider {
  /**
   * TTS provider identifier.
   */
  provider: string;

  /**
   * Provider-specific model identifier.
   */
  model: string;

  /**
   * Semantic voice identifier.
   *
   * OmniVoice resolves this identifier to a local reference WAV file.
   */
  voice?: string;
}


/* --------------------------------------------------------------------------
 * Runtime language
 * ----------------------------------------------------------------------- */

export interface RuntimeLanguage {
  /**
   * Stable LiveTranslate listener-language code.
   *
   * Most values use ISO 639-1 codes. Regional listener profiles may use
   * BCP-47-style codes such as pt-BR and pt-PT.
   */
  code: string;

  /**
   * Language code passed to the translation provider.
   *
   * Both Portuguese profiles use "pt" because MADLAD translates into one
   * Portuguese target language.
   */
  translationCode: string;

  /**
   * Short code displayed in language-selection cards.
   */
  displayCode: string;

  /**
   * English display name.
   */
  name: string;

  /**
   * Language name written in its native form.
   */
  nativeName: string;

  /**
   * Flag used by existing frontend components.
   */
  flag: string;

  /**
   * Current default TTS provider.
   */
  provider: string;

  /**
   * Current default TTS model.
   */
  model: string;

  /**
   * Current default semantic voice identifier.
   */
  voice?: string;

  /**
   * TTS configurations available for this language.
   */
  ttsProviders: RuntimeTTSProvider[];
}


/* --------------------------------------------------------------------------
 * Shared provider definitions
 * ----------------------------------------------------------------------- */

const OMNIVOICE_MODEL =
  "k2-fsa/OmniVoice";

const KOKORO_MODEL =
  "kokoro-82m";


function createOmniVoiceProvider(
  voice: string,
): RuntimeTTSProvider {
  return {
    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice,
  };
}


interface OmniVoiceLanguageOptions {
  code: string;
  translationCode?: string;
  displayCode: string;
  name: string;
  nativeName: string;
  flag: string;
  voice: string;
  additionalProviders?: RuntimeTTSProvider[];
}


function createOmniVoiceLanguage(
  options: OmniVoiceLanguageOptions,
): RuntimeLanguage {
  const {
    code,
    translationCode = code,
    displayCode,
    name,
    nativeName,
    flag,
    voice,
    additionalProviders = [],
  } = options;

  return {
    code,
    translationCode,
    displayCode,
    name,
    nativeName,
    flag,

    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice,

    ttsProviders: [
      createOmniVoiceProvider(voice),
      ...additionalProviders,
    ],
  };
}


/* --------------------------------------------------------------------------
 * Supported Runtime languages
 * ----------------------------------------------------------------------- */

export const LANGUAGES: RuntimeLanguage[] = [
  createOmniVoiceLanguage({
    code: "en",
    displayCode: "GB",
    name: "English",
    nativeName: "English",
    flag: "🇬🇧",
    voice: "en_f1",

    additionalProviders: [
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "af_heart",
      },
    ],
  }),

  createOmniVoiceLanguage({
    code: "es",
    displayCode: "ES",
    name: "Spanish",
    nativeName: "Español",
    flag: "🇪🇸",
    voice: "es_m1",

    additionalProviders: [
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "pf_dora",
      },
    ],
  }),

  createOmniVoiceLanguage({
    code: "fr",
    displayCode: "FR",
    name: "French",
    nativeName: "Français",
    flag: "🇫🇷",
    voice: "fr_f1",

    additionalProviders: [
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "ff_siwis",
      },
    ],
  }),

  createOmniVoiceLanguage({
    code: "de",
    displayCode: "DE",
    name: "German",
    nativeName: "Deutsch",
    flag: "🇩🇪",
    voice: "de_f1",
  }),

  createOmniVoiceLanguage({
    code: "it",
    displayCode: "IT",
    name: "Italian",
    nativeName: "Italiano",
    flag: "🇮🇹",
    voice: "it_m1",

    additionalProviders: [
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "if_sara",
      },
    ],
  }),

  createOmniVoiceLanguage({
    code: "nl",
    displayCode: "NL",
    name: "Dutch",
    nativeName: "Nederlands",
    flag: "🇳🇱",
    voice: "nl_m1",
  }),

  createOmniVoiceLanguage({
    code: "pt-BR",
    translationCode: "pt",
    displayCode: "BR",
    name: "Portuguese (Brazil)",
    nativeName: "Português (Brasil)",
    flag: "🇧🇷",
    voice: "pt_br_f2",

    additionalProviders: [
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "pm_alex",
      },
    ],
  }),

  createOmniVoiceLanguage({
    code: "pt-PT",
    translationCode: "pt",
    displayCode: "PT",
    name: "Portuguese (Portugal)",
    nativeName: "Português (Portugal)",
    flag: "🇵🇹",
    voice: "pt_pt_m1",
  }),

  createOmniVoiceLanguage({
    code: "ja",
    displayCode: "JP",
    name: "Japanese",
    nativeName: "日本語",
    flag: "🇯🇵",
    voice: "ja_f1",

    additionalProviders: [
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "jf_alpha",
      },
    ],
  }),

  createOmniVoiceLanguage({
    code: "zh",
    displayCode: "CN",
    name: "Chinese",
    nativeName: "中文",
    flag: "🇨🇳",
    voice: "zh_f1",

    additionalProviders: [
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "zm_yunjian",
      },
    ],
  }),

  createOmniVoiceLanguage({
    code: "hi",
    displayCode: "IN",
    name: "Hindi",
    nativeName: "हिन्दी",
    flag: "🇮🇳",
    voice: "hi_m1",

    additionalProviders: [
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "hf_beta",
      },
    ],
  }),

  createOmniVoiceLanguage({
    code: "ar",
    displayCode: "AR",
    name: "Arabic",
    nativeName: "العربية",
    flag: "🌐",
    voice: "ar_m1",
  }),

  createOmniVoiceLanguage({
    code: "da",
    displayCode: "DK",
    name: "Danish",
    nativeName: "Dansk",
    flag: "🇩🇰",
    voice: "da_m1",
  }),

  createOmniVoiceLanguage({
    code: "el",
    displayCode: "GR",
    name: "Greek",
    nativeName: "Ελληνικά",
    flag: "🇬🇷",
    voice: "el_m1",
  }),

  createOmniVoiceLanguage({
    code: "fi",
    displayCode: "FI",
    name: "Finnish",
    nativeName: "Suomi",
    flag: "🇫🇮",
    voice: "fi_m1",
  }),

  createOmniVoiceLanguage({
    code: "he",
    displayCode: "IL",
    name: "Hebrew",
    nativeName: "עברית",
    flag: "🇮🇱",
    voice: "he_m1",
  }),

  createOmniVoiceLanguage({
    code: "ko",
    displayCode: "KR",
    name: "Korean",
    nativeName: "한국어",
    flag: "🇰🇷",
    voice: "ko_f1",
  }),

  createOmniVoiceLanguage({
    code: "ms",
    displayCode: "MY",
    name: "Malay",
    nativeName: "Bahasa Melayu",
    flag: "🇲🇾",
    voice: "ms_f1",
  }),

  createOmniVoiceLanguage({
    code: "no",
    displayCode: "NO",
    name: "Norwegian",
    nativeName: "Norsk",
    flag: "🇳🇴",
    voice: "no_f1",
  }),

  createOmniVoiceLanguage({
    code: "pl",
    displayCode: "PL",
    name: "Polish",
    nativeName: "Polski",
    flag: "🇵🇱",
    voice: "pl_m1",
  }),

  createOmniVoiceLanguage({
    code: "ru",
    displayCode: "RU",
    name: "Russian",
    nativeName: "Русский",
    flag: "🇷🇺",
    voice: "ru_m1",
  }),

  createOmniVoiceLanguage({
    code: "sv",
    displayCode: "SE",
    name: "Swedish",
    nativeName: "Svenska",
    flag: "🇸🇪",
    voice: "sv_f1",
  }),

  createOmniVoiceLanguage({
    code: "sw",
    displayCode: "SW",
    name: "Swahili",
    nativeName: "Kiswahili",
    flag: "🌍",
    voice: "sw_m1",
  }),

  createOmniVoiceLanguage({
    code: "tr",
    displayCode: "TR",
    name: "Turkish",
    nativeName: "Türkçe",
    flag: "🇹🇷",
    voice: "tr_m1",
  }),
];


/* --------------------------------------------------------------------------
 * Types
 * ----------------------------------------------------------------------- */

export type RuntimeLanguageCode =
  RuntimeLanguage["code"];


/* --------------------------------------------------------------------------
 * Code normalization
 * ----------------------------------------------------------------------- */

/**
 * Normalize a LiveTranslate listener-language code.
 *
 * Regional Portuguese codes remain distinct.
 */
export function normalizeLanguageCode(
  code: string,
): string {
  const normalizedCode =
    code.trim().toLowerCase();

  if (normalizedCode === "pt-br") {
    return "pt-BR";
  }

  if (normalizedCode === "pt-pt") {
    return "pt-PT";
  }

  return normalizedCode;
}


/* --------------------------------------------------------------------------
 * Language helpers
 * ----------------------------------------------------------------------- */

export function getLanguage(
  code: string,
): RuntimeLanguage | undefined {
  const normalizedCode =
    normalizeLanguageCode(code);

  return LANGUAGES.find(
    (language) =>
      language.code === normalizedCode,
  );
}


export function getLanguageName(
  code: string,
): string {
  return (
    getLanguage(code)?.name ??
    code
  );
}


export function getLanguageNativeName(
  code: string,
): string {
  return (
    getLanguage(code)?.nativeName ??
    code
  );
}


export function getLanguageDisplayCode(
  code: string,
): string {
  return (
    getLanguage(code)?.displayCode ??
    code.toUpperCase()
  );
}


/**
 * Return the provider-neutral translation code.
 *
 * Examples:
 *
 * pt-BR -> pt
 * pt-PT -> pt
 * es    -> es
 */
export function getTranslationCode(
  code: string,
): string {
  return (
    getLanguage(code)?.translationCode ??
    normalizeLanguageCode(code)
  );
}


/* --------------------------------------------------------------------------
 * Default TTS helpers
 * ----------------------------------------------------------------------- */

export function getVoice(
  code: string,
): string | undefined {
  return getLanguage(
    code,
  )?.voice;
}


export function getProvider(
  code: string,
): string | undefined {
  return getLanguage(
    code,
  )?.provider;
}


export function getModel(
  code: string,
): string | undefined {
  return getLanguage(
    code,
  )?.model;
}


/* --------------------------------------------------------------------------
 * Provider-selection helpers
 * ----------------------------------------------------------------------- */

export function getTTSProviders(
  code: string,
): RuntimeTTSProvider[] {
  return (
    getLanguage(code)?.ttsProviders ??
    []
  );
}


export function getTTSProviderConfiguration(
  languageCode: string,
  provider: string,
): RuntimeTTSProvider | undefined {
  const normalizedProvider =
    provider.trim().toLowerCase();

  return getTTSProviders(
    languageCode,
  ).find(
    (configuration) =>
      configuration.provider
        .trim()
        .toLowerCase() ===
      normalizedProvider,
  );
}

/* --------------------------------------------------------------------------
 * Speech helpers
 * ----------------------------------------------------------------------- */


export interface SpeechLanguage {
  code: string;
  displayCode: string;
  name: string;
  nativeName: string;
  flag: string;
}

export const SPEECH_LANGUAGES: SpeechLanguage[] = [
  {
    code: "auto",
    displayCode: "AUTO",
    name: "Automatic",
    nativeName: "Detect automatically",
    flag: "✨",
  },

  {
    code: "en",
    displayCode: "GB",
    name: "English",
    nativeName: "English",
    flag: "🇬🇧",
  },

  {
    code: "es",
    displayCode: "ES",
    name: "Spanish",
    nativeName: "Español",
    flag: "🇪🇸",
  },

  {
    code: "fr",
    displayCode: "FR",
    name: "French",
    nativeName: "Français",
    flag: "🇫🇷",
  },

  {
    code: "de",
    displayCode: "DE",
    name: "German",
    nativeName: "Deutsch",
    flag: "🇩🇪",
  },

  {
    code: "it",
    displayCode: "IT",
    name: "Italian",
    nativeName: "Italiano",
    flag: "🇮🇹",
  },

  {
    code: "nl",
    displayCode: "NL",
    name: "Dutch",
    nativeName: "Nederlands",
    flag: "🇳🇱",
  },

  {
    code: "pt",
    displayCode: "PT",
    name: "Portuguese",
    nativeName: "Português",
    flag: "🇵🇹",
  },

  {
    code: "ja",
    displayCode: "JP",
    name: "Japanese",
    nativeName: "日本語",
    flag: "🇯🇵",
  },

  {
    code: "zh",
    displayCode: "CN",
    name: "Chinese",
    nativeName: "中文",
    flag: "🇨🇳",
  },

  {
    code: "hi",
    displayCode: "IN",
    name: "Hindi",
    nativeName: "हिन्दी",
    flag: "🇮🇳",
  },

  {
    code: "ar",
    displayCode: "AR",
    name: "Arabic",
    nativeName: "العربية",
    flag: "🌐",
  },

  {
    code: "da",
    displayCode: "DK",
    name: "Danish",
    nativeName: "Dansk",
    flag: "🇩🇰",
  },

  {
    code: "el",
    displayCode: "GR",
    name: "Greek",
    nativeName: "Ελληνικά",
    flag: "🇬🇷",
  },

  {
    code: "fi",
    displayCode: "FI",
    name: "Finnish",
    nativeName: "Suomi",
    flag: "🇫🇮",
  },

  {
    code: "he",
    displayCode: "IL",
    name: "Hebrew",
    nativeName: "עברית",
    flag: "🇮🇱",
  },

  {
    code: "ko",
    displayCode: "KR",
    name: "Korean",
    nativeName: "한국어",
    flag: "🇰🇷",
  },

  {
    code: "ms",
    displayCode: "MY",
    name: "Malay",
    nativeName: "Bahasa Melayu",
    flag: "🇲🇾",
  },

  {
    code: "no",
    displayCode: "NO",
    name: "Norwegian",
    nativeName: "Norsk",
    flag: "🇳🇴",
  },

  {
    code: "pl",
    displayCode: "PL",
    name: "Polish",
    nativeName: "Polski",
    flag: "🇵🇱",
  },

  {
    code: "ru",
    displayCode: "RU",
    name: "Russian",
    nativeName: "Русский",
    flag: "🇷🇺",
  },

  {
    code: "sv",
    displayCode: "SE",
    name: "Swedish",
    nativeName: "Svenska",
    flag: "🇸🇪",
  },

  {
    code: "sw",
    displayCode: "SW",
    name: "Swahili",
    nativeName: "Kiswahili",
    flag: "🌍",
  },

  {
    code: "tr",
    displayCode: "TR",
    name: "Turkish",
    nativeName: "Türkçe",
    flag: "🇹🇷",
  },
];