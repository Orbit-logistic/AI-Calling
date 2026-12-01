import crypto from 'crypto';

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

const tokenCache = new Map<string, CachedToken>();

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export interface GoogleServiceAccount {
  type?: string;
  project_id?: string;
  private_key?: string;
  client_email?: string;
  token_uri?: string;
}

export async function getGoogleAuthHeaders(
  credential: string,
  scopes: string[] = ['https://www.googleapis.com/auth/cloud-platform']
): Promise<{
  headers: Record<string, string>;
  projectId?: string;
}> {
  const trimmed = (credential || '').trim();
  if (!trimmed) {
    throw new Error('Google Cloud credentials or API key are not configured');
  }

  // Service Account JSON key -> mint OAuth2 Bearer access token
  if (trimmed.startsWith('{')) {
    let sa: GoogleServiceAccount;
    try {
      sa = JSON.parse(trimmed) as GoogleServiceAccount;
    } catch {
      throw new Error('Invalid Google Service Account JSON');
    }

    if (!sa.client_email || !sa.private_key) {
      throw new Error('Google Service Account JSON is missing client_email or private_key');
    }

    const scopeKey = scopes.join(' ');
    const cacheKey = `${sa.client_email}:${scopeKey}`;
    const cached = tokenCache.get(cacheKey);
    if (cached && cached.expiresAtMs > Date.now() + 60_000) {
      return {
        headers: { Authorization: `Bearer ${cached.accessToken}` },
        projectId: sa.project_id,
      };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64UrlEncode(
      JSON.stringify({
        iss: sa.client_email,
        scope: scopes.join(' '),
        aud: tokenUri,
        exp: nowSec + 3600,
        iat: nowSec,
      })
    );

    const unsignedJwt = `${header}.${payload}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsignedJwt);
    const signature = base64UrlEncode(signer.sign(sa.private_key));
    const assertion = `${unsignedJwt}.${signature}`;

    const tokenRes = await fetch(tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(
        tokenData.error_description || tokenData.error || 'Failed to authenticate Google Service Account'
      );
    }

    const expiresInSec = Number(tokenData.expires_in) || 3600;
    tokenCache.set(cacheKey, {
      accessToken: tokenData.access_token,
      expiresAtMs: Date.now() + expiresInSec * 1000,
    });

    return {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      projectId: sa.project_id,
    };
  }

  // Standard Google API Key
  return {
    headers: { 'x-goog-api-key': trimmed },
  };
}
