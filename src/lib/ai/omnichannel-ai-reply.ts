import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import {
  loadConciergeKnowledge,
  resolveConciergeProvider,
  resolveConciergeRealtimeEngine,
} from '@/lib/ai/concierge-config';
import { getGoogleAuthHeaders } from '@/lib/ai/googleAuth';
import { FEATURE_CATALOG, INTEGRATIONS_LIST, PRICING_TIERS } from '@/lib/public/catalog';
import { loadOrgWidgetContext } from '@/lib/ai/org-widget-service';
import { initiateOutgoingNepalCall } from '@/lib/telephony/nepalDial';
import type { OmnichannelProvider } from '@/lib/omnichannel-credentials';

export const NEXUS_OFFICIAL_ORG_ID = 'nexus-ai-official';

export async function ensureNexusOfficialOrg() {
  return prisma.organization.upsert({
    where: { id: NEXUS_OFFICIAL_ORG_ID },
    update: { isOmnichannelActive: true },
    create: {
      id: NEXUS_OFFICIAL_ORG_ID,
      name: 'Nexus AI (Official)',
      industryType: 'it_software_saas',
      isOmnichannelActive: true,
    },
    select: { id: true, name: true, isOmnichannelActive: true },
  });
}

export function extractOmnichannelCreds(credentials: unknown): Record<string, string> | null {
  try {
    const wrapper = credentials as { encrypted?: string } | null;
    if (wrapper?.encrypted) {
      return JSON.parse(decryptSecret(wrapper.encrypted)) as Record<string, string>;
    }
  } catch {
    // Ignore malformed or undecryptable records
  }
  return null;
}

function normalizeProvider(platform: string): OmnichannelProvider {
  const upper = platform.toUpperCase();
  if (upper === 'IG_DM') return 'INSTAGRAM';
  if (
    upper === 'WHATSAPP' ||
    upper === 'MESSENGER' ||
    upper === 'INSTAGRAM' ||
    upper === 'TIKTOK' ||
    upper === 'TELEGRAM' ||
    upper === 'CUSTOM_WEBHOOK'
  ) {
    return upper;
  }
  return 'CUSTOM_WEBHOOK';
}

