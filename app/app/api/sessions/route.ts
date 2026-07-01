export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { sessionStore } from '@/lib/session-store';

// GET: List sessions
export async function GET() {
  try {
    const sessions = await prisma.session.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return NextResponse.json({ sessions });
  } catch (error: any) {
    console.error('Failed to fetch sessions:', error);
    return NextResponse.json({ error: 'Failed to fetch sessions' }, { status: 500 });
  }
}

// POST: Create a new session (admin only)
export async function POST(request: NextRequest) {
  try {
    const { requireAuth } = await import('@/lib/auth-guard');
    const denied = await requireAuth();
    if (denied) return denied;
    const body = await request.json();
    const name = body?.name ?? 'Untitled Session';
    const sourceLanguage = body?.sourceLanguage ?? 'en';
    const domain = body?.domain ?? 'general';
    const customTerms = body?.customTerms ?? null;
    const session = await prisma.session.create({
      data: { name, status: 'active', sourceLanguage, domain, customTerms },
    });
    return NextResponse.json({ session });
  } catch (error: any) {
    console.error('Failed to create session:', error);
    return NextResponse.json({ error: 'Failed to create session' }, { status: 500 });
  }
}
