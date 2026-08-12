export interface QueuedAudio {
  audio: string;

  format: string;

  sessionId?: string;

  sessionName?: string;

  runId?: string;

  chunkSequence?: number;

  language?: string;

  provider?: string;

  model?: string;

  processingMs?: number;
}

export interface TTSAudioMessage {
  type: "tts_audio";

  audio: string;

  format: string;

  sessionId: string;

  sessionName: string;

  runId: string;

  chunkSequence: number;

  language: string;

  provider: string;

  model: string;

  processingMs: number;
}