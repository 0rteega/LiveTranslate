/* --------------------------------------------------------
 * Provider configuration
 * ------------------------------------------------------ */

const TTS_PROVIDER_URLS: Record<string, string> = {
  kokoro: "http://localhost:8002",
  omnivoice: "http://localhost:8004",
};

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
    normalizeProvider(provider);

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


/* --------------------------------------------------------
 * Types
 * ------------------------------------------------------ */

export interface TTSHealth {
  success: boolean;

  data: {
    status: string;
    service: string;
    provider?: string;
  };
}

export interface TTSConfig {
  success: boolean;

  data: {
    model: string;
    provider: string;
  };
}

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
 * Speak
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
   * Conference session identifier used for
   * cross-service log correlation.
   */
  session_id?: string;

  /**
   * Human-readable conference session name.
   */
  session_name?: string;

  /**
   * Identifier shared by requests generated
   * during one recording run.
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
 * Health
 * ------------------------------------------------------ */

export async function getTTSHealth(
  provider = "kokoro",
): Promise<TTSHealth> {
  const providerUrl =
    getTTSProviderUrl(provider);

  const response = await fetch(
    `${providerUrl}/health`,
    {
      cache: "no-store",
    },
  );

  if (!response.ok) {
    throw new Error(
      `${provider} TTS service unavailable.`,
    );
  }

  return response.json();
}


/* --------------------------------------------------------
 * Configuration
 * ------------------------------------------------------ */

export async function getTTSConfig(
  provider = "kokoro",
): Promise<TTSConfig> {
  const providerUrl =
    getTTSProviderUrl(provider);

  const response = await fetch(
    `${providerUrl}/config`,
    {
      cache: "no-store",
    },
  );

  if (!response.ok) {
    throw new Error(
      `Unable to retrieve ${provider} TTS configuration.`,
    );
  }

  return response.json();
}


/* --------------------------------------------------------
 * Metrics
 * ------------------------------------------------------ */

export async function getTTSMetrics(
  provider = "kokoro",
): Promise<TTSMetrics> {
  const providerUrl =
    getTTSProviderUrl(provider);

  const response = await fetch(
    `${providerUrl}/metrics`,
    {
      cache: "no-store",
    },
  );

  if (!response.ok) {
    throw new Error(
      `Unable to retrieve ${provider} TTS metrics.`,
    );
  }

  return response.json();
}


/* --------------------------------------------------------
 * Speak
 * ------------------------------------------------------ */

export async function speak(
  request: TTSSpeakRequest,
): Promise<TTSSpeakResponse> {
  const providerUrl =
    getTTSProviderUrl(
      request.provider,
    );

  const response = await fetch(
    `${providerUrl}/speak`,
    {
      method: "POST",

      headers: {
        "Content-Type":
          "application/json",
      },

      body: JSON.stringify(
        request,
      ),

      cache: "no-store",
    },
  );

  if (!response.ok) {
    const errorBody =
      await response
        .text()
        .catch(() => "");

    throw new Error(
      `${request.provider} speech synthesis failed ` +
        `(${response.status}). ${errorBody}`,
    );
  }

  return response.json();
}