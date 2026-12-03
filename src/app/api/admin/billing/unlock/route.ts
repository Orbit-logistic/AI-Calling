import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSuperAdmin, AuthorizationError } from '@/lib/authorization';
import {
  applyEntitlementUnlock,
  getOrganizationEntitlements,
  NEXUS_MODULES,
  NexusModuleSlug,
  revokeModuleEntitlement,
} from '@/lib/billing/entitlements';

interface UnlockBody {
  action?: 'TOGGLE_MODULE' | 'SET_STRICT_LOCK' | 'APPROVE_REQUEST' | 'REJECT_REQUEST';
  organizationId?: string;
  moduleSlug?: NexusModuleSlug;
  unlock?: boolean;
  strictLock?: boolean;
  webhookEventId?: string;
  modules?: NexusModuleSlug[];
  addMinutes?: number;
}

export async function POST(req: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body = (await req.json()) as UnlockBody;

    const organizationId = body.organizationId?.trim();
    if (!organizationId) {
      return NextResponse.json({ error: 'organizationId is required' }, { status: 400 });
    }

    if (body.action === 'SET_STRICT_LOCK') {
      const current = await getOrganizationEntitlements(organizationId);
      await applyEntitlementUnlock({
        organizationId,
        modules: current.unlockedModules,
        source: 'ADMIN',
        strictLock: Boolean(body.strictLock),
      });
      await prisma.superAdminAuditLog.create({
        data: {
          superAdminId: admin.id,
          targetOrgId: organizationId,
          action: 'SET_STRICT_FEATURE_LOCK',
          details: { strictLock: Boolean(body.strictLock) },
        },
      });
      const updated = await getOrganizationEntitlements(organizationId);
      return NextResponse.json({ success: true, entitlements: updated });
    }

    if (body.action === 'TOGGLE_MODULE' && body.moduleSlug) {
      if (body.unlock) {
        await applyEntitlementUnlock({
          organizationId,
          modules: [body.moduleSlug],
          source: 'ADMIN',
          strictLock: true,
        });
      } else {
        await applyEntitlementUnlock({
          organizationId,
          modules: [],
          source: 'ADMIN',
          strictLock: true,
        });
        await revokeModuleEntitlement(organizationId, body.moduleSlug);
      }

      await prisma.superAdminAuditLog.create({
        data: {
          superAdminId: admin.id,
          targetOrgId: organizationId,
          featureKey: body.moduleSlug,
          action: body.unlock ? 'MANUAL_UNLOCK_MODULE' : 'MANUAL_LOCK_MODULE',
          details: { unlock: Boolean(body.unlock) },
        },
      });

      const updated = await getOrganizationEntitlements(organizationId);
      return NextResponse.json({ success: true, entitlements: updated });
    }

    if (body.action === 'APPROVE_REQUEST' && body.webhookEventId) {
      const event = await prisma.webhookEvent.findUnique({
        where: { id: body.webhookEventId },
      });
      if (!event || event.organizationId !== organizationId) {
        return NextResponse.json({ error: 'Request record not found' }, { status: 404 });
      }

      const payload = (event.payload as Record<string, unknown>) || {};
      const requestedMods = Array.isArray(body.modules) && body.modules.length > 0
        ? body.modules
        : Array.isArray(payload.selectedModules) && payload.selectedModules.length > 0
          ? (payload.selectedModules as NexusModuleSlug[])
          : NEXUS_MODULES.slice(0, 3).map((m) => m.slug);

      const minutesToAdd =
        body.addMinutes !== undefined && !Number.isNaN(Number(body.addMinutes))
          ? Math.max(0, Number(body.addMinutes))
          : Number(payload.creditsMinutes) || 0;

      await prisma.webhookEvent.update({
        where: { id: event.id },
        data: {
          status: 'SUCCESS',
          responseCode: 200,
          payload: {
            ...payload,
            approvedBy: admin.email,
            approvedAt: new Date().toISOString(),
            unlockedModules: requestedMods,
          },
        },
      });

      if (minutesToAdd > 0) {
        const balance = await prisma.organizationBalance.upsert({
          where: { organizationId },
          update: { remainingMinutes: { increment: minutesToAdd } },
          create: { organizationId, remainingMinutes: minutesToAdd },
        });
        await prisma.billingTransaction.create({
          data: {
            organizationId,
            type: 'ADDITION',
            minutes: minutesToAdd,
            balanceAfter: balance.remainingMinutes,
            description: `Approved Request (${String(payload.planName || 'Service Unlock')})`,
            referenceId: event.id,
          },
        });
      }

      await applyEntitlementUnlock({
        organizationId,
        modules: requestedMods,
        source: 'ADMIN',
        strictLock: true,
      });

      await prisma.superAdminAuditLog.create({
        data: {
          superAdminId: admin.id,
          targetOrgId: organizationId,
          action: 'APPROVE_PAYMENT_AND_UNLOCK',
          details: { webhookEventId: event.id, modules: requestedMods, minutesToAdd },
        },
      });

      const updated = await getOrganizationEntitlements(organizationId);
      return NextResponse.json({ success: true, entitlements: updated });
    }

    if (body.action === 'REJECT_REQUEST' && body.webhookEventId) {
      const event = await prisma.webhookEvent.findUnique({
        where: { id: body.webhookEventId },
      });
      if (!event || event.organizationId !== organizationId) {
        return NextResponse.json({ error: 'Request record not found' }, { status: 404 });
      }
      const payload = (event.payload as Record<string, unknown>) || {};
      await prisma.webhookEvent.update({
        where: { id: event.id },
        data: {
          status: 'REJECTED',
          responseCode: 403,
          payload: {
            ...payload,
            rejectedBy: admin.email,
            rejectedAt: new Date().toISOString(),
          },
        },
      });
      await prisma.superAdminAuditLog.create({
        data: {
          superAdminId: admin.id,
          targetOrgId: organizationId,
          action: 'REJECT_UNLOCK_REQUEST',
          details: { webhookEventId: event.id },
        },
      });
      const updated = await getOrganizationEntitlements(organizationId);
      return NextResponse.json({ success: true, entitlements: updated });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[POST /api/admin/billing/unlock]', error);
    return NextResponse.json({ error: 'Failed to update unlock permissions' }, { status: 500 });
  }
}
