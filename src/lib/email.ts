import dns from 'node:dns';
import nodemailer from 'nodemailer';
import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';

try {
  dns.setDefaultResultOrder?.('ipv4first');
} catch {
  // Ignore on runtimes that do not support setDefaultResultOrder
}

const NEXUS_SENDER_EMAIL = 'nexusaicall@gmail.com';

export interface SmtpOverrideConfig {
  host?: string;
  port?: number;
  user?: string;
  pass?: string;
  from?: string;
  source?: 'db' | 'env';
}

export function getPublicAppUrl() {
  const raw =
    (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'https://nexusaicall.com').trim();
  if (/^http:\/\/\d+\.\d+\.\d+\.\d+(:\d+)?/i.test(raw)) {
    return 'https://nexusaicall.com';
  }
  if (raw.startsWith('http://') && !raw.includes('localhost') && !raw.includes('127.0.0.1')) {
    return raw.replace(/^http:\/\//i, 'https://');
  }
  return raw;
}

export function createActivationUrl(pendingId: string) {
  return new URL(`/activate/${encodeURIComponent(pendingId)}`, getPublicAppUrl()).toString();
}

export function createPasswordResetUrl({ id, email }: { id: string; email: string }) {
  const url = new URL('/reset-password', getPublicAppUrl());
  url.searchParams.set('id', id);
  url.searchParams.set('email', email);
  return url.toString();
}

function htmlEscape(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

export async function resolveDbSmtpOverride(): Promise<SmtpOverrideConfig | undefined> {
  if (!process.env.DATABASE_URL || process.env.VITEST) return undefined;
  try {
    const row = await prisma.systemSmtpConfig?.findUnique?.({
      where: { id: 'default' },
    });
    if (!row || !row.isActive || !row.user || !row.encryptedPass) {
      return undefined;
    }
    const pass = decryptSecret(row.encryptedPass).trim();
    if (!pass) return undefined;
    return {
      host: row.host.trim(),
      port: row.port,
      user: row.user.trim(),
      pass,
      from: (row.fromEmail || row.user).trim(),
      source: 'db',
    };
  } catch (err) {
    console.warn('Could not load SystemSmtpConfig from DB, falling back to env:', err instanceof Error ? err.message : err);
    return undefined;
  }
}

export function createSmtpTransporter(override?: SmtpOverrideConfig) {
  const source = override?.source ?? 'env';
  const host = (override?.host || process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const user = (override?.user || process.env.SMTP_USER || '').trim();
  const pass = (override?.pass || process.env.SMTP_PASS || '').trim();
  const port = Number(override?.port ?? process.env.SMTP_PORT) || 587;
  const from = (override?.from || process.env.SMTP_FROM || (source === 'db' ? user : '') || NEXUS_SENDER_EMAIL).trim();

  if (!/^[a-z0-9.-]+$/i.test(host)) {
    throw new Error('SMTP_HOST must be a valid hostname (for example smtp.gmail.com).');
  }
  if (!user || !pass) {
    throw new Error('SMTP_USER and SMTP_PASS must be configured to send email.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) {
    throw new Error('SMTP_FROM must be a valid email address.');
  }
  if (host.toLowerCase() === 'smtp.gmail.com') {
    if (source === 'db') {
      if (from.toLowerCase() !== user.toLowerCase()) {
        throw new Error(`For Gmail SMTP, From Email must match SMTP User (${user}).`);
      }
    } else {
      if (user.toLowerCase() !== NEXUS_SENDER_EMAIL) {
        throw new Error(`For Gmail SMTP, SMTP_USER must be ${NEXUS_SENDER_EMAIL}.`);
      }
      if (from.toLowerCase() !== NEXUS_SENDER_EMAIL) {
        throw new Error(`For Gmail SMTP, SMTP_FROM must be ${NEXUS_SENDER_EMAIL}.`);
      }
    }
  }

  return {
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 12000,
      greetingTimeout: 10000,
    }),
    from,
  };
}

export async function sendTestEmail(to: string) {
  const { transporter, from } = createSmtpTransporter(await resolveDbSmtpOverride());
  const result = await transporter.sendMail({
    from: `"Nexus AI" <${from}>`,
    to,
    subject: 'Nexus AI Gmail SMTP test',
    text: 'This is a test email from Nexus AI. Gmail SMTP is configured correctly.',
    html: '<p>This is a test email from <strong>Nexus AI</strong>.</p><p>Gmail SMTP is configured correctly.</p>',
  });

  const acceptedRecipients = result.accepted.map((recipient) => String(recipient).toLowerCase());
  if (!acceptedRecipients.includes(to.toLowerCase())) {
    throw new Error('The SMTP server did not accept the test email recipient.');
  }
}

export async function sendPasswordResetEmail({
  to,
  actionUrl,
  code,
}: {
  to: string;
  actionUrl: string;
  code?: string;
}) {
  const { transporter, from } = createSmtpTransporter(await resolveDbSmtpOverride());
  const safeActionUrl = htmlEscape(actionUrl);
  const otpText = code
    ? `Enter this 6-digit OTP code on the Nexus AI password reset page: ${code}\n\nThis OTP expires in 15 minutes.\n\n`
    : '';
  const otpHtml = code
    ? `<p>Enter this 6-digit OTP code on the Nexus AI password reset page:</p>
      <p style="font-size:28px;font-weight:bold;letter-spacing:8px">${htmlEscape(code)}</p>
      <p>This OTP expires in 15 minutes.</p>`
    : '';

  const result = await transporter.sendMail({
    from: `"Nexus AI" <${from}>`,
    to,
    subject: code ? 'Your Nexus AI password reset OTP' : 'Reset your Nexus AI password',
    text: `We received a request to reset your Nexus AI password.\n\n${otpText}Open the Nexus AI password reset page: ${actionUrl}\n\nIf you did not request a password reset, you can ignore this email.`,
    html: `<p>We received a request to reset your Nexus AI password.</p>
      ${otpHtml}
      <p><a href="${safeActionUrl}">Open the Nexus AI Reset Password page</a></p>
      <p>If you did not request a password reset, you can ignore this email.</p>`,
  });

  const acceptedRecipients = result.accepted.map((recipient) => String(recipient).toLowerCase());
  if (!acceptedRecipients.includes(to.toLowerCase())) {
    throw new Error('The SMTP server did not accept the password reset email recipient.');
  }
}

export async function sendColleagueInviteEmail({
  to,
  firstName,
  organizationName,
  jobTitle,
  role,
  code,
  activationUrl,
}: {
  to: string;
  firstName: string;
  organizationName: string;
  jobTitle: string;
  role: string;
  code: string;
  activationUrl: string;
}) {
  const { transporter, from } = createSmtpTransporter(await resolveDbSmtpOverride());
  const safeFirstName = htmlEscape(firstName);
  const safeOrgName = htmlEscape(organizationName);
  const safeJobTitle = htmlEscape(jobTitle);
  const safeRole = htmlEscape(role);
  const safeActivationUrl = htmlEscape(activationUrl);

  const result = await transporter.sendMail({
    from: `"Nexus AI" <${from}>`,
    to,
    subject: `You're invited to join ${organizationName} on Nexus AI`,
    text: `Hello ${firstName},\n\nYou have been added to ${organizationName} on Nexus AI as ${jobTitle} (${role}).\n\nEnter this 6-digit OTP code to activate your account and set your password: ${code}\n\nThis code expires in 15 minutes.\n\nVerification link (open to enter OTP & set password): ${activationUrl}\n\nNexus AI`,
    html: `<p>Hello <strong>${safeFirstName}</strong>,</p>
      <p>You have been added to <strong>${safeOrgName}</strong> on Nexus AI as <strong>${safeJobTitle}</strong> (${safeRole}).</p>
      <p>Use the verification link below and enter this 6-digit OTP code to activate your account and set your password:</p>
      <p style="font-size:28px;font-weight:bold;letter-spacing:8px">${htmlEscape(code)}</p>
      <p>This code expires in 15 minutes.</p>
      <p style="margin:20px 0"><a href="${safeActivationUrl}" style="display:inline-block;background:#6d28d9;color:#ffffff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Verify OTP &amp; Activate Account</a></p>
      <p style="font-size:12px;color:#475569">Or copy this link: <a href="${safeActivationUrl}">${safeActivationUrl}</a></p>
      <p>Nexus AI</p>`,
  });

  const acceptedRecipients = result.accepted.map((recipient) => String(recipient).toLowerCase());
  if (!acceptedRecipients.includes(to.toLowerCase())) {
    throw new Error('The SMTP server did not accept the colleague invitation email recipient.');
  }
}

export async function sendActivationCodeEmail({
  to,
  firstName,
  code,
  activationUrl,
}: {
  to: string;
  firstName: string;
  code: string;
  activationUrl: string;
}) {
  const { transporter, from } = createSmtpTransporter(await resolveDbSmtpOverride());
  const safeFirstName = htmlEscape(firstName);
  const safeActivationUrl = htmlEscape(activationUrl);

  const result = await transporter.sendMail({
    from: `"Nexus AI" <${from}>`,
    to,
    subject: 'Verify your Nexus AI account — OTP & Activation Link',
    text: `Hello ${firstName},\n\nYour Nexus account has been approved. Enter this 6-digit code to set your password: ${code}\n\nThis code expires in 15 minutes.\n\nVerification link (open to enter OTP & set password): ${activationUrl}\n\nNexus AI`,
    html: `<p>Hello <strong>${safeFirstName}</strong>,</p>
      <p>Your Nexus account has been approved. Use the verification link below and enter this 6-digit OTP to set your password:</p>
      <p style="font-size:28px;font-weight:bold;letter-spacing:8px">${code}</p>
      <p>This code expires in 15 minutes.</p>
      <p style="margin:20px 0"><a href="${safeActivationUrl}" style="display:inline-block;background:#6d28d9;color:#ffffff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Verify OTP &amp; Activate Account</a></p>
      <p style="font-size:12px;color:#475569">Or copy this link: <a href="${safeActivationUrl}">${safeActivationUrl}</a></p>
      <p>Nexus AI</p>`,
  });

  const acceptedRecipients = result.accepted.map((recipient) => String(recipient).toLowerCase());
  if (!acceptedRecipients.includes(to.toLowerCase())) {
    throw new Error('The SMTP server did not accept the activation email recipient.');
  }
}
