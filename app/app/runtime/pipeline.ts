import {
  transcribe,
} from "./speech-runtime";

import {
  translateText,
} from "./translation-runtime";

import {
  synthesizeBatch,
  RuntimeTTSResult,
} from "./tts-runtime";

import {
  createBenchmark,
  PipelineBenchmark,
} from "./pipeline-benchmark";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

export interface PipelineRequest {
  audio: File;

  sourceLanguage: string;

  targetLanguages: string[];

  sessionId?: string;

  sessionName?: string;

  runId?: string;

  chunkSequence?: number;
}

export interface PipelineResult {
  transcript: string;

  detectedLanguage: string;

  translations: Record<string, string>;

  audio: Record<string, RuntimeTTSResult>;

  benchmark: PipelineBenchmark;
}

/* -------------------------------------------------------------------------- */
/* Runtime Pipeline                                                           */
/* -------------------------------------------------------------------------- */

export async function runPipeline(
  request: PipelineRequest,
): Promise<PipelineResult> {
  const benchmark =
    createBenchmark();

  const pipelineStart =
    performance.now();

  /* ---------------------------------------------------------------------- */
  /* Speech                                                                 */
  /* ---------------------------------------------------------------------- */

  const speechStart =
    performance.now();

  const speech =
    await transcribe({
      audio:
        request.audio,

      language:
        request.sourceLanguage,

      sessionId:
        request.sessionId,

      sessionName:
        request.sessionName,

      runId:
        request.runId,

      chunkSequence:
        request.chunkSequence,
    });

  benchmark.speechMs =
    Math.round(
      performance.now() -
      speechStart,
    );

  /* ---------------------------------------------------------------------- */
  /* Translation                                                            */
  /* ---------------------------------------------------------------------- */

  const translationStart =
    performance.now();

  const translation =
    await translateText({
      text:
        speech.transcript,

      sourceLanguage:
        speech.language,

      targetLanguages:
        request.targetLanguages,

      sessionId:
        request.sessionId,

      sessionName:
        request.sessionName,

      runId:
        request.runId,

      chunkSequence:
        request.chunkSequence,
    });

  benchmark.translationMs =
    Math.round(
      performance.now() -
      translationStart,
    );

  /* ---------------------------------------------------------------------- */
  /* TTS                                                                    */
  /* ---------------------------------------------------------------------- */

  const translationEntries =
    Object.entries(
      translation.translations,
    );

  const ttsStart =
    performance.now();

  const ttsResults =
    await synthesizeBatch(
      translationEntries.map(
        ([language, text]) => ({
          text,

          language,

          sessionId:
            request.sessionId,

          sessionName:
            request.sessionName,

          runId:
            request.runId,

          chunkSequence:
            request.chunkSequence,
        }),
      ),
    );

  const ttsWallMs =
    Math.round(
      performance.now() -
      ttsStart,
    );

  if (
    ttsResults.length !==
    translationEntries.length
  ) {
    throw new Error(
      `Runtime TTS result count mismatch: expected ${translationEntries.length}, received ${ttsResults.length}.`,
    );
  }

  const audioEntries =
    translationEntries.map(
      (
        [language],
        index,
      ) => {
        const result =
          ttsResults[index];

        benchmark.tts.push({
          language,

          provider:
            result.provider,

          model:
            result.model,

          voice:
            result.voice,

          processingMs:
            result.processingMs > 0
              ? result.processingMs
              : ttsWallMs,
        });

        return [
          language,
          result,
        ] as const;
      },
    );

  const audio =
    Object.fromEntries(
      audioEntries,
    );

  /* ---------------------------------------------------------------------- */
  /* Total                                                                  */
  /* ---------------------------------------------------------------------- */

  benchmark.totalMs =
    Math.round(
      performance.now() -
      pipelineStart,
    );

  /* ---------------------------------------------------------------------- */
  /* Result                                                                 */
  /* ---------------------------------------------------------------------- */

  return {
    transcript:
      speech.transcript,

    detectedLanguage:
      speech.language,

    translations:
      translation.translations,

    audio,

    benchmark,
  };
}