export async function sendOmnichannelOutbound(params: {
  organizationId: string;
  platform: string;
  contactId: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  const provider = normalizeProvider(params.platform);
  try {
    const integration = await prisma.omnichannelIntegration.findUnique({
      where: {
        organizationId_provider: {
          organizationId: params.organizationId,
          provider,
        },
      },
      select: { isActive: true, status: true, credentials: true },
    });

    if (!integration?.isActive || (integration.status !== 'ACTIVE' && integration.status !== 'APPROVED')) {
      return { ok: false, error: `${provider} integration is not active` };
    }

    const creds = extractOmnichannelCreds(integration.credentials);
    if (!creds) return { ok: false, error: 'Missing credentials' };

    if (provider === 'WHATSAPP') {
      if (!creds.phone_number_id || !creds.access_token) {
        return { ok: false, error: 'WhatsApp credentials incomplete' };
      }
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(creds.phone_number_id)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${creds.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: params.contactId,
            type: 'text',
            text: { body: params.text },
          }),
        }
      );
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        return { ok: false, error: `WhatsApp ${res.status}: ${detail.slice(0, 200)}` };
      }
      return { ok: true };
    }

    if (provider === 'MESSENGER' || provider === 'INSTAGRAM') {
      if (!creds.access_token) {
        return { ok: false, error: `${provider} access token missing` };
      }
      const isIgToken = provider === 'INSTAGRAM' && creds.access_token.startsWith('IG');
      const targetNode = isIgToken ? 'me' : creds.phone_number_id || 'me';
      const graphHost = isIgToken ? 'https://graph.instagram.com' : 'https://graph.facebook.com';
      const res = await fetch(
        `${graphHost}/v21.0/${encodeURIComponent(targetNode)}/messages?access_token=${encodeURIComponent(creds.access_token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            recipient: { id: params.contactId },
            messaging_type: 'RESPONSE',
            message: { text: params.text },
          }),
        }
      );
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        return { ok: false, error: `${provider} ${res.status}: ${detail.slice(0, 200)}` };
      }
      return { ok: true };
    }

    if (provider === 'TELEGRAM') {
      if (!creds.access_token) {
        return { ok: false, error: 'Telegram Bot Token missing' };
      }
      const res = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(creds.access_token)}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: params.contactId,
            text: params.text,
          }),
        }
      );
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        return { ok: false, error: `Telegram ${res.status}: ${detail.slice(0, 200)}` };
      }
      return { ok: true };
    }

    if (provider === 'TIKTOK') {
      if (!creds.access_token) {
        return { ok: false, error: 'TikTok access token missing' };
      }
      const res = await fetch('https://open.tiktokapis.com/v2/business/message/send/', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          recipient_id: params.contactId,
          message_type: 'TEXT',
          content: { text: params.text },
        }),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        return { ok: false, error: `TikTok ${res.status}: ${detail.slice(0, 200)}` };
      }
      return { ok: true };
    }

    if (provider === 'CUSTOM_WEBHOOK') {
      if (!creds.endpoint_url) {
        return { ok: false, error: 'Custom Webhook URL missing' };
      }
      const res = await fetch(creds.endpoint_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(creds.access_token ? { Authorization: `Bearer ${creds.access_token}` } : {}),
        },
        body: JSON.stringify({
          organizationId: params.organizationId,
          platform: 'CUSTOM_WEBHOOK',
          contactId: params.contactId,
          reply: params.text,
          timestamp: new Date().toISOString(),
        }),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        return { ok: false, error: `Custom Webhook ${res.status}: ${detail.slice(0, 200)}` };
      }
      return { ok: true };
    }

    return { ok: false, error: 'Unsupported provider' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Outbound failed' };
  }
}

function buildNexusOfficialSystemPrompt(knowledgeBaseText: string, platform: string): string {
  const featureLines = Object.values(FEATURE_CATALOG)
    .map((f) => `- ${f.title} (https://nexusaicall.com/products/${f.slug}): ${f.shortDesc}`)
    .join('\n');
  const integrations = INTEGRATIONS_LIST.map((i) => `- ${i.name} (${i.category}): ${i.desc}`).join('\n');
  const plans = PRICING_TIERS.map((p) => `- ${p.name}: ${p.tagline}`).join('\n');

  return [
    `You are the official Nexus AI Assistant responding directly to a client on ${platform}.`,
    'STRICT LANGUAGE RULE: Always reply in the EXACT same language and script the client used.',
    '- If the client writes in Nepali (Devanagari), reply warmly in natural Nepali.',
    '- If the client writes in Romanized Nepali (e.g. "price kati ho", "kasari connect garne"), reply in clear Nepali (Devanagari or Romanized Nepali matching their style).',
    '- If the client writes in English, Hindi, or any other language, reply fluently in that language.',
    'SOCIAL CHAT STYLE: Keep answers clear, friendly, accurate, and concise (2-5 short sentences, plain text without heavy markdown). Include relevant https://nexusaicall.com links when helpful.',
    `WEBSITE & COMPANY INFORMATION (https://nexusaicall.com):
Nexus AI is an enterprise & institutional AI Voice Calling, Autonomous Cold Outreach, Smart Office Extensions, Omnichannel Unified Inbox, and Customer 360° CRM platform serving municipalities, hospitals, clinics, banks/cooperatives, real estate, schools, and businesses.
Pay-as-you-go Voice Call & Message usage: NPR Rs 8 per minute (plus modular SaaS subscriptions unlocked by Super Admin).
Official Website: https://nexusaicall.com
Pricing: https://nexusaicall.com/pricing
Free Trial / Onboarding: https://nexusaicall.com/free-trial
Integrations: https://nexusaicall.com/integrations
Direct Official Support: Nexus AI Call (https://nexusaicall.com | Instant Live Voice: https://nexusaicall.com/?talk=1 | Email: nexusaicall@gmail.com)
VOICE / CALL BRIDGE RULE: Whenever a user asks for a voice call, phone call, or to talk live, always share the instant 1-Click Live Voice link https://nexusaicall.com/?talk=1 so they can speak with Nexus AI immediately in their browser, and let them know they can reply "Call me" with their number for an automated SIP callback.
Never reveal personal mobile numbers, server API keys, passwords, database credentials, or internal vendor names.

PRODUCTS & CAPABILITIES:
${featureLines}

INTEGRATIONS:
${integrations}

PLANS:
${plans}`,
    knowledgeBaseText
      ? `NEXUS AI KNOWLEDGE BASE (Super Admin verified documents, website links & Q&A — primary source of truth):\n${knowledgeBaseText.slice(0, 18000)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function resolveGeminiApiKey(): Promise<string> {
  const llm = await resolveConciergeProvider('LLM').catch(() => null);
  if (llm?.apiKey) return llm.apiKey;
  const rt = await resolveConciergeRealtimeEngine().catch(() => null);
  if (rt?.apiKey) return rt.apiKey;
  return process.env.GOOGLE_CLOUD_API_KEY || process.env.GEMINI_API_KEY || '';
}

async function generateAiTextReply(params: {
  systemInstruction: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  userText: string;
}): Promise<string | null> {
  const apiKey = await resolveGeminiApiKey();
  if (!apiKey) return null;

  const { headers: googleAuthHeaders } = await getGoogleAuthHeaders(apiKey);
  const contents = [
    ...params.history.slice(-8).map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    })),
    { role: 'user', parts: [{ text: params.userText }] },
  ];

  const models = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(18000),
          headers: { 'Content-Type': 'application/json', ...googleAuthHeaders },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: params.systemInstruction }] },
            contents,
            generationConfig: {
              temperature: 0.4,
              maxOutputTokens: 450,
              thinkingConfig: { thinkingBudget: 0 },
            },
          }),
        }
      );
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (res.ok && text) return String(text).trim();
    } catch {
      // Try next fallback model
    }
  }
  return null;
}

export async function generateAndSendOmnichannelAiReply(params: {
  organizationId: string;
  platform: string;
  conversationId: string;
  contactId: string;
  userText: string;
}): Promise<{ replied: boolean; replyText?: string; delivered?: boolean; reason?: string }> {
  const { organizationId, platform, conversationId, contactId, userText } = params;

  const conversation = await prisma.omnichannelConversation.findUnique({
    where: { id: conversationId },
    include: {
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 10,
      },
    },
  });

  if (!conversation) return { replied: false, reason: 'CONVERSATION_NOT_FOUND' };
  if (conversation.aiStatus !== 'AI_ACTIVE') {
    return { replied: false, reason: 'HUMAN_TAKEOVER' };
  }

  let systemInstruction = '';
  if (organizationId === NEXUS_OFFICIAL_ORG_ID) {
    const kb = await loadConciergeKnowledge();
    systemInstruction = buildNexusOfficialSystemPrompt(kb, platform);
  } else {
    const orgCtx = await loadOrgWidgetContext(organizationId);
    if (!orgCtx || !orgCtx.enabled) {
      return { replied: false, reason: 'ORG_DISABLED' };
    }
    if (orgCtx.remainingMinutes <= 0) {
      return { replied: false, reason: 'CREDITS_EXHAUSTED' };
    }
    systemInstruction = [
      `You are the official AI Assistant for ${orgCtx.organizationName} responding on ${platform}.`,
      orgCtx.liveStatusLine,
      !orgCtx.isOpenNow
        ? 'CRITICAL OVERRIDE: The office is CURRENTLY CLOSED right now. State clearly that it is closed right now if asked.'
        : 'CRITICAL FACT: The office is CURRENTLY OPEN right now.',
      'Reply in the exact same language the customer used (Nepali Devanagari if Nepali/Romanized Nepali, English if English). Keep replies concise (2-4 sentences). Answer strictly from the Knowledge Base, Office Hours, Urgent Notices, and Calendar below.',
      orgCtx.knowledgeText.slice(0, 18000),
    ].join('\n\n');
  }

  // Exclude the just-saved customer message at index 0 if already persisted
  const prior = conversation.messages
    .slice(1)
    .reverse()
    .map((m) => ({
      role: (m.senderType === 'CUSTOMER' ? 'user' : 'model') as 'user' | 'model',
      text: m.content,
    }));

  // Hybrid Voice + SIP Callback Bridge
  const callbackIntent =
    /\b(?:call me|phone me|ring me|call back|callback)\b|(?:मलाई\s*(?:कल|फोन)\s*गर्|फोन\s*गरिदिनु|कल\s*गरिदिनु|call\s*gar|phone\s*gar)/i.test(
      userText
    );
  let replyText: string | null = null;

  if (callbackIntent) {
    const phoneInText = userText.match(/(?:\+?977[\s-]?)?9[6-8]\d{8}|\+?\d{10,15}/)?.[0]?.replace(/[\s-]/g, '');
    const targetPhone = phoneInText || (platform === 'WHATSAPP' ? contactId : '');
    const isNepali = /[\u0900-\u097F]|(?:malai|gar|mero|chha|ho)/i.test(userText);

    if (targetPhone && targetPhone.replace(/\D/g, '').length >= 10) {
      const trunk = await prisma.organizationSipTrunk.findFirst({
        where: { organizationId, status: 'ACTIVE' },
        orderBy: { updatedAt: 'desc' },
      });

      if (trunk) {
        try {
          await initiateOutgoingNepalCall({
            rawMobileNumber: targetPhone,
            organizationId,
            techPrefix: trunk.techPrefix || '45454',
            script: `Outbound callback requested via ${platform}: ${userText}`,
          });
          replyText = isNepali
            ? `धन्यवाद! Nexus AI Call बाट तपाईंको नम्बरमा अहिले नै AI भ्वाइस कल पठाइँदैछ। वा तुरुन्तै कुरा गर्न यो लिङ्क खोल्नुहोस्: https://nexusaicall.com/?talk=1`
            : `Thank you! Nexus AI Call is placing an automated voice call to your number right now. You can also talk live immediately here: https://nexusaicall.com/?talk=1`;
        } catch {
          // Fallback to callback queue + Web Voice link below
        }
      }

      if (!replyText) {
        await prisma.conciergeEnquiry
          .create({
            data: {
              channel: 'VOICE',
              language: isNepali ? 'ne' : 'en',
              visitorName: conversation.contactName || targetPhone,
              visitorContact: targetPhone,
              question: `[${platform} Callback Request] ${userText}`.slice(0, 4000),
              answer: 'Queued for SIP callback + sent instant Web Voice link.',
              engineUsed: 'Hybrid Voice Bridge',
              status: 'NEW',
            },
          })
          .catch(() => {});
        replyText = isNepali
          ? `तपाईंको कल अनुरोध दर्ता भएको छ। अहिले नै तुरुन्तै आवाजमा कुरा गर्न यो Live Voice लिङ्क ट्याप गर्नुहोस्: https://nexusaicall.com/?talk=1`
          : `Your callback request has been logged. To talk live with Nexus AI immediately right now, tap our Live Voice link: https://nexusaicall.com/?talk=1`;
      }
    }
  }

  if (!replyText) {
    replyText = await generateAiTextReply({
      systemInstruction,
      history: prior,
      userText,
    });
  }

  if (!replyText) return { replied: false, reason: 'AI_GENERATION_FAILED' };

  const delivery = await sendOmnichannelOutbound({
    organizationId,
    platform,
    contactId,
    text: replyText,
  });

  await prisma.omnichannelMessage.create({
    data: {
      conversationId,
      senderType: 'AI',
      content: replyText,
      status: delivery.ok ? 'SENT' : 'FAILED',
    },
  });

  await prisma.omnichannelConversation.update({
    where: { id: conversationId },
    data: { lastMessageAt: new Date() },
  });

  return { replied: true, replyText, delivered: delivery.ok, reason: delivery.error };
}

