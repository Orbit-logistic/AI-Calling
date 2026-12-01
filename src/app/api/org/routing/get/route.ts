import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const [org, agents, extensions, activeTrunks] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: {
          id: true,
          name: true,
          businessHours: true,
          afterHoursTarget: true,
        },
      }),
      prisma.aIAgent.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          name: true,
          confidenceThreshold: true,
          fallbackTarget: true,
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
        select: { id: true, providerLabel: true },
      }),
    ]);

    return NextResponse.json({
      org,
      agents,
      extensions,
      hasActiveTrunk: activeTrunks.length > 0,
      trunkCount: activeTrunks.length,
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to load routing config';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
