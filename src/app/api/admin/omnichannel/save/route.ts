import { NextResponse } from 'next/server';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { isOmnichannelProvider } from '@/lib/omnichannel-credentials';

export async function POST(request: Request) {
  try {
    await requireSuperAdmin();
    const body = await request.json();
    const organizationId = typeof body.organizationId === 'string' ? body.organizationId.trim() : '';
    const provider = body.provider;

    if (!organizationId || !isOmnichannelProvider(provider)) {
      return NextResponse.json({ error: 'A valid organization and provider are required.' }, { status: 400 });
    }

    const existing = await prisma.omnichannelIntegration.findUnique({
      where: {
        organizationId_provider: {
          organizationId,
          provider,
        },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Pending integration request not found.' }, { status: 404 });
    }
    if (existing.status !== 'PENDING') {
      return NextResponse.json({ error: 'This integration request is no longer pending.' }, { status: 409 });
    }

    await prisma.omnichannelIntegration.update({
      where: { id: existing.id },
      data: {
        credentials: {},
        isActive: false,
        status: 'APPROVED',
      },
    });

    return NextResponse.json({ success: true, status: 'APPROVED' });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Save Integration Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
