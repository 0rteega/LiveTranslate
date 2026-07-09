import {
  speak,
} from "@/lib/tts-service";

import {
  getLanguage,
} from "./language-registry";

export interface RuntimeTTSConfiguration {

  provider: string;

  model: string;

  voice: string;

}

export interface RuntimeTTSRequest {

  text: string;

  language: string;

}

export interface RuntimeTTSResult {

  audio_url: string;

  processingMs: number;

}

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

export async function synthesize(
  request: RuntimeTTSRequest
): Promise<RuntimeTTSResult> {

  const config =
    getTTSConfiguration(
      request.language
    );

  const response = await speak({

    text:
      request.text,

    language:
      request.language,

    provider:
      config.provider,

    model:
      config.model,

    voice:
      config.voice,

  });

  return {

    audio_url:
      response.data.audio_url,

    processingMs:
      response.data.processing_ms,

  };

}