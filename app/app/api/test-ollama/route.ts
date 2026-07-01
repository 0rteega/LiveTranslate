import { NextResponse } from "next/server";
import { translateBatch } from "@/lib/ai/ollama";

export async function GET() {
  try {
    const result = await translateBatch(
      "Welcome to our conference!",
      "English",
      [
        { code: "es", name: "Spanish" },
        { code: "fr", name: "French" },
        { code: "de", name: "German" },
      ]
    );

    return NextResponse.json(result);
  } catch (error: any) {
    console.error(error);

    return NextResponse.json(
      {
        success: false,
        error: error.message,
      },
      { status: 500 }
    );
  }
}