import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { decryptSecret, encryptSecret } from '@/lib/encryption';
import { sendViaGmailApi } from '@/lib/google/googleOAuth';

export type SmsProviderType = 'SPARROW' | 'AAKASH' | 'TWILIO' | 'CUSTOM_HTTP';

export interface EmailOtpConfig {
  smsProvider: SmsProviderType;
  smsApiUrl: string;
  smsApiToken: string;
  smsSenderId: string;
  otpTemplate: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  fromEmail: string;
  fromName: string;
  externalDocLookupUrl: string;
  externalDocApiKey: string;
  otpExpiryMinutes: number;
  maxAttempts: number;
  gmailConnectedEmail?: string;
  gmailOAuthRefreshToken?: string;
}

export const DEFAULT_EMAIL_OTP_CONFIG: EmailOtpConfig = {
  smsProvider: 'SPARROW',
  smsApiUrl: '',
  smsApiToken: '',
  smsSenderId: 'TheAlert',
  otpTemplate: 'Your verification OTP is {{otp}}. Valid for {{minutes}} minutes.',
  smtpHost: '',
  smtpPort: 587,
  smtpUser: '',
  smtpPass: '',
  fromEmail: '',
  fromName: 'Nexus AI Verification',
  externalDocLookupUrl: '',
  externalDocApiKey: '',
  otpExpiryMinutes: 5,
  maxAttempts: 3,
};

export const VAULT_DOC_PREFIX = '[VAULT_DOC]';

function normalizePhoneTail(raw: string | null | undefined): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length > 9 ? digits.slice(-9) : digits;
}

