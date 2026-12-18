import { FeatureKey } from '@prisma/client';
import { prisma } from '@/lib/db';

export type NexusModuleSlug =
  | 'ai_cold_calling'
  | 'customer_crm'
  | 'office_extensions'
  | 'call_flow'
  | 'ai_receptionist'
  | 'website_chatbot'
  | 'ai_pbx'
  | 'omnichannel'
  | 'email_otp';

export interface NexusModuleDef {
  slug: NexusModuleSlug;
  label: string;
  featureKey: FeatureKey;
  extraKeys?: FeatureKey[];
  href: string;
  usdMonthly: number;
  nprMonthly: number;
}

export const NEXUS_MODULES: NexusModuleDef[] = [
  {
    slug: 'ai_cold_calling',
    label: 'AI Cold Calling',
    featureKey: 'CAMPAIGNS',
    extraKeys: ['SMART_DIALER'],
    href: '/capabilities/ai-cold-calling',
    usdMonthly: 49,
    nprMonthly: 6600,
  },
  {
    slug: 'customer_crm',
    label: 'Customer 360° CRM',
    featureKey: 'CUSTOMER_CRM',
    extraKeys: ['CALL_NOTES'],
    href: '/capabilities/customer-crm?view=activity',
    usdMonthly: 24,
    nprMonthly: 3250,
  },
  {
    slug: 'office_extensions',
    label: 'Smart Office Extensions',
    featureKey: 'EXTENSIONS',
    extraKeys: ['VOICEMAIL', 'THREE_WAY_CALLING'],
    href: '/capabilities/extensions',
    usdMonthly: 18,
    nprMonthly: 2450,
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
    slug: 'ai_receptionist',
    label: 'AI Business Receptionist',
    featureKey: 'TRANSFERS',
    href: '/capabilities/ai-receptionist',
    usdMonthly: 45,
    nprMonthly: 6000,
  },
  {
    slug: 'website_chatbot',
    label: 'Website Voice AI Chatbot',
    featureKey: 'CLICK_TO_CALL',
    href: '/capabilities/website-chatbot',
    usdMonthly: 39,
    nprMonthly: 5250,
  },
  {
    slug: 'ai_pbx',
    label: 'Nexus AI PBX System',
    featureKey: 'VOICE_BROADCASTING',
    href: '/capabilities/ai-pbx',
    usdMonthly: 35,
    nprMonthly: 4700,
  },
  {
    slug: 'omnichannel',
    label: 'Omnichannel Inbox',
    featureKey: 'SOCIAL_INTEGRATIONS',
    href: '/social-commerce/inbox',
    usdMonthly: 28,
    nprMonthly: 3800,
  },
  {
    slug: 'email_otp',
    label: 'Email & OTP Gateway',
    featureKey: 'PERSONALIZED_MESSAGES',
    href: '/capabilities/email-otp',
    usdMonthly: 15,
    nprMonthly: 2000,
  },
];

export const PLAN_TO_MODULES: Record<string, NexusModuleSlug[]> = {
  'Core Starter': ['office_extensions', 'customer_crm', 'ai_pbx'],
  'Growth Team': ['office_extensions', 'customer_crm', 'call_flow', 'ai_pbx', 'omnichannel'],
  'Professional Desk': [
    'office_extensions',
    'customer_crm',
    'call_flow',
    'ai_pbx',
    'ai_receptionist',
    'omnichannel',
  ],
  'Ultimate Suite': NEXUS_MODULES.map((m) => m.slug),
  'Website Voice AI Chatbot (Standard)': ['website_chatbot', 'customer_crm'],
  'Website Voice AI Chatbot': ['website_chatbot', 'customer_crm'],
  'Phone AI Business Receptionist (Standard)': ['ai_receptionist', 'office_extensions', 'customer_crm'],
  'Phone AI Business Receptionist (+ Web)': [
    'ai_receptionist',
    'website_chatbot',
    'office_extensions',
    'customer_crm',
  ],
  'Outbound Phone AI Caller (Growth)': ['ai_cold_calling', 'customer_crm', 'office_extensions'],
  'Outbound Phone AI Caller': ['ai_cold_calling', 'customer_crm', 'office_extensions'],
  'Essential Omni': ['omnichannel', 'customer_crm'],
  'Growth Omni': ['omnichannel', 'customer_crm'],
  'Pro AI Omni': ['omnichannel', 'website_chatbot', 'customer_crm'],
  'Starter Dialer': ['ai_cold_calling', 'customer_crm'],
  'Autonomous Batch AI': ['ai_cold_calling', 'customer_crm', 'office_extensions', 'ai_pbx'],
};

const ALL_MODULE_FEATURE_KEYS: FeatureKey[] = NEXUS_MODULES.map((m) => m.featureKey);

export interface OrgEntitlementState {
  strictLock: boolean;
  unlockedModules: NexusModuleSlug[];
}

