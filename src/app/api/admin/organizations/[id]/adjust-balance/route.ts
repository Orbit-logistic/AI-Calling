import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function adjustBalance(req: Request, context: unknown) {
  const superAdmin = await requireSuperAdmin();
  // Await params first
  const { id: orgId } = await (context as { params: Promise<{ id: string }> }).params;
  const { adjustment, reason, ratePerMinute } = await req.json();
  const parsedAdjustment = Number(adjustment) || 0;
  const parsedRate = Number(ratePerMinute);
  const hasCustomRate = Number.isFinite(parsedRate) && parsedRate > 0;

  if (!reason) return NextResponse.json({ error: "Reason required" }, { status: 400 });

  const result = await prisma.$transaction(async (tx) => {
    const existingBalance = await tx.organizationBalance.findUnique({
      where: { organizationId: orgId },
    });
    const prevMinutes = existingBalance?.remainingMinutes ?? 0;
    const nextMinutes = Math.max(0, prevMinutes + parsedAdjustment);

    const balance = await tx.organizationBalance.upsert({
      where: { organizationId: orgId },
      update: { remainingMinutes: nextMinutes },
      create: { organizationId: orgId, remainingMinutes: nextMinutes },
    });

    if (hasCustomRate) {
      const latestActive = await tx.packageAssignment.findFirst({
        where: { organizationId: orgId, status: 'ACTIVE' },
        orderBy: { purchasedAt: 'desc' },
      });
      if (latestActive) {
        await tx.packageAssignment.update({
          where: { id: latestActive.id },
          data: {
            ratePerMinuteAtPurchase: parsedRate,
            remainingMinutes: nextMinutes,
          },
        });
      } else {
        await tx.packageAssignment.create({
          data: {
            organizationId: orgId,
            purchasedMinutes: Math.max(0, parsedAdjustment),
            remainingMinutes: nextMinutes,
            packagePrice: Math.max(0, parsedAdjustment) * parsedRate,
            ratePerMinuteAtPurchase: parsedRate,
            status: 'ACTIVE',
          },
        });
      }
    }

    await tx.billingTransaction.create({
      data: {
        organizationId: orgId,
        type: parsedAdjustment >= 0 ? 'ADDITION' : 'ADJUSTMENT',
        minutes: parsedAdjustment,
        balanceAfter: balance.remainingMinutes,
        description: `Manual adjustment: ${reason}${hasCustomRate ? ` (@ Rs ${parsedRate}/min)` : ''}`,
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: superAdmin.id,
        organizationId: orgId,
        action: 'BALANCE_ADJUSTED',
        previousBalance: prevMinutes,
        adjustment: parsedAdjustment,
        newBalance: balance.remainingMinutes,
        reason: hasCustomRate ? `${reason} (Rate: Rs ${parsedRate}/min)` : reason,
      },
    });

    return { ...balance, ratePerMinute: hasCustomRate ? parsedRate : undefined };
  });

  return NextResponse.json(result);
}

export const POST = withAuth(adjustBalance);
