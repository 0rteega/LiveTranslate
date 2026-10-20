import { websocketFetch } from "@/lib/websocket/transport";
/*
|--------------------------------------------------------------------------
| Listener Logger
|--------------------------------------------------------------------------
|
| Sends listener playback events to the server.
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
  try {
    await websocketFetch(
      "/api/listener/log",
      {
        method: "POST",

        headers: {
          "Content-Type":
            "application/json",
        },

        body: JSON.stringify(
          payload,
        ),
      },
    );
  } catch (error) {
    console.error(
      "[Listener Logger]",
      error,
    );
  }
}