import { requireOrganizationAdmin, withAuth } from "@/lib/authorization";
import { NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function getBillingSummaryHandler() {
  // STRICT TENANT ISOLATION
  const organizationId = await requireOrganizationAdmin();

  const [balance, activeAssignments, recentUsage, billingConfig] = await Promise.all([
    prisma.organizationBalance.findUnique({
      where: { organizationId },
    }),
    prisma.packageAssignment.findMany({
      where: { organizationId, status: 'ACTIVE' },
      orderBy: { purchasedAt: 'desc' },
    }),
    prisma.usageRecord.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: { call: true },
    }),
    prisma.billingConfig.findFirst(),
  ]);

  return NextResponse.json({
    remainingMinutes: balance?.remainingMinutes || 0,
    ratePerMinute: activeAssignments[0]?.ratePerMinuteAtPurchase || billingConfig?.customerPricePerMinute || 8,
    activeAssignments,
    recentUsage,
  });
}

export const GET = withAuth(getBillingSummaryHandler);
