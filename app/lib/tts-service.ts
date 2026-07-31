const TTS_API = "http://localhost:8002";

/* --------------------------------------------------------
 * Types
 * ------------------------------------------------------ */

export interface TTSHealth {
  success: boolean;
  data: {
    status: string;
    service: string;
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
   * Text to synthesize
   */
  text: string;

  /**
   * Target language
   */
  language: string;

  /**
   * Runtime-selected voice engine
   */
  provider: string;

  /**
   * Runtime-selected model
   */
  model: string;

  /**
   * Runtime-selected voice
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
   * Identifier shared by all requests generated
   * during one recording run.
   */
  run_id?: string;

  /**
   * Audio/transcript chunk number associated
   * with this synthesis request.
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

export async function getTTSHealth(): Promise<TTSHealth> {
  const response = await fetch(
    `${TTS_API}/health`,
    {
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(
      "TTS Service unavailable."
    );
  }

  return response.json();
}

/* --------------------------------------------------------
 * Configuration
 * ------------------------------------------------------ */

export async function getTTSConfig(): Promise<TTSConfig> {
  const response = await fetch(
    `${TTS_API}/config`,
    {
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(
      "Unable to retrieve TTS configuration."
    );
  }

  return response.json();
}

/* --------------------------------------------------------
 * Metrics
 * ------------------------------------------------------ */

export async function getTTSMetrics(): Promise<TTSMetrics> {
  const response = await fetch(
    `${TTS_API}/metrics`,
    {
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(
      "Unable to retrieve TTS metrics."
    );
  }

  return response.json();
}

/* --------------------------------------------------------
 * Speak
 * ------------------------------------------------------ */

export async function speak(
  request: TTSSpeakRequest
): Promise<TTSSpeakResponse> {
  const response = await fetch(
    `${TTS_API}/speak`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      body: JSON.stringify(request),
    }
  );

  if (!response.ok) {
    throw new Error(
      "Speech synthesis failed."
    );
  }

  return response.json();
}