import crypto from 'crypto';
import { getGoogleCalendarConfig } from '@/lib/calendar/googleCalendarService';

export const GOOGLE_OAUTH_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
].join(' ');

export function getPlatformGoogleOAuthCredentials(): {
  clientId: string;
  clientSecret: string;
  configured: boolean;
} {
  const clientId = String(
    process.env.GOOGLE_OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || ''
  ).trim();
  const clientSecret = String(
    process.env.GOOGLE_OAUTH_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || ''
  ).trim();
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

export async function resolveGoogleOAuthCredentials(organizationId?: string): Promise<{
  clientId: string;
  clientSecret: string;
  configured: boolean;
}> {
  const envCreds = getPlatformGoogleOAuthCredentials();
  if (envCreds.configured) return envCreds;
  if (organizationId) {
    try {
      const { config } = await getGoogleCalendarConfig(organizationId);
      const clientId = String(config.oauthClientId || '').trim();
      const clientSecret = String(config.oauthClientSecret || '').trim();
      if (clientId && clientSecret) {
        return { clientId, clientSecret, configured: true };
      }
    } catch {
      // ignore fallback errors
    }
  }
  return envCreds;
}

function getStateSecret(): string {
  return (
    process.env.ENCRYPTION_KEY ||
    process.env.NEXTAUTH_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'nexus-google-oauth-state-key'
  );
}

export function signGoogleOAuthState(payload: {
  organizationId: string;
  userId: string;
  returnTo: string;
}): string {
  const encoded = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 1000 * 60 * 15 }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getStateSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyGoogleOAuthState(
  state: string | null | undefined
): { organizationId: string; userId: string; returnTo: string } | null {
  if (!state || !state.includes('.')) return null;
  const [encoded, sig] = state.split('.');
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', getStateSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      organizationId?: string;
      userId?: string;
      returnTo?: string;
      exp?: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp || !parsed.organizationId || !parsed.userId) {
      return null;
    }
    return {
      organizationId: parsed.organizationId,
      userId: parsed.userId,
      returnTo: parsed.returnTo && parsed.returnTo.startsWith('/') ? parsed.returnTo : '/capabilities/email-otp',
    };
  } catch {
    return null;
  }
}

export async function refreshGoogleAccessToken(params: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}): Promise<string> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: params.clientId,
      client_secret: params.clientSecret,
      refresh_token: params.refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const data = (await res.json()) as { access_token?: string; error_description?: string };
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || 'Failed to refresh Google OAuth access token.');
  }
  return data.access_token;
}

export async function sendViaGmailApi(params: {
  refreshToken: string;
  clientId?: string;
  clientSecret?: string;
  fromEmail: string;
  fromName: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<void> {
  const platform = getPlatformGoogleOAuthCredentials();
  const clientId = params.clientId || platform.clientId;
  const clientSecret = params.clientSecret || platform.clientSecret;
  if (!clientId || !clientSecret || !params.refreshToken) {
    throw new Error('Google OAuth credentials are not configured for Gmail API.');
  }
  const accessToken = await refreshGoogleAccessToken({
    clientId,
    clientSecret,
    refreshToken: params.refreshToken,
  });

  const boundary = `nexus_${Date.now()}`;
  const mimeLines = [
    `From: "${params.fromName.replace(/"/g, '')}" <${params.fromEmail}>`,
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    params.text,
    ...(params.html
      ? [
          `--${boundary}`,
          'Content-Type: text/html; charset="UTF-8"',
          '',
          params.html,
        ]
      : []),
    `--${boundary}--`,
  ];
  const raw = Buffer.from(mimeLines.join('\r\n'), 'utf8').toString('base64url');
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gmail API send failed (${res.status}): ${errText.slice(0, 180)}`);
  }
}