function normalizeWhatsappNumber(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('9')) return `977${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `977${digits.slice(1)}`;
  return digits;
}

function safeDecrypt(val: string | null | undefined): string {
  if (!val) return '';
  try {
    return decryptSecret(val);
  } catch {
    return val;
  }
}

export function hashOtpCode(organizationId: string, phoneTail: string, code: string): string {
  return crypto
    .createHash('sha256')
    .update(`${organizationId}:${phoneTail}:${code.trim()}`)
    .digest('hex');
}

export async function getEmailOtpConfig(organizationId: string): Promise<EmailOtpConfig> {
  const feat = await prisma.featureConfiguration.findUnique({
    where: {
      organizationId_featureKey: {
        organizationId,
        featureKey: 'PERSONALIZED_MESSAGES',
      },
    },
  });
  const cfg = (feat?.configData as Record<string, unknown> | null) || {};
  return {
    smsProvider: (cfg.smsProvider as SmsProviderType) || DEFAULT_EMAIL_OTP_CONFIG.smsProvider,
    smsApiUrl: String(cfg.smsApiUrl || DEFAULT_EMAIL_OTP_CONFIG.smsApiUrl),
    smsApiToken: safeDecrypt(cfg.smsApiTokenEnc as string | undefined),
    smsSenderId: String(cfg.smsSenderId || DEFAULT_EMAIL_OTP_CONFIG.smsSenderId),
    otpTemplate: String(cfg.otpTemplate || DEFAULT_EMAIL_OTP_CONFIG.otpTemplate),
    smtpHost: String(cfg.smtpHost || ''),
    smtpPort: Number(cfg.smtpPort) || 587,
    smtpUser: String(cfg.smtpUser || ''),
    smtpPass: safeDecrypt(cfg.smtpPassEnc as string | undefined),
    fromEmail: String(cfg.fromEmail || ''),
    fromName: String(cfg.fromName || DEFAULT_EMAIL_OTP_CONFIG.fromName),
    externalDocLookupUrl: String(cfg.externalDocLookupUrl || ''),
    externalDocApiKey: safeDecrypt(cfg.externalDocApiKeyEnc as string | undefined),
    otpExpiryMinutes: Math.max(1, Math.min(30, Number(cfg.otpExpiryMinutes) || 5)),
    maxAttempts: Math.max(1, Math.min(10, Number(cfg.maxAttempts) || 3)),
    gmailConnectedEmail: String(cfg.gmailConnectedEmail || ''),
    gmailOAuthRefreshToken: safeDecrypt(cfg.gmailOAuthRefreshTokenEnc as string | undefined),
  };
}

export async function saveEmailOtpConfig(
  organizationId: string,
  input: Partial<EmailOtpConfig>
): Promise<EmailOtpConfig> {
  const current = await getEmailOtpConfig(organizationId);
  const next: EmailOtpConfig = {
    ...current,
    ...input,
    smsApiToken:
      input.smsApiToken && input.smsApiToken !== '••••••••'
        ? input.smsApiToken
        : current.smsApiToken,
    smtpPass:
      input.smtpPass && input.smtpPass !== '••••••••' ? input.smtpPass : current.smtpPass,
    externalDocApiKey:
      input.externalDocApiKey && input.externalDocApiKey !== '••••••••'
        ? input.externalDocApiKey
        : current.externalDocApiKey,
  };

  const payload = {
    smsProvider: next.smsProvider,
    smsApiUrl: next.smsApiUrl,
    smsApiTokenEnc: next.smsApiToken ? encryptSecret(next.smsApiToken) : '',
    smsSenderId: next.smsSenderId,
    otpTemplate: next.otpTemplate,
    smtpHost: next.smtpHost,
    smtpPort: next.smtpPort,
    smtpUser: next.smtpUser,
    smtpPassEnc: next.smtpPass ? encryptSecret(next.smtpPass) : '',
    fromEmail: next.fromEmail,
    fromName: next.fromName,
    externalDocLookupUrl: next.externalDocLookupUrl,
    externalDocApiKeyEnc: next.externalDocApiKey ? encryptSecret(next.externalDocApiKey) : '',
    otpExpiryMinutes: next.otpExpiryMinutes,
    maxAttempts: next.maxAttempts,
    gmailConnectedEmail: current.gmailConnectedEmail || '',
    gmailOAuthRefreshTokenEnc: current.gmailOAuthRefreshToken ? encryptSecret(current.gmailOAuthRefreshToken) : '',
  } as Prisma.InputJsonValue;

  await prisma.featureConfiguration.upsert({
    where: {
      organizationId_featureKey: {
        organizationId,
        featureKey: 'PERSONALIZED_MESSAGES',
      },
    },
    update: { isEnabledByAdmin: true, configData: payload },
    create: {
      organizationId,
      featureKey: 'PERSONALIZED_MESSAGES',
      isEnabledByAdmin: true,
      configData: payload,
    },
  });

  return next;
}

async function logCrmOtpNote(params: {
  organizationId: string;
  phone: string;
  email?: string | null;
  note: string;
  verified?: boolean;
}) {
  try {
    const tail = normalizePhoneTail(params.phone);
    const orFilters = [
      ...(params.phone ? [{ phone: params.phone }] : []),
      ...(tail ? [{ phone: { endsWith: tail } }] : []),
      ...(params.email ? [{ email: params.email }] : []),
    ];
    let contact =
      orFilters.length > 0
        ? await prisma.crmContact.findFirst({
            where: { organizationId: params.organizationId, OR: orFilters },
            select: { id: true, phone: true, email: true },
          })
        : null;
    if (!contact) {
      contact = await prisma.crmContact.create({
        data: {
          organizationId: params.organizationId,
          name: params.phone || params.email || 'Client',
          phone: params.phone || null,
          email: params.email || null,
        },
        select: { id: true, phone: true, email: true },
      });
    } else if (params.email && !contact.email) {
      await prisma.crmContact.update({
        where: { id: contact.id },
        data: { email: params.email },
      });
    }

    const author = await prisma.user.findFirst({
      where: { organizationId: params.organizationId },
      select: { id: true },
    });
    if (author && contact) {
      await prisma.crmNote.create({
        data: {
          organizationId: params.organizationId,
          contactId: contact.id,
          authorId: author.id,
          content: `${params.verified ? '[OTP_VERIFIED] ' : ''}${params.note}`,
        },
      });
    }
  } catch (err) {
    console.warn('[EmailOTP CRM Log] Failed:', err);
  }
}

async function sendSmsViaProvider(cfg: EmailOtpConfig, toPhone: string, message: string): Promise<{ ok: boolean; detail: string }> {
  if (!cfg.smsApiUrl || !cfg.smsApiToken) {
    return { ok: false, detail: 'SMS API URL or Token not configured' };
  }

  try {
    if (cfg.smsProvider === 'SPARROW') {
      const res = await fetch(cfg.smsApiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: cfg.smsApiToken,
          from: cfg.smsSenderId || 'TheAlert',
          to: toPhone,
          text: message,
        }),
        signal: AbortSignal.timeout(10000),
      });
      const txt = await res.text();
      return { ok: res.ok, detail: txt.slice(0, 200) };
    }

    if (cfg.smsProvider === 'AAKASH') {
      const res = await fetch(cfg.smsApiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth_token: cfg.smsApiToken,
          to: toPhone,
          text: message,
        }),
        signal: AbortSignal.timeout(10000),
      });
      const txt = await res.text();
      return { ok: res.ok, detail: txt.slice(0, 200) };
    }

    const res = await fetch(cfg.smsApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.smsApiToken}`,
      },
      body: JSON.stringify({
        to: toPhone,
        from: cfg.smsSenderId,
        message,
        text: message,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const txt = await res.text();
    return { ok: res.ok, detail: txt.slice(0, 200) };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : 'SMS send failed' };
  }
}

