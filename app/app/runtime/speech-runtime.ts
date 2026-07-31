import {
  transcribeAudio,
} from "@/lib/speech-service";

export interface SpeechRuntimeRequest {
  /**
   * Audio file to transcribe.
   */
  audio: File;

  /**
   * Preferred source language.
   * Use "auto" for automatic detection.
   */
  language: string;

  /**
   * Conference session identifier.
   */
  sessionId?: string;

  /**
   * Human-readable session name.
   */
  sessionName?: string;

  /**
   * Identifier shared by one pipeline run.
   */
  runId?: string;

  /**
   * Sequence number of the current audio chunk.
   */
  chunkSequence?: number;
}

export interface SpeechRuntimeResult {
  /**
   * Transcribed text.
   */
  transcript: string;

  /**
   * Detected language.
   */
  language: string;

  /**
   * Language detection confidence.
   */
  confidence: number;

  /**
   * Speech engine processing time.
   */
  processingMs: number;

  /**
   * Total request time.
   */
  totalMs: number;
}

export async function transcribe(
  request: SpeechRuntimeRequest
): Promise<SpeechRuntimeResult> {
  const runtimeLanguage =
    request.language === "auto"
      ? undefined
      : request.language;

  const response =
    await transcribeAudio({
      file:
        request.audio,

      language:
        runtimeLanguage,

      sessionId:
        request.sessionId,

      sessionName:
        request.sessionName,

      runId:
        request.runId,

      chunkSequence:
        request.chunkSequence,
    });

  return {
    transcript:
      response.data.transcript,

    language:
      response.data.language,

    confidence:
      response.data.language_probability,

    processingMs:
      response.data.processing_ms,

    totalMs:
      response.data.total_ms,
  };
}