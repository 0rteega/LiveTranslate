import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth-guard';
import { getTTSProviderUrl } from '@/lib/tts-service';
import { websocketFetch } from '@/lib/websocket/transport';

export const dynamic = 'force-dynamic';

async function forward(request: NextRequest) {
  const denied = await requireAuth();
  if (denied) return denied;

  const engine = request.nextUrl.searchParams.get('engine');
  const reload = request.method === 'POST';
  let base: string;
  switch (engine) {
    case 'speech':
      base = process.env.SPEECH_SERVICE_URL ?? 'http://localhost:8000';
      break;
    case 'translation':
      base = process.env.TRANSLATION_SERVICE_URL ?? process.env.NEXT_PUBLIC_TRANSLATION_SERVICE_URL ?? 'http://127.0.0.1:8007';
      break;
    case 'tts':
      base = getTTSProviderUrl('omnivoice');
      if (!reload && request.method !== 'GET') return NextResponse.json({ error: 'TTS settings are read-only.' }, { status: 405 });
      break;
    default:
      return NextResponse.json({ error: 'Unknown engine.' }, { status: 400 });
  }

  const operation = reload ? 'runtime-reload' : engine === 'tts' ? 'config' : 'runtime-settings';
  try {
    const url = new URL(`/${operation}`, base);
    const response = await websocketFetch(url, {
      method: request.method,
      ...(request.method === 'PUT' ? {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(await request.json()),
      } : {}),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const detail = body?.detail;
      const error = Array.isArray(detail)
        ? detail.map(issue => issue.msg).join(' ')
        : typeof detail === 'string'
          ? detail
          : reload ? 'Reload failed. Check the service log before trying again.' : 'The service could not process the settings.';
      return NextResponse.json({ error }, { status: response.status });
    }
    return NextResponse.json(await response.json());
  } catch (error) {
    console.error(`Control Center ${engine} request failed:`, error);
    return NextResponse.json({ error: 'Could not reach the service. Check that it is running.' }, { status: 502 });
  }
}

export const GET = forward;
export const PUT = forward;
export const DELETE = forward;
export const POST = forward;
