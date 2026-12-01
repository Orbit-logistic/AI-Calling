import { prisma } from '@/lib/db';
import { decryptSecret, encryptSecret } from '@/lib/encryption';
import { applyEntitlementUnlock, NexusModuleSlug } from '@/lib/billing/entitlements';

export interface PayPalGatewaySettings {
  enabled: boolean;
  mode: 'sandbox' | 'live';
  paypalEmailOrLink: string;
  clientId: string;
  clientSecret: string;
}

export interface FonepayGatewaySettings {
  enabled: boolean;
  mode: 'sandbox' | 'live';
  merchantCode: string;
  merchantName: string;
  bankDetails: string;
  secretKey: string;
  autoVerifySandbox: boolean;
}

const DEFAULT_FONEPAY_NAME = 'Smart soft & Trade link Pvt.Ltd';

function safeDecrypt(cipher?: string | null): string {
  if (!cipher) return '';
  try {
    return decryptSecret(cipher);
  } catch {
    return '';
  }
}

export async function getServerGatewaySettings(): Promise<{
  paypal: PayPalGatewaySettings;
  fonepay: FonepayGatewaySettings;
}> {
  const rows = await prisma.telephonyProvider.findMany({
    where: { providerType: { in: ['PAYMENT_PAYPAL', 'PAYMENT_FONEPAY'] } },
  });

  const ppRow = rows.find((r) => r.providerType === 'PAYMENT_PAYPAL');
  const fpRow = rows.find((r) => r.providerType === 'PAYMENT_FONEPAY');

  const ppCap = (ppRow?.capabilities as Partial<PayPalGatewaySettings> | null) || {};
  const ppConf = ppRow?.configuration ? safeParseConfig(ppRow.configuration) : {};
  const paypal: PayPalGatewaySettings = {
    enabled: ppRow?.enabled ?? false,
    mode: ppCap.mode === 'live' ? 'live' : 'sandbox',
    paypalEmailOrLink: ppCap.paypalEmailOrLink || '',
    clientId: ppCap.clientId || '',
    clientSecret: safeDecrypt(ppConf.encryptedSecret as string | undefined),
  };

  const fpCap = (fpRow?.capabilities as Partial<FonepayGatewaySettings> | null) || {};
  const fpConf = fpRow?.configuration ? safeParseConfig(fpRow.configuration) : {};
  const fonepay: FonepayGatewaySettings = {
    enabled: fpRow?.enabled ?? false,
    mode: fpCap.mode === 'live' ? 'live' : 'sandbox',
    merchantCode: fpCap.merchantCode || '',
    merchantName: fpCap.merchantName || DEFAULT_FONEPAY_NAME,
    bankDetails: fpCap.bankDetails || '',
    autoVerifySandbox: fpCap.autoVerifySandbox ?? true,
    secretKey: safeDecrypt(fpConf.encryptedSecret as string | undefined),
  };

  return { paypal, fonepay };
}

