export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  writeListenerLog,
  ListenerLogEntry,
} from "@/app/runtime/listener-log-writer";

/* -------------------------------------------------------------------------- */
/* POST                                                                        */
/* -------------------------------------------------------------------------- */

export async function POST(
  request: NextRequest,
) {
  try {
    const body =
      (await request.json()) as ListenerLogEntry;

    await writeListenerLog(
      body,
    );

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error(
      "[Listener Logger] Failed to write log.",
      error,
    );

    return NextResponse.json(
      {
        success: false,
      },
      {
        status: 500,
      },
    );
  }
}