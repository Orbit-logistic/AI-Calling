import nodemailer from 'nodemailer';

const NEXUS_SENDER_EMAIL = 'nexusaicall@gmail.com';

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

export function createSmtpTransporter() {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT) || 587;
  const from = process.env.SMTP_FROM?.trim() || 'nexusaicall@gmail.com';

  if (!user || !pass) {
    throw new Error('SMTP_USER and SMTP_PASS must be configured to send email.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) {
    throw new Error('SMTP_FROM must be a valid email address.');
  }
  if (host.toLowerCase() === 'smtp.gmail.com') {
    if (user.toLowerCase() !== NEXUS_SENDER_EMAIL) {
      throw new Error(`For Gmail SMTP, SMTP_USER must be ${NEXUS_SENDER_EMAIL}.`);
    }
    if (from.toLowerCase() !== NEXUS_SENDER_EMAIL) {
      throw new Error(`For Gmail SMTP, SMTP_FROM must be ${NEXUS_SENDER_EMAIL}.`);
    }
  }

  return {
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    }),
    from,
  };
}

export async function sendTestEmail(to: string) {
  const { transporter, from } = createSmtpTransporter();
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
  const { transporter, from } = createSmtpTransporter();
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
  const { transporter, from } = createSmtpTransporter();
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
  const { transporter, from } = createSmtpTransporter();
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
