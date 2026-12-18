import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACTIVATION_CODE_TTL_MS,
  createActivationCode,
  isActivationCodeValid,
} from '../src/lib/auth/activation-code';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('activation email codes', () => {
  it('creates a short-lived six-digit code and verifies it only for its registration', () => {
    vi.stubEnv('NEXTAUTH_SECRET', 'a sufficiently long test secret value');
    const pendingId = 'registration-1';
    const activation = createActivationCode(pendingId);

    expect(activation.code).toMatch(/^[0-9]{6}$/);
    expect(activation.hash).not.toContain(activation.code);
    expect(activation.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(activation.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + ACTIVATION_CODE_TTL_MS);
    expect(isActivationCodeValid(pendingId, activation.code, activation.hash)).toBe(true);
    expect(isActivationCodeValid('different-registration', activation.code, activation.hash)).toBe(false);
    expect(isActivationCodeValid(pendingId, 'not-a-code', activation.hash)).toBe(false);
  });

  it('requires a strong server-side secret before generating a code', () => {
    vi.stubEnv('NEXTAUTH_SECRET', 'short');
    vi.stubEnv('ENCRYPTION_KEY', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');

    expect(() => createActivationCode('registration-1')).toThrow('NEXTAUTH_SECRET');
  });

  it('falls back to ENCRYPTION_KEY when NEXTAUTH_SECRET is unset or shorter than 32 chars', () => {
    vi.stubEnv('NEXTAUTH_SECRET', 'short-placeholder');
    vi.stubEnv('ENCRYPTION_KEY', '0123456789abcdef0123456789abcdef');

    const pendingId = 'registration-fallback-1';
    const activation = createActivationCode(pendingId);
    expect(activation.code).toMatch(/^[0-9]{6}$/);
    expect(isActivationCodeValid(pendingId, activation.code, activation.hash)).toBe(true);
  });
});
