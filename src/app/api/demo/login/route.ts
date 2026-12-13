import { NextResponse } from 'next/server';
import {
  DEMO_COOKIE_NAME,
  HOSPITAL_DEMO_CREDENTIALS,
  signDemoToken,
  validateHospitalDemoCredentials,
} from '@/demo/demoAuth';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = String(body.email || '').trim();
    const password = String(body.password || '');

    if (!validateHospitalDemoCredentials(email, password)) {
      return NextResponse.json(
        { error: 'Invalid demo credentials. Please check email and password.' },
        { status: 401 }
      );
    }

    const token = signDemoToken(HOSPITAL_DEMO_CREDENTIALS.sector, HOSPITAL_DEMO_CREDENTIALS.email);
    const res = NextResponse.json({
      ok: true,
      sector: HOSPITAL_DEMO_CREDENTIALS.sector,
      redirectTo: '/demo/hospital',
    });

    res.cookies.set(DEMO_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch {
    return NextResponse.json({ error: 'Unable to process demo login' }, { status: 400 });
  }
}
