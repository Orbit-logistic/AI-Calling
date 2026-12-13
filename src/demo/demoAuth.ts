import crypto from 'crypto';

export const DEMO_COOKIE_NAME = 'nexus_demo_session';

export const HOSPITAL_DEMO_CREDENTIALS = {
  email: 'rahuldemo@nexus.com',
  password: 'Rahul@1133',
  sector: 'hospital' as const,
};

function getDemoSigningSecret(): string {
  return (
    process.env.ENCRYPTION_KEY ||
    process.env.NEXTAUTH_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'nexus-demo-fallback-signing-key-2026'
  );
}

export function signDemoToken(sector: string, email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sector,
      email,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getDemoSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyDemoToken(
  token: string | undefined | null,
  expectedSector?: string
): { sector: string; email: string } | null {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getDemoSigningSecret())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sector?: string;
      email?: string;
      exp?: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (expectedSector && parsed.sector !== expectedSector) return null;
    return {
      sector: String(parsed.sector || ''),
      email: String(parsed.email || ''),
    };
  } catch {
    return null;
  }
}

export function validateHospitalDemoCredentials(email: string, password: string): boolean {
  return (
    email.trim().toLowerCase() === HOSPITAL_DEMO_CREDENTIALS.email.toLowerCase() &&
    password === HOSPITAL_DEMO_CREDENTIALS.password
  );
}
