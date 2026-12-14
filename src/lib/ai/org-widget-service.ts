import { prisma } from '@/lib/db';
import { buildOrganizationKnowledgeContext } from '@/lib/knowledge/urgentNotice';

export interface OrgWidgetContext {
  organizationId: string;
  organizationName: string;
  enabled: boolean;
  remainingMinutes: number;
  widgetTitle: string;
  welcomeMessage: string;
  voiceEnabled: boolean;
  chatEnabled: boolean;
  syncToCrm: boolean;
  knowledgeText: string;
}

export function slugifyOrgName(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function loadOrgWidgetContext(orgIdOrSlug: string): Promise<OrgWidgetContext | null> {
  const cleanKey = decodeURIComponent(String(orgIdOrSlug || '').trim());
  let org = await prisma.organization.findUnique({
    where: { id: cleanKey },
    select: {
      id: true,
      name: true,
      isActive: true,
      organizationBalance: { select: { remainingMinutes: true } },
    },
  });
  if (!org) {
    const activeOrgs = await prisma.organization.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        isActive: true,
        organizationBalance: { select: { remainingMinutes: true } },
      },
    });
    org = activeOrgs.find((o) => slugifyOrgName(o.name) === cleanKey.toLowerCase()) || null;
  }
  if (!org || !org.isActive) return null;
  const organizationId = org.id;

  const [chatbotFeature, kbContext, primaryAgent] = await Promise.all([
    prisma.featureConfiguration.findUnique({
      where: {
        organizationId_featureKey: {
          organizationId,
          featureKey: 'CLICK_TO_CALL',
        },
      },
    }),
    buildOrganizationKnowledgeContext(organizationId),
    prisma.aIAgent.findFirst({
      where: { organizationId },
      orderBy: { updatedAt: 'desc' },
      select: { name: true, systemPrompt: true, greeting: true },
    }),
  ]);

  const cfg = (chatbotFeature?.configData as Record<string, unknown> | null) || {};
  const enabled = org.isActive && cfg.widgetEnabled !== false;
  const widgetTitle =
    (typeof cfg.widgetTitle === 'string' && cfg.widgetTitle.trim()) ||
    `${org.name} AI Assistant`;
  const welcomeMessage =
    (typeof cfg.welcomeMessage === 'string' && cfg.welcomeMessage.trim()) ||
    (primaryAgent?.greeting && primaryAgent.greeting.trim()) ||
    `नमस्ते! ${org.name} मा स्वागत छ। म तपाईंलाई कसरी सहयोग गर्न सक्छु? Welcome to ${org.name}! How can I help you?`;

  const knowledgeParts: string[] = [];
  if (primaryAgent?.systemPrompt) {
    knowledgeParts.push(`ORGANIZATION AGENT INSTRUCTIONS (${org.name}):\n${primaryAgent.systemPrompt}`);
  }
  if (kbContext.contextText) {
    knowledgeParts.push(kbContext.contextText);
  }

  return {
    organizationId: org.id,
    organizationName: org.name,
    enabled,
    remainingMinutes: org.organizationBalance?.remainingMinutes ?? 0,
    widgetTitle,
    welcomeMessage,
    voiceEnabled: cfg.voiceEnabled !== false,
    chatEnabled: cfg.chatEnabled !== false,
    syncToCrm: cfg.syncToCrm !== false,
    knowledgeText: knowledgeParts.join('\n\n'),
  };
}

/**
 * Atomically deducts 1 credit/minute from the organization's balance for a
 * widget voice or chat turn. Returns false if balance is already 0.
 */