export async function getOrganizationEntitlements(
  organizationId: string
): Promise<OrgEntitlementState> {
  const [org, configs] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { isOmnichannelActive: true },
    }),
    prisma.featureConfiguration.findMany({
      where: {
        organizationId,
        featureKey: { in: [...ALL_MODULE_FEATURE_KEYS, 'CALL_TAGGING'] },
      },
      select: {
        featureKey: true,
        isEnabledByAdmin: true,
        isUnlockedByPayment: true,
        configData: true,
      },
    }),
  ]);

  const lockCfg = configs.find((c) => c.featureKey === 'CALL_TAGGING');
  const strictLock = Boolean((lockCfg?.configData as { strictLock?: boolean } | null)?.strictLock);

  if (!strictLock) {
    return {
      strictLock: false,
      unlockedModules: NEXUS_MODULES.map((m) => m.slug),
    };
  }

  const unlockedModules: NexusModuleSlug[] = [];
  for (const mod of NEXUS_MODULES) {
    const row = configs.find((c) => c.featureKey === mod.featureKey);
    const open =
      Boolean(row?.isEnabledByAdmin) ||
      Boolean(row?.isUnlockedByPayment) ||
      (mod.slug === 'omnichannel' && Boolean(org?.isOmnichannelActive));
    if (open) {
      unlockedModules.push(mod.slug);
    }
  }

  return { strictLock: true, unlockedModules };
}

export async function isModuleUnlocked(
  organizationId: string,
  slug: NexusModuleSlug
): Promise<boolean> {
  const state = await getOrganizationEntitlements(organizationId);
  if (!state.strictLock) return true;
  return state.unlockedModules.includes(slug);
}

export function isUserModuleAllowed(
  user: { role?: string; restrictModules?: boolean; allowedModules?: string[] } | null | undefined,
  slug: NexusModuleSlug
): boolean {
  if (!user) return false;
  if (user.role === 'ORGANIZATION_ADMIN' || user.role === 'SUPER_ADMIN') return true;
  if (!user.restrictModules) return true;
  return Array.isArray(user.allowedModules) && user.allowedModules.includes(slug);
}

export async function applyEntitlementUnlock(params: {
  organizationId: string;
  modules: NexusModuleSlug[];
  source: 'PAYMENT' | 'ADMIN';
  strictLock?: boolean;
  replaceExisting?: boolean;
}) {
  if (!prisma?.featureConfiguration?.upsert) return;
  const { organizationId, modules, source, strictLock = true, replaceExisting = false } = params;

  await prisma.featureConfiguration.upsert({
    where: {
      organizationId_featureKey: {
        organizationId,
        featureKey: 'CALL_TAGGING',
      },
    },
    update: { configData: { strictLock } },
    create: {
      organizationId,
      featureKey: 'CALL_TAGGING',
      configData: { strictLock },
      isEnabledByAdmin: true,
      isUnlockedByPayment: true,
    },
  });

  if (replaceExisting) {
    await prisma.featureConfiguration.updateMany({
      where: {
        organizationId,
        featureKey: { in: ALL_MODULE_FEATURE_KEYS },
      },
      data: {
        isEnabledByAdmin: false,
        isUnlockedByPayment: false,
      },
    });
  }

  if (!strictLock) {
    await prisma.omnichannelIntegration.updateMany({
      where: { organizationId, status: 'PENDING' },
      data: { status: 'APPROVED' },
    });
  }

  for (const slug of modules) {
    const def = NEXUS_MODULES.find((m) => m.slug === slug);
    if (!def) continue;
    const keysToUnlock = [def.featureKey, ...(def.extraKeys || [])];
    for (const fKey of keysToUnlock) {
      await prisma.featureConfiguration.upsert({
        where: {
          organizationId_featureKey: {
            organizationId,
            featureKey: fKey,
          },
        },
        update:
          source === 'PAYMENT' ? { isUnlockedByPayment: true } : { isEnabledByAdmin: true },
        create: {
          organizationId,
          featureKey: fKey,
          isUnlockedByPayment: source === 'PAYMENT',
          isEnabledByAdmin: source === 'ADMIN',
        },
      });
    }
    if (slug === 'omnichannel') {
      await prisma.organization.update({
        where: { id: organizationId },
        data: { isOmnichannelActive: true },
      });
      await prisma.omnichannelIntegration.updateMany({
        where: { organizationId, status: 'PENDING' },
        data: { status: 'APPROVED' },
      });
    }
  }
}

export async function revokeModuleEntitlement(organizationId: string, slug: NexusModuleSlug) {
  const def = NEXUS_MODULES.find((m) => m.slug === slug);
  if (!def) return;
  const keys = [def.featureKey, ...(def.extraKeys || [])];
  await prisma.featureConfiguration.updateMany({
    where: {
      organizationId,
      featureKey: { in: keys },
    },
    data: {
      isEnabledByAdmin: false,
      isUnlockedByPayment: false,
    },
  });
  if (slug === 'omnichannel') {
    await prisma.organization.update({
      where: { id: organizationId },
      data: { isOmnichannelActive: false },
    });
  }
}
