export interface CredentialsSummary {
  kind: 'service_account' | 'api_key';
  clientEmail?: string;
  projectId?: string;
  keyHint?: string;
}

/**
 * Extracts strictly non-secret metadata from decrypted Google Service Account JSON
 * or API key strings for safe UI display. Never returns private keys or raw secrets.
 */
export function summarizeCredentialsPlaintext(raw: string): CredentialsSummary | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        client_email?: unknown;
        project_id?: unknown;
      };
      return {
        kind: 'service_account',
        clientEmail: typeof parsed.client_email === 'string' ? parsed.client_email : undefined,
        projectId: typeof parsed.project_id === 'string' ? parsed.project_id : undefined,
      };
    } catch {
      return {
        kind: 'api_key',
        keyHint: 'Encrypted JSON credentials saved',
      };
    }
  }

  return {
    kind: 'api_key',
    keyHint: trimmed.length > 8 ? `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}` : '••••',
  };
}
