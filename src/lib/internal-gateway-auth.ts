/**
 * Trusted machine-to-machine auth between the VPS SIP gateway (sip-gateway.js)
 * and the Next.js AI proxy routes (/api/proxy/tts|stt|llm).
 *
 * The SIP gateway has no browser session cookie, so the Supabase session
 * middleware used to redirect its requests to /login (HTML) or reject them with
 * 401 — which meant callers never heard any AI audio. The gateway now sends an
 * HMAC token derived from the shared server-side ENCRYPTION_KEY (which both
 * processes already require), and the middleware accepts it ONLY for the AI
 * proxy routes below.
 *
 * Web Crypto only, so this works in both Edge and Node middleware runtimes.
 */

export const GATEWAY_TOKEN_HEADER = 'x-nexus-gateway-token';
export const GATEWAY_TOKEN_CONTEXT = 'nexus-sip-gateway-internal-v1';
export const GATEWAY_PROXY_PATHS = [
  '/api/proxy/tts',
  '/api/proxy/stt',
  '/api/proxy/llm',
  '/api/org/otp/send',
  '/api/org/otp/verify',
  '/api/org/calendar/slots',
  '/api/org/calendar/book',
  '/api/calendar/availability',
  '/api/appointments/availability',
  '/api/appointments/book-from-call',
  '/api/crm/route-call',
  '/api/calls/route-ticket',
  '/api/outreach/auto-dial/run',
] as const;

export function isGatewayProxyPath(pathname: string): boolean {
  return GATEWAY_PROXY_PATHS.some((p) => pathname === p || pathname === `${p}/`);
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeGatewayToken(secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(GATEWAY_TOKEN_CONTEXT));
  return toHex(signature);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Returns true only when the request targets an AI proxy route AND carries a
 * valid gateway token. Never trusts anything when ENCRYPTION_KEY is missing.
 */
export async function isTrustedGatewayRequest(
  pathname: string,
  token: string | null | undefined,
  secret: string | undefined = process.env.ENCRYPTION_KEY
): Promise<boolean> {
  if (!isGatewayProxyPath(pathname)) return false;
  const provided = String(token || '').trim().toLowerCase();
  if (!secret || !/^[0-9a-f]{64}$/.test(provided)) return false;
  const expected = await computeGatewayToken(secret);
  return constantTimeEqual(provided, expected);
}
