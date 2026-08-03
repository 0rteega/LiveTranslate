/*
|--------------------------------------------------------------------------
| Runtime Language Registry
|--------------------------------------------------------------------------
|
| This registry defines every language supported by LiveTranslate.
|
| It is the single source of truth used by:
|
| - Operator Console
| - AI Testing
| - Runtime Pipeline
| - Audience Runtime
| - Future Control Center
|
| Runtime languages remain independent from provider-specific language
| identifiers. Speech, Translation, and TTS providers translate these
| Runtime language codes into their own implementations.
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
   * Provider-specific voice.
   *
   * OmniVoice currently uses its standard built-in voice.
   */
  voice?: string;
}


/* --------------------------------------------------------------------------
 * Runtime language
 * ----------------------------------------------------------------------- */

export interface RuntimeLanguage {
  /**
   * ISO 639-1 Runtime language code.
   */
  code: string;

  /**
   * Display name.
   */
  name: string;

  /**
   * Current default TTS provider.
   *
   * These legacy top-level fields remain available so existing Runtime
   * consumers continue working without requiring a larger refactor.
   */
  provider: string;

  /**
   * Current default TTS model.
   */
  model: string;

  /**
   * Current default TTS voice.
   */
  voice?: string;

  /**
   * TTS providers available for this language.
   *
   * The Control Center can later select one of these options and override
   * the top-level default configuration.
   */
  ttsProviders: RuntimeTTSProvider[];
}


/* --------------------------------------------------------------------------
 * Shared TTS provider definitions
 * ----------------------------------------------------------------------- */

const OMNIVOICE_MODEL =
  "k2-fsa/OmniVoice";

const OMNIVOICE_VOICE =
  "standard";

const KOKORO_MODEL =
  "kokoro-82m";


/* --------------------------------------------------------------------------
 * Supported Runtime languages
 * ----------------------------------------------------------------------- */

export const LANGUAGES: RuntimeLanguage[] = [
  {
    code: "en",
    name: "English",

    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice: OMNIVOICE_VOICE,

    ttsProviders: [
      {
        provider: "omnivoice",
        model: OMNIVOICE_MODEL,
        voice: OMNIVOICE_VOICE,
      },
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "af_heart",
      },
    ],
  },

  {
    code: "es",
    name: "Spanish",

    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice: OMNIVOICE_VOICE,

    ttsProviders: [
      {
        provider: "omnivoice",
        model: OMNIVOICE_MODEL,
        voice: OMNIVOICE_VOICE,
      },
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "pf_dora",
      },
    ],
  },

  {
    code: "fr",
    name: "French",

    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice: OMNIVOICE_VOICE,

    ttsProviders: [
      {
        provider: "omnivoice",
        model: OMNIVOICE_MODEL,
        voice: OMNIVOICE_VOICE,
      },
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "ff_siwis",
      },
    ],
  },

  {
    code: "de",
    name: "German",

    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice: OMNIVOICE_VOICE,

    ttsProviders: [
      {
        provider: "omnivoice",
        model: OMNIVOICE_MODEL,
        voice: OMNIVOICE_VOICE,
      },
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "af_heart",
      },
    ],
  },

  {
    code: "it",
    name: "Italian",

    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice: OMNIVOICE_VOICE,

    ttsProviders: [
      {
        provider: "omnivoice",
        model: OMNIVOICE_MODEL,
        voice: OMNIVOICE_VOICE,
      },
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "if_sara",
      },
    ],
  },

  {
    code: "nl",
    name: "Dutch",

    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice: OMNIVOICE_VOICE,

    ttsProviders: [
      {
        provider: "omnivoice",
        model: OMNIVOICE_MODEL,
        voice: OMNIVOICE_VOICE,
      },
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "af_heart",
      },
    ],
  },

  {
    code: "pt",
    name: "Portuguese",

    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice: OMNIVOICE_VOICE,

    ttsProviders: [
      {
        provider: "omnivoice",
        model: OMNIVOICE_MODEL,
        voice: OMNIVOICE_VOICE,
      },
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "pm_alex",
      },
    ],
  },

  {
    code: "ja",
    name: "Japanese",

    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice: OMNIVOICE_VOICE,

    ttsProviders: [
      {
        provider: "omnivoice",
        model: OMNIVOICE_MODEL,
        voice: OMNIVOICE_VOICE,
      },
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "jf_alpha",
      },
    ],
  },

  {
    code: "zh",
    name: "Chinese",

    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice: OMNIVOICE_VOICE,

    ttsProviders: [
      {
        provider: "omnivoice",
        model: OMNIVOICE_MODEL,
        voice: OMNIVOICE_VOICE,
      },
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "zm_yunjian",
      },
    ],
  },

  {
    code: "hi",
    name: "Hindi",

    provider: "omnivoice",
    model: OMNIVOICE_MODEL,
    voice: OMNIVOICE_VOICE,

    ttsProviders: [
      {
        provider: "omnivoice",
        model: OMNIVOICE_MODEL,
        voice: OMNIVOICE_VOICE,
      },
      {
        provider: "kokoro",
        model: KOKORO_MODEL,
        voice: "hf_beta",
      },
    ],
  },
];


/* --------------------------------------------------------------------------
 * Helpers
 * ----------------------------------------------------------------------- */

export function getLanguage(
  code: string,
): RuntimeLanguage | undefined {
  const normalizedCode =
    code.trim().toLowerCase();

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
      configuration.provider.toLowerCase() ===
      normalizedProvider,
  );
}