import {
  transcribe,
} from "./speech-runtime";

import {
  translateText,
} from "./translation-runtime";

import {
  synthesize,
} from "./tts-runtime";

export interface PipelineRequest {

  /**
   * Audio to process.
   */
  audio: File;

  /**
   * Preferred source language.
   */
  sourceLanguage: string;

  /**
   * Runtime language codes.
   */
  targetLanguages: string[];

}

export interface PipelineMetrics {

  speechMs: number;

  translationMs: number;

  ttsMs: number;

  totalMs: number;

}

export interface PipelineResult {

  /**
   * Original transcript.
   */
  transcript: string;

  /**
   * Language detected by Whisper.
   */
  detectedLanguage: string;

  /**
   * Translation results.
   */
  translations: Record<string, string>;

  /**
   * Generated audio URLs.
   */
  audio: Record<string, string>;

  /**
   * Runtime timings.
   */
  metrics: PipelineMetrics;

}

export async function runPipeline(
  request: PipelineRequest
): Promise<PipelineResult> {

  const pipelineStart =
    performance.now();

  /* -------------------------------- */
  /* Speech                           */
  /* -------------------------------- */

  const speech = await transcribe({

    audio:
      request.audio,

    language:
      request.sourceLanguage,

  });

  /* -------------------------------- */
  /* Translation                      */
  /* -------------------------------- */

  const translation =
    await translateText({

      text:
        speech.transcript,

      sourceLanguage:
        speech.language,

      targetLanguages:
        request.targetLanguages,

    });

  /* -------------------------------- */
  /* TTS                              */
  /* -------------------------------- */

  const audio:
    Record<string, string> = {};

  let totalTTS = 0;

  for (const language of request.targetLanguages) {

    const tts = await synthesize({

      language,

      text:
        translation.translations[
          language
        ],

    });

    audio[language] =
      tts.audio_url;

    totalTTS +=
      tts.processingMs;

  }

  const totalMs =
    Math.round(
      performance.now() -
      pipelineStart
    );

  return {

    transcript:
      speech.transcript,

    detectedLanguage:
      speech.language,

    translations:
      translation.translations,

    audio,

    metrics: {

      speechMs:
        speech.processingMs,

      translationMs:
        translation.processingMs,

      ttsMs:
        totalTTS,

      totalMs,

    },

  };

}