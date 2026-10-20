import { websocketFetch } from "@/lib/websocket/transport";
export const dynamic = "force-dynamic";

import {
  NextRequest,
  NextResponse,
} from "next/server";


const DEFAULT_SPEECH_SERVICE_BASE_URL =
  "http://127.0.0.1:8000";


function normalizeServiceBaseUrl(
  value: string | undefined,
): string {
  const configuredValue =
    value?.trim() ||
    DEFAULT_SPEECH_SERVICE_BASE_URL;

  return configuredValue
    .replace(/\/+$/, "")
    .replace(/\/transcribe$/, "");
}


const SPEECH_SERVICE_BASE_URL =
  normalizeServiceBaseUrl(
    process.env.SPEECH_SERVICE_URL,
  );

const SPEECH_TRANSCRIBE_URL =
  `${SPEECH_SERVICE_BASE_URL}/transcribe`;

const SPEECH_HEALTH_URL =
  `${SPEECH_SERVICE_BASE_URL}/health`;


const AUTOMATIC_LANGUAGE_VALUES =
  new Set([
    "",
    "auto",
    "undefined",
    "null",
  ]);


function normalizeLanguage(
  value: FormDataEntryValue | null,
): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const normalized =
    value.trim().toLowerCase();

  if (
    AUTOMATIC_LANGUAGE_VALUES.has(
      normalized,
    )
  ) {
    return undefined;
  }

  return normalized;
}


async function parseServiceResponse(
  response: Response,
): Promise<unknown> {
  const responseText =
    await response.text();

  if (!responseText) {
    return {};
  }

  try {
    return JSON.parse(
      responseText,
    ) as unknown;
  } catch {
    return {
      success: false,
      detail: responseText,
    };
  }
}


/**
 * Check whether the Speech service is running.
 *
 * This endpoint will later be used by the
 * Prepare Conference workflow.
 */
export async function GET() {
  try {
    const response = await websocketFetch(
      SPEECH_HEALTH_URL,
      {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(
          5_000,
        ),
      },
    );

    const serviceData =
      await parseServiceResponse(
        response,
      );

    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          service: "speech",
          status: "unavailable",
          running: true,
          ready: false,
          endpoint:
            SPEECH_SERVICE_BASE_URL,
          detail: serviceData,
        },
        {
          status: 503,
        },
      );
    }

    return NextResponse.json(
      {
        success: true,
        service: "speech",
        status: "ready",
        running: true,
        ready: true,
        endpoint:
          SPEECH_SERVICE_BASE_URL,
        data: serviceData,
      },
      {
        status: 200,
      },
    );
  } catch (error: unknown) {
    const errorMessage =
      error instanceof Error
        ? error.message
        : "Speech Service unavailable";

    return NextResponse.json(
      {
        success: false,
        service: "speech",
        status: "stopped",
        running: false,
        ready: false,
        endpoint:
          SPEECH_SERVICE_BASE_URL,
        detail: errorMessage,
      },
      {
        status: 503,
      },
    );
  }
}


/**
 * Proxy an audio transcription request to the
 * local Faster-Whisper Speech service.
 */
export async function POST(
  request: NextRequest,
) {
  try {
    const { requireAuth } =
      await import(
        "@/lib/auth-guard"
      );

    const denied =
      await requireAuth();

    if (denied) {
      return denied;
    }

    const incomingFormData =
      await request.formData();

    const audio =
      incomingFormData.get(
        "audio",
      );

    if (!(audio instanceof File)) {
      return NextResponse.json(
        {
          success: false,
          detail:
            "An audio file is required.",
        },
        {
          status: 400,
        },
      );
    }

    if (audio.size === 0) {
      return NextResponse.json(
        {
          success: false,
          detail:
            "The supplied audio file is empty.",
        },
        {
          status: 400,
        },
      );
    }

    const outgoingFormData =
      new FormData();

    outgoingFormData.append(
      "audio",
      audio,
      audio.name ||
        "audio.webm",
    );

    /*
     * Omit the language field when automatic
     * Faster-Whisper language detection is
     * requested.
     */
    const language =
      normalizeLanguage(
        incomingFormData.get(
          "language",
        ),
      );

    if (language) {
      outgoingFormData.append(
        "language",
        language,
      );
    }

    const optionalFields = [
      "session_id",
      "session_name",
      "run_id",
      "chunk_sequence",
      "initial_prompt",
      "hotwords",
    ] as const;

    for (
      const field of optionalFields
    ) {
      const value =
        incomingFormData.get(
          field,
        );

      if (
        typeof value === "string" &&
        value.trim()
      ) {
        outgoingFormData.append(
          field,
          value.trim(),
        );
      }
    }

    const response = await websocketFetch(
      SPEECH_TRANSCRIBE_URL,
      {
        method: "POST",
        body: outgoingFormData,
        cache: "no-store",
        signal: AbortSignal.timeout(
          120_000,
        ),
      },
    );

    const responseData =
      await parseServiceResponse(
        response,
      );

    if (
      !response.ok &&
      typeof responseData === "object" &&
      responseData !== null
    ) {
      return NextResponse.json(
        responseData,
        {
          status: response.status,
        },
      );
    }

    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          detail:
            `Speech Service request failed (${response.status}).`,
        },
        {
          status: response.status,
        },
      );
    }

    return NextResponse.json(
      responseData,
      {
        status: response.status,
      },
    );
  } catch (error: unknown) {
    console.error(
      "Speech proxy error:",
      error,
    );

    const errorMessage =
      error instanceof Error
        ? error.message
        : "Speech Service unavailable";

    return NextResponse.json(
      {
        success: false,
        detail: errorMessage,
      },
      {
        status: 503,
      },
    );
  }
}