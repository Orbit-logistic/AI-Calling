import { NextResponse } from 'next/server';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { createSmtpTransporter } from '@/lib/email';

export async function GET() {
  try {
    await requireSuperAdmin();
    const { transporter } = createSmtpTransporter();
    const success = await transporter.verify();
    return NextResponse.json({ success });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('SMTP verification failed:', error);
    const code =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string' &&
      /^[A-Z0-9_]+$/.test(error.code)
        ? error.code
        : undefined;
    return NextResponse.json(
      {
        error: 'SMTP verification failed. Check the email configuration and server network access.',
        ...(code ? { code } : {}),
      },
      { status: 503 },
    );
  }
}
