import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { encryptSecret } from '@/lib/encryption';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';

const ActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create_source'),
    name: z.string().trim().min(2).max(120),
    mode: z.enum(['webhook_push', 'pull_api', 'local_agent']),
    endpointUrl: z.string().trim().url().optional().nullable().or(z.literal('')),
    industryHint: z.string().trim().max(80).optional().nullable(),
  }),
  z.object({
    action: z.literal('toggle_org_policy'),
    autoColdCallEnabled: z.boolean(),
  }),
  z.object({
    action: z.literal('create_cold_campaign'),
    name: z.string().trim().min(2).max(140),
    sourceId: z.string().trim().optional().nullable(),
    targetBuckets: z.array(z.enum(['overdue', 'due_today', 'upcoming'])).min(1),
    requireApproval: z.boolean().default(true),
    autoDialEnabled: z.boolean().default(false),
    quietStart: z.string().trim().default('19:00'),
    quietEnd: z.string().trim().default('09:30'),
    maxAttempts: z.coerce.number().int().min(1).max(10).default(3),
    concurrencyCap: z.coerce.number().int().min(1).max(10).default(2),
    cooldownMinutes: z.coerce.number().int().min(5).max(1440).default(120),
    targetDepartment: z.string().trim().max(80).optional().nullable(),
    language: z.string().trim().default('ne-NP'),
    pitchScript: z.string().trim().max(2000).optional().nullable(),
    status: z.enum(['draft', 'active', 'paused']).default('draft'),
  }),
  z.object({
    action: z.literal('update_cold_campaign'),
    campaignId: z.string().trim().min(1),
    status: z.enum(['draft', 'active', 'paused']).optional(),
    autoDialEnabled: z.boolean().optional(),
    requireApproval: z.boolean().optional(),
  }),
]);

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const [org, sources, contacts, coldCampaigns] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, autoColdCallEnabled: true, industryType: true },
      }),
      prisma.externalSource.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          mode: true,
          endpointUrl: true,
          industryHint: true,
          lastSyncedAt: true,
          isActive: true,
          createdAt: true,
          _count: { select: { contacts: true } },
        },
      }),
      prisma.outreachContact.findMany({
        where: { organizationId },
        orderBy: { updatedAt: 'desc' },
        take: 100,
        select: {
          id: true,
          fullName: true,
          phone: true,
          category: true,
          status: true,
          dueDate: true,
          dateBucket: true,
          consentStatus: true,
          consentSource: true,
          attempts: true,
          nextRetryAt: true,
          lastCallId: true,
          updatedAt: true,
        },
      }),
      prisma.coldCampaign.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const buckets = { overdue: 0, due_today: 0, upcoming: 0 };
    const consent = { granted: 0, dnc: 0, revoked: 0, pending: 0 };
    for (const c of contacts) {
      if (c.dateBucket === 'overdue') buckets.overdue += 1;
      else if (c.dateBucket === 'due_today') buckets.due_today += 1;
      else buckets.upcoming += 1;

      if (c.consentStatus === 'granted') consent.granted += 1;
      else if (c.consentStatus === 'dnc') consent.dnc += 1;
      else if (c.consentStatus === 'revoked') consent.revoked += 1;
      else consent.pending += 1;
    }

    return NextResponse.json({
      ok: true,
      autoColdCallEnabled: Boolean(org?.autoColdCallEnabled),
      industryType: org?.industryType || 'others',
      sources,
      coldCampaigns,
      contacts,
      summary: {
        total: contacts.length,
        buckets,
        consent,
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load integrations' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body: unknown = await req.json().catch(() => ({}));
    const parsed = ActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid integration request' },
        { status: 400 }
      );
    }

    const input = parsed.data;

    if (input.action === 'toggle_org_policy') {
      const updated = await prisma.organization.update({
        where: { id: organizationId },
        data: { autoColdCallEnabled: input.autoColdCallEnabled },
        select: { autoColdCallEnabled: true },
      });
      return NextResponse.json({ ok: true, autoColdCallEnabled: updated.autoColdCallEnabled });
    }

    if (input.action === 'create_source') {
      const rawSecret = `nxs_${crypto.randomBytes(24).toString('hex')}`;
      const created = await prisma.externalSource.create({
        data: {
          organizationId,
          name: input.name,
          mode: input.mode,
          endpointUrl: input.endpointUrl || null,
          secretHash: encryptSecret(rawSecret),
          industryHint: input.industryHint || null,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          mode: true,
          endpointUrl: true,
          industryHint: true,
          isActive: true,
        },
      });
      return NextResponse.json({ ok: true, source: created, signingSecret: rawSecret }, { status: 201 });
    }

    if (input.action === 'create_cold_campaign') {
      const created = await prisma.coldCampaign.create({
        data: {
          organizationId,
          sourceId: input.sourceId || null,
          name: input.name,
          targetBuckets: input.targetBuckets as Prisma.InputJsonValue,
          requireApproval: input.requireApproval,
          autoDialEnabled: input.requireApproval ? false : input.autoDialEnabled,
          quietHoursJson: {
            start: input.quietStart,
            end: input.quietEnd,
            tz: 'Asia/Kathmandu',
          } as Prisma.InputJsonValue,
          maxAttempts: input.maxAttempts,
          concurrencyCap: input.concurrencyCap,
          cooldownMinutes: input.cooldownMinutes,
          targetDepartment: input.targetDepartment || null,
          language: input.language,
          pitchScript: input.pitchScript || null,
          status: input.status,
        },
      });
      return NextResponse.json({ ok: true, campaign: created }, { status: 201 });
    }

    // update_cold_campaign
    const existing = await prisma.coldCampaign.findFirst({
      where: { id: input.campaignId, organizationId },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Cold campaign not found' }, { status: 404 });
    }
    const nextRequireApproval =
      typeof input.requireApproval === 'boolean' ? input.requireApproval : existing.requireApproval;
    const nextAutoDial =
      nextRequireApproval
        ? false
        : typeof input.autoDialEnabled === 'boolean'
          ? input.autoDialEnabled
          : existing.autoDialEnabled;

    const updated = await prisma.coldCampaign.update({
      where: { id: existing.id },
      data: {
        ...(input.status ? { status: input.status } : {}),
        requireApproval: nextRequireApproval,
        autoDialEnabled: nextAutoDial,
      },
    });
    return NextResponse.json({ ok: true, campaign: updated });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Could not update source or policy' },
      { status: 500 }
    );
  }
}
