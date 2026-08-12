/*
|--------------------------------------------------------------------------
| Listener Log Writer
|--------------------------------------------------------------------------
|
| Persists listener playback events as JSON Lines (JSONL).
|
| Every browser event (receive, queue, play, finish, error...)
| becomes one append-only record.
|
| Logging must NEVER interrupt the conference runtime.
|
*/

import { mkdir, appendFile } from "fs/promises";
import path from "path";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

export interface ListenerLogEntry {
  timestamp: string;

  sessionId?: string;

  sessionName?: string;

  runId?: string;

  chunkSequence?: number;

  language?: string;

  event: string;

  data?: Record<string, unknown>;
}

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

const LOG_DIRECTORY =
  path.join(
    process.cwd(),
    "logs",
    "listener",
  );

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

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

function buildFilename(
  entry: ListenerLogEntry,
): string {
  const today =
    new Date()
      .toISOString()
      .slice(0, 10);

  const session =
    entry.sessionName?.trim()
      ? sanitizeFilename(
          entry.sessionName,
        )
      : entry.sessionId?.trim()
        ? sanitizeFilename(
            entry.sessionId,
          )
        : "unknown-session";

  return `${session}_${today}.jsonl`;
}

/* -------------------------------------------------------------------------- */
/* Writer                                                                     */
/* -------------------------------------------------------------------------- */

export async function writeListenerLog(
  entry: ListenerLogEntry,
): Promise<void> {
  try {
    await mkdir(
      LOG_DIRECTORY,
      {
        recursive: true,
      },
    );

    const filepath =
      path.join(
        LOG_DIRECTORY,
        buildFilename(
          entry,
        ),
      );

    await appendFile(
      filepath,
      JSON.stringify({
        ...entry,

        timestamp:
          new Date().toISOString(),
      }) + "\n",
      "utf8",
    );
  } catch (error) {
    console.error(
      "[Listener Logger] Unable to write log.",
      error,
    );
  }
}