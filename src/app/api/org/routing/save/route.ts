import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requireOrganizationMember } from '@/lib/authorization';

export async function POST(req: Request) {
  try {
    const member = await requireOrganizationMember();
    const organizationId = member.organizationId;
    if (!organizationId) {
      return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
    }

    const data = (await req.json()) as {
      businessHours?: { start: string; end: string } | null;
      afterHoursTarget?: string;
      fallbackTarget?: string;
      confidenceThreshold?: number;
    };

    const org = await prisma.organization.update({
      where: { id: organizationId },
      data: {
        businessHours: data.businessHours === null ? Prisma.DbNull : data.businessHours || undefined,
        afterHoursTarget: data.afterHoursTarget !== undefined ? data.afterHoursTarget : undefined,
      },
      select: {
        id: true,
        businessHours: true,
        afterHoursTarget: true,
      },
    });

    const agentUpdates: { fallbackTarget?: string; confidenceThreshold?: number } = {};
    if (data.fallbackTarget !== undefined) {
      agentUpdates.fallbackTarget = data.fallbackTarget;
    }
    if (typeof data.confidenceThreshold === 'number' && !Number.isNaN(data.confidenceThreshold)) {
      agentUpdates.confidenceThreshold = data.confidenceThreshold;
    }

    if (Object.keys(agentUpdates).length > 0) {
      await prisma.aIAgent.updateMany({
        where: { organizationId },
        data: agentUpdates,
      });
    }

    return NextResponse.json({ success: true, org });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to save routing configuration';
    console.error('Routing Save Error:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
