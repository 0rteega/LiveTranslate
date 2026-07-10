/*
|--------------------------------------------------------------------------
| Pipeline Benchmark
|--------------------------------------------------------------------------
|
| Represents the execution timings of one complete
| Conference Runtime pipeline.
|
*/

export interface TTSBenchmark {

  language: string;

  provider: string;

  model: string;

  voice: string;

  processingMs: number;

}

export interface PipelineBenchmark {

  speechMs: number;

  translationMs: number;

  totalMs: number;

  tts: TTSBenchmark[];

}

/**
 * Creates an empty benchmark.
 */
export function createBenchmark(): PipelineBenchmark {

  return {

    speechMs: 0,

    translationMs: 0,

    totalMs: 0,

    tts: [],

  };

}