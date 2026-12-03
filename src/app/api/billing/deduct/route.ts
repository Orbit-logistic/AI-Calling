import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// In a real app, this endpoint would be securely called by the internal Voice AI / Text AI engines.
// We expect an internal secret header to prevent unauthorized access.
export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get('authorization');
    if (authHeader !== `Bearer ${process.env.INTERNAL_API_SECRET || 'nexus_internal_secret'}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { organizationId, type, channel, durationSeconds, messageCount } = await req.json();

    if (!organizationId || !type || !channel) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const [org, billingConfig] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        include: { organizationBalance: true },
      }),
      prisma.billingConfig.findFirst(),
    ]);

    if (!org || !org.organizationBalance) {
      return NextResponse.json({ error: 'Organization or balance not found' }, { status: 404 });
    }

    const perMinuteRateNpr = billingConfig?.customerPricePerMinute || 8.0;
    const rateApplied = perMinuteRateNpr;
    let minutesToDeduct = 0;
    let totalDeductedNpr = 0;
    let deductFromCommerce = false;

    if (type === 'VOICE_CALL') {
      minutesToDeduct = Math.max(1, Math.ceil((Number(durationSeconds) || 0) / 60));
      totalDeductedNpr = minutesToDeduct * rateApplied;
    } else if (type === 'TEXT_MESSAGE' || type === 'MEDIA_MESSAGE') {
      // Call and Message are billed uniformly at NPR 8 / min (or configured platform rate)
      const msgUnits = Number(durationSeconds) > 0
        ? Math.ceil(Number(durationSeconds) / 60)
        : Math.max(1, Number(messageCount) || 1);
      minutesToDeduct = msgUnits;
      totalDeductedNpr = minutesToDeduct * rateApplied;
      deductFromCommerce = (org.commerceMinutes || 0) >= minutesToDeduct;
    } else {
      return NextResponse.json({ error: 'Unsupported usage type' }, { status: 400 });
    }

    // Check if enough balance exists
    const availableUnits = deductFromCommerce
      ? org.commerceMinutes
      : org.organizationBalance.remainingMinutes;

    if (availableUnits < minutesToDeduct) {
      // Auto-freeze logic
      await prisma.organization.update({
        where: { id: org.id },
        data: {
          isOmnichannelActive: false,
          isCommerceActive: false,
        },
      });
      return NextResponse.json({ error: 'Insufficient balance. Modules frozen.' }, { status: 402 });
    }

    // Perform deduction
    await prisma.$transaction([
      deductFromCommerce
        ? prisma.organization.update({
            where: { id: org.id },
            data: { commerceMinutes: { decrement: minutesToDeduct } },
          })
        : prisma.organizationBalance.update({
            where: { organizationId: org.id },
            data: { remainingMinutes: { decrement: minutesToDeduct } },
          }),
      prisma.organizationUsageLog.create({
        data: {
          organizationId: org.id,
          type,
          channel,
          durationSeconds,
          messageCount,
          rateApplied,
          totalDeductedNpr,
        },
      }),
    ]);

    return NextResponse.json({ 
      success: true, 
      deductedMinutes: minutesToDeduct, 
      deductedNpr: totalDeductedNpr 
    });

  } catch (error: unknown) {
    console.error('Billing Deduct Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
