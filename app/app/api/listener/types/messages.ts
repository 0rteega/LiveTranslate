import type { LanguageCode } from "@/lib/constants";

/* -------------------------------------------------------------------------- */
/* Translation Message                                                         */
/* -------------------------------------------------------------------------- */

export interface TranslationMessage {
  type: string;

  text: string;

  originalText?: string;

  language?: string;

  timestamp?: string;

  sessionId?: string;

  sessionName?: string;

  runId?: string;

  chunkSequence?: number;

  session_id?: string;

  session_name?: string;

  run_id?: string;

  chunk_sequence?: number;

  sequence?: number;

  metadata?: {
    sessionId?: string;

    sessionName?: string;

    runId?: string;

    chunkSequence?: number;

    session_id?: string;

    session_name?: string;

    run_id?: string;

    chunk_sequence?: number;

    sequence?: number;
  };
}

/* -------------------------------------------------------------------------- */
/* TTS Audio Message                                                           */
/* -------------------------------------------------------------------------- */

export interface TTSAudioMessage {
  type: "tts_audio";

  audio: string;

  format?: string;

  text?: string;

  language?: string;

  provider?: string;

  model?: string;

  voice?: string;

  processingMs?: number;

  timestamp?: string;

  sessionId?: string;

  sessionName?: string;

  runId?: string;

  chunkSequence?: number;
}

/* -------------------------------------------------------------------------- */
/* Listener Session                                                            */
/* -------------------------------------------------------------------------- */

export interface ListenerSessionInfo {
  name: string;

  sourceLanguage: string;

  status: string;

  availableLanguages: LanguageCode[];
}