export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { provisionFirstAdmin } from '@/lib/first-admin';
import { prisma } from '@/lib/db';

export async function GET() {
  try {
    const [count, completed] = await Promise.all([prisma.user.count({ where: { role: 'admin' } }), prisma.installation.findUnique({ where: { id: 'initial' } })]);
    return NextResponse.json({ setupRequired: count === 0 && !completed }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Database unavailable. Check that migrations have been applied.' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const expected = process.env.LIVETRANSLATE_SETUP_CODE || '';
    const suppliedBytes = Buffer.from(code);
    const expectedBytes = Buffer.from(expected);
    if (!expected || suppliedBytes.length !== expectedBytes.length || !timingSafeEqual(suppliedBytes, expectedBytes)) {
      return NextResponse.json({ error: 'Invalid setup code' }, { status: 403 });
    }
    const result = await provisionFirstAdmin(body);
    if (result === 'invalid') return NextResponse.json({ error: 'Enter a name, a valid email, and a password of at most 72 bytes.' }, { status: 400 });
    if (result === 'complete') return NextResponse.json({ error: 'Setup has already been completed.' }, { status: 409 });
    if (result === 'short') return NextResponse.json({ error: 'A new administrator password must have at least 12 characters.' }, { status: 400 });
    if (result === 'existing') return NextResponse.json({ error: 'For an existing approved account, enter its current password, or use a new email address.' }, { status: 409 });
    delete process.env.LIVETRANSLATE_SETUP_CODE;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('First-time setup failed:', error);
    return NextResponse.json({ error: 'Setup failed. Check the server and database, then try again.' }, { status: 500 });
  }
}
