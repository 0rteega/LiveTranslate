/* --------------------------------------------------------
 * Provider configuration
 * ------------------------------------------------------ */

const TTS_PROVIDER_URLS: Record<
  string,
  string
> = {
  kokoro: "http://localhost:8002",
  omnivoice: "http://localhost:8004",
};

const BATCH_CAPABLE_PROVIDERS =
  new Set<string>([
    "omnivoice",
  ]);

const MAX_TTS_BATCH_SIZE = 4;

export type TTSProvider =
  | "kokoro"
  | "omnivoice";


function normalizeProvider(
  provider: string,
): string {
  return provider
    .trim()
    .toLowerCase();
}


export function getTTSProviderUrl(
  provider: string,
): string {
  const normalizedProvider =
    normalizeProvider(
      provider,
    );

  const providerUrl =
    TTS_PROVIDER_URLS[
      normalizedProvider
    ];

  if (!providerUrl) {
    throw new Error(
      `Unsupported TTS provider: ${provider}`,
    );
  }

  return providerUrl;
}


export function supportsTTSBatch(
  provider: string,
): boolean {
  return BATCH_CAPABLE_PROVIDERS.has(
    normalizeProvider(
      provider,
    ),
  );
}


/* --------------------------------------------------------
 * Shared request helpers
 * ------------------------------------------------------ */

async function readErrorBody(
  response: Response,
): Promise<string> {
  return response
    .text()
    .catch(() => "");
}


async function requestJson<T>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(
    url,
    {
      ...init,
      cache: "no-store",
    },
  );

  if (!response.ok) {
    const errorBody =
      await readErrorBody(
        response,
      );

    throw new Error(
      `TTS request failed ` +
        `(${response.status}).` +
        (
          errorBody
            ? ` ${errorBody}`
            : ""
        ),
    );
  }

  let payload: unknown;

  try {
    payload =
      await response.json();
  } catch {
    throw new Error(
      "TTS service returned an invalid JSON response.",
    );
  }

  return payload as T;
}


function normalizeRequiredString(
  value: string,
  fieldName: string,
): string {
  const normalized =
    value.trim();

  if (!normalized) {
    throw new Error(
      `${fieldName} cannot be empty.`,
    );
  }

  return normalized;
}


function normalizeOptionalString(
  value: string | undefined,
): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const normalized =
    value.trim();

  return normalized || undefined;
}


function normalizeChunkSequence(
  value: number | undefined,
): number | undefined {
  if (
    typeof value !== "number"
  ) {
    return undefined;
  }

  if (
    !Number.isInteger(value) ||
    value < 0
  ) {
    throw new Error(
      "chunk_sequence must be a non-negative integer.",
    );
  }

  return value;
}


/* --------------------------------------------------------
 * Health types
 * ------------------------------------------------------ */

export interface TTSHealth {
  success: boolean;

  data: {
    status: string;
    service: string;
    provider?: string;
  };
}


/* --------------------------------------------------------
 * Configuration types
 * ------------------------------------------------------ */

export interface TTSConfig {
  success: boolean;

  data: {
    model: string;
    provider: string;

    batchSynthesis?: {
      supported: boolean;
      maxBatchSize: number;
      endpoint: string;
    };
  };
}


/* --------------------------------------------------------
 * Metrics types
 * ------------------------------------------------------ */

export interface TTSMetrics {
  success: boolean;

  data: {
    requests: number;
    last_processing_ms: number;
    average_processing_ms: number;
    fastest_ms: number | null;
    slowest_ms: number;
  };
}


/* --------------------------------------------------------
 * Scalar Speak types
 * ------------------------------------------------------ */

export interface TTSSpeakRequest {
  /**
   * Text to synthesize.
   */
  text: string;

  /**
   * Target Runtime language.
   */
  language: string;

  /**
   * Runtime-selected TTS provider.
   */
  provider: string;

  /**
   * Runtime-selected model.
   */
  model: string;

  /**
   * Runtime-selected voice.
   */
  voice?: string;

  /**
   * Conference session identifier used
   * for cross-service log correlation.
   */
  session_id?: string;

  /**
   * Human-readable conference session
   * name.
   */
  session_name?: string;

