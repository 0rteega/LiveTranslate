import {
  speak,
} from "@/lib/tts-service";

import {
  getLanguage,
} from "./language-registry";


export interface RuntimeTTSConfiguration {
  provider: string;

  model: string;

  voice?: string;
}


export interface RuntimeTTSRequest {
  text: string;

  language: string;

  sessionId?: string;

  sessionName?: string;

  runId?: string;

  chunkSequence?: number;
}


export interface RuntimeTTSResult {
  audio_url: string;

  language: string;

  provider: string;

  model: string;

  voice?: string;

  processingMs: number;
}


interface RuntimeTTSResponseData {
  audio_url: string;

  language: string;

  provider: string;

  model: string;

  voice?: string | null;

  processing_ms: number;
}


export function getTTSConfiguration(
  language: string,
): RuntimeTTSConfiguration {
  const runtimeLanguage =
    getLanguage(
      language,
    );

  if (!runtimeLanguage) {
    throw new Error(
      `Unsupported language: ${language}`,
    );
  }

  return {
    provider:
      runtimeLanguage.provider,

    model:
      runtimeLanguage.model,

    ...(runtimeLanguage.voice
      ? {
          voice:
            runtimeLanguage.voice,
        }
      : {}),
  };
}


function createSpeakRequest(
  request: RuntimeTTSRequest,
  config: RuntimeTTSConfiguration,
) {
  return {
    text:
      request.text,

    language:
      request.language,

    provider:
      config.provider,

    model:
      config.model,

    ...(config.voice
      ? {
          voice:
            config.voice,
        }
      : {}),

    session_id:
      request.sessionId,

    session_name:
      request.sessionName,

    run_id:
      request.runId,

    chunk_sequence:
      request.chunkSequence,
  };
}


function createRuntimeTTSResult(
  response: RuntimeTTSResponseData,
  config: RuntimeTTSConfiguration,
): RuntimeTTSResult {
  return {
    audio_url:
      response.audio_url,

    language:
      response.language,

    provider:
      response.provider,

    model:
      response.model,

    voice:
      response.voice ??
      config.voice,

    processingMs:
      response.processing_ms,
  };
}


export async function synthesize(
  request: RuntimeTTSRequest,
): Promise<RuntimeTTSResult> {
  const config =
    getTTSConfiguration(
      request.language,
    );

  const response =
    await speak(
      createSpeakRequest(
        request,
        config,
      ),
    );

  return createRuntimeTTSResult(
    response.data,
    config,
  );
}


/** Each language is synthesized independently over its provider's persistent socket. */
export async function synthesizeMany(
  requests: RuntimeTTSRequest[],
): Promise<RuntimeTTSResult[]> {
  return Promise.all(requests.map(synthesize));
}