async function sendOrgEmail(
  cfg: EmailOtpConfig,
  params: { to: string; subject: string; text: string; html?: string; attachments?: Array<{ filename: string; content: string | Buffer }> }
): Promise<{ ok: boolean; detail: string }> {
  const host = cfg.smtpHost || process.env.SMTP_HOST || '';
  const port = cfg.smtpPort || Number(process.env.SMTP_PORT || '587');
  const user = cfg.smtpUser || process.env.SMTP_USER || '';
  const pass = cfg.smtpPass || process.env.SMTP_PASS || '';
  const from = cfg.fromEmail || process.env.SMTP_FROM || user;

  if (cfg.gmailOAuthRefreshToken && cfg.gmailConnectedEmail && params.to && (!host || !user || !pass)) {
    try {
      await sendViaGmailApi({
        refreshToken: cfg.gmailOAuthRefreshToken,
        fromEmail: cfg.gmailConnectedEmail,
        fromName: cfg.fromName || 'Nexus AI Verification',
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
      return { ok: true, detail: `Email sent via connected Gmail (${cfg.gmailConnectedEmail})` };
    } catch (err) {
      return { ok: false, detail: err instanceof Error ? err.message : 'Gmail API error' };
    }
  }

  if (!host || !user || !pass || !params.to) {
    return { ok: false, detail: 'SMTP credentials or recipient email missing' };
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
    await transporter.sendMail({
      from: cfg.fromName ? `"${cfg.fromName}" <${from}>` : from,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
      attachments: params.attachments,
    });
    return { ok: true, detail: `Email sent to ${params.to}` };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : 'SMTP error' };
  }
}

export async function sendOtpToClient(params: {
  organizationId: string;
  phone: string;
  email?: string | null;
  purpose?: string;
}): Promise<{
  ok: boolean;
  challengeId: string;
  expiresAt: string;
  smsSent: boolean;
  emailSent: boolean;
  detail: string;
}> {
  const cfg = await getEmailOtpConfig(params.organizationId);
  const phoneTail = normalizePhoneTail(params.phone);
  const otp = String(crypto.randomInt(100000, 999999));
  const otpHash = hashOtpCode(params.organizationId, phoneTail, otp);
  const expiresAt = new Date(Date.now() + cfg.otpExpiryMinutes * 60_000).toISOString();

  const message = cfg.otpTemplate
    .replace(/\{\{otp\}\}/gi, otp)
    .replace(/\{\{minutes\}\}/gi, String(cfg.otpExpiryMinutes));

  const [smsRes, emailRes] = await Promise.all([
    params.phone ? sendSmsViaProvider(cfg, params.phone, message) : Promise.resolve({ ok: false, detail: 'No phone' }),
    params.email
      ? sendOrgEmail(cfg, {
          to: params.email,
          subject: `${cfg.fromName || 'Verification'} — Your OTP Code`,
          text: message,
          html: `<p>${message}</p>`,
        })
      : Promise.resolve({ ok: false, detail: 'No email' }),
  ]);

  const event = await prisma.webhookEvent.create({
    data: {
      organizationId: params.organizationId,
      eventType: 'OTP_CHALLENGE',
      status: 'PENDING',
      payload: {
        phone: params.phone,
        phoneTail,
        email: params.email || null,
        purpose: params.purpose || 'Document Verification',
        otpHash,
        expiresAt,
        attempts: 0,
        maxAttempts: cfg.maxAttempts,
        smsSent: smsRes.ok,
        emailSent: emailRes.ok,
      },
    },
  });

  await logCrmOtpNote({
    organizationId: params.organizationId,
    phone: params.phone,
    email: params.email,
    note: `OTP sent for ${params.purpose || 'verification'} (SMS: ${smsRes.ok ? 'Sent' : smsRes.detail}, Email: ${emailRes.ok ? 'Sent' : emailRes.detail})`,
  });

  return {
    ok: smsRes.ok || emailRes.ok,
    challengeId: event.id,
    expiresAt,
    smsSent: smsRes.ok,
    emailSent: emailRes.ok,
    detail: smsRes.ok
      ? `OTP sent via SMS to ${params.phone}`
      : emailRes.ok
        ? `OTP sent via Email to ${params.email}`
        : `OTP generated (SMS: ${smsRes.detail}; Email: ${emailRes.detail})`,
  };
}

export async function verifyClientOtp(params: {
  organizationId: string;
  phone: string;
  code: string;
}): Promise<{ verified: boolean; reason: string }> {
  const phoneTail = normalizePhoneTail(params.phone);
  const cleanCode = String(params.code || '').replace(/\D/g, '');
  if (!cleanCode) {
    return { verified: false, reason: 'OTP code is required.' };
  }

  const pendingEvents = await prisma.webhookEvent.findMany({
    where: {
      organizationId: params.organizationId,
      eventType: 'OTP_CHALLENGE',
      status: 'PENDING',
    },
    orderBy: { createdAt: 'desc' },
    take: 15,
  });

  const challenge = pendingEvents.find((ev) => {
    const p = (ev.payload as Record<string, unknown>) || {};
    return String(p.phoneTail || '') === phoneTail;
  });

  if (!challenge) {
    return { verified: false, reason: 'No active OTP request found for this phone number.' };
  }

  const payload = (challenge.payload as Record<string, unknown>) || {};
  const expiresAt = String(payload.expiresAt || '');
  if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
    await prisma.webhookEvent.update({ where: { id: challenge.id }, data: { status: 'EXPIRED' } });
    return { verified: false, reason: 'OTP has expired. Please request a new OTP.' };
  }

  const attempts = Number(payload.attempts || 0) + 1;
  const maxAttempts = Number(payload.maxAttempts || 3);
  const candidateHash = hashOtpCode(params.organizationId, phoneTail, cleanCode);
  const expectedHash = String(payload.otpHash || '');

  const match =
    candidateHash.length === expectedHash.length &&
    crypto.timingSafeEqual(Buffer.from(candidateHash), Buffer.from(expectedHash));

  if (!match) {
    await prisma.webhookEvent.update({
      where: { id: challenge.id },
      data: {
        status: attempts >= maxAttempts ? 'LOCKED' : 'PENDING',
        payload: { ...payload, attempts },
      },
    });
    return {
      verified: false,
      reason:
        attempts >= maxAttempts
          ? 'Maximum OTP attempts exceeded. Please request a new OTP.'
          : `Invalid OTP code (${maxAttempts - attempts} attempts left).`,
    };
  }

  await prisma.webhookEvent.update({
    where: { id: challenge.id },
    data: {
      status: 'VERIFIED',
      payload: { ...payload, attempts, verifiedAt: new Date().toISOString() },
    },
  });

  await logCrmOtpNote({
    organizationId: params.organizationId,
    phone: params.phone,
    email: (payload.email as string | null) || null,
    verified: true,
    note: `OTP verified successfully for ${params.phone}. Client identity confirmed.`,
  });

  return { verified: true, reason: 'OTP verified successfully.' };
}

