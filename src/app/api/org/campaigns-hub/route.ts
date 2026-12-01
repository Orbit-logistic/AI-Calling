import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { initiateOutgoingNepalCall } from '@/lib/telephony/nepalDial';

export interface RetryPolicyRule {
  id: number;
  status: string;
  interval: string;
  retries: number;
  active: boolean;
}

export interface SmartDialerSettings {
  isPaused: boolean;
  pacingMode: 'predictive' | 'power' | 'progressive' | 'preview';
  maxConcurrency: number;
  dialLevel: number;
  amdEnabled: boolean;
  amdSensitivityMs: number;
  amdAction: 'HANGUP' | 'VOICEMAIL_DROP';
  nationalDncSync: boolean;
  retryRules: RetryPolicyRule[];
  dncNumbers: string[];
  lastDncSyncAt?: string;
}

const DEFAULT_DIALER_SETTINGS: SmartDialerSettings = {
  isPaused: false,
  pacingMode: 'predictive',
  maxConcurrency: 10,
  dialLevel: 2.0,
  amdEnabled: true,
  amdSensitivityMs: 1500,
  amdAction: 'HANGUP',
  nationalDncSync: true,
  retryRules: [
    { id: 1, status: 'Busy', interval: '15 Minutes', retries: 3, active: true },
    { id: 2, status: 'No Answer', interval: '2 Hours', retries: 2, active: true },
    { id: 3, status: 'Voicemail', interval: 'None (Do Not Retry)', retries: 0, active: false },
  ],
  dncNumbers: [],
};

function cleanPhoneNumber(raw: string): string {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (digits.startsWith('977') && digits.length > 10) digits = digits.slice(3);
  return digits;
}

function mergeDialerSettings(rawCfg: unknown): SmartDialerSettings {
  const partial = (rawCfg && typeof rawCfg === 'object' ? rawCfg : {}) as Partial<SmartDialerSettings>;
  return {
    isPaused: partial.isPaused ?? DEFAULT_DIALER_SETTINGS.isPaused,
    pacingMode: partial.pacingMode || DEFAULT_DIALER_SETTINGS.pacingMode,
    maxConcurrency: Number(partial.maxConcurrency) || DEFAULT_DIALER_SETTINGS.maxConcurrency,
    dialLevel: Number(partial.dialLevel) || DEFAULT_DIALER_SETTINGS.dialLevel,
    amdEnabled: partial.amdEnabled ?? DEFAULT_DIALER_SETTINGS.amdEnabled,
    amdSensitivityMs: Number(partial.amdSensitivityMs) || DEFAULT_DIALER_SETTINGS.amdSensitivityMs,
    amdAction: partial.amdAction === 'VOICEMAIL_DROP' ? 'VOICEMAIL_DROP' : 'HANGUP',
    nationalDncSync: partial.nationalDncSync ?? DEFAULT_DIALER_SETTINGS.nationalDncSync,
    retryRules:
      Array.isArray(partial.retryRules) && partial.retryRules.length > 0
        ? partial.retryRules
        : DEFAULT_DIALER_SETTINGS.retryRules,
    dncNumbers: Array.isArray(partial.dncNumbers) ? partial.dncNumbers : [],
    lastDncSyncAt: partial.lastDncSyncAt,
  };
}

async function saveDialerSettings(organizationId: string, next: SmartDialerSettings) {
  await prisma.featureConfiguration.upsert({
    where: {
      organizationId_featureKey: {
        organizationId,
        featureKey: 'SMART_DIALER',
      },
    },
    create: {
      organizationId,
      featureKey: 'SMART_DIALER',
      isEnabledByAdmin: true,
      isUnlockedByPayment: true,
      configData: next as object,
    },
    update: {
      configData: next as object,
    },
  });
}

