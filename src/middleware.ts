import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/utils/supabase/middleware';

const BLOCKED_PROBE_PREFIXES = [
  '/.env',
  '/.git',
  '/.aws',
  '/.htaccess',
  '/wp-login',
  '/wp-admin',
  '/wp-content',
  '/phpmyadmin',
  '/config.php',
  '/server-status',
  '/actuator',
];

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 80;
const ipBuckets = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = ipBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    if (ipBuckets.size > 5000) {
      for (const [k, v] of ipBuckets.entries()) {
        if (now > v.resetAt) ipBuckets.delete(k);
      }
      if (ipBuckets.size > 5000) {
        const oldestKey = ipBuckets.keys().next().value;
        if (oldestKey) ipBuckets.delete(oldestKey);
      }
    }
    ipBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_MAX_REQUESTS;
}

export async function middleware(request: NextRequest) {
  const pathLower = request.nextUrl.pathname.toLowerCase();

  if (BLOCKED_PROBE_PREFIXES.some((p) => pathLower.startsWith(p))) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (
    pathLower.startsWith('/api/auth/') ||
    pathLower.startsWith('/api/free-trial') ||
    pathLower.startsWith('/api/public/') ||
    pathLower.startsWith('/api/org/otp/')
  ) {
    const ip =
      request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';
    if (isRateLimited(ip)) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again shortly.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      );
    }
  }

  // Block unauthorized cross-origin browser calls to internal APIs
  if (
    pathLower.startsWith('/api/') &&
    !pathLower.startsWith('/api/webhooks/') &&
    !pathLower.startsWith('/api/public/')
  ) {
    const origin = request.headers.get('origin');
    const host = request.headers.get('host');
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return NextResponse.json({ error: 'Cross-origin API access denied' }, { status: 403 });
        }
      } catch {
        return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
      }
    }
  }

  return await updateSession(request);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
