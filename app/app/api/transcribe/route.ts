export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";

const SPEECH_SERVICE = "http://localhost:8000/transcribe";

export async function POST(request: NextRequest) {
  try {
    const { requireAuth } = await import("@/lib/auth-guard");

    const denied = await requireAuth();

    if (denied) return denied;

    const formData = await request.formData();

    const response = await fetch(SPEECH_SERVICE, {
      method: "POST",
      body: formData,
    });

    const data = await response.json();

    return NextResponse.json(data, {
      status: response.status,
    });

  } catch (error: any) {
    console.error("Speech proxy error:", error);

    return NextResponse.json(
      {
        success: false,
        error: error?.message ?? "Speech Service unavailable",
      },
      {
        status: 500,
      }
    );
  }
}