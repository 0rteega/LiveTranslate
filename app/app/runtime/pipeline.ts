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
  finishBenchmark,
  markBenchmark,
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

  /* ---------------------------------------------------------------------- */
  /* Runtime Snapshot                                                       */
  /* ---------------------------------------------------------------------- */

  benchmark.runtime.sessionId =
    request.sessionId;

  benchmark.runtime.sessionName =
    request.sessionName;

  benchmark.runtime.chunkSequence =
    request.chunkSequence;

  benchmark.runtime.sourceLanguage =
    request.sourceLanguage;

  benchmark.runtime.translatedLanguages =
    [...request.targetLanguages];

  benchmark.runtime.translatedLanguageCount =
    request.targetLanguages.length;

  markBenchmark(
    benchmark,
    "pipeline.start",
  );

  /* ---------------------------------------------------------------------- */
  /* Speech                                                                 */
  /* ---------------------------------------------------------------------- */

  markBenchmark(
    benchmark,
    "speech.start",
  );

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

  markBenchmark(
    benchmark,
    "speech.complete",
  );

  /* ---------------------------------------------------------------------- */
  /* Translation                                                            */
  /* ---------------------------------------------------------------------- */

  markBenchmark(
    benchmark,
    "translation.start",
  );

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

  markBenchmark(
    benchmark,
    "translation.complete",
  );

  /* ---------------------------------------------------------------------- */
  /* TTS                                                                    */
  /* ---------------------------------------------------------------------- */

  const translationEntries =
    Object.entries(
      translation.translations,
    );

  benchmark.runtime.synthesizedLanguages =
    translationEntries.map(
      ([language]) =>
        language,
    );

  benchmark.runtime.synthesizedLanguageCount =
    translationEntries.length;

  markBenchmark(
    benchmark,
    "tts.dispatch",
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

  markBenchmark(
    benchmark,
    "tts.complete",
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
  /* Finish                                                                 */
  /* ---------------------------------------------------------------------- */

  markBenchmark(
    benchmark,
    "pipeline.complete",
  );

  finishBenchmark(
    benchmark,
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