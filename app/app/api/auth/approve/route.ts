import { NextResponse } from 'next/server';

// Account approval now requires a signed-in administrator.
export async function GET() {
  return new NextResponse('Approval links are no longer supported. Ask an administrator to approve this account in the AI Console.', { status: 410 });
}
