export function extractSmtpErrorCode(error: unknown): string | undefined {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    /^[A-Z0-9_]+$/.test(error.code)
  ) {
    return error.code;
  }
  return undefined;
}

export function formatSafeSmtpErrorMessage(error: unknown, fallbackMessage: string): string {
  const code = extractSmtpErrorCode(error);
  const rawMessage = error instanceof Error ? error.message : '';

  if (
    rawMessage.includes('SMTP_USER and SMTP_PASS must be configured') ||
    rawMessage.includes('SMTP_FROM must be a valid email') ||
    rawMessage.includes('For Gmail SMTP,') ||
    rawMessage.includes('SMTP_HOST must be a valid hostname')
  ) {
    return rawMessage;
  }

  if (code === 'EAUTH') {
    return 'Gmail rejected the SMTP login (EAUTH). Update SMTP Password with a valid 16-character Google App Password.';
  }

  if (code === 'EDNS' || code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return `SMTP DNS lookup failed (${code}). Verify SMTP Host (e.g. smtp.gmail.com) and VPS DNS/network settings.`;
  }

  if (code === 'ECONNECTION' || code === 'ETIMEDOUT' || code === 'ECONNREFUSED') {
    return `Could not connect to the SMTP server (${code}). Check SMTP Host, Port (587 or 465), and outbound firewall.`;
  }

  return code ? `${fallbackMessage} (${code})` : fallbackMessage;
}
