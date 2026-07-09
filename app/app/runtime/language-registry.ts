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
| AI providers (Kokoro, Azure, etc.) are responsible for translating
| these Runtime languages into provider-specific implementations.
|
*/

export interface RuntimeLanguage {

  /**
   * ISO 639-1 language code
   */
  code: string;

  /**
   * Display name
   */
  name: string;

  /**
   * Default TTS provider
   */
  provider: string;

  /**
   * Default TTS model
   */
  model: string;

  /**
   * Default voice
   */
  voice: string;

}

export const LANGUAGES: RuntimeLanguage[] = [

  {
    code: "en",
    name: "English",
    provider: "kokoro",
    model: "kokoro-82m",
    voice: "af_heart",
  },

  {
    code: "es",
    name: "Spanish",
    provider: "kokoro",
    model: "kokoro-82m",
    voice: "pf_dora",
  },

  {
    code: "fr",
    name: "French",
    provider: "kokoro",
    model: "kokoro-82m",
    voice: "ff_siwis",
  },

  {
    code: "de",
    name: "German",
    provider: "kokoro",
    model: "kokoro-82m",
    voice: "af_heart", // temporary
  },

  {
    code: "it",
    name: "Italian",
    provider: "kokoro",
    model: "kokoro-82m",
    voice: "if_sara",
  },

  {
    code: "nl",
    name: "Dutch",
    provider: "kokoro",
    model: "kokoro-82m",
    voice: "af_heart", // temporary
  },

  {
    code: "pt",
    name: "Portuguese",
    provider: "kokoro",
    model: "kokoro-82m",
    voice: "pm_alex",
  },

  {
    code: "ja",
    name: "Japanese",
    provider: "kokoro",
    model: "kokoro-82m",
    voice: "jf_alpha",
  },

  //{
  //  code: "ko",
  //  name: "Korean",
  //  provider: "kokoro",
  //  model: "kokoro-82m",
  //  voice: "jf_alpha", // temporary
  //},

  {
    code: "zh",
    name: "Chinese",
    provider: "kokoro",
    model: "kokoro-82m",
    voice: "zm_yunjian",
  },

  {
    code: "hi",
    name: "Hindi",
    provider: "kokoro",
    model: "kokoro-82m",
    voice: "hf_beta",
  },

];

/*
|--------------------------------------------------------------------------
| Helpers
|--------------------------------------------------------------------------
*/

export function getLanguage(code: string) {

  return LANGUAGES.find(
    (language) => language.code === code
  );

}

export function getLanguageName(code: string) {

  return getLanguage(code)?.name ?? code;

}

export function getVoice(code: string) {

  return getLanguage(code)?.voice;

}

export function getProvider(code: string) {

  return getLanguage(code)?.provider;

}

export function getModel(code: string) {

  return getLanguage(code)?.model;

}