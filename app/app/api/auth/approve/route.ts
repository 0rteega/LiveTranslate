export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get('token');
    if (!token) {
      return new NextResponse(buildHtml('Invalid Request', 'No approval token provided.', false), {
        status: 400,
        headers: { 'Content-Type': 'text/html' },
      });
    }

    const user = await prisma.user.findUnique({ where: { approvalToken: token } });
    if (!user) {
      return new NextResponse(buildHtml('Invalid or Expired', 'This approval link is invalid or has already been used.', false), {
        status: 404,
        headers: { 'Content-Type': 'text/html' },
      });
    }

    if (user.approved) {
      return new NextResponse(buildHtml('Already Approved', `${user.email} has already been approved.`, true), {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { approved: true, approvalToken: null },
    });

    return new NextResponse(buildHtml('Access Approved!', `${user.email} can now log in to the admin panel.`, true), {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });
  } catch (error: any) {
    console.error('Approval error:', error);
    return new NextResponse(buildHtml('Error', 'Something went wrong. Please try again later.', false), {
      status: 500,
      headers: { 'Content-Type': 'text/html' },
    });
  }
}

function buildHtml(title: string, message: string, success: boolean) {
  const color = success ? '#22c55e' : '#ef4444';
  const icon = success ? '\u2705' : '\u274C';
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${title} - LiveTranslate</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#0f0c29,#302b63,#24243e);font-family:Arial,sans-serif;">
  <div style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:16px;padding:48px;max-width:440px;text-align:center;">
    <div style="font-size:48px;margin-bottom:16px;">${icon}</div>
    <h1 style="color:${color};font-size:24px;margin-bottom:12px;">${title}</h1>
    <p style="color:rgba(255,255,255,0.7);font-size:16px;line-height:1.5;">${message}</p>
  </div>
</body>
</html>`;
}
