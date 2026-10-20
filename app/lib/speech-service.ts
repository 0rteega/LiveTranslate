import { websocketFetch } from "@/lib/websocket/transport";
const SPEECH_API = "http://localhost:8000";

/* --------------------------------------------------------
 * Types
 * ------------------------------------------------------ */

export interface SpeechHealth {
  success: boolean;
  data: {
    status: string;
    device: string;
    model_loaded: boolean;
  };
}

export interface SpeechConfig {
  success: boolean;
  data: {
    model: string;
    device: string;
    compute_type: string;
    beam_size: number;
    temperature: number;
    vad_enabled: boolean;
  };
}

export interface SpeechMetrics {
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
 * Transcription
 * ------------------------------------------------------ */

export interface SpeechTranscriptionRequest {
  /**
   * Audio file.
   */
  file: File;

  /**
   * Runtime language.
   *
   * Undefined means:
   * Let Whisper detect automatically.
   */
  language?: string;

  /**
   * Conference session identifier.
   */
  sessionId?: string;

  /**
   * Human-readable session name.
   */
  sessionName?: string;

  /**
   * Identifier shared by the current recording run.
   */
  runId?: string;

  /**
   * Sequence number of the current audio chunk.
   */
  chunkSequence?: number;
}

/* --------------------------------------------------------
 * Health
 * ------------------------------------------------------ */

export async function getSpeechHealth(): Promise<SpeechHealth> {
  const response = await websocketFetch(
    `${SPEECH_API}/health`,
    {
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(
      "Speech Engine unavailable."
    );
  }

  return response.json();
}

/* --------------------------------------------------------
 * Configuration
 * ------------------------------------------------------ */

export async function getSpeechConfig(): Promise<SpeechConfig> {
  const response = await websocketFetch(
    `${SPEECH_API}/config`,
    {
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(
      "Unable to retrieve Speech Engine configuration."
    );
  }

  return response.json();
}

/* --------------------------------------------------------
 * Metrics
 * ------------------------------------------------------ */

export async function getSpeechMetrics(): Promise<SpeechMetrics> {
  const response = await websocketFetch(
    `${SPEECH_API}/metrics`,
    {
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(
      "Unable to retrieve Speech Engine metrics."
    );
  }

  return response.json();
}

/* --------------------------------------------------------
 * Load Model
 * ------------------------------------------------------ */

export async function loadSpeechModel() {
  const response = await websocketFetch(
    `${SPEECH_API}/load`,
    {
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(
      "Unable to load Whisper model."
    );
  }

  return response.json();
}

/* --------------------------------------------------------
 * Audio Transcription
 * ------------------------------------------------------ */

export async function transcribeAudio(
  request: SpeechTranscriptionRequest
) {
  const formData =
    new FormData();

  formData.append(
    "audio",
    request.file
  );

  if (request.language) {
    formData.append(
      "language",
      request.language
    );
  }

  if (request.sessionId) {
    formData.append(
      "session_id",
      request.sessionId
    );
  }

  if (request.sessionName) {
    formData.append(
      "session_name",
      request.sessionName
    );
  }

  if (request.runId) {
    formData.append(
      "run_id",
      request.runId
    );
  }

  if (
    request.chunkSequence !== undefined
  ) {
    formData.append(
      "chunk_sequence",
      String(
        request.chunkSequence
      )
    );
  }

  const response =
    await websocketFetch(
      `${SPEECH_API}/transcribe`,
      {
        method: "POST",
        body: formData,
      }
    );

  if (!response.ok) {
    throw new Error(
      "Transcription failed."
    );
  }

  return response.json();
}