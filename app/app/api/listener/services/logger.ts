import { websocketFetch } from "@/lib/websocket/transport";
/*
|--------------------------------------------------------------------------
| Listener Logger
|--------------------------------------------------------------------------
|
| Browser-safe listener instrumentation client.
|
| Sends listener runtime/playback events to /api/listener/log.
|
| Logging must NEVER interrupt listener playback. Callers should fire-and-
| forget this function (for example: void logListener(...)).
|
*/

export interface ListenerLogPayload {
  sessionId?: string;

  sessionName?: string;

  runId?: string;

  chunkSequence?: number;

  language?: string;

  event: string;

  data?: Record<string, unknown>;
}

export async function logListener(
  payload: ListenerLogPayload,
): Promise<void> {
  const clientTimestamp =
    new Date().toISOString();

  const clientTimestampMs =
    Date.now();

  try {
    await websocketFetch(
      "/api/listener/log",
      {
        method: "POST",

        headers: {
          "Content-Type":
            "application/json",
        },

        body: JSON.stringify({
          ...payload,

          data: {
            ...payload.data,

            clientTimestamp,

            clientTimestampMs,
          },
        }),

        keepalive: true,
      },
    );
  } catch (error) {
    console.error(
      "[Listener Logger]",
      error,
    );
  }
}