export async function deductOrgWidgetCredits(
  organizationId: string,
  callId?: string | null
): Promise<boolean> {
  const updated = await prisma.organizationBalance.updateMany({
    where: {
      organizationId,
      remainingMinutes: { gte: 1 },
    },
    data: {
      remainingMinutes: { decrement: 1 },
    },
  });

  if (updated.count === 0) return false;

  const [activePkg, billingCfg] = await Promise.all([
    prisma.packageAssignment?.findFirst
      ? prisma.packageAssignment
          .findFirst({
            where: { organizationId, status: 'ACTIVE' },
            orderBy: { purchasedAt: 'desc' },
            select: { ratePerMinuteAtPurchase: true },
          })
          .catch(() => null)
      : Promise.resolve(null),
    prisma.billingConfig?.findFirst
      ? prisma.billingConfig
          .findFirst({ select: { customerPricePerMinute: true } })
          .catch(() => null)
      : Promise.resolve(null),
  ]);
  const orgRate =
    (activePkg?.ratePerMinuteAtPurchase && activePkg.ratePerMinuteAtPurchase > 0
      ? activePkg.ratePerMinuteAtPurchase
      : null) ??
    billingCfg?.customerPricePerMinute ??
    8;

  await prisma.usageRecord
    .create({
      data: {
        organizationId,
        callId: callId || null,
        billableMinutes: 1,
        providerCost: 0,
        customerPrice: orgRate,
      },
    })
    .catch((err) => {
      console.warn('[Org Widget Billing] Could not record usage row:', err);
    });

  return true;
}

/**
 * Persists a website voice/chat interaction into the organization's
 * Customer 360° CRM (CrmContact + Call + CrmNote) so staff see it directly
 * inside /capabilities/customer-crm.
 */
export async function syncWidgetInteractionToCrm(params: {
  organizationId: string;
  sessionId?: string | null;
  channel: 'CHAT' | 'VOICE';
  visitorName?: string | null;
  visitorContact?: string | null;
  question: string;
  answer: string;
  engineUsed?: string;
}): Promise<string | null> {
  try {
    const cleanContact = (params.visitorContact || '').trim();
    const isEmail = cleanContact.includes('@');
    const sessionTail = (params.sessionId || `web-${Date.now()}`).replace(/[^a-zA-Z0-9]/g, '').slice(-8);
    const contactPhone = !isEmail && cleanContact ? cleanContact : `web-${sessionTail}`;
    const contactEmail = isEmail ? cleanContact : null;
    const contactName =
      (params.visitorName || '').trim() ||
      (cleanContact ? cleanContact : `Website Visitor (${sessionTail})`);

    const existingContact = await prisma.crmContact.findFirst({
      where: {
        organizationId: params.organizationId,
        OR: [
          { phone: contactPhone },
          ...(contactEmail ? [{ email: contactEmail }] : []),
        ],
      },
    });

    const contact =
      existingContact ||
      (await prisma.crmContact.create({
        data: {
          organizationId: params.organizationId,
          name: contactName.slice(0, 120),
          phone: contactPhone.slice(0, 40),
          email: contactEmail,
          jobTitle: `Web ${params.channel === 'VOICE' ? 'Voice' : 'Chat'} Visitor`,
        },
      }));

    const summaryText = `Web ${params.channel}: "${params.question.slice(0, 140)}" -> "${params.answer.slice(0, 180)}"`;
    const transcriptText = `Visitor (${contactName}): ${params.question}\nAI (${params.engineUsed || 'Nexus AI'}): ${params.answer}`;

    const call = await prisma.call.create({
      data: {
        organizationId: params.organizationId,
        direction: 'INBOUND',
        fromNumber: contact.phone || contactPhone,
        toNumber: 'Website Widget',
        status: 'COMPLETED',
        durationSeconds: params.channel === 'VOICE' ? 15 : 5,
        startedAt: new Date(),
        endedAt: new Date(),
        summaryText: summaryText.slice(0, 1000),
        transcriptText: transcriptText.slice(0, 8000),
      },
      select: { id: true },
    });

    const orgAuthor = await prisma.user.findFirst({
      where: { organizationId: params.organizationId },
      select: { id: true },
    });
    if (orgAuthor) {
      await prisma.crmNote.create({
        data: {
          organizationId: params.organizationId,
          contactId: contact.id,
          authorId: orgAuthor.id,
          content: `[Website ${params.channel} AI Report]\nQ: ${params.question.slice(0, 1000)}\nA: ${params.answer.slice(0, 2000)}`,
        },
      });
    }

    return call.id;
  } catch (err) {
    console.warn('[Org Widget CRM Sync] Could not sync interaction:', err);
    return null;
  }
}
