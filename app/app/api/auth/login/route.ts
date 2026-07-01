export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';

// Login is handled by NextAuth's CredentialsProvider via /api/auth/callback/credentials
// This route exists as a placeholder to satisfy routing requirements
export async function POST() {
  return NextResponse.json({ message: 'Use /api/auth/callback/credentials for login' }, { status: 400 });
}