export async function dispatchDocumentsToClient(params: {
  organizationId: string;
  phone: string;
  email?: string | null;
  documentQuery?: string;
}): Promise<{
  ok: boolean;
  whatsappSent: boolean;
  emailSent: boolean;
  matchedDocs: string[];
  detail: string;
}> {
  const cfg = await getEmailOtpConfig(params.organizationId);
  const phoneTail = normalizePhoneTail(params.phone);
  const matchedDocs: Array<{ title: string; content: string; fileUrl?: string }> = [];

  // 1. Check External Data Server Connector (Hospital / Finance / College API)
  if (cfg.externalDocLookupUrl) {
    try {
      const res = await fetch(cfg.externalDocLookupUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(cfg.externalDocApiKey ? { Authorization: `Bearer ${cfg.externalDocApiKey}` } : {}),
        },
        body: JSON.stringify({
          phone: params.phone,
          email: params.email || undefined,
          query: params.documentQuery || '',
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          files?: Array<{ title?: string; url?: string; content?: string }>;
        };
        if (Array.isArray(data.files)) {
          for (const f of data.files.slice(0, 3)) {
            if (f.title || f.url || f.content) {
              matchedDocs.push({
                title: f.title || 'Requested Document',
                content: f.content || `Download link: ${f.url}`,
                fileUrl: f.url,
              });
            }
          }
        }
      }
    } catch {
      // fall through to Vault
    }
  }

  // 2. Check Organization Document Vault in KnowledgeBase
  const vaultRows = await prisma.knowledgeBase.findMany({
    where: {
      organizationId: params.organizationId,
      name: { startsWith: VAULT_DOC_PREFIX },
    },
    orderBy: { updatedAt: 'desc' },
    take: 30,
  });

  const q = String(params.documentQuery || '').toLowerCase();
  for (const row of vaultRows) {
    const body = row.content || '';
    const hasPhoneMatch = phoneTail && body.replace(/\D/g, '').includes(phoneTail);
    const hasQueryMatch =
      q && (row.name.toLowerCase().includes(q) || body.toLowerCase().includes(q));
    if (hasPhoneMatch || hasQueryMatch) {
      matchedDocs.push({
        title: row.name.replace(VAULT_DOC_PREFIX, '').trim(),
        content: body,
      });
    }
  }

  if (matchedDocs.length === 0) {
    return {
      ok: false,
      whatsappSent: false,
      emailSent: false,
      matchedDocs: [],
      detail: 'No matching document found for this phone number or query.',
    };
  }

  const summaryText = matchedDocs
    .map((d) => `📄 ${d.title}\n${d.fileUrl ? `Link: ${d.fileUrl}\n` : ''}${d.content.slice(0, 1200)}`)
    .join('\n\n');

  // 3. Send via WhatsApp (existing Omnichannel Meta WhatsApp integration)
  let whatsappSent = false;
  if (params.phone) {
    const waIntegration = await prisma.omnichannelIntegration.findUnique({
      where: {
        organizationId_provider: {
          organizationId: params.organizationId,
          provider: 'WHATSAPP',
        },
      },
      select: { isActive: true, status: true, credentials: true },
    });
    const credWrapper = waIntegration?.credentials as { encrypted?: string } | null;
    if (waIntegration?.isActive && waIntegration.status === 'ACTIVE' && credWrapper?.encrypted) {
      try {
        const creds = JSON.parse(safeDecrypt(credWrapper.encrypted)) as {
          phone_number_id?: string;
          access_token?: string;
        };
        const token = creds.access_token || '';
        const phoneNumberId = creds.phone_number_id || '';
        if (token && phoneNumberId) {
          const toWa = normalizeWhatsappNumber(params.phone);
          const firstUrl = matchedDocs.find((d) => d.fileUrl)?.fileUrl;
          const waPayload = firstUrl
            ? {
                messaging_product: 'whatsapp',
                to: toWa,
                type: 'document',
                document: {
                  link: firstUrl,
                  caption: `Verified Document: ${matchedDocs.map((d) => d.title).join(', ')}`,
                  filename: `${matchedDocs[0].title.replace(/[^a-zA-Z0-9._-]/g, '_')}.pdf`,
                },
              }
            : {
                messaging_product: 'whatsapp',
                to: toWa,
                type: 'text',
                text: { body: `Verified Document Delivery:\n\n${summaryText.slice(0, 3500)}` },
              };

          const waRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(waPayload),
            }
          );
          whatsappSent = waRes.ok;
        }
      } catch {
        whatsappSent = false;
      }
    }
  }

  // 4. Send via Email (ONLY to verified CRM contacts or OTP-verified recipients — never unknown external addresses)
  let emailSent = false;
  let recipientEmail = params.email ? params.email.trim() : '';
  const orgContacts = await prisma.crmContact.findMany({
    where: { organizationId: params.organizationId, email: { not: null } },
    select: { phone: true, email: true },
  });
  if (!recipientEmail && phoneTail) {
    const found = orgContacts.find((c) => normalizePhoneTail(c.phone) === phoneTail);
    if (found?.email) recipientEmail = found.email;
  }

  let isAuthorizedRecipient = false;
  if (recipientEmail) {
    const emailLower = recipientEmail.toLowerCase();
    const matchedKnownContact = orgContacts.some(
      (c) => String(c.email || '').trim().toLowerCase() === emailLower
    );
    if (matchedKnownContact) {
      isAuthorizedRecipient = true;
    } else if (phoneTail) {
      const verifiedOtp = await prisma.webhookEvent.findFirst({
        where: {
          organizationId: params.organizationId,
          eventType: 'OTP_CHALLENGE',
          status: 'VERIFIED',
        },
        orderBy: { createdAt: 'desc' },
        select: { payload: true },
      });
      const otpPayload = (verifiedOtp?.payload as { phoneTail?: string } | null) || {};
      if (otpPayload.phoneTail === phoneTail) {
        isAuthorizedRecipient = true;
      }
    }
  }

  if (recipientEmail && isAuthorizedRecipient) {
    const emailRes = await sendOrgEmail(cfg, {
      to: recipientEmail,
      subject: `Requested Document: ${matchedDocs.map((d) => d.title).join(', ')}`,
      text: `Hello,\n\nYour identity has been verified via OTP. Please find your requested document(s) below:\n\n${summaryText}`,
      attachments: matchedDocs.map((d, idx) => ({
        filename: `${d.title.replace(/[^a-zA-Z0-9._-]/g, '_') || `document-${idx + 1}`}.txt`,
        content: d.content,
      })),
    });
    emailSent = emailRes.ok;
  }

  const docNames = matchedDocs.map((d) => d.title);
  await prisma.webhookEvent.create({
    data: {
      organizationId: params.organizationId,
      eventType: 'DOC_DISPATCH',
      status: whatsappSent || emailSent ? 'DELIVERED' : 'FAILED',
      payload: {
        phone: params.phone,
        email: recipientEmail || null,
        documents: docNames,
        whatsappSent,
        emailSent,
        sentAt: new Date().toISOString(),
      },
    },
  });

  await logCrmOtpNote({
    organizationId: params.organizationId,
    phone: params.phone,
    email: recipientEmail || null,
    note: `Verified Documents Dispatched (${docNames.join(', ')}) — WhatsApp: ${whatsappSent ? 'Sent' : 'Not sent'}, Email: ${emailSent ? 'Sent' : 'Not sent'}`,
  });

  return {
    ok: whatsappSent || emailSent,
    whatsappSent,
    emailSent,
    matchedDocs: docNames,
    detail:
      whatsappSent || emailSent
        ? `Sent ${docNames.join(', ')} (${[whatsappSent ? 'WhatsApp' : '', emailSent ? 'Email' : ''].filter(Boolean).join(' & ')})`
        : 'Documents matched, but neither WhatsApp integration nor SMTP/client email was available.',
  };
}
