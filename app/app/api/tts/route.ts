export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";

import { getLanguage } from "@/app/runtime/language-registry";
import { cleanFillers, isOnlyFillers } from "@/lib/text-cleanup";
import { speak } from "@/lib/tts-service";

const TTS_SERVICE_URL =
  process.env.TTS_SERVICE_URL ?? "http://localhost:8002";

interface ConferenceTTSRequest {
  text?: string;
  language?: string;
}

function resolveAudioUrl(audioUrl: string): string {
  return new URL(audioUrl, `${TTS_SERVICE_URL}/`).toString();
}

function resolveAudioFormat(
  audioUrl: string,
  contentType: string | null,
): string {
  const normalizedContentType = contentType?.toLowerCase() ?? "";

  if (normalizedContentType.includes("mpeg")) {
    return "mp3";
  }

  if (normalizedContentType.includes("wav")) {
    return "wav";
  }

  if (normalizedContentType.includes("ogg")) {
    return "ogg";
  }

  if (normalizedContentType.includes("webm")) {
    return "webm";
  }

  try {
    const pathname = new URL(audioUrl).pathname.toLowerCase();

    if (pathname.endsWith(".mp3")) {
      return "mp3";
    }

    if (pathname.endsWith(".ogg")) {
      return "ogg";
    }

    if (pathname.endsWith(".webm")) {
      return "webm";
    }
  } catch {
    // Use WAV as the current local TTS default.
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
      "[Conference TTS] Local synthesis failed. Falling back to browser TTS:",
      error,
    );
  }

  return NextResponse.json({
    text,
    language,
    method: "browser_tts",
  });
}

export async function POST(request: NextRequest) {
  let fallbackText = "";
  let fallbackLanguage = "en";

  try {
    const body = (await request.json()) as ConferenceTTSRequest;

    const text =
      typeof body.text === "string"
        ? body.text.trim()
        : "";

    const languageCode =
      typeof body.language === "string" && body.language.trim()
        ? body.language.trim()
        : "en";

    fallbackText = text;
    fallbackLanguage = languageCode;

    if (!text) {
      return NextResponse.json(
        {
          error: "No text provided",
        },
        {
          status: 400,
        },
      );
    }

    const cleanedText = cleanFillers(text);

    if (!cleanedText || isOnlyFillers(text)) {
      return NextResponse.json({
        text: "",
        language: languageCode,
        method: "skip",
      });
    }

    /*
     * The language registry is the single source of truth for TTS routing.
     * The conference frontend only supplies the language code.
     */
    const runtimeLanguage = getLanguage(languageCode);

    if (!runtimeLanguage) {
      console.warn(
        `[Conference TTS] Unsupported language: ${languageCode}`,
      );

      return browserTTSFallback(
        cleanedText,
        languageCode,
      );
    }

    /*
     * Construct the provider request without forcing a voice.
     *
     * Kokoro registry entries include a voice.
     * MOSS entries omit it because MOSS selects the voice from the language.
     */
    const synthesisRequest = {
      text: cleanedText,
      language: runtimeLanguage.code,
      provider: runtimeLanguage.provider,
      model: runtimeLanguage.model,
      ...(runtimeLanguage.voice
        ? { voice: runtimeLanguage.voice }
        : {}),
    };

    const synthesis = await speak(synthesisRequest);

    if (!synthesis.success || !synthesis.data?.audio_url) {
      throw new Error(
        "The TTS Service returned no generated audio URL.",
      );
    }

    const audioUrl = resolveAudioUrl(
      synthesis.data.audio_url,
    );

    /*
     * The local TTS service returns a generated audio URL.
     * The current listener expects base64 audio, so this API route adapts
     * the new service response to the existing frontend contract.
     */
    const audioResponse = await fetch(audioUrl, {
      cache: "no-store",
    });

    if (!audioResponse.ok) {
      const errorBody = await audioResponse
        .text()
        .catch(() => "");

      throw new Error(
        `Unable to retrieve generated TTS audio ` +
          `(${audioResponse.status}). ${errorBody}`,
      );
    }

    const audioBuffer = await audioResponse.arrayBuffer();

    if (audioBuffer.byteLength === 0) {
      throw new Error(
        "The generated TTS audio file was empty.",
      );
    }

    const audioBase64 =
      Buffer.from(audioBuffer).toString("base64");

    const format = resolveAudioFormat(
      audioUrl,
      audioResponse.headers.get("content-type"),
    );

    console.info("[Conference TTS] Synthesis completed", {
      language: synthesis.data.language,
      provider: synthesis.data.provider,
      model: synthesis.data.model,
      voice: synthesis.data.voice ?? null,
      processing_ms: synthesis.data.processing_ms,
      format,
    });

    return NextResponse.json({
      audio: audioBase64,
      format,
      text: cleanedText,
      language: synthesis.data.language,
      method: "neural_tts",

      provider: synthesis.data.provider,
      model: synthesis.data.model,
      voice: synthesis.data.voice ?? null,
      processing_ms: synthesis.data.processing_ms,
    });
  } catch (error) {
    return browserTTSFallback(
      fallbackText,
      fallbackLanguage,
      error,
    );
  }
}