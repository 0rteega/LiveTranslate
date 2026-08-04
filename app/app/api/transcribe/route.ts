export const dynamic = "force-dynamic";

import {
  NextRequest,
  NextResponse,
} from "next/server";

const SPEECH_SERVICE =
  process.env.SPEECH_SERVICE_URL ??
  "http://localhost:8000/transcribe";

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

export async function POST(
  request: NextRequest,
) {
  try {
    const { requireAuth } =
      await import(
        "@/lib/auth-guard"
      );

    const denied = await requireAuth();

    if (denied) {
      return denied;
    }

    const incomingFormData =
      await request.formData();

    const audio =
      incomingFormData.get("audio");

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

    const outgoingFormData =
      new FormData();

    outgoingFormData.append(
      "audio",
      audio,
      audio.name || "audio.webm",
    );

    /*
     * Omit the language field for automatic
     * Faster-Whisper language detection.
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
        incomingFormData.get(field);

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

    const response = await fetch(
      SPEECH_SERVICE,
      {
        method: "POST",
        body: outgoingFormData,
        cache: "no-store",
      },
    );

    const responseText =
      await response.text();

    let responseData: unknown;

    try {
      responseData =
        responseText
          ? JSON.parse(responseText)
          : {};
    } catch {
      responseData = {
        success: false,
        detail:
          responseText ||
          `Speech Service returned an invalid response (${response.status}).`,
      };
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
        status: 500,
      },
    );
  }
}