async function runCampaignBatch(params: {
  organizationId: string;
  campaignId: string;
  dialer: SmartDialerSettings;
}) {
  if (params.dialer.isPaused) {
    return {
      ok: false,
      error: 'Smart Dialer is currently PAUSED. Resume Dialer before launching outbound calls.',
      started: 0,
      failed: 0,
    };
  }

  const [campaign, balance, activeTrunk] = await Promise.all([
    prisma.campaign.findFirst({
      where: { id: params.campaignId, organizationId: params.organizationId },
    }),
    prisma.organizationBalance.findUnique({
      where: { organizationId: params.organizationId },
      select: { remainingMinutes: true },
    }),
    prisma.organizationSipTrunk.findFirst({
      where: { organizationId: params.organizationId, status: 'ACTIVE' },
      orderBy: { updatedAt: 'desc' },
    }),
  ]);

  if (!campaign) {
    return { ok: false, error: 'Campaign not found', started: 0, failed: 0 };
  }
  if ((balance?.remainingMinutes ?? 0) <= 0) {
    return { ok: false, error: 'Insufficient voice balance minutes.', started: 0, failed: 0 };
  }
  if (!activeTrunk) {
    return {
      ok: false,
      error: 'No active SIP Trunk configured for this organization. Provision a SIP Trunk first.',
      started: 0,
      failed: 0,
    };
  }

  const maxBatch = Math.min(
    Math.max(campaign.concurrency || 1, 1),
    Math.max(params.dialer.maxConcurrency || 1, 1),
    activeTrunk.maxConcurrentCalls || 1,
    10
  );

  // Mark DNC numbers in pending leads before dialing if DNC protection is enabled
  if (campaign.isDncRespect && params.dialer.dncNumbers.length > 0) {
    await prisma.coldCallLead.updateMany({
      where: {
        campaignId: campaign.id,
        organizationId: params.organizationId,
        status: 'PENDING',
        phoneNumber: { in: params.dialer.dncNumbers },
      },
      data: { status: 'DNC' },
    });
  }

  const leadsToDial = await prisma.coldCallLead.findMany({
    where: { campaignId: campaign.id, organizationId: params.organizationId, status: 'PENDING' },
    orderBy: { createdAt: 'asc' },
    take: maxBatch,
  });

  if (leadsToDial.length === 0) {
    await prisma.campaign.update({ where: { id: campaign.id }, data: { status: 'COMPLETED' } });
    return { ok: true, started: 0, failed: 0, message: 'All eligible leads processed.' };
  }

  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: 'RUNNING' } });

  const systemContext = [
    campaign.type === 'VOICE_BROADCAST'
      ? 'Mode: Automated Voice Broadcast announcement.'
      : 'Mode: Interactive Outbound Campaign.',
    campaign.pitchScript ? `Script / Message: ${campaign.pitchScript}` : '',
    campaign.transferExt
      ? `If caller asks to speak to an agent or presses 1, include [TRANSFER:${campaign.transferExt}].`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  let started = 0;
  let failed = 0;
  let lastError = '';

  for (const lead of leadsToDial) {
    const scriptText = (campaign.pitchScript || 'नमस्ते, नेक्सस बाट महत्वपूर्ण जानकारी दिन कल गरिएको हो।')
      .replace(/\{\{first_name\}\}|\{\{name\}\}/gi, lead.name || 'Sir/Madam')
      .replace(/\{\{company\}\}/gi, lead.company || '');

    try {
      const callRes = await initiateOutgoingNepalCall({
        rawMobileNumber: lead.phoneNumber,
        organizationId: params.organizationId,
        techPrefix: activeTrunk.techPrefix || '45454',
        script: scriptText,
        coldCallLeadId: lead.id,
        campaignId: campaign.id,
        systemContext,
      });

      await prisma.coldCallLead.update({
        where: { id: lead.id },
        data: {
          status: 'DIALING',
          attempts: { increment: 1 },
          lastAttemptAt: new Date(),
          callId: callRes.dbCallId || callRes.callId || null,
        },
      });
      started += 1;
    } catch (err: unknown) {
      failed += 1;
      lastError = err instanceof Error ? err.message : 'Dial failed';
      await prisma.coldCallLead.update({
        where: { id: lead.id },
        data: {
          status: 'FAILED',
          outcome: 'NO_ANSWER',
          attempts: { increment: 1 },
          lastAttemptAt: new Date(),
          aiSummary: lastError,
        },
      });
    }
  }

  return {
    ok: started > 0 || failed === 0,
    started,
    failed,
    error: failed > 0 && started === 0 ? lastError : undefined,
  };
}

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const [dialerRow, campaigns, extensions, trunks, balance, crmContactsCount, leadStats] =
      await Promise.all([
        prisma.featureConfiguration.findUnique({
          where: {
            organizationId_featureKey: {
              organizationId,
              featureKey: 'SMART_DIALER',
            },
          },
          select: { configData: true },
        }),
        prisma.campaign.findMany({
          where: { organizationId },
          orderBy: { createdAt: 'desc' },
          include: {
            _count: { select: { leads: true } },
          },
        }),
        prisma.officeExtension.findMany({
          where: { organizationId },
          orderBy: { extensionNumber: 'asc' },
          select: {
            id: true,
            extensionNumber: true,
            label: true,
            assignedName: true,
            status: true,
          },
        }),
        prisma.organizationSipTrunk.findMany({
          where: { organizationId, status: 'ACTIVE' },
          select: { id: true, providerLabel: true, maxConcurrentCalls: true, didsJson: true },
        }),
        prisma.organizationBalance.findUnique({
          where: { organizationId },
          select: { remainingMinutes: true },
        }),
        prisma.crmContact.count({
          where: { organizationId, phone: { not: null } },
        }),
        prisma.coldCallLead.groupBy({
          by: ['campaignId', 'status', 'outcome'],
          where: { organizationId },
          _count: { _all: true },
        }),
      ]);

    const dialerConfig = mergeDialerSettings(dialerRow?.configData);

    const baseControlUrl = (process.env.SIP_CONTROL_URL || 'http://127.0.0.1:5061/outbound').replace(
      /\/outbound\/?$/i,
      ''
    );
    let liveSipCallsCount = 0;
    try {
      const ctrl = await fetch(
        `${baseControlUrl}/calls?organizationId=${encodeURIComponent(organizationId)}`,
        { cache: 'no-store', signal: AbortSignal.timeout(1200) }
      );
      if (ctrl.ok) {
        const parsed = (await ctrl.json()) as { calls?: unknown[] };
        liveSipCallsCount = Array.isArray(parsed.calls) ? parsed.calls.length : 0;
      }
    } catch {
      liveSipCallsCount = 0;
    }

    const enrichedCampaigns = campaigns.map((c) => {
      const rows = leadStats.filter((ls) => ls.campaignId === c.id);
      const countWhere = (pred: (r: (typeof rows)[number]) => boolean) =>
        rows.filter(pred).reduce((acc, r) => acc + r._count._all, 0);

      return {
        ...c,
        metrics: {
          total: c.totalContacts || c._count.leads,
          pending: countWhere((r) => r.status === 'PENDING'),
          ringing: countWhere((r) => r.status === 'DIALING'),
          completed: countWhere((r) => r.status === 'COMPLETED'),
          failed: countWhere((r) => r.status === 'FAILED'),
          dnc: countWhere((r) => r.status === 'DNC'),
          answered: countWhere(
            (r) => r.outcome === 'HOT_LEAD' || r.outcome === 'CALLBACK' || r.status === 'COMPLETED'
          ),
        },
      };
    });

    return NextResponse.json({
      dialerConfig,
      campaigns: enrichedCampaigns,
      extensions,
      crmContactsCount,
      sipStatus: {
        hasActiveTrunk: trunks.length > 0,
        trunkCount: trunks.length,
        channelCapacity: trunks.reduce((s, t) => s + (t.maxConcurrentCalls || 0), 0),
        liveSipCallsCount,
        remainingMinutes: balance?.remainingMinutes ?? 0,
        callerIds: trunks.map((t) => ({ id: t.id, label: t.providerLabel })),
      },
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to load campaigns hub';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || '');

    const dialerRow = await prisma.featureConfiguration.findUnique({
      where: {
        organizationId_featureKey: {
          organizationId,
          featureKey: 'SMART_DIALER',
        },
      },
      select: { configData: true },
    });
    const currentDialer = mergeDialerSettings(dialerRow?.configData);

    // 1. Save Smart Dialer / AMD / Retry Settings
    if (action === 'SAVE_DIALER_CONFIG') {
      const next: SmartDialerSettings = {
        ...currentDialer,
        isPaused:
          typeof body.isPaused === 'boolean' ? body.isPaused : currentDialer.isPaused,
        pacingMode: (body.pacingMode as SmartDialerSettings['pacingMode']) || currentDialer.pacingMode,
        maxConcurrency: Math.min(Math.max(Number(body.maxConcurrency) || currentDialer.maxConcurrency, 1), 500),
        dialLevel: Math.min(Math.max(Number(body.dialLevel) || currentDialer.dialLevel, 1), 10),
        amdEnabled: typeof body.amdEnabled === 'boolean' ? body.amdEnabled : currentDialer.amdEnabled,
        amdSensitivityMs:
          Number(body.amdSensitivityMs) || currentDialer.amdSensitivityMs,
        amdAction: body.amdAction === 'VOICEMAIL_DROP' ? 'VOICEMAIL_DROP' : 'HANGUP',
        nationalDncSync:
          typeof body.nationalDncSync === 'boolean'
            ? body.nationalDncSync
            : currentDialer.nationalDncSync,
        retryRules: Array.isArray(body.retryRules)
          ? (body.retryRules as RetryPolicyRule[])
          : currentDialer.retryRules,
      };
      await saveDialerSettings(organizationId, next);
      return NextResponse.json({ success: true, dialerConfig: next });
    }

    // 2. DNC List Add / Bulk Import / Remove
    if (action === 'ADD_DNC' || action === 'BULK_DNC') {
      const rawInputs: string[] = Array.isArray(body.numbers)
        ? (body.numbers as string[])
        : [String(body.number || '')];
      const normalized = rawInputs.map(cleanPhoneNumber).filter((n) => n.length >= 7);
      if (normalized.length === 0) {
        return NextResponse.json({ error: 'Please provide valid phone number(s).' }, { status: 400 });
      }
      const merged = Array.from(new Set([...currentDialer.dncNumbers, ...normalized]));
      const next: SmartDialerSettings = {
        ...currentDialer,
        dncNumbers: merged,
        lastDncSyncAt: new Date().toISOString(),
      };
      await saveDialerSettings(organizationId, next);
      await prisma.coldCallLead.updateMany({
        where: { organizationId, phoneNumber: { in: normalized }, status: 'PENDING' },
        data: { status: 'DNC' },
      });
      return NextResponse.json({ success: true, added: normalized.length, dialerConfig: next });
    }

    if (action === 'REMOVE_DNC') {
      const target = cleanPhoneNumber(String(body.number || ''));
      const next: SmartDialerSettings = {
        ...currentDialer,
        dncNumbers: currentDialer.dncNumbers.filter((n) => n !== target),
      };
      await saveDialerSettings(organizationId, next);
      return NextResponse.json({ success: true, dialerConfig: next });
    }

    // 3. Create Voice Broadcast OR Outbound Campaign
    if (action === 'CREATE_BROADCAST' || action === 'CREATE_CAMPAIGN') {
      const name = String(body.name || '').trim();
      if (!name) {
        return NextResponse.json({ error: 'Campaign name is required.' }, { status: 400 });
      }
      const type = action === 'CREATE_BROADCAST' ? 'VOICE_BROADCAST' : 'AI_COLD_CALLING';

      const rawLeads = Array.isArray(body.leads)
        ? (body.leads as Array<{ name?: string; phoneNumber: string; company?: string }>)
        : [];

      let leadsList = rawLeads
        .map((l) => ({
          name: l.name ? String(l.name).trim() : null,
          phoneNumber: cleanPhoneNumber(l.phoneNumber),
          company: l.company ? String(l.company).trim() : null,
        }))
        .filter((l) => l.phoneNumber.length >= 7);

      if (body.importFromCrm) {
        const crm = await prisma.crmContact.findMany({
          where: { organizationId, phone: { not: null } },
          select: { name: true, phone: true, jobTitle: true },
        });
        leadsList = [
          ...leadsList,
          ...crm
            .map((c) => ({
              name: c.name,
              phoneNumber: cleanPhoneNumber(c.phone || ''),
              company: c.jobTitle || null,
            }))
            .filter((l) => l.phoneNumber.length >= 7),
        ];
      }

      const deduped = Array.from(
        new Map(leadsList.map((l) => [l.phoneNumber, l])).values()
      );

      const dncSet = new Set(currentDialer.dncNumbers);
      const dncRespect = body.isDncRespect !== false;

      const campaign = await prisma.campaign.create({
        data: {
          organizationId,
          name,
          type,
          status: body.launchNow ? 'RUNNING' : 'PENDING',
          totalContacts: deduped.length,
          pitchScript: body.pitchScript ? String(body.pitchScript).trim() : null,
          objectionRules: body.pacingMode ? `Dialer Mode: ${String(body.pacingMode)}` : null,
          language: body.language ? String(body.language) : 'ne-NP',
          transferExt: body.transferExt ? String(body.transferExt).trim() : null,
          concurrency: Math.min(Math.max(Number(body.concurrency) || 1, 1), 100),
          isDncRespect: dncRespect,
        },
      });

      if (deduped.length > 0) {
        await prisma.coldCallLead.createMany({
          data: deduped.map((l) => ({
            campaignId: campaign.id,
            organizationId,
            name: l.name,
            phoneNumber: l.phoneNumber,
            company: l.company,
            status: dncRespect && dncSet.has(l.phoneNumber) ? 'DNC' : 'PENDING',
            outcome: 'PENDING',
          })),
        });
      }

      let dispatchResult = null;
      if (body.launchNow && deduped.length > 0) {
        dispatchResult = await runCampaignBatch({
          organizationId,
          campaignId: campaign.id,
          dialer: currentDialer,
        });
      }

      return NextResponse.json({
        success: true,
        campaign,
        dispatchResult,
      });
    }

    // 4. Campaign Status & Dispatch Controls (Pause, Resume, Stop, Run Batch, Retry Failed)
    if (action === 'CAMPAIGN_ACTION') {
      const campaignId = String(body.campaignId || '').trim();
      const command = String(body.command || '').toUpperCase();
      const campaign = await prisma.campaign.findFirst({
        where: { id: campaignId, organizationId },
      });
      if (!campaign) {
        return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
      }

      if (command === 'PAUSE') {
        await prisma.campaign.update({ where: { id: campaign.id }, data: { status: 'PAUSED' } });
        return NextResponse.json({ success: true, status: 'PAUSED' });
      }
      if (command === 'STOP') {
        await prisma.campaign.update({ where: { id: campaign.id }, data: { status: 'COMPLETED' } });
        return NextResponse.json({ success: true, status: 'COMPLETED' });
      }
      if (command === 'RETRY_FAILED') {
        const updated = await prisma.coldCallLead.updateMany({
          where: {
            campaignId: campaign.id,
            organizationId,
            status: 'FAILED',
          },
          data: { status: 'PENDING' },
        });
        return NextResponse.json({ success: true, requeued: updated.count });
      }
      if (command === 'RUN_BATCH' || command === 'RESUME') {
        const dispatch = await runCampaignBatch({
          organizationId,
          campaignId: campaign.id,
          dialer: currentDialer,
        });
        return NextResponse.json({ success: dispatch.ok, dispatch });
      }
    }

    return NextResponse.json({ error: 'Invalid campaigns-hub action' }, { status: 400 });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to process campaigns request';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
