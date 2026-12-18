import { NextResponse } from 'next/server';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import { createSmtpTransporter, sendTestEmail } from '@/lib/email';

export async function GET() {
  try {
    await requireSuperAdmin();
    const dbRow = await prisma.systemSmtpConfig?.findUnique?.({ where: { id: 'default' } }).catch(() => null);
    const { transporter } =
      dbRow && dbRow.isActive && dbRow.user && dbRow.encryptedPass
        ? createSmtpTransporter({
            host: dbRow.host.trim(),
            port: dbRow.port,
            user: dbRow.user.trim(),
            pass: decryptSecret(dbRow.encryptedPass).trim(),
            from: (dbRow.fromEmail || dbRow.user).trim(),
            source: 'db',
          })
        : createSmtpTransporter();
    const success = await transporter.verify();
    return NextResponse.json({ success });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return smtpErrorResponse(error, 'SMTP verification failed.');
  }
}

export async function POST(req: Request) {
  try {
    await requireSuperAdmin();
    const body: unknown = await req.json();
    const email =
      typeof body === 'object' && body !== null && 'email' in body && typeof body.email === 'string'
        ? body.email.trim()
        : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Enter a valid email address from the database.' }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { email: true },
    });
    const registration = user
      ? null
      : await prisma.pendingRegistration.findFirst({
          where: { email: { equals: email, mode: 'insensitive' } },
          select: { email: true },
        });
    const recipient = user?.email || registration?.email;
    if (!recipient) {
      return NextResponse.json(
        { error: 'That email address is not in the database. Test emails can only go to saved user or registration emails.' },
        { status: 404 },
      );
    }

    await sendTestEmail(recipient);
    return NextResponse.json({ success: true, message: `Test email sent to ${recipient}.` });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return smtpErrorResponse(error, 'Could not send the test email.');
  }
}

function smtpErrorResponse(error: unknown, message: string) {
  console.error(message, error);
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    /^[A-Z0-9_]+$/.test(error.code)
      ? error.code
      : undefined;
  const rawMessage = error instanceof Error ? error.message : '';
  const errorMessage =
    code === 'EAUTH'
      ? 'Gmail rejected the SMTP login. Update the server SMTP_PASS with a valid Google App Password for nexusaicall@gmail.com.'
      : code === 'EDNS' || code === 'ENOTFOUND' || code === 'EAI_AGAIN'
        ? `SMTP DNS lookup failed (${code}). Check SMTP Host (e.g. smtp.gmail.com) in SMTP Settings.`
        : rawMessage.includes('SMTP_') || rawMessage.includes('Gmail SMTP')
          ? rawMessage
          : `${message} Check the Gmail configuration and server network access.`;
  return NextResponse.json({ error: errorMessage, ...(code ? { code } : {}) }, { status: 503 });
}
