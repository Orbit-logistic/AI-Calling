import { createRequire } from 'module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GATEWAY_TOKEN_HEADER,
  computeGatewayToken,
  isGatewayProxyPath,
  isTrustedGatewayRequest,
} from '../src/lib/internal-gateway-auth';

const require = createRequire(import.meta.url);
const gateway = require('../sip-gateway.js') as {
  computeGatewayToken: (secret?: string) => string;
  getAppProxyCandidates: () => string[];
  fetchAppProxy: (pathname: string, init?: RequestInit) => Promise<Response>;
  GATEWAY_TOKEN_HEADER: string;
};

const SECRET = 'abcdefghijklmnopqrstuvwxyz123456';

const originalPort = process.env.PORT;

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalPort === undefined) delete process.env.PORT;
  else process.env.PORT = originalPort;
});

describe('SIP gateway -> Next.js AI proxy internal auth', () => {
  it('gateway (Node crypto) and middleware (Web Crypto) derive the same token', async () => {
    expect(gateway.GATEWAY_TOKEN_HEADER).toBe(GATEWAY_TOKEN_HEADER);
    expect(gateway.computeGatewayToken(SECRET)).toBe(await computeGatewayToken(SECRET));
  });

  it('accepts a valid token only on /api/proxy/tts|stt|llm', async () => {
    const token = await computeGatewayToken(SECRET);
    expect(await isTrustedGatewayRequest('/api/proxy/tts', token, SECRET)).toBe(true);
    expect(await isTrustedGatewayRequest('/api/proxy/stt', token, SECRET)).toBe(true);
    expect(await isTrustedGatewayRequest('/api/proxy/llm', token, SECRET)).toBe(true);
    expect(await isTrustedGatewayRequest('/api/admin/call-logs', token, SECRET)).toBe(false);
    expect(isGatewayProxyPath('/api/proxy/tts-evil')).toBe(false);
  });

  it('rejects missing/wrong tokens and refuses when ENCRYPTION_KEY is absent', async () => {
    const token = await computeGatewayToken(SECRET);
    expect(await isTrustedGatewayRequest('/api/proxy/tts', null, SECRET)).toBe(false);
    expect(await isTrustedGatewayRequest('/api/proxy/tts', 'f'.repeat(64), SECRET)).toBe(false);
    expect(await isTrustedGatewayRequest('/api/proxy/tts', token, 'different-secret-value-1234567890')).toBe(false);
    expect(await isTrustedGatewayRequest('/api/proxy/tts', token, undefined)).toBe(false);
  });

  it('fetchAppProxy tries loopback first, sends the token, and skips a /login redirect', async () => {
    process.env.PORT = '3001'; // two distinct loopback candidates: :3001 then :3000
    expect(gateway.getAppProxyCandidates()[0]).toBe('http://127.0.0.1:3001');

    const seen: Array<{ url: string; token: string | null; redirect?: RequestRedirect }> = [];
    const fetchMock = vi.fn().mockImplementation((url: string, init: RequestInit) => {
      seen.push({ url, token: new Headers(init.headers).get(GATEWAY_TOKEN_HEADER), redirect: init.redirect });
      if (seen.length === 1) {
        return Promise.resolve(new Response(null, { status: 307, headers: { location: '/login' } }));
      }
      return Promise.resolve(new Response(new Uint8Array([0xff, 0x7f]), { status: 200, headers: { 'content-type': 'audio/basic' } }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await gateway.fetchAppProxy('/api/proxy/tts', { method: 'POST', body: '{}' });
    expect(res.status).toBe(200);
    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(seen[0].token).toMatch(/^[0-9a-f]{64}$/);
    expect(seen[0].redirect).toBe('manual');
  });
});