  /**
   * Identifier shared by requests
   * generated during one recording run.
   */
  run_id?: string;

  /**
   * Audio or transcript chunk sequence.
   */
  chunk_sequence?: number;
}


export interface TTSSpeakResponse {
  success: boolean;

  data: {
    audio_url: string;
    language: string;
    provider: string;
    model: string;
    voice?: string;
    processing_ms: number;
  };
}


/* --------------------------------------------------------
 * Batch Speak types
 * ------------------------------------------------------ */

export interface TTSBatchSpeakItem {
  /**
   * Translated text for one listener
   * language.
   */
  text: string;

  /**
   * Runtime listener language.
   */
  language: string;

  /**
   * Runtime-selected reference voice.
   */
  voice: string;

  /**
   * Provider is optional because the
   * parent batch already selects it.
   */
  provider?: string;

  /**
   * Model is optional because the parent
   * batch already selects it.
   */
  model?: string;
}


export interface TTSBatchSpeakRequest {
  /**
   * Provider executing the complete
   * batch.
   */
  provider: string;

  /**
   * Model executing the complete batch.
   */
  model: string;

  /**
   * Only active voice-enabled listener
   * languages should be included.
   */
  requests: TTSBatchSpeakItem[];

  session_id?: string;

  session_name?: string;

  run_id?: string;

  chunk_sequence?: number;
}


export interface TTSBatchSpeakResult {
  index: number;

  audio_url: string;

  language: string;

  provider: string;

  model: string;

  voice: string;

  save_ms: number;

  request: {
    language?: unknown;
    voice?: unknown;
  };
}


export interface TTSBatchSpeakResponse {
  success: boolean;

  data: {
    batch_size: number;

    processing_ms: number;

    generation_ms: number;

    save_total_ms: number;

    average_processing_ms: number;

    average_generation_ms: number;

    results: TTSBatchSpeakResult[];
  };
}


/* --------------------------------------------------------
 * Health
 * ------------------------------------------------------ */

