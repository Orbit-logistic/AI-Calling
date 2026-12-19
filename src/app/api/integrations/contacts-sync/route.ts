import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import {
  ingestExternalContacts,
  pullFromExternalSource,
  verifySourceHmacSignature,
} from '@/lib/outreach/contactSyncService';

const ContactItemSchema = z.object({
  externalRef: z.string().trim().max(120).optional().nullable(),
  fullName: z.string().trim().min(1).max(140),
  phone: z.string().trim().min(5).max(40),
  category: z.string().trim().max(80).optional(),
  status: z.string().trim().max(40).optional(),
  dueDate: z.string().trim().optional().nullable(),
  consentStatus: z.string().trim().max(40).optional().nullable(),
  consentSource: z.string().trim().max(120).optional().nullable(),
  allowedChannels: z.array(z.string().trim().max(30)).optional().nullable(),
  consentExpiresAt: z.string().trim().optional().nullable(),
  explicitReOptIn: z.boolean().optional(),
  targetStaffId: z.string().trim().optional().nullable(),
  targetDepartment: z.string().trim().max(80).optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const SyncBodySchema = z.object({
  action: z.enum(['push', 'pull']).optional(),
  sourceId: z.string().trim().optional(),
  contacts: z.array(ContactItemSchema).max(500).optional(),
});

export async function POST(req: Request) {
  try {
    const sourceIdHeader = req.headers.get('x-source-id');
    const sigHeader = req.headers.get('x-webhook-signature');
    const tsHeader = req.headers.get('x-webhook-timestamp');

    const rawBody = await req.text();

    // Path A: Signed External Webhook / Local Intranet Agent push (HMAC-SHA256)
    if (sigHeader || sourceIdHeader) {
      if (!sourceIdHeader || !sigHeader || !tsHeader) {
        return NextResponse.json(
          { error: 'Missing x-source-id, x-webhook-timestamp, or x-webhook-signature' },
          { status: 401 }
        );
      }

      const source = await prisma.externalSource.findUnique({
        where: { id: sourceIdHeader },
      });
      if (!source || !source.isActive) {
        return NextResponse.json({ error: 'Unknown or inactive external source' }, { status: 401 });
      }

      const sigCheck = verifySourceHmacSignature({
        rawBody,
        timestampHeader: tsHeader,
        signatureHeader: sigHeader,
        storedSecret: source.secretHash,
      });

      if (!sigCheck.ok) {
        return NextResponse.json({ error: sigCheck.reason || 'Invalid webhook signature' }, { status: 401 });
      }

      let bodyJson: unknown = {};
      try {
        bodyJson = rawBody ? JSON.parse(rawBody) : {};
      } catch {
        return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
      }

      const parsed = SyncBodySchema.safeParse(bodyJson);
      if (!parsed.success || !parsed.data.contacts?.length) {
        return NextResponse.json(
          { error: parsed.success ? 'contacts array is required' : parsed.error.issues[0]?.message },
          { status: 400 }
        );
      }

      const summary = await ingestExternalContacts({
        organizationId: source.organizationId,
        sourceId: source.id,
        contacts: parsed.data.contacts,
      });

      return NextResponse.json({ ok: true, mode: source.mode, ...summary });
    }

    // Path B: Authenticated Dashboard Pull or Manual Connector Sync
    const { organizationId } = await requireOrganizationMember();
    let bodyJson: unknown = {};
    try {
      bodyJson = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const parsed = SyncBodySchema.safeParse(bodyJson);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid sync payload' },
        { status: 400 }
      );
    }

    if (parsed.data.action === 'pull' && parsed.data.sourceId) {
      const summary = await pullFromExternalSource(organizationId, parsed.data.sourceId);
      return NextResponse.json({ ok: true, mode: 'pull', ...summary });
    }

    if (!parsed.data.contacts?.length) {
      return NextResponse.json({ error: 'contacts array or action="pull" is required' }, { status: 400 });
    }

    if (parsed.data.sourceId) {
      const owned = await prisma.externalSource.findFirst({
        where: { id: parsed.data.sourceId, organizationId },
        select: { id: true },
      });
      if (!owned) {
        return NextResponse.json({ error: 'External source not found' }, { status: 404 });
      }
    }

    const summary = await ingestExternalContacts({
      organizationId,
      sourceId: parsed.data.sourceId || null,
      contacts: parsed.data.contacts,
    });

    return NextResponse.json({ ok: true, mode: 'manual', ...summary });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Contacts sync failed' },
      { status: 500 }
    );
  }
}
