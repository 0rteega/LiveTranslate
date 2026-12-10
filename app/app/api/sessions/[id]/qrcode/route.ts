export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const sessionId = params?.id;

    if (!sessionId) {
      return NextResponse.json(
        { error: "Session ID is required" },
        { status: 400 },
      );
    }

    const configuredAppUrl = process.env.APP_URL?.trim().replace(/\/+$/, "");

    const host =
      request.headers.get("x-forwarded-host") ??
      request.headers.get("host") ??
      "localhost:3000";

    const protocol =
      request.headers.get("x-forwarded-proto") ??
      request.nextUrl.protocol.replace(/:$/, "");

    const baseUrl =
      configuredAppUrl ||
      `${protocol}://${host}`;

    const joinUrl = `${baseUrl}/join/${sessionId}`;

    const qrDataUrl = await QRCode.toDataURL(joinUrl, {
      width: 400,
      margin: 2,
      color: {
        dark: "#1a1a2e",
        light: "#ffffff",
      },
    });

    return NextResponse.json({
      qrDataUrl,
      joinUrl,
    });
  } catch (error) {
    console.error("QR generation error:", error);

    return NextResponse.json(
      { error: "Failed to generate QR code" },
      { status: 500 },
    );
  }
}