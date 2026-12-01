import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, AuthorizationError } from '@/lib/authorization';
import { initiateOutgoingNepalCall } from '@/lib/telephony/nepalDial';

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body = await req.json();
    const extensionId = body?.extensionId ? String(body.extensionId) : '';
    const rawExt = body?.extensionNumber ? String(body.extensionNumber).trim() : '';

    const extRecord = extensionId
      ? await prisma.officeExtension.findFirst({ where: { id: extensionId, organizationId } })
      : await prisma.officeExtension.findFirst({ where: { extensionNumber: rawExt, organizationId } });

    if (!extRecord) {
      return NextResponse.json({ error: 'Extension not found in your organization.' }, { status: 404 });
    }

    const trunk = await prisma.organizationSipTrunk.findFirst({
      where: { organizationId, status: 'ACTIVE' },
      orderBy: { updatedAt: 'desc' },
    });

    if (!trunk) {
      return NextResponse.json(
        { error: 'Voice line is not active yet. Please contact your administrator.' },
        { status: 400 }
      );
    }

    // If extension is offline/busy and has mobile forward fallback configured, dial fallback mobile
    if (
      (extRecord.status === 'OFFLINE' || extRecord.status === 'BUSY' || extRecord.ringStrategy === 'FORWARD_MOBILE') &&
      extRecord.forwardToNumber &&
      extRecord.forwardToNumber.replace(/\D/g, '').length >= 9
    ) {
      const result = await initiateOutgoingNepalCall({
        rawMobileNumber: extRecord.forwardToNumber,
        organizationId,
        techPrefix: trunk.techPrefix || '45454',
        script:
          body.script ||
          `नमस्ते ${extRecord.assignedName || extRecord.label}, अफिस एक्सटेन्सन ${extRecord.extensionNumber} बाट तपाईंलाई कल फर्वार्ड गरिएको छ।`,
      });
      return NextResponse.json({
        success: true,
        routedVia: 'FORWARD_MOBILE',
        target: extRecord.forwardToNumber,
        callId: result.callId,
      });
    }

    // Direct internal IP-PBX extension call without Nepal PSTN prefix
    const controlUrl = process.env.SIP_CONTROL_URL || 'http://127.0.0.1:5061/outbound';
    const response = await fetch(controlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dialNumber: extRecord.extensionNumber,
        toNumber: extRecord.extensionNumber,
        organizationId,
        script:
          body.script ||
          `नमस्ते ${extRecord.assignedName || extRecord.label}, एक्सटेन्सन ${extRecord.extensionNumber} मा अफिस कल जडान भएको छ।`,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      return NextResponse.json(
        { error: data?.error || 'Internal extension dial failed.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      routedVia: 'INTERNAL_SIP_EXT',
      target: extRecord.extensionNumber,
      callId: data.callId,
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to dial extension';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
