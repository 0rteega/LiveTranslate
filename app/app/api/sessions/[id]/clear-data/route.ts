export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth } from '@/lib/auth-guard';
import { clearSessionFiles, SessionAudioCleanupError } from '@/lib/session-data-cleanup';

export async function POST(_request: NextRequest, { params }: { params: { id: string } }) {
  const denied = await requireAuth();
  if (denied) return denied;
  const id = params.id;
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    return NextResponse.json({ error: 'Invalid session ID' }, { status: 400 });
  }
  try {
    const session = await prisma.session.findUnique({ where: { id } });
    if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });

    await clearSessionFiles(id);
    await prisma.session.update({ where: { id }, data: { transcript: null } });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof SessionAudioCleanupError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error('Failed to clear session data:', error);
    return NextResponse.json({ error: 'Failed to clear session data. Please try again.' }, { status: 500 });
  }
}
