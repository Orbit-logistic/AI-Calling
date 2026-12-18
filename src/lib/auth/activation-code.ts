import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export const ACTIVATION_CODE_TTL_MS = 15 * 60 * 1000;
export const ACTIVATION_CODE_MAX_ATTEMPTS = 5;

function getActivationCodeSecret() {
  const nextAuthSecret = process.env.NEXTAUTH_SECRET?.trim();
  if (nextAuthSecret) {
    if (nextAuthSecret.length < 32) {
      throw new Error('NEXTAUTH_SECRET must be configured with at least 32 characters to issue activation codes.');
    }
    return nextAuthSecret;
  }

  const fallbackSecret =
    process.env.ENCRYPTION_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    '';

  if (fallbackSecret.length >= 32) {
    return fallbackSecret;
  }

  throw new Error('NEXTAUTH_SECRET must be configured with at least 32 characters to issue activation codes.');
}

export function hashActivationCode(pendingId: string, code: string) {
  return createHmac('sha256', getActivationCodeSecret())
    .update(`${pendingId}:${code}`)
    .digest('hex');
}

export function createActivationCode(pendingId: string) {
  const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
  return {
    code,
    hash: hashActivationCode(pendingId, code),
    expiresAt: new Date(Date.now() + ACTIVATION_CODE_TTL_MS),
  };
}

export function isActivationCodeValid(pendingId: string, code: string, expectedHash: string) {
  if (!/^[0-9]{6}$/.test(code) || !/^[a-f0-9]{64}$/i.test(expectedHash)) {
    return false;
  }

  const actual = Buffer.from(hashActivationCode(pendingId, code), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return timingSafeEqual(actual, expected);
}
