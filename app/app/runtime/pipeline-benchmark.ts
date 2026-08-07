/*
|--------------------------------------------------------------------------
| Pipeline Benchmark
|--------------------------------------------------------------------------
|
| Represents the execution timeline of one complete
| Conference Runtime pipeline.
|
| Besides execution timings, the benchmark captures a snapshot
| of the conference runtime so latency can be correlated with
| audience size, language distribution and TTS workload.
|
*/

/* -------------------------------------------------------------------------- */
/* Timeline                                                                    */
/* -------------------------------------------------------------------------- */

export interface BenchmarkMark {
  name: string;

  timestamp: number;
}


/* -------------------------------------------------------------------------- */
/* Runtime snapshot                                                            */
/* -------------------------------------------------------------------------- */

export interface RuntimeSnapshot {
  /*
   * Conference
   */

  sessionId?: string;

  sessionName?: string;

  chunkSequence?: number;

  sourceLanguage?: string;

  /*
   * Listener statistics
   */

  totalListeners: number;

  textListeners: number;

  voiceListeners: number;

  /*
   * Distribution
   */

  listenersByLanguage:
    Record<string, number>;

  voiceListenersByLanguage:
    Record<string, number>;

  /*
   * Runtime workload
   */

  translatedLanguages: string[];

  synthesizedLanguages: string[];

  translatedLanguageCount: number;

  synthesizedLanguageCount: number;

  /*
   * Useful to correlate latency spikes
   * when listeners join or leave.
   */

  newListeners: number;

  disconnectedListeners: number;
}


/* -------------------------------------------------------------------------- */
/* TTS                                                                         */
/* -------------------------------------------------------------------------- */

export interface TTSBenchmark {
  language: string;

  provider: string;

  model: string;

  voice?: string;

  processingMs: number;

  batchSize?: number;
}


/* -------------------------------------------------------------------------- */
/* Pipeline                                                                    */
/* -------------------------------------------------------------------------- */

export interface PipelineBenchmark {
  /*
   * Legacy summary values.
   * Keep these for compatibility with
   * existing UI components.
   */

  speechMs: number;

  translationMs: number;

  totalMs: number;

  tts: TTSBenchmark[];

  /*
   * Timeline
   */

  pipelineStartedAt: number;

  pipelineFinishedAt?: number;

  marks: BenchmarkMark[];

  /*
   * Runtime snapshot
   */

  runtime: RuntimeSnapshot;
}


/* -------------------------------------------------------------------------- */
/* Factory                                                                     */
/* -------------------------------------------------------------------------- */

export function createBenchmark():
PipelineBenchmark {
  return {
    speechMs: 0,

    translationMs: 0,

    totalMs: 0,

    tts: [],

    pipelineStartedAt:
      performance.now(),

    pipelineFinishedAt:
      undefined,

    marks: [],

    runtime: {
      totalListeners: 0,

      textListeners: 0,

      voiceListeners: 0,

      listenersByLanguage: {},

      voiceListenersByLanguage: {},

      translatedLanguages: [],

      synthesizedLanguages: [],

      translatedLanguageCount: 0,

      synthesizedLanguageCount: 0,

      newListeners: 0,

      disconnectedListeners: 0,
    },
  };
}


/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Records an instantaneous pipeline event.
 */
export function markBenchmark(
  benchmark: PipelineBenchmark,
  name: string,
): void {
  benchmark.marks.push({
    name,

    timestamp:
      performance.now(),
  });
}


/**
 * Marks pipeline completion.
 */
export function finishBenchmark(
  benchmark: PipelineBenchmark,
): void {
  benchmark.pipelineFinishedAt =
    performance.now();

  benchmark.totalMs =
    Math.round(
      benchmark.pipelineFinishedAt -
      benchmark.pipelineStartedAt,
    );
}