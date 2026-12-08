export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import bcrypt from 'bcryptjs';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = typeof body.email === 'string' ? body.email.toLowerCase().trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !password || name.length > 100) return NextResponse.json({ error: 'A valid email and password are required' }, { status: 400 });
    if (password.length < 12 || Buffer.byteLength(password) > 72) return NextResponse.json({ error: 'Password must be at least 12 characters and at most 72 bytes' }, { status: 400 });
    if (await prisma.user.findUnique({ where: { email } })) return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 });
    const hashedPassword = await bcrypt.hash(password, 12);
    await prisma.user.create({ data: { email, hashedPassword, name: name || null } });
    return NextResponse.json({ success: true, pendingApproval: true });
  } catch (error) {
    console.error('Signup error:', error);
    return NextResponse.json({ error: 'Signup failed' }, { status: 500 });
  }
}
