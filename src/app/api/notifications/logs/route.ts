import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { retryNotificationLog } from '@/lib/notifications/notificationService';

const RetrySchema = z.object({
  action: z.literal('retry'),
  logId: z.string().trim().min(1),
});

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const logs = await prisma.notificationLog.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 40,
      select: {
        id: true,
        eventType: true,
        referenceId: true,
        department: true,
        recipientName: true,
        channel: true,
        destination: true,
        subject: true,
        status: true,
        error: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ ok: true, logs });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load notification logs' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body: unknown = await req.json().catch(() => ({}));
    const parsed = RetrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid notification retry request' }, { status: 400 });
    }

    const updated = await retryNotificationLog(organizationId, parsed.data.logId);
    return NextResponse.json({ ok: true, log: updated });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Retry failed' },
      { status: 500 }
    );
  }
}