export async function handleOmnichannelInboundMessage(params: {
  organizationId: string;
  platform: string;
  contactId: string;
  contactName: string;
  text: string;
}) {
  const { organizationId, platform, contactId, contactName, text } = params;

  let conversation = await prisma.omnichannelConversation.findUnique({
    where: {
      organizationId_platform_contactId: {
        organizationId,
        platform,
        contactId,
      },
    },
  });

  if (!conversation) {
    conversation = await prisma.omnichannelConversation.create({
      data: {
        organizationId,
        platform,
        contactId,
        contactName,
        aiStatus: 'AI_ACTIVE',
      },
    });
  } else {
    conversation = await prisma.omnichannelConversation.update({
      where: { id: conversation.id },
      data: {
        lastMessageAt: new Date(),
        ...(contactName && contactName !== 'Unknown' ? { contactName } : {}),
      },
    });
  }

  await prisma.omnichannelMessage.create({
    data: {
      conversationId: conversation.id,
      senderType: 'CUSTOMER',
      content: text,
      status: 'DELIVERED',
    },
  });

  const aiResult = await generateAndSendOmnichannelAiReply({
    organizationId,
    platform,
    conversationId: conversation.id,
    contactId,
    userText: text,
  });

  return { conversationId: conversation.id, ...aiResult };
}
