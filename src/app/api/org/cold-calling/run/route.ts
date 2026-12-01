import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, AuthorizationError } from '@/lib/authorization';
import { initiateOutgoingNepalCall } from '@/lib/telephony/nepalDial';

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body = await req.json();
    const campaignId = String(body.campaignId || '').trim();
    const singleLeadId = body.leadId ? String(body.leadId).trim() : null;

    if (!campaignId) {
      return NextResponse.json({ error: 'campaignId is required' }, { status: 400 });
    }

    const [campaign, balance, activeTrunk, dialerConfigRow] = await Promise.all([
      prisma.campaign.findFirst({ where: { id: campaignId, organizationId } }),
      prisma.organizationBalance.findUnique({
        where: { organizationId },
        select: { remainingMinutes: true },
      }),
      prisma.organizationSipTrunk.findFirst({
        where: { organizationId, status: 'ACTIVE' },
        orderBy: { updatedAt: 'desc' },
      }),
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

    const dialerCfg = (dialerConfigRow?.configData as {
      isPaused?: boolean;
      maxConcurrency?: number;
      dncNumbers?: string[];
    } | null) || {};

    if (dialerCfg.isPaused) {
      return NextResponse.json(
        { error: 'Smart Dialer is currently PAUSED. Resume it in Smart Dialer before calling.' },
        { status: 409 }
      );
    }

    if (!campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
    }

    if ((balance?.remainingMinutes ?? 0) <= 0) {
      return NextResponse.json(
        { error: 'Insufficient voice minutes balance. Please recharge before dialing.' },
        { status: 402 }
      );
    }

    if (!activeTrunk) {
      return NextResponse.json(
        { error: 'Voice line is not active yet. Please contact your platform administrator.' },
        { status: 400 }
      );
    }

    if (campaign.isDncRespect && Array.isArray(dialerCfg.dncNumbers) && dialerCfg.dncNumbers.length > 0) {
      await prisma.coldCallLead.updateMany({
        where: {
          campaignId: campaign.id,
          organizationId,
          status: 'PENDING',
          phoneNumber: { in: dialerCfg.dncNumbers },
        },
        data: { status: 'DNC' },
      });
    }

    const maxBatch = Math.min(
      Math.max(campaign.concurrency || 1, 1),
      Math.max(Number(dialerCfg.maxConcurrency) || 5, 1),
      activeTrunk.maxConcurrentCalls || 1,
      5
    );

    const leadsToDial = singleLeadId
      ? await prisma.coldCallLead.findMany({
          where: { id: singleLeadId, campaignId, organizationId, status: { not: 'DNC' } },
          take: 1,
        })
      : await prisma.coldCallLead.findMany({
          where: { campaignId, organizationId, status: 'PENDING' },
          orderBy: { createdAt: 'asc' },
          take: maxBatch,
        });

    if (leadsToDial.length === 0) {
      await prisma.campaign.update({
        where: { id: campaign.id },
        data: { status: 'COMPLETED' },
      });
      return NextResponse.json({
        success: true,
        started: 0,
        failed: 0,
        message: 'No pending leads left to dial in this campaign.',
      });
    }

    await prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: 'RUNNING' },
    });

    const systemContext = [
      campaign.pitchScript ? `Opening Pitch Goal: ${campaign.pitchScript}` : '',
      campaign.objectionRules ? `Objection Handling Rules: ${campaign.objectionRules}` : '',
      campaign.transferExt
        ? `If the caller is interested and wants to speak with a specialist, politely confirm and include [TRANSFER:${campaign.transferExt}] at the end of your reply.`
        : '',
      `Always keep replies concise, polite, and natural in ${campaign.language === 'en-US' ? 'English' : 'Nepali'}.`,
    ]
      .filter(Boolean)
      .join('\n');

    const results: Array<{ leadId: string; phoneNumber: string; ok: boolean; error?: string }> = [];

    for (const lead of leadsToDial) {
      const personalizedScript = campaign.pitchScript
        ? campaign.pitchScript.replace(/\{\{name\}\}/gi, lead.name || 'Sir/Madam')
        : `नमस्ते${lead.name ? ` ${lead.name} ज्यू` : ''}, हाम्रो सेवाको बारेमा छोटो जानकारी दिन फोन गरिएको हो। के तपाईंसँग एक मिनेट समय छ?`;

      try {
        const callRes = await initiateOutgoingNepalCall({
          rawMobileNumber: lead.phoneNumber,
          organizationId,
          techPrefix: activeTrunk.techPrefix || '45454',
          script: personalizedScript,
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

        results.push({ leadId: lead.id, phoneNumber: lead.phoneNumber, ok: true });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Outbound dial failed';
        await prisma.coldCallLead.update({
          where: { id: lead.id },
          data: {
            status: 'FAILED',
            outcome: 'NO_ANSWER',
            attempts: { increment: 1 },
            lastAttemptAt: new Date(),
            aiSummary: msg,
          },
        });
        results.push({ leadId: lead.id, phoneNumber: lead.phoneNumber, ok: false, error: msg });
      }
    }

    const started = results.filter((r) => r.ok).length;
    const failed = results.filter((r) => !r.ok).length;

    return NextResponse.json({
      success: true,
      started,
      failed,
      results,
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to run cold calling batch';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