export async function getTTSHealth(
  provider = "kokoro",
): Promise<TTSHealth> {
  const providerUrl =
    getTTSProviderUrl(
      provider,
    );

  try {
    return await requestJson<TTSHealth>(
      `${providerUrl}/health`,
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown TTS health error.";

    throw new Error(
      `${provider} TTS service unavailable. ${message}`,
    );
  }
}


/* --------------------------------------------------------
 * Configuration
 * ------------------------------------------------------ */

export async function getTTSConfig(
  provider = "kokoro",
): Promise<TTSConfig> {
  const providerUrl =
    getTTSProviderUrl(
      provider,
    );

  try {
    return await requestJson<TTSConfig>(
      `${providerUrl}/config`,
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown TTS configuration error.";

    throw new Error(
      `Unable to retrieve ${provider} ` +
        `TTS configuration. ${message}`,
    );
  }
}


/* --------------------------------------------------------
 * Metrics
 * ------------------------------------------------------ */

export async function getTTSMetrics(
  provider = "kokoro",
): Promise<TTSMetrics> {
  const providerUrl =
    getTTSProviderUrl(
      provider,
    );

  try {
    return await requestJson<TTSMetrics>(
      `${providerUrl}/metrics`,
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown TTS metrics error.";

    throw new Error(
      `Unable to retrieve ${provider} ` +
        `TTS metrics. ${message}`,
    );
  }
}


/* --------------------------------------------------------
 * Scalar Speak
 * ------------------------------------------------------ */

export async function speak(
  request: TTSSpeakRequest,
): Promise<TTSSpeakResponse> {
  const provider =
    normalizeRequiredString(
      request.provider,
      "provider",
    );

  const providerUrl =
    getTTSProviderUrl(
      provider,
    );

  const normalizedRequest:
    TTSSpeakRequest = {
      text:
        normalizeRequiredString(
          request.text,
          "text",
        ),

      language:
        normalizeRequiredString(
          request.language,
          "language",
        ),

      provider,

      model:
        normalizeRequiredString(
          request.model,
          "model",
        ),

      voice:
        normalizeOptionalString(
          request.voice,
        ),

      session_id:
        normalizeOptionalString(
          request.session_id,
        ),

      session_name:
        normalizeOptionalString(
          request.session_name,
        ),

      run_id:
        normalizeOptionalString(
          request.run_id,
        ),

      chunk_sequence:
        normalizeChunkSequence(
          request.chunk_sequence,
        ),
    };

  try {
    return await requestJson<
      TTSSpeakResponse
    >(
      `${providerUrl}/speak`,
      {
        method: "POST",

        headers: {
          "Content-Type":
            "application/json",
        },

        body: JSON.stringify(
          normalizedRequest,
        ),
      },
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown synthesis error.";

    throw new Error(
      `${provider} speech synthesis failed. ${message}`,
    );
  }
}


/* --------------------------------------------------------
 * Batch Speak
 * ------------------------------------------------------ */

export async function speakBatch(
  request: TTSBatchSpeakRequest,
): Promise<TTSBatchSpeakResponse> {
  const provider =
    normalizeRequiredString(
      request.provider,
      "provider",
    );

  const model =
    normalizeRequiredString(
      request.model,
      "model",
    );

  if (
    !supportsTTSBatch(
      provider,
    )
  ) {
    throw new Error(
      `${provider} does not support batched TTS synthesis.`,
    );
  }

  if (
    !Array.isArray(
      request.requests,
    ) ||
    request.requests.length === 0
  ) {
    throw new Error(
      "At least one TTS batch item is required.",
    );
  }

  if (
    request.requests.length >
    MAX_TTS_BATCH_SIZE
  ) {
    throw new Error(
      `TTS batches may contain at most ` +
        `${MAX_TTS_BATCH_SIZE} items.`,
    );
  }

  const providerUrl =
    getTTSProviderUrl(
      provider,
    );

  const normalizedItems =
    request.requests.map(
      (
        item,
        index,
      ): TTSBatchSpeakItem => {
        const itemNumber =
          index + 1;

        const itemProvider =
          normalizeOptionalString(
            item.provider,
          ) ?? provider;

        const itemModel =
          normalizeOptionalString(
            item.model,
          ) ?? model;

        if (
          normalizeProvider(
            itemProvider,
          ) !==
          normalizeProvider(
            provider,
          )
        ) {
          throw new Error(
            `Batch item ${itemNumber} uses provider ` +
              `'${itemProvider}', but the batch provider ` +
              `is '${provider}'.`,
          );
        }

        if (
          itemModel !== model
        ) {
          throw new Error(
            `Batch item ${itemNumber} uses model ` +
              `'${itemModel}', but the batch model ` +
              `is '${model}'.`,
          );
        }

        return {
          text:
            normalizeRequiredString(
              item.text,
              `requests[${index}].text`,
            ),

          language:
            normalizeRequiredString(
              item.language,
              `requests[${index}].language`,
            ),

          voice:
            normalizeRequiredString(
              item.voice,
              `requests[${index}].voice`,
            ),

          provider,

          model,
        };
      },
    );

  const normalizedRequest = {
    requests: normalizedItems,

    session_id:
      normalizeOptionalString(
        request.session_id,
      ),

    session_name:
      normalizeOptionalString(
        request.session_name,
      ),

    run_id:
      normalizeOptionalString(
        request.run_id,
      ),

    chunk_sequence:
      normalizeChunkSequence(
        request.chunk_sequence,
      ),
  };

  try {
    const response =
      await requestJson<
        TTSBatchSpeakResponse
      >(
        `${providerUrl}/speak/batch`,
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/json",
          },

          body: JSON.stringify(
            normalizedRequest,
          ),
        },
      );

    if (
      response.data.batch_size !==
      normalizedItems.length
    ) {
      throw new Error(
        "TTS provider returned an unexpected batch size: " +
          `expected=${normalizedItems.length}, ` +
          `received=${response.data.batch_size}.`,
      );
    }

    if (
      response.data.results.length !==
      normalizedItems.length
    ) {
      throw new Error(
        "TTS provider returned an unexpected number " +
          "of batch results.",
      );
    }

    return response;
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown batch synthesis error.";

    throw new Error(
      `${provider} batch speech synthesis failed. ${message}`,
    );
  }
}