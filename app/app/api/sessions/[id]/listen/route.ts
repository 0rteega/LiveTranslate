export const dynamic =
  "force-dynamic";

import {
  NextRequest,
} from "next/server";

import {
  sessionStore,
} from "@/lib/session-store";


function normalizeLanguage(
  value: string | null,
): string {
  const normalized =
    value
      ?.trim()
      .replace(
        "_",
        "-",
      ) ?? "";

  return normalized || "en";
}


function parseBooleanQuery(
  value: string | null,
): boolean {
  if (!value) {
    return false;
  }

  return new Set([
    "1",
    "true",
    "yes",
    "on",
    "enabled",
  ]).has(
    value
      .trim()
      .toLowerCase(),
  );
}


// SSE endpoint for attendees to listen for translations.
export async function GET(
  request: NextRequest,
  {
    params,
  }: {
    params: {
      id: string;
    };
  },
) {
  const sessionId =
    params.id?.trim();

  if (!sessionId) {
    return new Response(
      JSON.stringify({
        error:
          "Session ID is required.",
      }),
      {
        status: 400,
        headers: {
          "Content-Type":
            "application/json",
        },
      },
    );
  }

  const language =
    normalizeLanguage(
      request.nextUrl.searchParams.get(
        "lang",
      ),
    );

  const voiceEnabled =
    parseBooleanQuery(
      request.nextUrl.searchParams.get(
        "voice",
      ),
    );

  const listenerId = [
    sessionId,
    language,
    voiceEnabled
      ? "voice"
      : "text",
    Date.now(),
    Math.random()
      .toString(36)
      .slice(2, 8),
  ].join("-");

  let heartbeat:
    | ReturnType<
        typeof setInterval
      >
    | null = null;

  let cleanedUp = false;

  const cleanup = (
    controller:
      ReadableStreamDefaultController,
  ) => {
    if (cleanedUp) {
      return;
    }

    cleanedUp = true;

    if (heartbeat) {
      clearInterval(
        heartbeat,
      );

      heartbeat = null;
    }

    sessionStore.removeListener(
      sessionId,
      listenerId,
    );

    try {
      controller.close();
    } catch {
      // The stream may already
      // have been closed.
    }
  };

  const stream =
    new ReadableStream({
      start(controller) {
        const encoder =
          new TextEncoder();

        /*
         * Send initial connection metadata so the
         * listener can confirm both language and
         * voice mode.
         */
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "connected",
              listenerId,
              language,
              voiceEnabled,
              sessionId,
            })}\n\n`,
          ),
        );

        sessionStore.addListener(
          sessionId,
          {
            id:
              listenerId,

            language,

            voiceEnabled,

            controller,

            closed:
              false,
          },
        );

        /*
         * Heartbeat every 15 seconds to keep the
         * SSE connection alive through proxies.
         */
        heartbeat =
          setInterval(
            () => {
              try {
                controller.enqueue(
                  encoder.encode(
                    ": heartbeat\n\n",
                  ),
                );
              } catch {
                cleanup(
                  controller,
                );
              }
            },
            15_000,
          );

        request.signal.addEventListener(
          "abort",
          () => {
            cleanup(
              controller,
            );
          },
          {
            once: true,
          },
        );
      },

      cancel() {
        if (heartbeat) {
          clearInterval(
            heartbeat,
          );

          heartbeat = null;
        }

        sessionStore.removeListener(
          sessionId,
          listenerId,
        );

        cleanedUp = true;
      },
    });

  return new Response(
    stream,
    {
      headers: {
        "Content-Type":
          "text/event-stream",

        "Cache-Control":
          "no-cache, no-transform",

        Connection:
          "keep-alive",

        "X-Accel-Buffering":
          "no",
      },
    },
  );
}