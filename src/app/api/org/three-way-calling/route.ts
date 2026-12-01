import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';

interface ThreeWaySettings {
  autoRecord: boolean;
  whisperTone: boolean;
  supervisorExtension: string;
}

const DEFAULT_SETTINGS: ThreeWaySettings = {
  autoRecord: true,
  whisperTone: true,
  supervisorExtension: '',
};

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const [featureRow, extensions, activeTrunks, recentCalls] = await Promise.all([
      prisma.featureConfiguration.findUnique({
        where: {
          organizationId_featureKey: {
            organizationId,
            featureKey: 'THREE_WAY_CALLING',
          },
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
          forwardToNumber: true,
        },
      }),
      prisma.organizationSipTrunk.findMany({
        where: { organizationId, status: 'ACTIVE' },
        select: { id: true, providerLabel: true, maxConcurrentCalls: true },
      }),
      prisma.call.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 15,
        select: {
          id: true,
          direction: true,
          fromNumber: true,
          toNumber: true,
          status: true,
          durationSeconds: true,
          summaryText: true,
          createdAt: true,
        },
      }),
    ]);

    const cfg = (featureRow?.configData as Partial<ThreeWaySettings> | null) || {};
    const settings: ThreeWaySettings = {
      autoRecord: cfg.autoRecord ?? DEFAULT_SETTINGS.autoRecord,
      whisperTone: cfg.whisperTone ?? DEFAULT_SETTINGS.whisperTone,
      supervisorExtension: cfg.supervisorExtension || extensions[0]?.extensionNumber || '',
    };

    // Query live SIP gateway control server for real active calls
    const baseControlUrl = (process.env.SIP_CONTROL_URL || 'http://127.0.0.1:5061/outbound').replace(
      /\/outbound\/?$/i,
      ''
    );

    let gatewayOnline = false;
    let liveCalls: Array<{
      callId: string;
      dbCallId: string | null;
      callerId: string;
      extension: string;
      direction: string;
      startedAt: number;
      durationSeconds: number;
      interceptMode: string;
      autoRecord: boolean;
      supervisorLinked: boolean;
    }> = [];

    try {
      const res = await fetch(
        `${baseControlUrl}/calls?organizationId=${encodeURIComponent(organizationId)}`,
        { cache: 'no-store', signal: AbortSignal.timeout(1500) }
      );
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; calls?: typeof liveCalls };
        gatewayOnline = Boolean(data.ok);
        if (Array.isArray(data.calls)) {
          liveCalls = data.calls;
        }
      }
    } catch {
      gatewayOnline = false;
    }

    return NextResponse.json({
      settings,
      extensions,
      gatewayOnline,
      hasActiveTrunk: activeTrunks.length > 0,
      trunkCount: activeTrunks.length,
      liveCalls,
      recentCalls,
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to load 3-way control room';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const member = await requireOrganizationMember();
    const organizationId = member.organizationId;

    const body = (await req.json()) as {
      action?: 'SAVE_SETTINGS' | 'CONTROL';
      autoRecord?: boolean;
      whisperTone?: boolean;
      supervisorExtension?: string;
      callId?: string;
      mode?: 'LISTEN' | 'WHISPER' | 'BARGE' | 'DROP' | 'TRANSFER';
      targetExtension?: string;
    };

    if (body.action === 'SAVE_SETTINGS') {
      const nextSettings: ThreeWaySettings = {
        autoRecord: body.autoRecord ?? true,
        whisperTone: body.whisperTone ?? true,
        supervisorExtension: String(body.supervisorExtension || '').trim(),
      };

      await prisma.featureConfiguration.upsert({
        where: {
          organizationId_featureKey: {
            organizationId,
            featureKey: 'THREE_WAY_CALLING',
          },
        },
        create: {
          organizationId,
          featureKey: 'THREE_WAY_CALLING',
          isEnabledByAdmin: true,
          isUnlockedByPayment: true,
          configData: nextSettings as object,
        },
        update: {
          configData: nextSettings as object,
        },
      });

      return NextResponse.json({ success: true, settings: nextSettings });
    }

    if (body.action === 'CONTROL') {
      const callId = String(body.callId || '').trim();
      const mode = body.mode;
      if (!callId || !mode) {
        return NextResponse.json({ error: 'callId and mode are required' }, { status: 400 });
      }

      const baseControlUrl = (process.env.SIP_CONTROL_URL || 'http://127.0.0.1:5061/outbound').replace(
        /\/outbound\/?$/i,
        ''
      );

      const ctrlRes = await fetch(`${baseControlUrl}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          callId,
          mode,
          supervisorExtension: body.targetExtension || body.supervisorExtension || '',
          autoRecord: body.autoRecord ?? true,
          whisperTone: body.whisperTone ?? true,
        }),
        signal: AbortSignal.timeout(4000),
      });

      const ctrlData = (await ctrlRes.json()) as { ok?: boolean; error?: string; detail?: string };
      if (!ctrlRes.ok) {
        return NextResponse.json(
          { error: ctrlData.error || 'SIP Gateway rejected control action' },
          { status: ctrlRes.status }
        );
      }

      await prisma.webhookEvent.create({
        data: {
          organizationId,
          eventType: 'SUPERVISOR_3WAY_INTERCEPT',
          status: 'SUCCESS',
          payload: {
            callId,
            mode,
            targetExtension: body.targetExtension || body.supervisorExtension || null,
            actorEmail: member.user.email,
            at: new Date().toISOString(),
          },
        },
      });

      return NextResponse.json({
        success: true,
        detail: ctrlData.detail || `${mode} executed on active SIP call`,
      });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to execute 3-way control';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
