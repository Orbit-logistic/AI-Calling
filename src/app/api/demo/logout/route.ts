import { NextResponse } from 'next/server';
import { DEMO_COOKIE_NAME } from '@/demo/demoAuth';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DEMO_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
