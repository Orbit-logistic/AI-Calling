import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, AuthorizationError } from '@/lib/authorization';

function cleanPhoneNumber(raw: string): string {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (digits.startsWith('977') && digits.length > 10) digits = digits.slice(3);
  return digits;
}

export async function GET(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const { searchParams } = new URL(req.url);
    const campaignIdParam = searchParams.get('campaignId');

    const [campaigns, activeTrunks, balance, aiNodesCount, extensions, crmContacts] =
      await Promise.all([
        prisma.campaign.findMany({
          where: { organizationId, type: 'AI_COLD_CALLING' },
          orderBy: { createdAt: 'desc' },
          include: {
            _count: { select: { leads: true } },
          },
        }),
        // White-labeled capacity & status only (never expose host, credentials, or internal vendor)
        prisma.organizationSipTrunk.findMany({
          where: { organizationId, status: 'ACTIVE' },
          select: { id: true, maxConcurrentCalls: true },
        }),
        prisma.organizationBalance.findUnique({
          where: { organizationId },
          select: { remainingMinutes: true },
        }),
        prisma.organizationAiNode.count({ where: { organizationId } }),
        prisma.officeExtension.findMany({
          where: { organizationId },
          orderBy: { extensionNumber: 'asc' },
          select: { id: true, extensionNumber: true, label: true, assignedName: true, status: true },
        }),
        prisma.crmContact.findMany({
          where: { organizationId, phone: { not: null } },
          orderBy: { updatedAt: 'desc' },
          take: 200,
          select: { id: true, name: true, phone: true, jobTitle: true },
        }),
      ]);

    const activeCampaignId = campaignIdParam || campaigns[0]?.id || null;
    const [leads, dialerFeature] = await Promise.all([
      activeCampaignId
        ? prisma.coldCallLead.findMany({
            where: { organizationId, campaignId: activeCampaignId },
            orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
          })
        : Promise.resolve([]),
      prisma.featureConfiguration.findUnique({
        where: {
          organizationId_featureKey: {
            organizationId,
            featureKey: 'SMART_DIALER',
          },
        },
        select: { configData: true },
      }),
    ]);

    const scheduleMap =
      ((dialerFeature?.configData as {
        campaignSchedules?: Record<string, { scheduledAt?: string; autoStart?: boolean }>;
      } | null)?.campaignSchedules) || {};

    const enrichedCampaigns = campaigns.map((c) => ({
      ...c,
      scheduledAt: scheduleMap[c.id]?.scheduledAt || null,
      autoStart: Boolean(scheduleMap[c.id]?.autoStart),
    }));

    return NextResponse.json({
      campaigns: enrichedCampaigns,
      activeCampaignId,
      leads,
      extensions,
      crmContactsCount: crmContacts.length,
      serviceGuard: {
        isLineActive: activeTrunks.length > 0,
        isAiReady: aiNodesCount > 0,
        channelCapacity: activeTrunks.reduce((sum, t) => sum + (t.maxConcurrentCalls || 0), 0),
        remainingMinutes: balance?.remainingMinutes ?? 0,
      },
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to load cold calling workspace';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body = await req.json();
    const action = body?.action || 'create-campaign';

    if (action === 'create-campaign') {
      const name = String(body.name || '').trim();
      if (!name) {
        return NextResponse.json({ error: 'Campaign name is required' }, { status: 400 });
      }

      const rawLeads: Array<{ name?: string; phoneNumber: string; company?: string }> = Array.isArray(body.leads)
        ? body.leads
        : [];

      let leadsToInsert = rawLeads
        .map((l) => ({
          name: l.name ? String(l.name).trim() : null,
          phoneNumber: cleanPhoneNumber(l.phoneNumber),
          company: l.company ? String(l.company).trim() : null,
        }))
        .filter((l) => l.phoneNumber.length === 10);

      if (body.importFromCrm) {
        const crmContacts = await prisma.crmContact.findMany({
          where: { organizationId, phone: { not: null } },
          select: { name: true, phone: true, jobTitle: true },
        });
        const crmLeads = crmContacts
          .map((c) => ({
            name: c.name,
            phoneNumber: cleanPhoneNumber(c.phone || ''),
            company: c.jobTitle || null,
          }))
          .filter((l) => l.phoneNumber.length === 10);
        leadsToInsert = [...leadsToInsert, ...crmLeads];
      }

      // Deduplicate by phoneNumber
      const uniqueMap = new Map<string, { name: string | null; phoneNumber: string; company: string | null }>();
      for (const l of leadsToInsert) {
        if (!uniqueMap.has(l.phoneNumber)) uniqueMap.set(l.phoneNumber, l);
      }
      const uniqueLeads = Array.from(uniqueMap.values());

      const campaign = await prisma.campaign.create({
        data: {
          organizationId,
          name,
          type: 'AI_COLD_CALLING',
          status: 'PENDING',
          totalContacts: uniqueLeads.length,
          pitchScript: body.pitchScript ? String(body.pitchScript).trim() : null,
          objectionRules: body.objectionRules ? String(body.objectionRules).trim() : null,
          language: body.language ? String(body.language) : 'ne-NP',
          transferExt: body.transferExt ? String(body.transferExt).trim() : null,
          concurrency: Math.min(Math.max(Number(body.concurrency) || 1, 1), 5),
          workingHoursStart: body.workingHoursStart || '09:30',
          workingHoursEnd: body.workingHoursEnd || '17:30',
          isDncRespect: body.isDncRespect !== false,
        },
      });

      if (uniqueLeads.length > 0) {
        await prisma.coldCallLead.createMany({
          data: uniqueLeads.map((l) => ({
            campaignId: campaign.id,
            organizationId,
            name: l.name,
            phoneNumber: l.phoneNumber,
            company: l.company,
          })),
        });
      }

      const scheduledAt = body.scheduledAt ? String(body.scheduledAt).trim() : '';
      if (scheduledAt) {
        const existingDialer = await prisma.featureConfiguration.findUnique({
          where: { organizationId_featureKey: { organizationId, featureKey: 'SMART_DIALER' } },
          select: { configData: true },
        });
        const prevCfg = (existingDialer?.configData as Record<string, unknown> | null) || {};
        const prevSchedules = (prevCfg.campaignSchedules as Record<string, unknown> | undefined) || {};
        await prisma.featureConfiguration.upsert({
          where: { organizationId_featureKey: { organizationId, featureKey: 'SMART_DIALER' } },
          create: {
            organizationId,
            featureKey: 'SMART_DIALER',
            configData: {
              ...prevCfg,
              campaignSchedules: {
                ...prevSchedules,
                [campaign.id]: { scheduledAt, autoStart: body.autoStart !== false },
              },
            } as Prisma.InputJsonValue,
          },
          update: {
            configData: {
              ...prevCfg,
              campaignSchedules: {
                ...prevSchedules,
                [campaign.id]: { scheduledAt, autoStart: body.autoStart !== false },
              },
            } as Prisma.InputJsonValue,
          },
        });
      }

      return NextResponse.json({ success: true, campaign, addedLeads: uniqueLeads.length });
    }

    if (action === 'add-leads') {
      const campaignId = String(body.campaignId || '').trim();
      const campaign = await prisma.campaign.findFirst({
        where: { id: campaignId, organizationId },
      });
      if (!campaign) {
        return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
      }

      const existingLeads = await prisma.coldCallLead.findMany({
        where: { campaignId },
        select: { phoneNumber: true },
      });
      const existingPhones = new Set(existingLeads.map((l) => l.phoneNumber));

      const rawLeads: Array<{ name?: string; phoneNumber: string; company?: string }> = Array.isArray(body.leads)
        ? body.leads
        : [];
      let candidateLeads = rawLeads
        .map((l) => ({
          name: l.name ? String(l.name).trim() : null,
          phoneNumber: cleanPhoneNumber(l.phoneNumber),
          company: l.company ? String(l.company).trim() : null,
        }))
        .filter((l) => l.phoneNumber.length === 10 && !existingPhones.has(l.phoneNumber));

      if (body.importFromCrm) {
        const crmContacts = await prisma.crmContact.findMany({
          where: { organizationId, phone: { not: null } },
          select: { name: true, phone: true, jobTitle: true },
        });
        const crmCandidates = crmContacts
          .map((c) => ({
            name: c.name,
            phoneNumber: cleanPhoneNumber(c.phone || ''),
            company: c.jobTitle || null,
          }))
          .filter((l) => l.phoneNumber.length === 10 && !existingPhones.has(l.phoneNumber));
        candidateLeads = [...candidateLeads, ...crmCandidates];
      }

      const uniqueMap = new Map<string, { name: string | null; phoneNumber: string; company: string | null }>();
      for (const l of candidateLeads) {
        if (!uniqueMap.has(l.phoneNumber)) uniqueMap.set(l.phoneNumber, l);
      }
      const uniqueNew = Array.from(uniqueMap.values());

      if (uniqueNew.length > 0) {
        await prisma.coldCallLead.createMany({
          data: uniqueNew.map((l) => ({
            campaignId,
            organizationId,
            name: l.name,
            phoneNumber: l.phoneNumber,
            company: l.company,
          })),
        });
        await prisma.campaign.update({
          where: { id: campaignId },
          data: { totalContacts: existingLeads.length + uniqueNew.length },
        });
      }

      return NextResponse.json({ success: true, addedLeads: uniqueNew.length });
    }

    if (action === 'update-campaign') {
      const campaignId = String(body.campaignId || '').trim();
      const existing = await prisma.campaign.findFirst({
        where: { id: campaignId, organizationId },
      });
      if (!existing) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });

      const updated = await prisma.campaign.update({
        where: { id: existing.id },
        data: {
          ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
          ...(body.status !== undefined ? { status: String(body.status) } : {}),
          ...(body.pitchScript !== undefined ? { pitchScript: body.pitchScript ? String(body.pitchScript) : null } : {}),
          ...(body.objectionRules !== undefined ? { objectionRules: body.objectionRules ? String(body.objectionRules) : null } : {}),
          ...(body.language !== undefined ? { language: String(body.language) } : {}),
          ...(body.transferExt !== undefined ? { transferExt: body.transferExt ? String(body.transferExt) : null } : {}),
          ...(body.concurrency !== undefined ? { concurrency: Math.min(Math.max(Number(body.concurrency) || 1, 1), 5) } : {}),
          ...(body.workingHoursStart !== undefined ? { workingHoursStart: String(body.workingHoursStart) } : {}),
          ...(body.workingHoursEnd !== undefined ? { workingHoursEnd: String(body.workingHoursEnd) } : {}),
        },
      });

      if (body.scheduledAt !== undefined) {
        const existingDialer = await prisma.featureConfiguration.findUnique({
          where: { organizationId_featureKey: { organizationId, featureKey: 'SMART_DIALER' } },
          select: { configData: true },
        });
        const prevCfg = (existingDialer?.configData as Record<string, unknown> | null) || {};
        const prevSchedules = {
          ...((prevCfg.campaignSchedules as Record<string, unknown> | undefined) || {}),
        };
        const schedVal = body.scheduledAt ? String(body.scheduledAt).trim() : '';
        if (schedVal) {
          prevSchedules[existing.id] = {
            scheduledAt: schedVal,
            autoStart: body.autoStart !== false,
          };
        } else {
          delete prevSchedules[existing.id];
        }
        await prisma.featureConfiguration.upsert({
          where: { organizationId_featureKey: { organizationId, featureKey: 'SMART_DIALER' } },
          create: {
            organizationId,
            featureKey: 'SMART_DIALER',
            configData: { ...prevCfg, campaignSchedules: prevSchedules } as Prisma.InputJsonValue,
          },
          update: {
            configData: { ...prevCfg, campaignSchedules: prevSchedules } as Prisma.InputJsonValue,
          },
        });
      }

      return NextResponse.json({ success: true, campaign: updated });
    }

    if (action === 'mark-dnc') {
      const leadId = String(body.leadId || '').trim();
      await prisma.coldCallLead.updateMany({
        where: { id: leadId, organizationId },
        data: { status: 'DNC', outcome: 'NOT_INTERESTED' },
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to process request';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const { searchParams } = new URL(req.url);
    const kind = searchParams.get('kind');
    const id = searchParams.get('id');
    if (!kind || !id) {
      return NextResponse.json({ error: 'kind and id are required' }, { status: 400 });
    }

    if (kind === 'campaign') {
      await prisma.campaign.deleteMany({ where: { id, organizationId } });
      return NextResponse.json({ success: true });
    }

    if (kind === 'lead') {
      const lead = await prisma.coldCallLead.findFirst({ where: { id, organizationId } });
      if (lead) {
        await prisma.coldCallLead.delete({ where: { id: lead.id } });
        const count = await prisma.coldCallLead.count({ where: { campaignId: lead.campaignId } });
        await prisma.campaign.update({ where: { id: lead.campaignId }, data: { totalContacts: count } });
      }
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid kind' }, { status: 400 });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to delete item';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
