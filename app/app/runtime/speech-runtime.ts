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

  const response = await transcribeAudio({

    file:
      request.audio,

    language:
      request.language,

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