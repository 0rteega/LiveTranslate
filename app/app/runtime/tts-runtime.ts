import {
  speak,
  speakBatch,
  supportsTTSBatch,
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


interface ConfiguredRuntimeTTSRequest {
  index: number;

  request: RuntimeTTSRequest;

  config: RuntimeTTSConfiguration;
}


interface RuntimeTTSResponseData {
  audio_url: string;

  language: string;

  provider: string;

  model: string;

  voice?: string | null;

  processing_ms: number;
}


interface RuntimeTTSBatchResponseData {
  audio_url: string;

  language: string;

  provider: string;

  model: string;

  voice?: string | null;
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


function createBatchSpeakRequest(
  request: RuntimeTTSRequest,
  config: RuntimeTTSConfiguration,
) {
  if (!config.voice) {
    throw new Error(
      `Batch TTS provider "${config.provider}" requires a configured voice for language "${request.language}".`,
    );
  }

  return {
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


function createRuntimeTTSBatchResult(
  response: RuntimeTTSBatchResponseData,
  config: RuntimeTTSConfiguration,
  processingMs: number,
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

    processingMs,
  };
}


function getBatchProcessingMs(
  responseData: object,
): number {
  if (
    "processing_ms" in responseData &&
    typeof responseData.processing_ms ===
      "number"
  ) {
    return responseData.processing_ms;
  }

  return 0;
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


async function synthesizeProviderGroup(
  group: ConfiguredRuntimeTTSRequest[],
): Promise<
  Array<{
    index: number;

    result: RuntimeTTSResult;
  }>
> {
  if (group.length === 0) {
    return [];
  }

  const provider =
    group[0].config.provider;

  const model =
    group[0].config.model;

  if (
    supportsTTSBatch(
      provider,
    )
  ) {
    const providerStartedAt =
  performance.now();

console.info(
  "[Runtime Benchmark][Provider]",
  {
    provider,

    model,

    requests:
      group.length,
  },
);
const speakBatchStartedAt =
  performance.now();

const response =
  await speakBatch({
    provider,

    model,

    requests:
      group.map(
        ({
          request,
          config,
        }) =>
          createBatchSpeakRequest(
            request,
            config,
          ),
      ),
  });

const speakBatchMs =
  Math.round(
    (
      performance.now() -
      speakBatchStartedAt
    ) * 100,
  ) / 100;

    if (
      response.data.results.length !==
      group.length
    ) {
      throw new Error(
        `TTS batch result count mismatch for provider "${provider}" and model "${model}": expected ${group.length}, received ${response.data.results.length}.`,
      );
    }

    const batchProcessingMs =
      getBatchProcessingMs(
        response.data,
      );

      console.info(
  "[Runtime Benchmark][Provider Finished]",
  {
    provider,

    model,

    requests:
      group.length,

    speakBatchMs,

    providerProcessingMs:
      batchProcessingMs,
  },
);

    return response.data.results.map(
      (
        result,
        resultIndex,
      ) => ({
        index:
          group[resultIndex].index,

        result:
          createRuntimeTTSBatchResult(
            result,
            group[resultIndex].config,
            batchProcessingMs,
          ),
      }),
    );
  }

  return Promise.all(
    group.map(
      async ({
        index,
        request,
        config,
      }) => {
        const response =
          await speak(
            createSpeakRequest(
              request,
              config,
            ),
          );

        return {
          index,

          result:
            createRuntimeTTSResult(
              response.data,
              config,
            ),
        };
      },
    ),
  );
}


export async function synthesizeBatch(
  requests: RuntimeTTSRequest[],
): Promise<RuntimeTTSResult[]> {

  const batchStartedAt =
  performance.now();

console.info(
  "[Runtime Benchmark][Batch Started]",
  {
    requests:
      requests.length,
  },
);

  if (requests.length === 0) {
    return [];
  }

  const groups =
    new Map<
      string,
      ConfiguredRuntimeTTSRequest[]
    >();

  requests.forEach(
    (
      request,
      index,
    ) => {
      const config =
        getTTSConfiguration(
          request.language,
        );

      const groupKey =
        `${config.provider}:${config.model}`;

      const configuredRequest: ConfiguredRuntimeTTSRequest =
        {
          index,

          request,

          config,
        };

      const existingGroup =
        groups.get(
          groupKey,
        );

      if (existingGroup) {
        existingGroup.push(
          configuredRequest,
        );

        return;
      }

      groups.set(
        groupKey,
        [
          configuredRequest,
        ],
      );
    },
  );

  const providerResults =
    await Promise.all(
      Array.from(
        groups.values(),
      ).map(
        synthesizeProviderGroup,
      ),
    );

  return providerResults
    .flat()
    .sort(
      (
        left,
        right,
      ) =>
        left.index -
        right.index,
    )
    .map(
      ({
        result,
      }) =>
        result,
    );
}