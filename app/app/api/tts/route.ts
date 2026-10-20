import { websocketFetch } from "@/lib/websocket/transport";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  getLanguage,
} from "@/app/runtime/language-registry";

import {
  cleanFillers,
  isOnlyFillers,
} from "@/lib/text-cleanup";

import {
  getTTSProviderUrl,
  speak,
} from "@/lib/tts-service";


interface ConferenceTTSRequest {
  text?: string;
  language?: string;

  sessionId?: string;
  sessionName?: string;
  runId?: string;
  chunkSequence?: number;
}


function resolveAudioUrl(
  audioUrl: string,
  providerUrl: string,
): string {
  return new URL(
    audioUrl,
    `${providerUrl}/`,
  ).toString();
}


function resolveAudioFormat(
  audioUrl: string,
  contentType: string | null,
): string {
  const normalizedContentType =
    contentType?.toLowerCase() ?? "";

  if (
    normalizedContentType.includes(
      "mpeg",
    )
  ) {
    return "mp3";
  }

  if (
    normalizedContentType.includes(
      "wav",
    )
  ) {
    return "wav";
  }

  if (
    normalizedContentType.includes(
      "ogg",
    )
  ) {
    return "ogg";
  }

  if (
    normalizedContentType.includes(
      "webm",
    )
  ) {
    return "webm";
  }

  try {
    const pathname =
      new URL(
        audioUrl,
      ).pathname.toLowerCase();

    if (
      pathname.endsWith(
        ".mp3",
      )
    ) {
      return "mp3";
    }

    if (
      pathname.endsWith(
        ".ogg",
      )
    ) {
      return "ogg";
    }

    if (
      pathname.endsWith(
        ".webm",
      )
    ) {
      return "webm";
    }
  } catch {
    // WAV is the default format for the
    // current local TTS providers.
  }

  return "wav";
}


function browserTTSFallback(
  text: string,
  language: string,
  error?: unknown,
) {
  if (error) {
    console.error(
      "[Conference TTS] Local synthesis failed. " +
        "Falling back to browser TTS:",
      error,
    );
  }

  return NextResponse.json({
    text,
    language,
    method: "browser_tts",
  });
}


