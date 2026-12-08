export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';

async function isAdministrator() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return false;
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { role: true, approved: true },
  });
  return user?.role === 'admin' && user.approved;
}

export async function GET() {
  if (!await isAdministrator()) return NextResponse.json({ error: 'Administrator access required' }, { status: 403 });
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, approved: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json({ users }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  if (!await isAdministrator()) return NextResponse.json({ error: 'Administrator access required' }, { status: 403 });
  try {
    const body = await request.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json({ error: 'Enter a name and a valid email address.' }, { status: 400 });
    }
    if (password.length < 12 || Buffer.byteLength(password) > 72) {
      return NextResponse.json({ error: 'Password must be at least 12 characters and at most 72 bytes.' }, { status: 400 });
    }
    const hashedPassword = await bcrypt.hash(password, 12);
    await prisma.user.create({ data: { name, email, hashedPassword, approved: true, role: 'operator' } });
    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
    }
    console.error('Failed to create account:', error);
    return NextResponse.json({ error: 'Unable to create account.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!await isAdministrator()) return NextResponse.json({ error: 'Administrator access required' }, { status: 403 });
  const body = await request.json();
  if (typeof body.id !== 'string' || !body.id) return NextResponse.json({ error: 'User ID required' }, { status: 400 });
  const result = await prisma.user.updateMany({ where: { id: body.id, approved: false }, data: { approved: true, approvalToken: null } });
  if (!result.count) return NextResponse.json({ error: 'Pending account not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest) {
  if (!await isAdministrator()) return NextResponse.json({ error: 'Administrator access required' }, { status: 403 });
  const body = await request.json();
  if (typeof body.id !== 'string' || !body.id) return NextResponse.json({ error: 'User ID required' }, { status: 400 });
  // Administrator accounts cannot be removed through this screen.
  const result = await prisma.user.deleteMany({ where: { id: body.id, role: 'operator' } });
  if (!result.count) return NextResponse.json({ error: 'Account not found or cannot be removed.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
