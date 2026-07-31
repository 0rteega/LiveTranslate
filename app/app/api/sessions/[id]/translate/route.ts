export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";

import { SUPPORTED_LANGUAGES } from "@/lib/constants";
import { sessionStore } from "@/lib/session-store";
import { translateBatch } from "@/lib/translation-service";


type SupportedLanguage =
  (typeof SUPPORTED_LANGUAGES)[number];

type SupportedLanguageCode =
  SupportedLanguage["code"];

type TargetLanguage = {
  code: SupportedLanguageCode;
  name: SupportedLanguage["name"];
};

type TranslateRequestBody = {
  text?: unknown;
  sourceLanguage?: unknown;
  sessionName?: unknown;
  runId?: unknown;
  chunkSequence?: unknown;
};


function normalizeOptionalString(
  value: unknown
): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const normalized = value.trim();

  return normalized.length > 0
    ? normalized
    : undefined;
}


function normalizeChunkSequence(
  value: unknown
): number | undefined {
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1
  ) {
    return value;
  }

  return undefined;
}


function isSupportedLanguageCode(
  value: string
): value is SupportedLanguageCode {
  return SUPPORTED_LANGUAGES.some(
    (language) => language.code === value
  );
}


function getTargetLanguages(
  sessionId: string,
  sourceLanguage: string
): TargetLanguage[] {
  const activeLanguageCodes =
    sessionStore.getActiveListenerLanguages(sessionId);

  const targetLanguages: TargetLanguage[] = [];

  for (const languageCode of activeLanguageCodes) {
    if (languageCode === sourceLanguage) {
      continue;
    }

    if (!isSupportedLanguageCode(languageCode)) {
      console.warn(
        "[Runtime] Ignoring unsupported listener language.",
        {
          sessionId,
          languageCode,
        }
      );

      continue;
    }

    const language = SUPPORTED_LANGUAGES.find(
      (item) => item.code === languageCode
    );

    if (!language) {
      continue;
    }

    targetLanguages.push({
      code: language.code,
      name: language.name,
    });
  }

  return targetLanguages;
}


export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const requestStartedAt = performance.now();

  try {
    const { requireAuth } = await import(
      "@/lib/auth-guard"
    );

    const denied = await requireAuth();

    if (denied) {
      return denied;
    }

    const body =
      (await request.json()) as TranslateRequestBody;

    const text =
      typeof body.text === "string"
        ? body.text.trim()
        : "";

    const sourceLanguage =
      normalizeOptionalString(body.sourceLanguage) ??
      "en";

    const sessionName =
      normalizeOptionalString(body.sessionName);

    const runId =
      normalizeOptionalString(body.runId);

    const chunkSequence =
      normalizeChunkSequence(body.chunkSequence);

    const sessionId = params.id;

    if (!text) {
      return NextResponse.json(
        {
          success: false,
          error: "No text provided",
        },
        {
          status: 400,
        }
      );
    }

    const targetLanguages = getTargetLanguages(
      sessionId,
      sourceLanguage
    );

    const activeListenerLanguages =
      sessionStore.getActiveListenerLanguages(
        sessionId
      );

    const listenerCounts =
      sessionStore.getListenerCountByLanguage(
        sessionId
      );

    const timestamp = new Date().toISOString();

    /*
     * Send the original transcript to listeners using the
     * speaker's source language.
     */
    sessionStore.broadcast(
      sessionId,
      sourceLanguage,
      {
        type: "translation",
        text,
        originalText: text,
        language: sourceLanguage,
        timestamp,
        sessionId,
        sessionName,
        runId,
        chunkSequence,
      }
    );

    /*
     * Skip the Translation service when no active listener
     * requires a different language.
     */
    if (targetLanguages.length === 0) {
      const totalMs =
        Math.round(
          (performance.now() - requestStartedAt) *
            100
        ) / 100;

      console.info(
        "[Runtime] Translation skipped.",
        {
          sessionId,
          sessionName,
          runId,
          chunkSequence,
          sourceLanguage,
          activeListenerLanguages,
          listenerCounts,
          reason:
            "No active listeners require translation.",
          totalMs,
        }
      );

      return NextResponse.json({
        success: true,
        translations: [
          {
            code: sourceLanguage,
            text,
          },
        ],
        runtime: {
          sessionId,
          sessionName,
          runId,
          chunkSequence,
          sourceLanguage,
          targetLanguages: [],
          activeListenerLanguages,
          listenerCounts,
          translationSkipped: true,
          totalMs,
        },
      });
    }

    const translationStartedAt =
      performance.now();

    /*
     * The existing Translation client currently accepts
     * three arguments. Session context will be added there next.
     */
    const translations = await translateBatch(
      text,
      sourceLanguage,
      targetLanguages,
      {
        sessionId,
        sessionName,
        runId,
        chunkSequence,
      }
    );

    const translationMs =
      Math.round(
        (
          performance.now() -
          translationStartedAt
        ) * 100
      ) / 100;

    const results: Array<{
      code: string;
      text: string;
    }> = [];

    for (const language of targetLanguages) {
      const translatedText =
        translations[language.code] ?? text;

      sessionStore.broadcast(
        sessionId,
        language.code,
        {
          type: "translation",
          text: translatedText,
          originalText: text,
          language: language.code,
          timestamp,
          sessionId,
          sessionName,
          runId,
          chunkSequence,
        }
      );

      results.push({
        code: language.code,
        text: translatedText,
      });
    }

    results.push({
      code: sourceLanguage,
      text,
    });

    const totalMs =
      Math.round(
        (performance.now() - requestStartedAt) *
          100
      ) / 100;

    console.info(
      "[Runtime] Translation completed.",
      {
        sessionId,
        sessionName,
        runId,
        chunkSequence,
        sourceLanguage,
        activeListenerLanguages,
        targetLanguages: targetLanguages.map(
          (language) => language.code
        ),
        listenerCounts,
        translationMs,
        totalMs,
      }
    );

    return NextResponse.json({
      success: true,
      translations: results,
      runtime: {
        sessionId,
        sessionName,
        runId,
        chunkSequence,
        sourceLanguage,
        targetLanguages: targetLanguages.map(
          (language) => language.code
        ),
        activeListenerLanguages,
        listenerCounts,
        translationSkipped: false,
        translationMs,
        totalMs,
      },
    });
  } catch (error: unknown) {
    const totalMs =
      Math.round(
        (performance.now() - requestStartedAt) *
          100
      ) / 100;

    const message =
      error instanceof Error
        ? error.message
        : "Translation failed";

    console.error(
      "[Runtime] Translation failed.",
      {
        error: message,
        totalMs,
      }
    );

    return NextResponse.json(
      {
        success: false,
        error: message,
        runtime: {
          totalMs,
        },
      },
      {
        status: 500,
      }
    );
  }
}