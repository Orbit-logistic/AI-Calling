import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  requireOrganizationMemberMock,
  requireSuperAdminMock,
  getOrganizationEntitlementsMock,
  applyEntitlementUnlockMock,
  revokeModuleEntitlementMock,
  getPublicGatewaySettingsMock,
  getServerGatewaySettingsMock,
  completePaymentAndUnlockMock,
  prismaMock,
  MockAuthorizationError,
} = vi.hoisted(() => {
  class MockAuthorizationError extends Error {
    constructor(message = 'Forbidden') {
      super(message);
      this.name = 'AuthorizationError';
    }
  }

  return {
    MockAuthorizationError,
    requireOrganizationMemberMock: vi.fn(),
    requireSuperAdminMock: vi.fn(),
    getOrganizationEntitlementsMock: vi.fn(),
    applyEntitlementUnlockMock: vi.fn(),
    revokeModuleEntitlementMock: vi.fn(),
    getPublicGatewaySettingsMock: vi.fn(),
    getServerGatewaySettingsMock: vi.fn(),
    completePaymentAndUnlockMock: vi.fn(),
    prismaMock: {
      webhookEvent: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        findFirst: vi.fn(),
      },
      organizationBalance: {
        upsert: vi.fn(),
        findUnique: vi.fn(),
      },
      billingTransaction: {
        create: vi.fn(),
      },
      superAdminAuditLog: {
        create: vi.fn(),
      },
      organization: {
        findUnique: vi.fn(),
      },
      packageAssignment: {
        findFirst: vi.fn(),
      },
      package: {
        findMany: vi.fn(),
      },
    },
  };
});

vi.mock('../src/lib/authorization', () => ({
  AuthorizationError: MockAuthorizationError,
  requireOrganizationMember: requireOrganizationMemberMock,
  requireSuperAdmin: requireSuperAdminMock,
}));

vi.mock('../src/lib/db', () => ({
  prisma: prismaMock,
}));

vi.mock('../src/lib/billing/entitlements', () => ({
  NEXUS_MODULES: [
    {
      slug: 'ai_cold_calling',
      label: 'AI Cold Calling',
      featureKey: 'CAMPAIGNS',
      href: '/capabilities/ai-cold-calling',
      usdMonthly: 49,
      nprMonthly: 6600,
    },
    {
      slug: 'customer_crm',
      label: 'Customer 360° CRM',
      featureKey: 'CUSTOMER_CRM',
      href: '/capabilities/customer-crm?view=dashboard',
      usdMonthly: 24,
      nprMonthly: 3250,
    },
    {
      slug: 'call_flow',
      label: 'Visual Call Flow Studio',
      featureKey: 'PERSONALIZED_MESSAGES',
      href: '/capabilities/pipeline',
      usdMonthly: 22,
      nprMonthly: 2950,
    },
    {
      slug: 'omnichannel',
      label: 'Omnichannel Inbox',
      featureKey: 'SOCIAL_INTEGRATIONS',
      href: '/social-commerce/inbox',
      usdMonthly: 28,
      nprMonthly: 3800,
    },
  ],
  getOrganizationEntitlements: getOrganizationEntitlementsMock,
  applyEntitlementUnlock: applyEntitlementUnlockMock,
  revokeModuleEntitlement: revokeModuleEntitlementMock,
}));

vi.mock('../src/lib/billing/paymentGateways', () => ({
  getPublicGatewaySettings: getPublicGatewaySettingsMock,
  getServerGatewaySettings: getServerGatewaySettingsMock,
  completePaymentAndUnlock: completePaymentAndUnlockMock,
}));

import { POST as checkoutPost } from '../src/app/api/org/payments/checkout/route';
import { POST as planRequestPost } from '../src/app/api/org/billing/plan-request/route';
import { POST as adminUnlockPost } from '../src/app/api/admin/billing/unlock/route';

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();

  requireOrganizationMemberMock.mockResolvedValue({
    organizationId: 'org-1',
    user: { id: 'user-1', email: 'owner@acme.com' },
  });

  requireSuperAdminMock.mockResolvedValue({
    id: 'super-1',
    email: 'super@nexusaicall.com',
  });

  getOrganizationEntitlementsMock.mockResolvedValue({
    strictLock: true,
    unlockedModules: ['call_flow', 'omnichannel'],
  });
});

