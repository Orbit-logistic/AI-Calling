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
  liveStatusLine: string;
  isOpenNow: boolean;
}

function parseTimeToMinutes(raw: string): number | null {
  const s = String(raw || '').trim().toUpperCase();
  const m = s.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/);
  if (!m) return null;
  let hh = Number(m[1]);
  const mm = Number(m[2]);
  const meridiem = m[3];
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
  if (meridiem === 'PM' && hh < 12) hh += 12;
  if (meridiem === 'AM' && hh === 12) hh = 0;
  return hh * 60 + mm;
}

function computeNepalLiveOfficeStatus(
  businessHours: unknown,
  knowledgeText: string
): { isOpenNow: boolean; liveStatusLine: string } {
  const nepalNow = new Date(Date.now() + 5.75 * 60 * 60 * 1000);
  const yyyy = nepalNow.getUTCFullYear();
  const mm = String(nepalNow.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(nepalNow.getUTCDate()).padStart(2, '0');
  const todayYmd = `${yyyy}-${mm}-${dd}`;
  const hh = String(nepalNow.getUTCHours()).padStart(2, '0');
  const min = String(nepalNow.getUTCMinutes()).padStart(2, '0');
  const time24 = `${hh}:${min}`;
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const todayDay = dayNames[nepalNow.getUTCDay()];
  const currentMins = nepalNow.getUTCHours() * 60 + nepalNow.getUTCMinutes();

  const bh = (businessHours as { start?: string; end?: string; closedDays?: string[] } | null) || {};
  let startStr = String(bh.start || '09:00');
  let endStr = String(bh.end || '17:00');

  for (const line of knowledgeText.split(/\r?\n/)) {
    if (line.includes(todayYmd) && /(holiday|office closed|सार्वजनिक बिदा|बन्द)/i.test(line)) {
      return {
        isOpenNow: false,
        liveStatusLine: `CURRENT NEPAL DATE & TIME: ${todayYmd} ${time24} (${todayDay}, Asia/Kathmandu). LIVE OFFICE STATUS RIGHT NOW: CLOSED (Public Holiday / Calendar Event: ${line.trim()}).`,
      };
    }
    const dayMatch = line.match(new RegExp(`^\\s*[-*]?\\s*${todayDay}\\b[:\\s-]+(.+)$`, 'i'));
    if (dayMatch) {
      const rest = dayMatch[1].trim();
      if (/closed|बन्द/i.test(rest)) {
        return {
          isOpenNow: false,
          liveStatusLine: `CURRENT NEPAL DATE & TIME: ${todayYmd} ${time24} (${todayDay}, Asia/Kathmandu). LIVE OFFICE STATUS RIGHT NOW: CLOSED (${todayDay} is marked Closed).`,
        };
      }
      const rangeMatch = rest.match(/(\d{1,2}:\d{2}(?:\s*[AP]M)?)\s*(?:-|to|–)\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)/i);
      if (rangeMatch) {
        startStr = rangeMatch[1].trim();
        endStr = rangeMatch[2].trim();
      }
    }
  }

  if (Array.isArray(bh.closedDays) && bh.closedDays.includes(todayDay)) {
    return {
      isOpenNow: false,
      liveStatusLine: `CURRENT NEPAL DATE & TIME: ${todayYmd} ${time24} (${todayDay}, Asia/Kathmandu). LIVE OFFICE STATUS RIGHT NOW: CLOSED (Weekly closed day: ${todayDay}; regular hours ${startStr}-${endStr}).`,
    };
  }

  const startMins = parseTimeToMinutes(startStr);
  const endMins = parseTimeToMinutes(endStr);
  if (startMins !== null && endMins !== null) {
    const isOpen =
      startMins <= endMins
        ? currentMins >= startMins && currentMins <= endMins
        : currentMins >= startMins || currentMins <= endMins;
    return {
      isOpenNow: isOpen,
      liveStatusLine: `CURRENT NEPAL DATE & TIME: ${todayYmd} ${time24} (${todayDay}, Asia/Kathmandu). LIVE OFFICE STATUS RIGHT NOW: ${
        isOpen
          ? `OPEN (Regular hours ${startStr} to ${endStr}).`
          : `CLOSED (Current Nepal time ${time24} is outside office hours ${startStr} to ${endStr}).`
      }`,
    };
  }

  return {
    isOpenNow: true,
    liveStatusLine: `CURRENT NEPAL DATE & TIME: ${todayYmd} ${time24} (${todayDay}, Asia/Kathmandu).`,
  };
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
      businessHours: true,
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
        businessHours: true,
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
    `नमस्कार ! म के सहयोग गर्न सक्छु?`;

  const knowledgeParts: string[] = [];
  if (primaryAgent?.systemPrompt) {
    knowledgeParts.push(`ORGANIZATION AGENT INSTRUCTIONS (${org.name}):\n${primaryAgent.systemPrompt}`);
  }
  if (kbContext.contextText) {
    knowledgeParts.push(kbContext.contextText);
  }

  const knowledgeText = knowledgeParts.join('\n\n');
  const { isOpenNow, liveStatusLine } = computeNepalLiveOfficeStatus(org.businessHours, knowledgeText);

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
    knowledgeText,
    liveStatusLine,
    isOpenNow,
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
