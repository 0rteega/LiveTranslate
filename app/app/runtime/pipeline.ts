import {
  transcribe,
} from "./speech-runtime";

import {
  translateText,
} from "./translation-runtime";

import {
  synthesize,
  RuntimeTTSResult,
} from "./tts-runtime";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

export interface PipelineRequest {

  audio: File;

  sourceLanguage: string;

  targetLanguages: string[];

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

  translations: Record<string, string>;

  audio: Record<string, RuntimeTTSResult>;

  metrics: PipelineMetrics;

}

/* -------------------------------------------------------------------------- */
/* Runtime Pipeline                                                            */
/* -------------------------------------------------------------------------- */

export async function runPipeline(
  request: PipelineRequest
): Promise<PipelineResult> {

  const pipelineStart =
    performance.now();

  /* ---------------------------------------------------------------------- */
  /* Speech                                                                  */
  /* ---------------------------------------------------------------------- */

  const speech =
    await transcribe({

      audio: request.audio,

      language:
        request.sourceLanguage,

    });

  /* ---------------------------------------------------------------------- */
  /* Translation                                                              */
  /* ---------------------------------------------------------------------- */

  const translation =
    await translateText({

      text:
        speech.transcript,

      sourceLanguage:
        speech.language,

      targetLanguages:
        request.targetLanguages,

    });

  /* ---------------------------------------------------------------------- */
  /* TTS (Parallel)                                                           */
  /* ---------------------------------------------------------------------- */

  const ttsStart =
    performance.now();

  const audioEntries =
    await Promise.all(

      Object.entries(
        translation.translations
      ).map(

        async ([language, text]) => {

          const result =
            await synthesize({

              text,

              language,

            });

          return [

            language,

            result,

          ] as const;

        }

      )

    );

  const audio =
    Object.fromEntries(
      audioEntries
    );

  const ttsMs =
    Math.round(

      performance.now() -
      ttsStart

    );

  /* ---------------------------------------------------------------------- */
  /* Final Result                                                             */
  /* ---------------------------------------------------------------------- */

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

      ttsMs,

      totalMs,

    },

  };

}