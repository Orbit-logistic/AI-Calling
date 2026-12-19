import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';

export type DateBucket = 'overdue' | 'due_today' | 'upcoming';
export type ConsentStatus = 'granted' | 'dnc' | 'revoked' | 'pending';

const NEPAL_OFFSET_MINUTES = 5 * 60 + 45;

export function safeDecryptSecret(value?: string | null): string {
  if (!value) return '';
  try {
    return decryptSecret(value);
  } catch {
    return value;
  }
}

export function toLocalYmd(date: Date, offsetMinutes = NEPAL_OFFSET_MINUTES): string {
  const localMs = date.getTime() + offsetMinutes * 60_000;
  return new Date(localMs).toISOString().slice(0, 10);
}

/**
 * Classifies an external contact record into 3 actionable outreach buckets
 * in Asia/Kathmandu local calendar date:
 * - overdue: dueDate < today and record not completed/paid/closed
 * - due_today: dueDate == today
 * - upcoming: dueDate > today
 */
export function classifyDateBucket(
  dueDate: Date | string | null | undefined,
  status?: string | null,
  now: Date = new Date(),
  offsetMinutes: number = NEPAL_OFFSET_MINUTES
): DateBucket {
  const normalizedStatus = String(status || 'pending').trim().toLowerCase();
  const isResolved = ['completed', 'paid', 'closed', 'cancelled', 'settled'].includes(normalizedStatus);
  const parsed = dueDate ? new Date(dueDate) : null;

  if (!parsed || Number.isNaN(parsed.getTime())) {
    if (!isResolved && (normalizedStatus === 'missed' || normalizedStatus === 'overdue')) {
      return 'overdue';
    }
    return isResolved ? 'upcoming' : 'due_today';
  }

  const dueYmd = toLocalYmd(parsed, offsetMinutes);
  const todayYmd = toLocalYmd(now, offsetMinutes);

  if (dueYmd < todayYmd) {
    return isResolved ? 'upcoming' : 'overdue';
  }
  if (dueYmd === todayYmd) {
    return 'due_today';
  }
  return 'upcoming';
}

export function normalizeConsentStatus(
  incoming?: string | null,
  existing?: string | null,
  explicitReOptIn = false
): ConsentStatus {
  const prev = String(existing || '').trim().toLowerCase();
  const next = String(incoming || 'pending').trim().toLowerCase();

  // Protect DNC / Revoked unless the caller/org explicitly re-opted in with fresh consent
  if ((prev === 'dnc' || prev === 'revoked') && !explicitReOptIn) {
    return prev as ConsentStatus;
  }

  if (next === 'dnc' || next === 'do_not_call') return 'dnc';
  if (next === 'revoked' || next === 'opt_out' || next === 'opted_out') return 'revoked';
  if (next === 'granted' || next === 'opted_in' || next === 'yes' || next === 'true') return 'granted';
  return 'pending';
}

export function normalizePhoneForOutreach(raw: string): string {
  const trimmed = String(raw || '').trim();
  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (digits.startsWith('977') && digits.length > 10) digits = digits.slice(3);
  if (digits.length === 10 && digits.startsWith('9')) return `+977${digits}`;
  return trimmed.startsWith('+') ? trimmed : digits || trimmed;
}

