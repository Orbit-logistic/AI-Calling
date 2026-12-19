import { NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { estimateCallApiCost, DEFAULT_USD_TO_NPR } = require('../../../../../voice-engines/cost-estimator');

export const dynamic = 'force-dynamic';

const NEPAL_OFFSET_MS = 345 * 60_000;

function getNepalBoundaries(now = new Date()) {
  const nstNow = new Date(now.getTime() + NEPAL_OFFSET_MS);
  const y = nstNow.getUTCFullYear();
  const m = nstNow.getUTCMonth();
  const d = nstNow.getUTCDate();
  const todayStartUtc = new Date(Date.UTC(y, m, d, 0, 0, 0) - NEPAL_OFFSET_MS);
  const monthStartUtc = new Date(Date.UTC(y, m, 1, 0, 0, 0) - NEPAL_OFFSET_MS);
  const nepalDateLabel = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return { todayStartUtc, monthStartUtc, nepalDateLabel };
}

interface LiveGatewayCall {
  callId: string;
  dbCallId: string | null;
  organizationId: string | null;
  organizationName: string;
  callerId: string;
  extension: string;
  direction: string;
  startedAt: number;
  durationSeconds: number;
  voiceEngine?: string;
  model?: string;
  totalTokens?: number;
  estimatedApiNpr?: number;
  estimatedApiUsd?: number;
}

async function fetchLiveGatewayCalls(): Promise<{ online: boolean; calls: LiveGatewayCall[] }> {
  const ctrlPort = process.env.SIP_CONTROL_PORT || '5061';
  const callsUrl = process.env.SIP_CONTROL_URL
    ? process.env.SIP_CONTROL_URL.replace(/\/outbound.*$/, '/calls')
    : `http://127.0.0.1:${ctrlPort}/calls`;
  try {
    const res = await fetch(callsUrl, { signal: AbortSignal.timeout(1500), cache: 'no-store' });
    if (!res.ok) return { online: false, calls: [] };
    const data = (await res.json()) as { ok?: boolean; calls?: LiveGatewayCall[] };
    return { online: true, calls: Array.isArray(data.calls) ? data.calls : [] };
  } catch {
    return { online: false, calls: [] };
  }
}

interface OrgMeterBucket {
  organizationId: string;
  organizationName: string;
  remainingMinutes: number;
  todayCalls: number;
  todayChats: number;
  todaySeconds: number;
  todayBillableMinutes: number;
  todayTokens: number;
  todaySilenceSavedSec: number;
  todayApiCostNpr: number;
  todayApiCostUsd: number;
  todayBilledNpr: number;
  monthCalls: number;
  monthChats: number;
  monthSeconds: number;
  monthBillableMinutes: number;
  monthTokens: number;
  monthApiCostNpr: number;
  monthApiCostUsd: number;
  monthBilledNpr: number;
  liveCalls: number;
  liveSeconds: number;
  liveApiCostNpr: number;
  primaryEngine: string;
}

export async function GET() {
  try {
    await requireSuperAdmin();
    const { todayStartUtc, monthStartUtc, nepalDateLabel } = getNepalBoundaries();

    const [orgs, balances, billingCfg, monthCalls, monthUsageRecords, liveState] = await Promise.all([
      prisma.organization.findMany({
        select: { id: true, name: true, isActive: true },
        orderBy: { name: 'asc' },
      }),
      prisma.organizationBalance.findMany({
        select: { organizationId: true, remainingMinutes: true },
      }),
      prisma.billingConfig.findFirst({
        select: {
          id: true,
          customerPricePerMinute: true,
          providerCostPerMinute: true,
          currency: true,
        },
      }),
      prisma.call.findMany({
        where: { createdAt: { gte: monthStartUtc } },
        select: {
          id: true,
          organizationId: true,
          fromNumber: true,
          toNumber: true,
          durationSeconds: true,
          billableMinutes: true,
          costNPR: true,
          createdAt: true,
          providerMetadata: true,
          status: true,
        },
      }),
      prisma.usageRecord.findMany({
        where: { createdAt: { gte: monthStartUtc } },
        select: {
          callId: true,
          organizationId: true,
          billableMinutes: true,
          providerCost: true,
          customerPrice: true,
          createdAt: true,
        },
      }),
      fetchLiveGatewayCalls(),
    ]);

    const balanceMap = new Map<string, number>();
    for (const b of balances) {
      balanceMap.set(b.organizationId, b.remainingMinutes);
    }

    const usageByCallId = new Map<
      string,
      { billableMinutes: number; providerCost: number; customerPrice: number }
    >();
    for (const u of monthUsageRecords) {
      if (u.callId) {
        usageByCallId.set(u.callId, {
          billableMinutes: u.billableMinutes,
          providerCost: u.providerCost,
          customerPrice: u.customerPrice,
        });
      }
    }

    const orgMap = new Map<string, OrgMeterBucket>();
    const getBucket = (orgId: string, orgName?: string): OrgMeterBucket => {
      let bucket = orgMap.get(orgId);
      if (!bucket) {
        bucket = {
          organizationId: orgId,
          organizationName: orgName || 'Organization',
          remainingMinutes: balanceMap.get(orgId) ?? 0,
          todayCalls: 0,
          todayChats: 0,
          todaySeconds: 0,
          todayBillableMinutes: 0,
          todayTokens: 0,
          todaySilenceSavedSec: 0,
          todayApiCostNpr: 0,
          todayApiCostUsd: 0,
          todayBilledNpr: 0,
          monthCalls: 0,
          monthChats: 0,
          monthSeconds: 0,
          monthBillableMinutes: 0,
          monthTokens: 0,
          monthApiCostNpr: 0,
          monthApiCostUsd: 0,
          monthBilledNpr: 0,
          liveCalls: 0,
          liveSeconds: 0,
          liveApiCostNpr: 0,
          primaryEngine: 'cascade',
        };
        orgMap.set(orgId, bucket);
      }
      return bucket;
    };

    for (const org of orgs) {
      getBucket(org.id, org.name);
    }

    const usdToNpr = DEFAULT_USD_TO_NPR;
    const overrideCostPerMin = Number(billingCfg?.providerCostPerMinute || 0);
    const defaultCustomerRate = Number(billingCfg?.customerPricePerMinute || 8);

    const todayTotals = {
      calls: 0,
      failedCalls: 0,
      chats: 0,
      seconds: 0,
      billableMinutes: 0,
      tokens: 0,
      silenceSavedSec: 0,
      apiCostNpr: 0,
      apiCostUsd: 0,
      billedNpr: 0,
      rapidxCalls: 0,
      cascadeCalls: 0,
    };
    const monthTotals = {
      calls: 0,
      failedCalls: 0,
      chats: 0,
      seconds: 0,
      billableMinutes: 0,
      tokens: 0,
      apiCostNpr: 0,
      apiCostUsd: 0,
      billedNpr: 0,
    };

    for (const c of monthCalls) {
      const bucket = getBucket(c.organizationId);
      const isWebChat =
        c.toNumber === 'Website Widget' || String(c.fromNumber || '').startsWith('web-');
      const meta =
        c.providerMetadata && typeof c.providerMetadata === 'object' && !Array.isArray(c.providerMetadata)
          ? (c.providerMetadata as Record<string, unknown>)
          : {};
      const apiUsage =
        meta.apiUsage && typeof meta.apiUsage === 'object' && !Array.isArray(meta.apiUsage)
          ? (meta.apiUsage as Record<string, unknown>)
          : {};
      const estMeta =
        meta.estimatedApiCost &&
        typeof meta.estimatedApiCost === 'object' &&
        !Array.isArray(meta.estimatedApiCost)
          ? (meta.estimatedApiCost as Record<string, unknown>)
          : {};

      const engine = isWebChat
        ? 'cascade'
        : String(apiUsage.engine || meta.voiceEngine || 'cascade');
      if (!isWebChat && engine === 'rapidx') bucket.primaryEngine = 'rapidx';
      const usageRec = usageByCallId.get(c.id);
      const durSec = isWebChat ? 0 : Number(c.durationSeconds || 0);
      const billMins = isWebChat
        ? 0
        : usageRec?.billableMinutes ||
          Number(c.billableMinutes || 0) ||
          (durSec > 0 ? Math.max(1, Math.ceil(durSec / 60)) : 0);
      const billedNpr = isWebChat
        ? Number(usageRec?.customerPrice || 0)
        : usageRec?.customerPrice ??
          (Number(c.costNPR || 0) > 0 ? Number(c.costNPR) : billMins * defaultCustomerRate);

      let callApiNpr = Number(usageRec?.providerCost || 0) || Number(estMeta.npr || 0);
      let callApiUsd = Number(estMeta.usd || 0);
      const callTokens = Number(apiUsage.totalTokens || 0);
      const silenceSavedSec = Math.round(Number(apiUsage.silenceFramesSaved || 0) * 0.02);

      if (callApiNpr <= 0) {
        if (isWebChat) {
          const chatEst = estimateCallApiCost({
            engine: 'cascade',
            model: 'gemini-2.5-flash',
            inputTokens: 1500,
            outputTokens: 120,
            sttSeconds: 0,
            ttsChars: 0,
            usdToNpr,
          });
          callApiNpr = chatEst.npr;
          callApiUsd = chatEst.usd;
        } else if (durSec > 0) {
          const est = estimateCallApiCost({
            engine,
            model: String(apiUsage.model || ''),
            durationSeconds: durSec,
            inputTokens: Number(apiUsage.inputTokens || 0),
            outputTokens: Number(apiUsage.outputTokens || 0),
            textInputTokens: Number(apiUsage.textInputTokens || 0),
            audioInputTokens: Number(apiUsage.audioInputTokens || 0),
            textOutputTokens: Number(apiUsage.textOutputTokens || 0),
            audioOutputTokens: Number(apiUsage.audioOutputTokens || 0),
            sttSeconds: Number(apiUsage.sttSeconds || 0),
            ttsChars: Number(apiUsage.ttsChars || 0),
            usdToNpr,
            overrideCostPerMinuteNpr: overrideCostPerMin,
          });
          callApiNpr = est.npr;
          callApiUsd = est.usd;
        }
      } else if (callApiUsd <= 0 && callApiNpr > 0) {
        callApiUsd = Number((callApiNpr / usdToNpr).toFixed(5));
      }

      const isFailedZeroCall =
        !isWebChat &&
        durSec === 0 &&
        (c.status === 'FAILED' || c.status === 'BUSY' || c.status === 'CANCELLED');

      if (isWebChat) bucket.monthChats += 1;
      else if (!isFailedZeroCall) bucket.monthCalls += 1;
      bucket.monthSeconds += durSec;
      bucket.monthBillableMinutes += billMins;
      bucket.monthTokens += callTokens;
      bucket.monthApiCostNpr += callApiNpr;
      bucket.monthApiCostUsd += callApiUsd;
      bucket.monthBilledNpr += billedNpr;

      if (isWebChat) monthTotals.chats += 1;
      else if (isFailedZeroCall) monthTotals.failedCalls += 1;
      else monthTotals.calls += 1;
      monthTotals.seconds += durSec;
      monthTotals.billableMinutes += billMins;
      monthTotals.tokens += callTokens;
      monthTotals.apiCostNpr += callApiNpr;
      monthTotals.apiCostUsd += callApiUsd;
      monthTotals.billedNpr += billedNpr;

      if (c.createdAt >= todayStartUtc) {
        if (isWebChat) bucket.todayChats += 1;
        else if (!isFailedZeroCall) bucket.todayCalls += 1;
        bucket.todaySeconds += durSec;
        bucket.todayBillableMinutes += billMins;
        bucket.todayTokens += callTokens;
        bucket.todaySilenceSavedSec += silenceSavedSec;
        bucket.todayApiCostNpr += callApiNpr;
        bucket.todayApiCostUsd += callApiUsd;
        bucket.todayBilledNpr += billedNpr;

        if (isWebChat) todayTotals.chats += 1;
        else if (isFailedZeroCall) todayTotals.failedCalls += 1;
        else todayTotals.calls += 1;
        todayTotals.seconds += durSec;
        todayTotals.billableMinutes += billMins;
        todayTotals.tokens += callTokens;
        todayTotals.silenceSavedSec += silenceSavedSec;
        todayTotals.apiCostNpr += callApiNpr;
        todayTotals.apiCostUsd += callApiUsd;
        todayTotals.billedNpr += billedNpr;
        if (!isWebChat && !isFailedZeroCall) {
          if (engine === 'rapidx') todayTotals.rapidxCalls += 1;
          else todayTotals.cascadeCalls += 1;
        }
      }
    }

    let liveTotalSeconds = 0;
    let liveTotalApiNpr = 0;
    for (const lc of liveState.calls) {
      liveTotalSeconds += Number(lc.durationSeconds || 0);
      liveTotalApiNpr += Number(lc.estimatedApiNpr || 0);
      if (lc.organizationId) {
        const bucket = getBucket(lc.organizationId, lc.organizationName);
        bucket.liveCalls += 1;
        bucket.liveSeconds += Number(lc.durationSeconds || 0);
        bucket.liveApiCostNpr += Number(lc.estimatedApiNpr || 0);
        if (lc.voiceEngine === 'rapidx') bucket.primaryEngine = 'rapidx';
      }
    }

    const organizations = Array.from(orgMap.values())
      .map((o) => ({
        ...o,
        todayApiCostNpr: Number(o.todayApiCostNpr.toFixed(2)),
        todayApiCostUsd: Number(o.todayApiCostUsd.toFixed(4)),
        todayBilledNpr: Number(o.todayBilledNpr.toFixed(2)),
        monthApiCostNpr: Number(o.monthApiCostNpr.toFixed(2)),
        monthApiCostUsd: Number(o.monthApiCostUsd.toFixed(4)),
        monthBilledNpr: Number(o.monthBilledNpr.toFixed(2)),
        liveApiCostNpr: Number(o.liveApiCostNpr.toFixed(2)),
      }))
      .sort(
        (a, b) =>
          b.liveCalls - a.liveCalls ||
          b.todayApiCostNpr - a.todayApiCostNpr ||
          b.monthApiCostNpr - a.monthApiCostNpr ||
          a.organizationName.localeCompare(b.organizationName)
      );

    return NextResponse.json({
      ok: true,
      nepalDate: nepalDateLabel,
      usdToNpr,
      providerCostPerMinuteOverride: overrideCostPerMin,
      customerPricePerMinute: defaultCustomerRate,
      gatewayOnline: liveState.online,
      live: {
        activeCalls: liveState.calls.length,
        totalSeconds: liveTotalSeconds,
        estimatedApiNpr: Number(liveTotalApiNpr.toFixed(2)),
        calls: liveState.calls,
      },
      today: {
        ...todayTotals,
        exactMinutes: Number((todayTotals.seconds / 60).toFixed(2)),
        apiCostNpr: Number(todayTotals.apiCostNpr.toFixed(2)),
        apiCostUsd: Number(todayTotals.apiCostUsd.toFixed(4)),
        billedNpr: Number(todayTotals.billedNpr.toFixed(2)),
        netMarginNpr: Number((todayTotals.billedNpr - todayTotals.apiCostNpr).toFixed(2)),
      },
      month: {
        ...monthTotals,
        exactMinutes: Number((monthTotals.seconds / 60).toFixed(2)),
        apiCostNpr: Number(monthTotals.apiCostNpr.toFixed(2)),
        apiCostUsd: Number(monthTotals.apiCostUsd.toFixed(4)),
        billedNpr: Number(monthTotals.billedNpr.toFixed(2)),
        netMarginNpr: Number((monthTotals.billedNpr - monthTotals.apiCostNpr).toFixed(2)),
      },
      organizations,
    });
  } catch (error) {
    console.error('[GET /api/admin/usage-meter]', error);
    return NextResponse.json({ error: 'Unauthorized or failed to compute usage meter' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const superAdmin = await requireSuperAdmin();
    const body = (await req.json()) as {
      providerCostPerMinute?: number;
      customerPricePerMinute?: number;
    };

    const existing = await prisma.billingConfig.findFirst();
    const nextProviderCost =
      typeof body.providerCostPerMinute === 'number' && body.providerCostPerMinute >= 0
        ? Number(body.providerCostPerMinute.toFixed(2))
        : existing?.providerCostPerMinute ?? 0;
    const nextCustomerPrice =
      typeof body.customerPricePerMinute === 'number' && body.customerPricePerMinute > 0
        ? Number(body.customerPricePerMinute.toFixed(2))
        : existing?.customerPricePerMinute ?? 8;

    const updated = existing
      ? await prisma.billingConfig.update({
          where: { id: existing.id },
          data: {
            providerCostPerMinute: nextProviderCost,
            customerPricePerMinute: nextCustomerPrice,
            aiCallRatePerMinute: nextCustomerPrice,
          },
        })
      : await prisma.billingConfig.create({
          data: {
            providerCostPerMinute: nextProviderCost,
            customerPricePerMinute: nextCustomerPrice,
            aiCallRatePerMinute: nextCustomerPrice,
          },
        });

    await prisma.auditLog.create({
      data: {
        actorUserId: superAdmin.id,
        organizationId: 'SYSTEM',
        action: 'METER_RATE_CALIBRATED',
        previousBalance: 0,
        adjustment: 0,
        newBalance: 0,
        reason: `API Cost Rate Override: Rs ${nextProviderCost}/min | Customer Rate: Rs ${nextCustomerPrice}/min`,
      },
    });

    return NextResponse.json({ ok: true, config: updated });
  } catch (error) {
    console.error('[POST /api/admin/usage-meter]', error);
    return NextResponse.json({ error: 'Failed to update meter calibration' }, { status: 500 });
  }
}