export async function POST(
  request: NextRequest,
) {
  let fallbackText = "";
  let fallbackLanguage = "en";

  try {
    const body =
      (await request.json()) as ConferenceTTSRequest;

    const text =
      typeof body.text === "string"
        ? body.text.trim()
        : "";

    const languageCode =
      typeof body.language === "string" &&
      body.language.trim()
        ? body.language.trim()
        : "en";

    const sessionId =
      typeof body.sessionId === "string" &&
      body.sessionId.trim()
        ? body.sessionId.trim()
        : undefined;

    const sessionName =
      typeof body.sessionName === "string" &&
      body.sessionName.trim()
        ? body.sessionName.trim()
        : undefined;

    const runId =
      typeof body.runId === "string" &&
      body.runId.trim()
        ? body.runId.trim()
        : undefined;

    const chunkSequence =
      typeof body.chunkSequence === "number" &&
      Number.isFinite(
        body.chunkSequence,
      )
        ? body.chunkSequence
        : undefined;

    fallbackText =
      text;

    fallbackLanguage =
      languageCode;

    if (!text) {
      return NextResponse.json(
        {
          error:
            "No text provided",
        },
        {
          status: 400,
        },
      );
    }

    const cleanedText =
      cleanFillers(
        text,
      );

    if (
      !cleanedText ||
      isOnlyFillers(
        text,
      )
    ) {
      return NextResponse.json({
        text: "",
        language:
          languageCode,
        method:
          "skip",
      });
    }

    /*
     * The language registry remains the
     * single source of truth for TTS routing.
     *
     * The conference frontend supplies only
     * the Runtime language code.
     */
    const runtimeLanguage =
      getLanguage(
        languageCode,
      );

    if (!runtimeLanguage) {
      console.warn(
        `[Conference TTS] Unsupported language: ` +
          `${languageCode}`,
      );

      return browserTTSFallback(
        cleanedText,
        languageCode,
      );
    }

    /*
     * Resolve the selected TTS service from
     * the provider stored in the registry.
     *
     * Current providers:
     *
     * - Kokoro    -> localhost:8002
     * - OmniVoice -> localhost:8004
     */
    const providerUrl =
      getTTSProviderUrl(
        runtimeLanguage.provider,
      );

    /*
     * Construct the common provider request.
     *
     * Kokoro uses the registry-selected voice.
     * OmniVoice currently uses its standard
     * built-in voice.
     *
     * Session correlation fields are forwarded
     * using the snake_case names expected by
     * the Python providers.
     */
    const synthesisRequest = {
      text:
        cleanedText,

      language:
        runtimeLanguage.code,

      provider:
        runtimeLanguage.provider,

      model:
        runtimeLanguage.model,

      ...(runtimeLanguage.voice
        ? {
            voice:
              runtimeLanguage.voice,
          }
        : {}),

      session_id:
        sessionId,

      session_name:
        sessionName,

      run_id:
        runId,

      chunk_sequence:
        chunkSequence,
    };

    const synthesis =
      await speak(
        synthesisRequest,
      );

    if (
      !synthesis.success ||
      !synthesis.data?.audio_url
    ) {
      throw new Error(
        "The selected TTS provider returned " +
          "no generated audio URL.",
      );
    }

    const audioUrl =
      resolveAudioUrl(
        synthesis.data.audio_url,
        providerUrl,
      );

    /*
     * The local TTS provider returns a generated
     * audio URL.
     *
     * The current listener expects base64 audio,
     * so this route adapts the provider response
     * to the existing frontend contract.
     */
    const audioResponse =
      await websocketFetch(
        audioUrl,
        {
          cache:
            "no-store",
        },
      );

    if (
      !audioResponse.ok
    ) {
      const errorBody =
        await audioResponse
          .text()
          .catch(
            () => "",
          );

      throw new Error(
        `Unable to retrieve generated TTS audio ` +
          `(${audioResponse.status}). ${errorBody}`,
      );
    }

    const audioBuffer =
      await audioResponse.arrayBuffer();

    if (
      audioBuffer.byteLength === 0
    ) {
      throw new Error(
        "The generated TTS audio file was empty.",
      );
    }

    const audioBase64 =
      Buffer
        .from(
          audioBuffer,
        )
        .toString(
          "base64",
        );

    const format =
      resolveAudioFormat(
        audioUrl,
        audioResponse.headers.get(
          "content-type",
        ),
      );

    console.info(
      "[Conference TTS] Synthesis completed",
      {
        sessionId:
          sessionId ?? null,

        sessionName:
          sessionName ?? null,

        runId:
          runId ?? null,

        chunkSequence:
          chunkSequence ?? null,

        language:
          synthesis.data.language,

        provider:
          synthesis.data.provider,

        providerUrl,

        model:
          synthesis.data.model,

        voice:
          synthesis.data.voice ?? null,

        processing_ms:
          synthesis.data.processing_ms,

        format,
      },
    );

    return NextResponse.json({
      audio:
        audioBase64,

      format,

      text:
        cleanedText,

      language:
        synthesis.data.language,

      method:
        "neural_tts",

      provider:
        synthesis.data.provider,

      model:
        synthesis.data.model,

      voice:
        synthesis.data.voice ?? null,

      processing_ms:
        synthesis.data.processing_ms,

      sessionId:
        sessionId ?? null,

      sessionName:
        sessionName ?? null,

      runId:
        runId ?? null,

      chunkSequence:
        chunkSequence ?? null,
    });
  } catch (error) {
    return browserTTSFallback(
      fallbackText,
      fallbackLanguage,
      error,
    );
  }
}