export function verifySourceHmacSignature(params: {
  rawBody: string;
  timestampHeader: string | null;
  signatureHeader: string | null;
  storedSecret: string;
  maxAgeSeconds?: number;
}): { ok: boolean; reason?: string } {
  const maxAge = params.maxAgeSeconds ?? Number(process.env.SIP_WEBHOOK_MAX_AGE_SECONDS || 300);
  if (!params.timestampHeader || !params.signatureHeader) {
    return { ok: false, reason: 'Missing signature or timestamp header' };
  }

  const tsNum = Number(params.timestampHeader);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > maxAge) {
    return { ok: false, reason: 'Webhook timestamp expired or invalid' };
  }

  const secret = safeDecryptSecret(params.storedSecret).trim();
  if (!secret) {
    return { ok: false, reason: 'Source secret not configured' };
  }

  const supplied = params.signatureHeader.replace(/^sha256=/i, '').trim().toLowerCase();
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${params.timestampHeader}.${params.rawBody}`)
    .digest('hex')
    .toLowerCase();

  const a = Buffer.from(supplied, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'Invalid HMAC signature' };
  }

  return { ok: true };
}

export interface IncomingExternalContact {
  externalRef?: string | null;
  fullName: string;
  phone: string;
  category?: string;
  status?: string;
  dueDate?: string | Date | null;
  consentStatus?: string | null;
  consentSource?: string | null;
  allowedChannels?: string[] | null;
  consentExpiresAt?: string | Date | null;
  explicitReOptIn?: boolean;
  targetStaffId?: string | null;
  targetDepartment?: string | null;
  metadata?: Record<string, unknown>;
}

export async function ingestExternalContacts(params: {
  organizationId: string;
  sourceId?: string | null;
  contacts: IncomingExternalContact[];
  now?: Date;
}) {
  const now = params.now || new Date();
  let created = 0;
  let updated = 0;
  let blockedDnc = 0;
  const buckets: Record<DateBucket, number> = {
    overdue: 0,
    due_today: 0,
    upcoming: 0,
  };

  for (const item of params.contacts) {
    const phone = normalizePhoneForOutreach(item.phone);
    if (!phone || !item.fullName) continue;

    const existing = await prisma.outreachContact.findFirst({
      where: {
        organizationId: params.organizationId,
        ...(item.externalRef
          ? { OR: [{ externalRef: String(item.externalRef) }, { phone }] }
          : { phone }),
      },
      select: { id: true, consentStatus: true },
    });

    const parsedDue = item.dueDate ? new Date(item.dueDate) : null;
    const validDue = parsedDue && !Number.isNaN(parsedDue.getTime()) ? parsedDue : null;
    const status = String(item.status || 'pending').trim().toLowerCase();
    const dateBucket = classifyDateBucket(validDue, status, now);
    const consentStatus = normalizeConsentStatus(
      item.consentStatus,
      existing?.consentStatus,
      Boolean(item.explicitReOptIn)
    );

    const parsedExpiry = item.consentExpiresAt ? new Date(item.consentExpiresAt) : null;
    const validExpiry = parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry : null;

    const dataPayload = {
      sourceId: params.sourceId || null,
      externalRef: item.externalRef ? String(item.externalRef) : null,
      fullName: item.fullName.trim().slice(0, 140),
      phone,
      category: String(item.category || 'no_appointment').trim(),
      status: consentStatus === 'dnc' || consentStatus === 'revoked' ? 'dnc' : status,
      dueDate: validDue,
      dateBucket,
      consentStatus,
      consentSource: item.consentSource || null,
      allowedChannels: (Array.isArray(item.allowedChannels)
        ? item.allowedChannels
        : ['voice']) as Prisma.InputJsonValue,
      consentExpiresAt: validExpiry,
      targetStaffId: item.targetStaffId || null,
      targetDepartment: item.targetDepartment || null,
      metadataJson: (item.metadata || {}) as Prisma.InputJsonValue,
    };

    if (existing) {
      await prisma.outreachContact.update({
        where: { id: existing.id },
        data: dataPayload,
      });
      updated += 1;
    } else {
      await prisma.outreachContact.create({
        data: {
          organizationId: params.organizationId,
          ...dataPayload,
        },
      });
      created += 1;
    }

    buckets[dateBucket] += 1;
    if (consentStatus === 'dnc' || consentStatus === 'revoked') {
      blockedDnc += 1;
    }
  }

  if (params.sourceId) {
    await prisma.externalSource
      .updateMany({
        where: { id: params.sourceId, organizationId: params.organizationId },
        data: { lastSyncedAt: now },
      })
      .catch(() => {});
  }

  return {
    totalProcessed: created + updated,
    created,
    updated,
    blockedDnc,
    buckets,
  };
}

export async function pullFromExternalSource(organizationId: string, sourceId: string) {
  const source = await prisma.externalSource.findFirst({
    where: { id: sourceId, organizationId, isActive: true },
  });
  if (!source) {
    throw new Error('Active external source not found.');
  }
  if (!source.endpointUrl) {
    throw new Error('Endpoint URL is not configured for this connector.');
  }

  const secret = safeDecryptSecret(source.secretHash);
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = secret
    ? crypto.createHmac('sha256', secret).update(`${ts}.pull`).digest('hex')
    : '';

  const res = await fetch(source.endpointUrl, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      ...(sig
        ? {
            'x-webhook-timestamp': ts,
            'x-webhook-signature': `sha256=${sig}`,
          }
        : {}),
    },
  });

  if (!res.ok) {
    throw new Error(`External connector returned HTTP ${res.status}`);
  }

  const rawText = await res.text();
  let items: IncomingExternalContact[] = [];
  try {
    const parsed = JSON.parse(rawText) as
      | IncomingExternalContact[]
      | { contacts?: IncomingExternalContact[]; data?: IncomingExternalContact[] };
    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (Array.isArray(parsed.contacts)) {
      items = parsed.contacts;
    } else if (Array.isArray(parsed.data)) {
      items = parsed.data;
    }
  } catch {
    // Support basic CSV pull: fullName,phone,category,dueDate,status,consentStatus
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines.slice(lines[0]?.toLowerCase().includes('phone') ? 1 : 0)) {
      const [fullName, phone, category, dueDate, status, consentStatus] = line
        .split(',')
        .map((c) => c.trim());
      if (fullName && phone) {
        items.push({ fullName, phone, category, dueDate, status, consentStatus });
      }
    }
  }

  return ingestExternalContacts({
    organizationId,
    sourceId: source.id,
    contacts: items,
  });
}
