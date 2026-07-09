import {
  getLanguage,
} from "./language-registry";

export interface RuntimeTTSConfiguration {

  provider: string;

  model: string;

  voice: string;

}

/**
 * Returns the TTS configuration
 * for a Runtime language.
 *
 * The UI never decides which
 * voice/model/provider to use.
 */
export function getTTSConfiguration(
  language: string
): RuntimeTTSConfiguration {

  const runtimeLanguage =
    getLanguage(language);

  if (!runtimeLanguage) {

    throw new Error(
      `Unsupported language: ${language}`
    );

  }

  return {

    provider:
      runtimeLanguage.provider,

    model:
      runtimeLanguage.model,

    voice:
      runtimeLanguage.voice,

  };

}