function safeParseConfig(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function getPublicGatewaySettings() {
  const { paypal, fonepay } = await getServerGatewaySettings();
  return {
    paypal: {
      enabled: paypal.enabled,
      mode: paypal.mode,
      paypalEmailOrLink: paypal.paypalEmailOrLink,
      clientId: paypal.clientId,
      hasApiCredentials: Boolean(paypal.clientId && paypal.clientSecret),
    },
    fonepay: {
      enabled: fonepay.enabled,
      mode: fonepay.mode,
      merchantCode: fonepay.merchantCode,
      merchantName: fonepay.merchantName,
      bankDetails: fonepay.bankDetails,
      autoVerifySandbox: fonepay.autoVerifySandbox,
      hasMerchantSecret: Boolean(fonepay.merchantCode && fonepay.secretKey),
    },
  };
}

export async function saveGatewaySettings(params: {
  paypal?: Partial<PayPalGatewaySettings>;
  fonepay?: Partial<FonepayGatewaySettings>;
}) {
  const current = await getServerGatewaySettings();

  if (params.paypal) {
    const nextPp: PayPalGatewaySettings = {
      ...current.paypal,
      ...params.paypal,
      clientSecret:
        params.paypal.clientSecret && params.paypal.clientSecret !== '********'
          ? params.paypal.clientSecret
          : current.paypal.clientSecret,
    };
    const existing = await prisma.telephonyProvider.findFirst({
      where: { providerType: 'PAYMENT_PAYPAL' },
    });
    const configJson = JSON.stringify({
      encryptedSecret: nextPp.clientSecret ? encryptSecret(nextPp.clientSecret) : '',
    });
    const capabilities = {
      mode: nextPp.mode,
      paypalEmailOrLink: nextPp.paypalEmailOrLink,
      clientId: nextPp.clientId,
    };
    if (existing) {
      await prisma.telephonyProvider.update({
        where: { id: existing.id },
        data: {
          name: 'PayPal International',
          enabled: nextPp.enabled,
          configuration: configJson,
          capabilities,
        },
      });
    } else {
      await prisma.telephonyProvider.create({
        data: {
          name: 'PayPal International',
          providerType: 'PAYMENT_PAYPAL',
          enabled: nextPp.enabled,
          configuration: configJson,
          capabilities,
        },
      });
    }
  }

  if (params.fonepay) {
    const nextFp: FonepayGatewaySettings = {
      ...current.fonepay,
      ...params.fonepay,
      secretKey:
        params.fonepay.secretKey && params.fonepay.secretKey !== '********'
          ? params.fonepay.secretKey
          : current.fonepay.secretKey,
    };
    const existing = await prisma.telephonyProvider.findFirst({
      where: { providerType: 'PAYMENT_FONEPAY' },
    });
    const configJson = JSON.stringify({
      encryptedSecret: nextFp.secretKey ? encryptSecret(nextFp.secretKey) : '',
    });
    const capabilities = {
      mode: nextFp.mode,
      merchantCode: nextFp.merchantCode,
      merchantName: nextFp.merchantName,
      bankDetails: nextFp.bankDetails,
      autoVerifySandbox: nextFp.autoVerifySandbox,
    };
    if (existing) {
      await prisma.telephonyProvider.update({
        where: { id: existing.id },
        data: {
          name: 'Fonepay Nepal',
          enabled: nextFp.enabled,
          configuration: configJson,
          capabilities,
        },
      });
    } else {
      await prisma.telephonyProvider.create({
        data: {
          name: 'Fonepay Nepal',
          providerType: 'PAYMENT_FONEPAY',
          enabled: nextFp.enabled,
          configuration: configJson,
          capabilities,
        },
      });
    }
  }

  return getPublicGatewaySettings();
}

export async function completePaymentAndUnlock(params: {
  organizationId: string;
  eventType: 'PAYMENT_PAYPAL' | 'PAYMENT_FONEPAY';
  planName: string;
  modules: NexusModuleSlug[];
  creditsMinutes: number;
  amountLabel: string;
  currency: string;
  referenceId: string;
  status: 'SUCCESS' | 'PENDING';
  extraPayload?: Record<string, unknown>;
}) {
  const {
    organizationId,
    eventType,
    planName,
    modules,
    creditsMinutes,
    amountLabel,
    currency,
    referenceId,
    status,
    extraPayload,
  } = params;

  const event = await prisma.webhookEvent.create({
    data: {
      organizationId,
      eventType,
      status,
      responseCode: status === 'SUCCESS' ? 200 : 202,
      payload: {
        planName,
        selectedModules: modules,
        creditsMinutes,
        amountLabel,
        currency,
        referenceId,
        ...extraPayload,
      },
    },
  });

  if (status === 'SUCCESS') {
    if (creditsMinutes > 0) {
      const balance = await prisma.organizationBalance.upsert({
        where: { organizationId },
        update: { remainingMinutes: { increment: creditsMinutes } },
        create: { organizationId, remainingMinutes: creditsMinutes },
      });

      await prisma.billingTransaction.create({
        data: {
          organizationId,
          type: 'ADDITION',
          minutes: creditsMinutes,
          balanceAfter: balance.remainingMinutes,
          description: `${eventType === 'PAYMENT_PAYPAL' ? 'PayPal' : 'Fonepay'} Purchase: ${planName} (${amountLabel})`,
          referenceId: event.id,
        },
      });
    }

    await applyEntitlementUnlock({
      organizationId,
      modules,
      source: 'PAYMENT',
      strictLock: true,
    });
  }

  return event;
}
