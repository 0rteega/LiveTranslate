export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { sessionStore } from '@/lib/session-store';
import { clearSessionFiles, SessionAudioCleanupError } from '@/lib/session-data-cleanup';

// GET: Get a single session
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await prisma.session.findUnique({
      where: { id: params?.id },
    });
    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }
    const listenerCount = sessionStore.getListenerCount(session.id);
    return NextResponse.json({ session, listenerCount, listenersByLanguage: sessionStore.getListenerCountByLanguage(session.id) });
  } catch (error: any) {
    console.error('Failed to fetch session:', error);
    return NextResponse.json({ error: 'Failed to fetch session' }, { status: 500 });
  }
}

// DELETE: Delete a session (admin only)
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { requireAuth } = await import('@/lib/auth-guard');
    const denied = await requireAuth();
    if (denied) return denied;
    const session = await prisma.session.findUnique({ where: { id: params?.id } });
    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }
    await clearSessionFiles(session.id);
    // End SSE connections if session is still active
    if (session.status === 'active') {
      sessionStore.endSession(params?.id);
    }
    await prisma.session.delete({ where: { id: params?.id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    if (error instanceof SessionAudioCleanupError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error('Failed to delete session:', error);
    return NextResponse.json({ error: 'Failed to delete session' }, { status: 500 });
  }
}

// PATCH: Update session (admin only)
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { requireAuth } = await import('@/lib/auth-guard');
    const denied = await requireAuth();
    if (denied) return denied;
    const body = await request.json();
    const status = body?.status;
    if (status === 'active') {
      const session = await prisma.session.update({
        where: { id: params.id },
        data: { status: 'active', endedAt: null },
      });
      return NextResponse.json({ session });
    }
    if (status === 'ended') {
      const transcript = body?.transcript;
      const session = await prisma.session.update({
        where: { id: params?.id },
        data: {
          status: 'ended',
          endedAt: new Date(),
          ...(transcript ? { transcript } : {}),
        },
      });
      sessionStore.endSession(params?.id);
      return NextResponse.json({ session });
    }
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  } catch (error: any) {
    console.error('Failed to update session:', error);
    return NextResponse.json({ error: 'Failed to update session' }, { status: 500 });
  }
}
