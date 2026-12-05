import { NextResponse } from 'next/server';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { isOmnichannelProvider } from '@/lib/omnichannel-credentials';

export async function POST(request: Request) {
  try {
    const { user, organizationId } = await requireOrganizationMember();
    const body = await request.json();
    const provider = body.provider;

    if (!isOmnichannelProvider(provider)) {
      return NextResponse.json({ error: 'A valid provider is required.' }, { status: 400 });
    }

    const [existing, org] = await Promise.all([
      prisma.omnichannelIntegration.findUnique({
        where: {
          organizationId_provider: {
            organizationId,
            provider,
          },
        },
      }),
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { isOmnichannelActive: true },
      }),
    ]);

    const nextStatus = org?.isOmnichannelActive ? 'APPROVED' : 'PENDING';

    if (existing) {
      if (existing.status === 'PENDING' && !org?.isOmnichannelActive) {
        return NextResponse.json({ success: true, status: existing.status });
      }
      if (existing.status === 'APPROVED') {
        return NextResponse.json({ error: 'This request is approved. Configure the integration in your panel.' }, { status: 409 });
      }
      if (existing.status === 'ACTIVE' || existing.isActive) {
        return NextResponse.json({ error: 'This integration is already active.' }, { status: 409 });
      }

      const integration = await prisma.omnichannelIntegration.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          requestedBy: user.email || 'Unknown User',
          isActive: false,
        },
      });
      return NextResponse.json({ success: true, status: integration.status });
    }

    await prisma.omnichannelIntegration.create({
      data: {
        organizationId,
        provider,
        isActive: false,
        status: nextStatus,
        requestedBy: user.email || 'Unknown User',
      },
    });

    return NextResponse.json({ success: true, status: nextStatus });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Request Integration Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