describe('Billing Unlock Request & Super Admin Controls', () => {
  it('blocks self-service Fonepay/PayPal checkout with 403 when ENABLE_SELF_SERVICE_PAYMENTS is disabled', async () => {
    const res = await checkoutPost(
      new Request('http://localhost/api/org/payments/checkout', {
        method: 'POST',
        body: JSON.stringify({
          action: 'FONEPAY_INITIATE',
          modules: ['call_flow', 'omnichannel'],
          planName: 'Growth Flow + Social',
        }),
      }),
    );

    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toContain('Online self-checkout');
    expect(getServerGatewaySettingsMock).not.toHaveBeenCalled();
    expect(completePaymentAndUnlockMock).not.toHaveBeenCalled();
  });

  it('persists a PENDING BILLING_PLAN_REQUEST with selectedModules and creditsMinutes', async () => {
    prismaMock.webhookEvent.create.mockResolvedValue({
      id: 'req-123',
      status: 'PENDING',
    });

    const res = await planRequestPost(
      new Request('http://localhost/api/org/billing/plan-request', {
        method: 'POST',
        body: JSON.stringify({
          planName: 'Growth Flow + Social',
          currency: 'NPR',
          amountLabel: 'NPR 4,600 / mo',
          selectedModules: ['call_flow', 'omnichannel'],
          creditsMinutes: 1500,
          notes: 'Requested from Growth Flow + Social card',
        }),
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      success: true,
      planRequest: { id: 'req-123', status: 'PENDING' },
    });
    expect(prismaMock.webhookEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventType: 'BILLING_PLAN_REQUEST',
        organizationId: 'org-1',
        status: 'PENDING',
        payload: expect.objectContaining({
          planName: 'Growth Flow + Social',
          selectedModules: ['call_flow', 'omnichannel'],
          creditsMinutes: 1500,
          requestedByEmail: 'owner@acme.com',
        }),
      }),
    });
  });

  it('rejects non-SuperAdmin access to /api/admin/billing/unlock with 403', async () => {
    requireSuperAdminMock.mockRejectedValue(new MockAuthorizationError('Super Admin required'));

    const res = await adminUnlockPost(
      new Request('http://localhost/api/admin/billing/unlock', {
        method: 'POST',
        body: JSON.stringify({
          action: 'TOGGLE_MODULE',
          organizationId: 'org-1',
          moduleSlug: 'call_flow',
          unlock: true,
        }),
      }),
    );

    expect(res.status).toBe(403);
    expect(applyEntitlementUnlockMock).not.toHaveBeenCalled();
  });

  it('allows Super Admin to approve an unlock request and unlock requested modules + minutes', async () => {
    prismaMock.webhookEvent.findUnique.mockResolvedValue({
      id: 'req-123',
      organizationId: 'org-1',
      status: 'PENDING',
      payload: {
        planName: 'Growth Flow + Social',
        selectedModules: ['call_flow', 'omnichannel'],
        creditsMinutes: 1500,
      },
    });
    prismaMock.webhookEvent.update.mockResolvedValue({ id: 'req-123', status: 'SUCCESS' });
    prismaMock.organizationBalance.upsert.mockResolvedValue({ id: 'bal-1', remainingMinutes: 1500 });

    const res = await adminUnlockPost(
      new Request('http://localhost/api/admin/billing/unlock', {
        method: 'POST',
        body: JSON.stringify({
          action: 'APPROVE_REQUEST',
          organizationId: 'org-1',
          webhookEventId: 'req-123',
          modules: ['call_flow', 'omnichannel'],
          addMinutes: 1500,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(prismaMock.webhookEvent.update).toHaveBeenCalledWith({
      where: { id: 'req-123' },
      data: expect.objectContaining({ status: 'SUCCESS' }),
    });
    expect(prismaMock.organizationBalance.upsert).toHaveBeenCalledWith({
      where: { organizationId: 'org-1' },
      update: { remainingMinutes: { increment: 1500 } },
      create: { organizationId: 'org-1', remainingMinutes: 1500 },
    });
    expect(applyEntitlementUnlockMock).toHaveBeenCalledWith({
      organizationId: 'org-1',
      modules: ['call_flow', 'omnichannel'],
      source: 'ADMIN',
      strictLock: true,
    });
    expect(prismaMock.superAdminAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'APPROVE_PAYMENT_AND_UNLOCK',
          targetOrgId: 'org-1',
        }),
      }),
    );
  });

  it('allows Super Admin to reject an unlock request without unlocking modules', async () => {
    prismaMock.webhookEvent.findUnique.mockResolvedValue({
      id: 'req-123',
      organizationId: 'org-1',
      status: 'PENDING',
      payload: { planName: 'Growth Flow + Social' },
    });
    prismaMock.webhookEvent.update.mockResolvedValue({ id: 'req-123', status: 'REJECTED' });

    const res = await adminUnlockPost(
      new Request('http://localhost/api/admin/billing/unlock', {
        method: 'POST',
        body: JSON.stringify({
          action: 'REJECT_REQUEST',
          organizationId: 'org-1',
          webhookEventId: 'req-123',
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(prismaMock.webhookEvent.update).toHaveBeenCalledWith({
      where: { id: 'req-123' },
      data: expect.objectContaining({ status: 'REJECTED' }),
    });
    expect(applyEntitlementUnlockMock).not.toHaveBeenCalled();
    expect(prismaMock.superAdminAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'REJECT_UNLOCK_REQUEST',
          targetOrgId: 'org-1',
        }),
      }),
    );
  });
});
