import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/authorization';
import { initiateOutgoingNepalCall } from '@/lib/telephony/nepalDial';

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { mobileNumber, organizationId: bodyOrgId, script } = body;

    if (!mobileNumber) {
      return NextResponse.json({ error: 'mobileNumber is required' }, { status: 400 });
    }

    const targetOrgId =
      user.role === 'SUPER_ADMIN' ? bodyOrgId || user.organizationId : user.organizationId;

    const trunk = targetOrgId
      ? await prisma.organizationSipTrunk.findFirst({
          where: { organizationId: targetOrgId, status: 'ACTIVE' },
          orderBy: { updatedAt: 'desc' },
        })
      : null;

    const result = await initiateOutgoingNepalCall({
      rawMobileNumber: String(mobileNumber),
      organizationId: targetOrgId || undefined,
      techPrefix: trunk?.techPrefix || '45454',
      script,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to initiate call';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
