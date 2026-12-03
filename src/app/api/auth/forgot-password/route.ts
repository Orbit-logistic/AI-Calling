import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { sendPasswordResetEmail } from '@/lib/email';

export async function POST(req: Request) {
  try {
    const body: unknown = await req.json();
    const email =
      typeof body === 'object' && body !== null && 'email' in body && typeof body.email === 'string'
        ? body.email.trim()
        : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { email: true },
    });
    if (!user) {
      return NextResponse.json({ error: 'This email address is not registered.' }, { status: 404 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('Supabase admin credentials are not configured.');
    }

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'https://nexusaicall.com';
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await supabase.auth.admin.generateLink({
      type: 'recovery',
      email: user.email,
      options: { redirectTo: new URL('/update-password', appUrl).toString() },
    });
    if (error) {
      console.error('Password reset link generation failed:', error.message);
      return NextResponse.json({ error: 'Could not create a password reset link.' }, { status: 503 });
    }

    const actionUrl = data.properties?.action_link;
    if (!actionUrl) {
      throw new Error('Supabase did not return a password reset link.');
    }

    await sendPasswordResetEmail({ to: user.email, actionUrl });
    return NextResponse.json({ success: true, message: 'Password reset email sent.' });
  } catch (error: unknown) {
    console.error('Password reset email failed:', error);
    const code =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string' &&
      /^[A-Z0-9_]+$/.test(error.code)
        ? error.code
        : undefined;
    const message =
      code === 'EAUTH'
        ? 'Gmail rejected the SMTP login. Update the server SMTP_PASS with a valid Google App Password for nexusaicall@gmail.com.'
        : 'Could not send the password reset email. Check the Gmail configuration.';
    return NextResponse.json({ error: message, ...(code ? { code } : {}) }, { status: 503 });
  }
}
