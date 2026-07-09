import {
  transcribe,
} from "./speech-runtime";

import {
  translateText,
} from "./translation-runtime";

import {
  synthesize,
} from "./tts-runtime";

export interface PipelineTranslation {

  language: string;

  text: string;

  audioUrl?: string;

}

export interface PipelineMetrics {

  speechMs: number;

  translationMs: number;

  ttsMs: number;

  totalMs: number;

}

export interface PipelineResult {

  transcript: string;

  detectedLanguage: string;

  confidence: number;

  translations: PipelineTranslation[];

  metrics: PipelineMetrics;

}

export interface RunPipelineRequest {

  audio: File;

  sourceLanguage: string;

  targetLanguages: string[];

}

export async function runPipeline(
  request: RunPipelineRequest
): Promise<PipelineResult> {

  const totalStart = performance.now();

  //
  // ----------------------------------------
  // Speech Runtime
  // ----------------------------------------
  //

  const speech = await transcribe({

    audio: request.audio,

    language: request.sourceLanguage,

  });

  //
  // ----------------------------------------
  // Translation Runtime
  // ----------------------------------------
  //

  const translation = await translateText({

    text: speech.transcript,

    sourceLanguage: speech.language,

    targetLanguages:
      request.targetLanguages,

  });

  //
  // ----------------------------------------
  // TTS Runtime
  // ----------------------------------------
  //

  const translations: PipelineTranslation[] = [];

  let ttsMs = 0;

  for (const language of request.targetLanguages) {

    const translatedText =
      translation.translations[language];

    const start = performance.now();

    const audio = await synthesize({

      text: translatedText,

      language,

    });

    ttsMs +=
      performance.now() - start;

    translations.push({

      language,

      text: translatedText,

      audioUrl: audio.audio_url,

    });

  }

  const totalMs =
    performance.now() - totalStart;

  return {

    transcript:
      speech.transcript,

    detectedLanguage:
      speech.language,

    confidence:
      speech.confidence,

    translations,

    metrics: {

      speechMs:
        speech.processingMs,

      translationMs:
        translation.processingMs,

      ttsMs:
        Math.round(ttsMs),

      totalMs:
        Math.round(totalMs),

    },

  };

}