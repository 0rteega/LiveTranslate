/*
|--------------------------------------------------------------------------
| Runtime Benchmark Writer
|--------------------------------------------------------------------------
|
| Persists one benchmark entry per processed pipeline chunk.
|
| The benchmark is written as JSON Lines (JSONL), making it suitable for:
|
| - long-running conferences
| - append-only writes
| - offline analysis
| - future dashboards
|
| Logging must NEVER interrupt the conference runtime.
|
*/

import { mkdir, appendFile } from "fs/promises";
import path from "path";

import {
  PipelineBenchmark,
} from "./pipeline-benchmark";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

interface BenchmarkLogEntry {
  timestamp: string;

  benchmark: PipelineBenchmark;
}

/* -------------------------------------------------------------------------- */
/* Constants                                                                   */
/* -------------------------------------------------------------------------- */

const LOG_DIRECTORY =
  path.join(
    process.cwd(),
    "logs",
    "runtime",
  );

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Replace characters that are unsafe for filenames.
 */
function sanitizeFilename(
  value: string,
): string {
  return value
    .trim()
    .replace(
      /[^a-zA-Z0-9-_]/g,
      "_",
    )
    .replace(
      /_+/g,
      "_",
    );
}

/**
 * Build one log filename per conference per day.
 */
function buildFilename(
  benchmark: PipelineBenchmark,
): string {
  const today =
    new Date()
      .toISOString()
      .slice(0, 10);

  const runtime =
    benchmark.runtime;

  const session =
    runtime.sessionName?.trim()
      ? sanitizeFilename(
          runtime.sessionName,
        )
      : runtime.sessionId?.trim()
        ? sanitizeFilename(
            runtime.sessionId,
          )
        : "unknown-session";

  return `${session}_${today}.jsonl`;
}

/* -------------------------------------------------------------------------- */
/* Writer                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Append one benchmark entry.
 *
 * This function never throws.
 */
export async function writeBenchmark(
  benchmark: PipelineBenchmark,
): Promise<void> {
  try {
    await mkdir(
      LOG_DIRECTORY,
      {
        recursive: true,
      },
    );

    const filename =
      buildFilename(
        benchmark,
      );

    const filepath =
      path.join(
        LOG_DIRECTORY,
        filename,
      );

    const entry: BenchmarkLogEntry =
      {
        timestamp:
          new Date().toISOString(),

        benchmark,
      };

    await appendFile(
      filepath,
      JSON.stringify(
        entry,
      ) + "\n",
      "utf8",
    );
  } catch (error) {
    console.error(
      "[Runtime Benchmark] Unable to write benchmark.",
      error,
    );
  }
}