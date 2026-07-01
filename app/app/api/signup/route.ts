export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = body?.email?.toLowerCase()?.trim();
    const password = body?.password;
    const name = body?.name?.trim() || null;

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    if (password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const approvalToken = crypto.randomUUID();

    const user = await prisma.user.create({
      data: { email, hashedPassword, name, approved: false, approvalToken },
    });

    // Send approval email to admin
    try {
      const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
      const approveUrl = `${baseUrl}/api/auth/approve?token=${approvalToken}`;
      const appUrl = process.env.NEXTAUTH_URL || '';
      const appName = appUrl ? new URL(appUrl).hostname.split('.')[0] : 'LiveTranslate';

      const htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #7c3aed; border-bottom: 2px solid #7c3aed; padding-bottom: 10px;">
            New Account Approval Request
          </h2>
          <div style="background: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 10px 0;"><strong>Name:</strong> ${name || 'Not provided'}</p>
            <p style="margin: 10px 0;"><strong>Email:</strong> ${email}</p>
            <p style="margin: 10px 0;"><strong>Requested at:</strong> ${new Date().toISOString()}</p>
          </div>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${approveUrl}" style="display: inline-block; background: linear-gradient(to right, #7c3aed, #4f46e5); color: white; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 16px;">
              ✅ Approve Access
            </a>
          </div>
          <p style="color: #666; font-size: 13px; text-align: center;">
            If you do not recognise this request, you can ignore this email.
          </p>
        </div>
      `;

      await fetch('https://apps.abacus.ai/api/sendNotificationEmail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deployment_token: process.env.ABACUSAI_API_KEY,
          app_id: process.env.WEB_APP_ID,
          notification_id: process.env.NOTIF_ID_NEW_ACCOUNT_APPROVAL_REQUEST,
          subject: `[LiveTranslate] New account request from ${name || email}`,
          body: htmlBody,
          is_html: true,
          recipient_email: 'carlos.e.g.ortega@gmail.com',
          sender_email: `noreply@${appUrl ? new URL(appUrl).hostname : 'livetranslate.app'}`,
          sender_alias: appName,
        }),
      });
    } catch (emailErr) {
      console.error('Failed to send approval email:', emailErr);
      // Don't fail signup even if email fails
    }

    return NextResponse.json({
      success: true,
      pendingApproval: true,
      message: 'Account created. Access is pending approval by the administrator.',
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (error: any) {
    console.error('Signup error:', error);
    return NextResponse.json({ error: 'Signup failed' }, { status: 500 });
  }
}
