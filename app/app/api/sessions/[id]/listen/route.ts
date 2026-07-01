export const dynamic = "force-dynamic";

import { NextRequest } from 'next/server';
import { sessionStore } from '@/lib/session-store';

// SSE endpoint for attendees to listen for translations
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const language = request.nextUrl.searchParams.get('lang') ?? 'en';
  const sessionId = params?.id;
  const listenerId = `${sessionId}-${language}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();

      // Send initial connection message
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'connected', language, sessionId })}\n\n`));

      sessionStore.addListener(sessionId, {
        id: listenerId,
        language,
        controller,
        closed: false,
      });

      // Heartbeat every 15s to keep connection alive
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: heartbeat\n\n`));
        } catch (e: any) {
          clearInterval(heartbeat);
        }
      }, 15000);

      // Cleanup on close
      request.signal.addEventListener('abort', () => {
        clearInterval(heartbeat);
        sessionStore.removeListener(sessionId, listenerId);
        try { controller.close(); } catch (e: any) { /* already closed */ }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
