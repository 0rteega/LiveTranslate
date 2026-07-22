export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { sessionStore } from "@/lib/session-store";
import { SUPPORTED_LANGUAGES } from "@/lib/constants";
import { translateBatch } from "@/lib/translation-service";

/*
  OLD ABACUS IMPLEMENTATION

  Keep this temporarily if you want by moving it to:

  lib/ai/abacus.ts

  We won't use it anymore in this route.
*/

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { requireAuth } = await import("@/lib/auth-guard");

    const denied = await requireAuth();

    if (denied) return denied;

    const body = await request.json();

    const text = body?.text;

    const sourceLanguage = body?.sourceLanguage ?? "en";

    const sessionId = params?.id;

    if (!text || typeof text !== "string" || text.trim().length === 0) {
      return NextResponse.json(
        { error: "No text provided" },
        { status: 400 }
      );
    }

    const targetLangs = SUPPORTED_LANGUAGES
      .filter((l) => l.code !== sourceLanguage)
      .map((l) => ({
        code: l.code,
        name: l.name,
      }));

    const timestamp = new Date().toISOString();

    // Broadcast original text immediately
    sessionStore.broadcast(sessionId, sourceLanguage, {
      type: "translation",
      text,
      originalText: text,
      language: sourceLanguage,
      timestamp,
    });

    // Translate through the Translation Service
    const translations = await translateBatch(
      text,
      sourceLanguage,
      targetLangs
    );

    const results = targetLangs.map((lang) => {
      const translated = translations[lang.code] ?? text;

      sessionStore.broadcast(sessionId, lang.code, {
        type: "translation",
        text: translated,
        originalText: text,
        language: lang.code,
        timestamp,
      });

      return {
        code: lang.code,
        text: translated,
      };
    });

    results.push({
      code: sourceLanguage,
      text,
    });

    return NextResponse.json({
      success: true,
      translations: results,
    });
  } catch (error: any) {
    console.error("Translation error:", error);

    return NextResponse.json(
      {
        error: error?.message ?? "Translation failed",
      },
      {
        status: 500,
      }
    );
  }
}