import nodemailer from 'nodemailer';

export function createActivationUrl(pendingId: string) {
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'https://nexusaicall.com';
  return new URL(`/activate/${encodeURIComponent(pendingId)}`, appUrl).toString();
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
  if (host.toLowerCase().includes('gmail.com') && from.toLowerCase() !== user.toLowerCase()) {
    throw new Error('For Gmail SMTP, SMTP_FROM must match SMTP_USER.');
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
    subject: 'Your Nexus account activation code',
    text: `Hello ${firstName},\n\nYour Nexus account has been approved. Enter this 6-digit code to set your password: ${code}\n\nThis code expires in 15 minutes.\n\nActivate your account: ${activationUrl}\n\nNexus AI`,
    html: `<p>Hello <strong>${safeFirstName}</strong>,</p>
      <p>Your Nexus account has been approved. Enter this 6-digit code to set your password:</p>
      <p style="font-size:28px;font-weight:bold;letter-spacing:8px">${code}</p>
      <p>This code expires in 15 minutes.</p>
      <p><a href="${safeActivationUrl}">Open the account activation page</a></p>
      <p>Nexus AI</p>`,
  });

  const acceptedRecipients = result.accepted.map((recipient) => String(recipient).toLowerCase());
  if (!acceptedRecipients.includes(to.toLowerCase())) {
    throw new Error('The SMTP server did not accept the activation email recipient.');
  }
}
