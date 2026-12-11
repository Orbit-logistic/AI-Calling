import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireOrganizationMember } from '@/lib/authorization';
import {
  getOrganizationEntitlements,
  NEXUS_MODULES,
  NexusModuleSlug,
  PLAN_TO_MODULES,
} from '@/lib/billing/entitlements';

interface PlanRequestBody {
  planName?: string;
  suite?: string;
  billingCycle?: string;
  country?: string;
  currency?: string;
  priceLabel?: string;
  creditsMinutes?: number;
  selectedModules?: NexusModuleSlug[];
}

export async function GET() {
  try {
    const auth = await requireOrganizationMember();
    const [org, balance, activeAssignment, latestEvent, packages, entitlements, billingConfig] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: auth.organizationId },
        select: { name: true, isOmnichannelActive: true, isCommerceActive: true, commerceMinutes: true },
      }),
      prisma.organizationBalance.findUnique({
        where: { organizationId: auth.organizationId },
        select: { remainingMinutes: true },
      }),
      prisma.packageAssignment.findFirst({
        where: { organizationId: auth.organizationId, status: 'ACTIVE' },
        orderBy: { purchasedAt: 'desc' },
        include: { package: { select: { name: true, minutes: true, calculatedPrice: true } } },
      }),
      prisma.webhookEvent.findFirst({
        where: {
          organizationId: auth.organizationId,
          eventType: { in: ['BILLING_PLAN_REQUEST', 'PAYMENT_PAYPAL', 'PAYMENT_FONEPAY'] },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.package.findMany({
        where: { isActive: true },
        orderBy: { calculatedPrice: 'asc' },
        select: { id: true, name: true, minutes: true, ratePerMinute: true, calculatedPrice: true },
      }),
      getOrganizationEntitlements(auth.organizationId),
      prisma.billingConfig.findFirst(),
    ]);

    return NextResponse.json({
      org,
      remainingMinutes: balance?.remainingMinutes ?? 0,
      ratePerMinute: activeAssignment?.ratePerMinuteAtPurchase || billingConfig?.customerPricePerMinute || 8,
      activeAssignment,
      planRequest: latestEvent
        ? {
            ...(latestEvent.payload as Record<string, unknown>),
            id: latestEvent.id,
            status: latestEvent.status,
            createdAt: latestEvent.createdAt,
          }
        : null,
      packages,
      entitlements,
      userAccess: {
        role: auth.user.role,
        jobTitle: auth.user.jobTitle ?? null,
        department: auth.user.department ?? null,
        restrictModules: Boolean(auth.user.restrictModules),
        allowedModules: Array.isArray(auth.user.allowedModules) ? auth.user.allowedModules : [],
      },
      modulesCatalog: NEXUS_MODULES,
    });
  } catch (err) {
    console.error('[GET /api/org/billing/plan-request] Error:', err);
    return NextResponse.json({ error: 'Unauthorized or failed to load billing state' }, { status: 401 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireOrganizationMember();
    const body = (await req.json()) as PlanRequestBody;
    const planName = body.planName?.trim();
    if (!planName) {
      return NextResponse.json({ error: 'Please select a plan or service first.' }, { status: 400 });
    }

    const mappedModules: NexusModuleSlug[] =
      Array.isArray(body.selectedModules) && body.selectedModules.length > 0
        ? body.selectedModules
        : PLAN_TO_MODULES[planName] || ['ai_pbx', 'customer_crm'];

    const payload = {
      planName,
      suite: body.suite?.trim() || 'Nexus Plan',
      billingCycle: body.billingCycle === 'yearly' ? 'yearly' : 'monthly',
      country: body.country?.trim() || 'NP',
      currency: body.currency?.trim() || 'NPR',
      priceLabel: body.priceLabel?.trim() || '',
      creditsMinutes: Number(body.creditsMinutes) > 0 ? Number(body.creditsMinutes) : 0,
      selectedModules: mappedModules,
      requestedByEmail: auth.user.email || '',
      requestedAt: new Date().toISOString(),
      status: 'PENDING_REVIEW',
    };

    const created = await prisma.webhookEvent.create({
      data: {
        organizationId: auth.organizationId,
        eventType: 'BILLING_PLAN_REQUEST',
        status: 'PENDING',
        payload,
      },
    });

    return NextResponse.json({
      success: true,
      planRequest: { ...payload, id: created.id, status: created.status },
    });
  } catch (err) {
    console.error('[POST /api/org/billing/plan-request] Error:', err);
    return NextResponse.json({ error: 'Failed to submit plan selection.' }, { status: 500 });
  }
}
