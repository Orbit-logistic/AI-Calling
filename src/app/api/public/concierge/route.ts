import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { resolveEngineConfig, type ResolvedEngineConfig } from '@/lib/ai/resolveEngine';
import {
  loadConciergeKnowledge,
  resolveConciergeProvider,
  resolveConciergeRealtimeEngine,
} from '@/lib/ai/concierge-config';
import {
  decodeWavToPcm16k,
  runNexusEngineVoiceTurn,
} from '@/lib/ai/concierge-nexus-voice';
import { getGoogleAuthHeaders } from '@/lib/ai/googleAuth';
import { FEATURE_CATALOG, INTEGRATIONS_LIST, PRICING_TIERS } from '@/lib/public/catalog';
import {
  humanHandoffReply,
  isHumanHandoffRequest,
  isNepaliText,
  NEXUS_CEO_WHATSAPP_URL,
} from '@/lib/public/concierge';
import {
  ensureNexusOfficialOrg,
  NEXUS_OFFICIAL_ORG_ID,
} from '@/lib/ai/omnichannel-ai-reply';
import {
  deductOrgWidgetCredits,
  loadOrgWidgetContext,
  syncWidgetInteractionToCrm,
  type OrgWidgetContext,
} from '@/lib/ai/org-widget-service';

const welcomeAudioCache = new Map<string, { audioBase64: string; mimeType: string; expiresAt: number }>();

async function synthesizeLockedConciergeSpeech(text: string): Promise<{
  audioBase64?: string;
  mimeType?: string;
  engine?: string;
}> {
  const realtime = await resolveConciergeRealtimeEngine();
  if (realtime?.apiKey) {
    const voiceTurn = await runNexusEngineVoiceTurn({
      apiKey: realtime.apiKey,
      model: realtime.modelId,
      voiceName: realtime.voiceId || 'Kore',
      systemInstruction:
        'Read the user provided text aloud naturally in the exact language written without adding extra commentary.',
      promptText: `Speak this naturally word-for-word: ${text}`,
    });
    if (voiceTurn.ok && voiceTurn.audioBase64) {
      return {
        audioBase64: voiceTurn.audioBase64,
        mimeType: voiceTurn.mimeType || 'audio/wav',
        engine: 'nexus-engine',
      };
    }
  }
  return synthesizeSpeechAudio(text);
}

function buildNexusCompanyContext(additionalKnowledge = ''): string {
  const featureLines = Object.values(FEATURE_CATALOG)
    .map((f) => `- ${f.title} (/products/${f.slug}): ${f.shortDesc}`)
    .join('\n');

  const integrations = INTEGRATIONS_LIST.map((i) => `- ${i.name} (${i.category}): ${i.desc}`).join('\n');
  const plans = PRICING_TIERS.map((p) => `- ${p.name}: ${p.tagline}`).join('\n');

  return `COMPANY OVERVIEW:
Nexus is an enterprise & institutional AI Voice Calling, Autonomous Cold Outreach, Smart Office Extensions, Omnichannel Unified Inbox, and Customer 360° CRM platform.
Nexus serves organizations such as municipalities, hospitals, clinics, financial institutions, real estate, edtech, and businesses.
Pay-as-you-go Voice Call and Message usage is NPR Rs 8 per minute (plus modular SaaS subscriptions unlocked by Super Admin).
Strict security rule: Never reveal personal mobile numbers, server API keys, passwords, database credentials, or internal vendor names. For human support or direct contact, share that they can connect with Nexus AI Call via nexusaicall@gmail.com or the Contact / Free Trial form on nexusaicall.com.

CORE CAPABILITIES & PAGE LINKS:
${featureLines}

INTEGRATIONS (/integrations):
${integrations}

PLANS & TRIALS (/pricing, /free-trial):
${plans}
- Free Trial: Official B2B & Institutional registration requiring personal contact + official organization details at /free-trial.

${additionalKnowledge
    ? `SUPER ADMIN APPROVED KNOWLEDGE BASE (uploaded files, web links, and verified entries — use as factual source of truth):
${additionalKnowledge}`
    : ''}`;
}

function buildConciergeSystemInstruction(additionalKnowledge: string, forVoice = false): string {
  return [
    'You are the official Nexus AI Agent powered by Nexus Engine.',
    'STRICT LANGUAGE RULE: Always understand and reply in the EXACT same language and script the client uses.',
    '- If the client speaks or writes in Nepali (Devanagari), reply warmly in natural Nepali.',
    '- If the client writes in Romanized Nepali (e.g., "price kati ho", "kasari chalcha"), reply warmly in clear, natural Romanized Nepali (or Devanagari if clearer, matching their style).',
    '- If the client speaks or writes in Hindi, English, Arabic, Spanish, Japanese, or any other language, reply fluently in that exact same language.',
    'ANSWER ANY QUESTION RULE: Answer every client question clearly, warmly, and helpfully without refusing harmless or general questions.',
    '- For questions about Nexus products, pricing, Nepal call/message rates (Rs 8/min), onboarding, trials, or information present in the Super Admin Knowledge Base (including uploaded documents and web links), answer accurately from the knowledge base below.',
    '- For general questions outside the catalog (business ideas, technical concepts, industry workflows, greetings, or general help), provide a helpful, accurate answer and naturally mention how Nexus can support if relevant.',
    forVoice
      ? 'VOICE STYLE: You are speaking live with a visitor. Keep replies natural, conversational, 2-4 concise sentences, and do NOT speak markdown symbols like **, #, bullet stars, or raw URLs.'
      : 'CHAT STYLE: Keep replies clear, warm, helpful, and structured concisely (2-5 sentences).',
    buildNexusCompanyContext(additionalKnowledge),
  ].join('\n\n');
}

interface ConciergeLink {
  label: string;
  href: string;
}

function suggestLinksForQuery(text: string): ConciergeLink[] {
  const q = text.toLowerCase();
  const links: ConciergeLink[] = [];

  if (isHumanHandoffRequest(text)) {
    links.push({ label: 'Connect with Nexus AI Call', href: NEXUS_CEO_WHATSAPP_URL });
  }
  if (q.includes('pbx') || q.includes('पीबीएक्स') || q.includes('keypad') || q.includes('press 1')) {
    links.push({ label: 'Nexus AI PBX System', href: '/products/ai-pbx-system' });
  }
  if (q.includes('reception') || q.includes('front desk') || q.includes('रिसेप्सनिस्ट') || q.includes('inbound')) {
    links.push({ label: 'AI Business Receptionist', href: '/products/ai-business-receptionist' });
  }
  if (q.includes('website') || q.includes('chatbot') || q.includes('widget') || q.includes('वेबसाइट')) {
    links.push({ label: 'Website Voice AI Chatbot', href: '/products/website-voice-ai-chatbot' });
  }
  if (q.includes('cold') || q.includes('outbound') || q.includes('dial') || q.includes('कल्ड') || q.includes('आउटबाउन्ड')) {
    links.push({ label: 'Explore AI Cold Calling', href: '/products/ai-cold-calling' });
  }
  if (q.includes('crm') || q.includes('ticket') || q.includes('reminder') || q.includes('contact') || q.includes('सीआरएम')) {
    links.push({ label: 'Customer 360° CRM', href: '/products/customer-360-crm' });
  }
  if (q.includes('extension') || q.includes('desk') || q.includes('transfer') || q.includes('एक्सटेन्सन')) {
    links.push({ label: 'Smart Office Extensions', href: '/products/smart-office-extensions' });
  }
  if (q.includes('whatsapp') || q.includes('messenger') || q.includes('instagram') || q.includes('social') || q.includes('omni')) {
    links.push({ label: 'Omnichannel Inbox', href: '/products/omnichannel-inbox' });
  }
  if (q.includes('price') || q.includes('plan') || q.includes('cost') || q.includes('kati') || q.includes('rate') || q.includes('मूल्य')) {
    links.push({ label: 'View Plans & Pricing', href: '/pricing' });
  }
  if (q.includes('trial') || q.includes('demo') || q.includes('register') || q.includes('start') || q.includes('ट्रायल')) {
    links.push({ label: 'Start Official Free Trial', href: '/free-trial' });
  }

  if (links.length === 0) {
    links.push(
      { label: 'AI Cold Calling', href: '/products/ai-cold-calling' },
      { label: 'Customer 360° CRM', href: '/products/customer-360-crm' },
      { label: 'Start Official Trial', href: '/free-trial' }
    );
  }
  return links.slice(0, 3);
}

function detectLanguageCode(text: string): string {
  const trimmed = text.trim();
  if (/[\u0900-\u097F]/.test(trimmed)) {
    const hindiMarkers = /(?:क्या|कैसे|है|हैं|मेरा|आपका|नहीं|धन्यवाद)/;
    if (hindiMarkers.test(trimmed) && !/(?:छ|हो|छैन|गर्न|तपाईं|हाम्रो|नेपाल)/.test(trimmed)) {
      return 'hi';
    }
    return 'ne';
  }
  const romanNepali = /\b(?:kati|chha|xa|chhan|hunchha|hunxa|garnu|garne|tapai|tapaiko|hamro|mero|kura|bhasa|bata|dinus|kasari|ke|kina|ho|haina|namaste|namaskar)\b/i;
  if (romanNepali.test(trimmed)) return 'ne-Latn';
  return 'en';
}

function extractContactFromText(text: string): string | null {
  const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (emailMatch) return emailMatch[0];
  const phoneMatch = text.match(/(?:\+?977[- ]?)?9[6-9]\d{8}|\+?\d{9,14}/);
  if (phoneMatch) return phoneMatch[0];
  return null;
}

async function logConciergeEnquiry(params: {
  sessionId?: string | null;
  channel: 'CHAT' | 'VOICE';
  question: string;
  answer: string;
  engineUsed: string;
  visitorName?: string | null;
  visitorContact?: string | null;
  organizationId?: string | null;
  syncToCrm?: boolean;
}) {
  if (params.organizationId) {
    const callId =
      params.syncToCrm !== false
        ? await syncWidgetInteractionToCrm({
            organizationId: params.organizationId,
            sessionId: params.sessionId,
            channel: params.channel,
            visitorName: params.visitorName,
            visitorContact: params.visitorContact,
            question: params.question,
            answer: params.answer,
            engineUsed: params.engineUsed,
          })
        : null;
    await deductOrgWidgetCredits(params.organizationId, callId);
    return;
  }

  try {
    const inferredContact = params.visitorContact?.trim() || extractContactFromText(params.question) || null;
    await prisma.conciergeEnquiry.create({
      data: {
        sessionId: params.sessionId?.trim() || null,
        channel: params.channel,
        language: detectLanguageCode(params.question),
        visitorName: params.visitorName?.trim() || null,
        visitorContact: inferredContact,
        question: params.question.slice(0, 4000),
        answer: params.answer.slice(0, 8000),
        engineUsed: params.engineUsed,
        status: 'NEW',
      },
    });

    // Mirror Nexus AI website chat/voice/contact inquiries into Omnichannel Inbox
    await ensureNexusOfficialOrg();
    const webContactId =
      params.sessionId?.trim() ||
      inferredContact ||
      (params.visitorName?.trim() ? `web-${params.visitorName.trim().toLowerCase().replace(/\s+/g, '-')}` : 'website-visitor');
    const displayName = params.visitorName?.trim() || inferredContact || 'Website Visitor';
    const conv = await prisma.omnichannelConversation.upsert({
      where: {
        organizationId_platform_contactId: {
          organizationId: NEXUS_OFFICIAL_ORG_ID,
          platform: 'WEB_CHAT',
          contactId: webContactId,
        },
      },
      update: {
        lastMessageAt: new Date(),
        ...(displayName !== 'Website Visitor' ? { contactName: displayName } : {}),
      },
      create: {
        organizationId: NEXUS_OFFICIAL_ORG_ID,
        platform: 'WEB_CHAT',
        contactId: webContactId,
        contactName: displayName,
        aiStatus: 'AI_ACTIVE',
      },
    });
    await prisma.omnichannelMessage.createMany({
      data: [
        {
          conversationId: conv.id,
          senderType: 'CUSTOMER',
          content: params.question.slice(0, 4000),
          status: 'DELIVERED',
        },
        {
          conversationId: conv.id,
          senderType: 'AI',
          content: params.answer.slice(0, 8000),
          status: 'SENT',
        },
      ],
    });
  } catch (err) {
    console.warn('[Concierge Enquiry] Could not persist enquiry:', err);
  }
}

function isUsableLlmConfig(cfg: ResolvedEngineConfig | null): cfg is ResolvedEngineConfig {
  if (!cfg || !cfg.apiKey) return false;
  const target = `${cfg.baseUrl} ${cfg.provider}`.toLowerCase();
  // Guard against misconfigured TTS/STT nodes saved under LLM category
  if (target.includes('text-to-speech') || target.includes('elevenlabs') || target.includes('speech:recognize')) {
    return false;
  }
  return true;
}

async function resolveBestLlmConfig(): Promise<ResolvedEngineConfig> {
  const conciergeLlm = await resolveConciergeProvider('LLM');
  if (isUsableLlmConfig(conciergeLlm)) return conciergeLlm;

  const globalLlm = await resolveEngineConfig('LLM');
  if (isUsableLlmConfig(globalLlm)) return globalLlm;

  const realtime = await resolveConciergeRealtimeEngine();
  if (realtime?.apiKey) {
    return {
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
      modelId: 'gemini-3.8-flash',
      apiKey: realtime.apiKey,
      provider: 'Nexus engine',
      voiceId: realtime.voiceId,
    };
  }

  return {
    baseUrl: '',
    modelId: 'gemini-2.5-flash',
    apiKey: process.env.GOOGLE_CLOUD_API_KEY || process.env.GEMINI_API_KEY || '',
    provider: '',
  };
}

async function generateGeminiChatReply(params: {
  apiKey: string;
  configuredModel?: string;
  configuredBaseUrl?: string;
  systemInstruction: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  userMessage: string;
}): Promise<string | null> {
  const { headers: googleAuthHeaders } = await getGoogleAuthHeaders(params.apiKey);
  const candidateModels = Array.from(
    new Set(
      [
        params.configuredModel && params.configuredModel !== 'default' ? params.configuredModel : null,
        'gemini-3.8-flash',
        'gemini-2.5-flash',
      ].filter((m): m is string => Boolean(m))
    )
  );

  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const msg of params.history) {
    contents.push({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.text }],
    });
  }
  const lastMessage = params.history[params.history.length - 1];
  if (lastMessage?.role !== 'user' || lastMessage.text !== params.userMessage) {
    contents.push({ role: 'user', parts: [{ text: params.userMessage }] });
  }

  for (const model of candidateModels) {
    try {
      const configuredEndpoint = (params.configuredBaseUrl || '').replace(/\/+$/, '');
      const endpoint =
        configuredEndpoint.includes(':generateContent') && model === params.configuredModel
          ? configuredEndpoint
          : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

      const gemRes = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(20000),
        headers: { 'Content-Type': 'application/json', ...googleAuthHeaders },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.systemInstruction }] },
          contents,
          generationConfig: { temperature: 0.45, maxOutputTokens: 650 },
        }),
      });
      const gemData = await gemRes.json();
      const reply = gemData?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (gemRes.ok && reply) {
        return String(reply).trim();
      }
    } catch (err) {
      console.warn(`[Concierge Gemini ${model}] Fallback:`, err);
    }
  }
  return null;
}

async function generateGeminiAudioVoiceTurn(params: {
  apiKey: string;
  audioBase64: string;
  mimeType: string;
  systemInstruction: string;
}): Promise<{ transcript: string; reply: string } | null> {
  const { headers: googleAuthHeaders } = await getGoogleAuthHeaders(params.apiKey);
  const models = ['gemini-2.5-flash', 'gemini-3.8-flash'];

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(22000),
        headers: { 'Content-Type': 'application/json', ...googleAuthHeaders },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.systemInstruction }] },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: params.mimeType || 'audio/wav',
                    data: params.audioBase64,
                  },
                },
                {
                  text: 'Listen to the visitor audio carefully. Return valid JSON ONLY with keys "transcript" (exact words spoken in their original language/script) and "reply" (your helpful response in that exact same language).',
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 700,
            responseMimeType: 'application/json',
          },
        }),
      });

      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (res.ok && rawText) {
        const parsed = JSON.parse(String(rawText)) as { transcript?: string; reply?: string };
        if (parsed.reply) {
          return {
            transcript: (parsed.transcript || '').trim(),
            reply: parsed.reply.trim(),
          };
        }
      }
    } catch (err) {
      console.warn(`[Concierge Audio ${model}] Fallback:`, err);
    }
  }
  return null;
}

async function synthesizeSpeechAudio(speakText: string): Promise<{
  audioBase64?: string;
  mimeType?: string;
  engine?: string;
}> {
  const ttsConfig =
    (await resolveConciergeProvider('TTS')) || (await resolveEngineConfig('TTS'));
  const realtime = await resolveConciergeRealtimeEngine();
  const googleCred =
    ttsConfig.apiKey ||
    realtime?.apiKey ||
    process.env.GOOGLE_CLOUD_API_KEY ||
    process.env.GEMINI_API_KEY ||
    '';
  const ttsTarget = `${ttsConfig.baseUrl} ${ttsConfig.provider}`.toLowerCase();
  const isElevenLabs = ttsTarget.includes('elevenlabs');
  const isGoogleTts =
    ttsTarget.includes('texttospeech.googleapis.com') ||
    (!isElevenLabs &&
      (ttsTarget.includes('google') ||
        (!ttsConfig.provider && Boolean(process.env.GOOGLE_CLOUD_API_KEY))));

  if (isElevenLabs && ttsConfig.apiKey && ttsConfig.voiceId) {
    try {
      const baseUrl = ttsConfig.baseUrl.replace(/\/+$/, '');
      const endpoint = /\/v1\/text-to-speech\/[^/]+$/.test(baseUrl)
        ? baseUrl
        : baseUrl.includes('/v1/text-to-speech')
          ? `${baseUrl}/${encodeURIComponent(ttsConfig.voiceId)}`
          : `${baseUrl}/v1/text-to-speech/${encodeURIComponent(ttsConfig.voiceId)}`;
      const ttsRes = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(20000),
        headers: {
          'Content-Type': 'application/json',
          'xi-api-key': ttsConfig.apiKey,
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: speakText,
          model_id:
            ttsConfig.modelId && ttsConfig.modelId !== 'default'
              ? ttsConfig.modelId
              : 'eleven_multilingual_v2',
        }),
      });
      if (ttsRes.ok) {
        const audioBuffer = Buffer.from(await ttsRes.arrayBuffer());
        return {
          audioBase64: audioBuffer.toString('base64'),
          mimeType: 'audio/mpeg',
          engine: 'elevenlabs',
        };
      }
    } catch (ttsError) {
      console.warn('[Concierge TTS] ElevenLabs failed:', ttsError);
    }
  }

  if (isGoogleTts && googleCred) {
    try {
      const { headers: googleAuthHeaders } = await getGoogleAuthHeaders(googleCred);
      const lang = detectLanguageCode(speakText);
      const endpoint =
        ttsConfig.baseUrl && ttsConfig.baseUrl.includes('texttospeech.googleapis.com')
          ? ttsConfig.baseUrl
          : 'https://texttospeech.googleapis.com/v1/text:synthesize';

      const voiceName =
        lang === 'ne'
          ? 'ne-NP-Standard-A'
          : lang === 'hi'
            ? 'hi-IN-Neural2-A'
            : ttsConfig.voiceId && ttsConfig.voiceId !== 'default' && !ttsConfig.voiceId.startsWith('ne-')
              ? ttsConfig.voiceId
              : 'en-US-Neural2-F';

      const ttsRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...googleAuthHeaders },
        body: JSON.stringify({
          input: { text: speakText },
          voice: {
            languageCode: lang === 'ne' ? 'ne-NP' : lang === 'hi' ? 'hi-IN' : 'en-US',
            name: voiceName,
          },
          audioConfig: { audioEncoding: 'MP3' },
        }),
      });

      const ttsData = await ttsRes.json();
      if (ttsRes.ok && ttsData.audioContent) {
        return {
          audioBase64: ttsData.audioContent,
          mimeType: 'audio/mpeg',
          engine: 'google-cloud-tts',
        };
      }
    } catch (ttsErr) {
      console.warn('[Concierge TTS] Google Cloud TTS fallback:', ttsErr);
    }
  }

  return {};
}

function builtInFallbackReply(message: string): string {
  const q = message.toLowerCase();
  const isNepali = isNepaliText(message);

  if (q.includes('pbx') || q.includes('पीबीएक्स') || q.includes('keypad') || q.includes('press 1')) {
    return isNepali
      ? 'नेक्सस AI PBX सिस्टमले पुरानो "Press 1, Press 2" कीप्याड मेनुलाई हटाएर सीधै ग्राहकको आवाज बुझी सही अफिस एक्सटेन्सनमा कल ट्रान्सफर गर्छ र CRM मा सेभ गर्छ।'
      : 'Nexus AI PBX replaces rigid "Press 1, Press 2" keypad IVRs with natural voice-command routing straight to your office extensions, synced with AI Receptionist and Customer 360° CRM.';
  }
  if (q.includes('cold') || q.includes('outbound') || q.includes('कल्ड')) {
    return isNepali
      ? 'नेक्सस AI Cold Calling ले नेपाली र अङ्ग्रेजीमा अटोमेटेड ब्याच आउटबाउन्ड कल गर्छ, ग्राहकका प्रश्नको उत्तर दिन्छ, र इच्छुक Hot Lead लाई सिधै अफिस एक्सटेन्सनमा लाइभ ट्रान्सफर गर्छ।'
      : 'Nexus AI Cold Calling automates bilingual Nepali & English outreach batches from CRM or lead lists, qualifies prospects, classifies Hot Leads & Callbacks, and live-transfers warm leads directly to your office extensions.';
  }
  if (q.includes('crm') || q.includes('360') || q.includes('सीआरएम')) {
    return isNepali
      ? 'Customer 360° CRM मा प्रत्येक कलको AI सारांश, टिम नोट, कलब्याक रिमाइन्डर, Urgent सपोर्ट टिकट, र NPR कारोबार इतिहास एउटै प्रोफाइलमा अटो-सिन्क हुन्छ।'
      : 'Nexus Customer 360° CRM unifies every call transcript, AI summary note, follow-up reminder, urgent support ticket, and NPR transaction record in one customer timeline.';
  }
  if (q.includes('extension') || q.includes('transfer') || q.includes('एक्सटेन्सन')) {
    return isNepali
      ? 'Smart Office Extensions मार्फत AI बाट सिधै अफिस डेस्क (जस्तै १०१ Support Desk) वा स्टाफ मोबाइलमा लाइभ कल ट्रान्सफर र ३-वे सुपरभाइजर मोनिटरिङ गर्न सकिन्छ।'
      : 'Smart Office Extensions link AI voice receptionists with numbered staff desks (e.g., 101 Support Desk), supporting mobile fallback forwarding and 3-way supervisor monitoring.';
  }
  if (q.includes('trial') || q.includes('demo') || q.includes('price') || q.includes('ट्रायल')) {
    return isNepali
      ? 'नेक्सस संस्था/कार्यालयका लागि मात्र हो। कल र मेसेज प्रति मिनेट रू ८ पर्छ। माथिको Start Free Trial मा व्यक्तिगत र संस्थागत विवरण भरेर तपाईं तुरुन्तै डेमो वा ट्रायल अनुरोध पठाउन सक्नुहुन्छ।'
      : 'Nexus provides dedicated institutional workspaces with Rs 8/min call & message billing in Nepal. Click Start Free Trial above with your personal & organization details to request activation.';
  }

  return isNepali
    ? 'नमस्ते! म नेक्सस AI सहायक हुँ। तपाईं AI Cold Calling, Customer 360° CRM, Office Extensions, वा Omnichannel Inbox बारे के जान्न चाहनुहुन्छ?'
    : 'Hello! I am Nexus AI Concierge powered by Nexus Engine. Nexus unifies 24/7 Voice AI Calling, Autonomous Cold Outreach, Smart Office Extensions, Omnichannel Inbox, and Customer 360° CRM. How can I help you today?';
}

export async function GET() {
  const [realtime, llm, stt, tts] = await Promise.all([
    resolveConciergeRealtimeEngine(),
    resolveBestLlmConfig(),
    resolveConciergeProvider('STT').then((config) => config || resolveEngineConfig('STT')),
    resolveConciergeProvider('TTS').then((config) => config || resolveEngineConfig('TTS')),
  ]);

  const nexusEngineConnected = Boolean(realtime?.apiKey);
  const googleCloudConnected = Boolean(
    nexusEngineConnected ||
      llm.apiKey ||
      process.env.GOOGLE_CLOUD_API_KEY ||
      process.env.GEMINI_API_KEY ||
      stt.apiKey ||
      tts.apiKey
  );

  return NextResponse.json({
    ok: true,
    nexusEngineConnected,
    googleCloudReady: googleCloudConnected,
    voiceReady: Boolean(
      nexusEngineConnected ||
        tts.apiKey ||
        process.env.GOOGLE_CLOUD_API_KEY ||
        process.env.GEMINI_API_KEY ||
        process.env.OPENAI_API_KEY
    ),
    engineLabel: nexusEngineConnected ? 'Nexus engine' : llm.provider || 'Nexus AI',
  });
}

export async function POST(req: Request) {
  const contentType = req.headers.get('content-type') || '';

  // Audio Voice Path ("Let's Talk" -> Nexus Engine realtime speech-to-speech + multimodal fallback)
  if (contentType.includes('multipart/form-data')) {
    try {
      const formData = await req.formData();
      const audioFile = formData.get('file');
      if (!audioFile || !(audioFile instanceof Blob)) {
        return NextResponse.json({ error: 'Audio recording is required.' }, { status: 400 });
      }

      const sessionId = String(formData.get('sessionId') || '').trim() || null;
      const visitorName = String(formData.get('visitorName') || '').trim() || null;
      const visitorContact = String(formData.get('visitorContact') || '').trim() || null;
      const organizationId = String(formData.get('organizationId') || '').trim() || null;

      let orgCtx: OrgWidgetContext | null = null;
      if (organizationId) {
        orgCtx = await loadOrgWidgetContext(organizationId);
        if (!orgCtx) {
          return NextResponse.json({ error: 'Organization widget is unavailable.' }, { status: 404 });
        }
        if (!orgCtx.enabled || !orgCtx.voiceEnabled) {
          return NextResponse.json({ error: 'Voice widget is disabled for this organization.' }, { status: 403 });
        }
        if (orgCtx.remainingMinutes <= 0) {
          return NextResponse.json(
            { error: 'Organization credit balance is exhausted. Please top up credits.' },
            { status: 402 }
          );
        }
      }

      const arrayBuffer = await audioFile.arrayBuffer();
      const audioBuffer = Buffer.from(arrayBuffer);
      const mimeType = (audioFile.type || 'audio/wav').toLowerCase();

      const [realtimeEngine, globalKnowledge] = await Promise.all([
        resolveConciergeRealtimeEngine(),
        orgCtx ? Promise.resolve(orgCtx.knowledgeText) : loadConciergeKnowledge(),
      ]);

      const voiceInstruction = orgCtx
        ? [
            `You are the official AI Assistant for ${orgCtx.organizationName}.`,
            'STRICT LANGUAGE RULE: Always understand and reply in the EXACT same language the visitor speaks (Nepali, Romanized Nepali, Hindi, English, etc.).',
            'VOICE STYLE: Keep replies natural, warm, concise (2-3 sentences), and answer accurately using the organization knowledge base below.',
            globalKnowledge,
          ]
            .filter(Boolean)
            .join('\n\n')
        : buildConciergeSystemInstruction(globalKnowledge, true);

      // 1. Direct Nexus Engine (REALTIME WebSocket speech-to-speech) when 16kHz PCM WAV + Nexus engine active
      const pcm16k = decodeWavToPcm16k(audioBuffer);
      if (pcm16k && realtimeEngine?.apiKey) {
        const liveTurn = await runNexusEngineVoiceTurn({
          apiKey: realtimeEngine.apiKey,
          model: realtimeEngine.modelId,
          voiceName: realtimeEngine.voiceId,
          systemInstruction: voiceInstruction,
          pcm16k,
        });

        if (liveTurn.ok && liveTurn.outputTranscript) {
          const spokenQuestion = liveTurn.inputTranscript || '[Voice Query]';
          const links = suggestLinksForQuery(`${spokenQuestion} ${liveTurn.outputTranscript}`);

          await logConciergeEnquiry({
            sessionId,
            channel: 'VOICE',
            question: spokenQuestion,
            answer: liveTurn.outputTranscript,
            engineUsed: 'Nexus engine',
            visitorName,
            visitorContact,
            organizationId,
            syncToCrm: orgCtx?.syncToCrm,
          });

          return NextResponse.json({
            transcript: spokenQuestion,
            reply: liveTurn.outputTranscript,
            audioBase64: liveTurn.audioBase64,
            mimeType: liveTurn.mimeType || 'audio/wav',
            links,
            usedCloudEngine: true,
            engineLabel: 'Nexus engine',
          });
        }
      }

      // 2. Fallback: Gemini Multimodal Audio -> Transcribe & Answer in the client's exact language
      const fallbackKey =
        realtimeEngine?.apiKey ||
        process.env.GOOGLE_CLOUD_API_KEY ||
        process.env.GEMINI_API_KEY ||
        '';
      if (fallbackKey) {
        const cleanMime = mimeType.split(';')[0] || 'audio/webm';
        const multiTurn = await generateGeminiAudioVoiceTurn({
          apiKey: fallbackKey,
          audioBase64: audioBuffer.toString('base64'),
          mimeType: cleanMime,
          systemInstruction: voiceInstruction,
        });

        if (multiTurn?.reply) {
          const questionText = multiTurn.transcript || '[Voice Query]';
          const links = suggestLinksForQuery(`${questionText} ${multiTurn.reply}`);
          const tts = await synthesizeSpeechAudio(multiTurn.reply);

          await logConciergeEnquiry({
            sessionId,
            channel: 'VOICE',
            question: questionText,
            answer: multiTurn.reply,
            engineUsed: realtimeEngine?.apiKey ? 'Nexus engine' : 'Google Cloud AI',
            visitorName,
            visitorContact,
            organizationId,
            syncToCrm: orgCtx?.syncToCrm,
          });

          return NextResponse.json({
            transcript: questionText,
            reply: multiTurn.reply,
            audioBase64: tts.audioBase64,
            mimeType: tts.mimeType,
            links,
            usedCloudEngine: true,
            engineLabel: realtimeEngine?.apiKey ? 'Nexus engine' : 'Google Cloud AI',
          });
        }
      }

      // 3. Legacy Google Cloud Speech-to-Text fallback
      const sttConfig =
        (await resolveConciergeProvider('STT')) || (await resolveEngineConfig('STT'));
      const googleCred = sttConfig.apiKey || process.env.GOOGLE_CLOUD_API_KEY || '';
      if (googleCred) {
        const { headers: googleAuthHeaders } = await getGoogleAuthHeaders(googleCred);
        const sttPayloadConfig: Record<string, unknown> = {
          languageCode: 'ne-NP',
          alternativeLanguageCodes: ['en-US', 'hi-IN'],
          enableAutomaticPunctuation: true,
        };
        if (mimeType.includes('webm')) {
          sttPayloadConfig.encoding = 'WEBM_OPUS';
          sttPayloadConfig.sampleRateHertz = 48000;
        } else if (mimeType.includes('ogg')) {
          sttPayloadConfig.encoding = 'OGG_OPUS';
          sttPayloadConfig.sampleRateHertz = 48000;
        }
        const endpoint =
          sttConfig.baseUrl && sttConfig.baseUrl.includes('speech.googleapis.com')
            ? sttConfig.baseUrl
            : 'https://speech.googleapis.com/v1/speech:recognize';

        const sttRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...googleAuthHeaders },
          body: JSON.stringify({
            config: sttPayloadConfig,
            audio: { content: audioBuffer.toString('base64') },
          }),
        });
        const sttData = await sttRes.json();
        if (sttRes.ok) {
          const transcript = (sttData.results || [])
            .map((r: { alternatives?: Array<{ transcript?: string }> }) => r.alternatives?.[0]?.transcript || '')
            .join(' ')
            .trim();
          if (transcript) {
            return NextResponse.json({ transcript, engine: 'google-cloud-stt' });
          }
        }
      }

      return NextResponse.json({ transcript: '', fallbackRequired: true });
    } catch (error) {
      console.error('[Concierge Voice] Error:', error);
      return NextResponse.json({ transcript: '', fallbackRequired: true });
    }
  }

  try {
    const body = (await req.json()) as {
      action?: 'chat' | 'tts' | 'enquiry' | 'welcome';
      message?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      text?: string;
      sessionId?: string;
      visitorName?: string;
      visitorContact?: string;
      organizationId?: string;
    };

    const organizationId = typeof body.organizationId === 'string' ? body.organizationId.trim() || null : null;
    let orgCtx: OrgWidgetContext | null = null;
    if (organizationId) {
      orgCtx = await loadOrgWidgetContext(organizationId);
      if (!orgCtx) {
        return NextResponse.json({ error: 'Organization widget is unavailable.' }, { status: 404 });
      }
      if (!orgCtx.enabled) {
        return NextResponse.json({ error: 'Website AI widget is disabled for this organization.' }, { status: 403 });
      }
    }

    // Direct contact / enquiry submission
    if (body.action === 'enquiry') {
      const contact = (body.visitorContact || '').trim();
      const name = (body.visitorName || '').trim() || null;
      const msg = (body.message || '').trim() || 'Requested callback / consultation';
      if (!contact && !name) {
        return NextResponse.json({ error: 'Please share your phone, WhatsApp, or email.' }, { status: 400 });
      }
      if (body.sessionId && !organizationId) {
        await prisma.conciergeEnquiry.updateMany({
          where: { sessionId: body.sessionId },
          data: {
            ...(name ? { visitorName: name } : {}),
            ...(contact ? { visitorContact: contact } : {}),
          },
        }).catch(() => {});
      }
      await logConciergeEnquiry({
        sessionId: body.sessionId,
        channel: 'CHAT',
        question: `[Callback Contact Request] ${msg}`,
        answer: 'Thank you! Our team has received your contact details and will follow up shortly.',
        engineUsed: 'Visitor Contact Form',
        visitorName: name,
        visitorContact: contact,
        organizationId,
        syncToCrm: orgCtx?.syncToCrm,
      });
      return NextResponse.json({ success: true });
    }

    // Instant Welcome Greeting for "Let's Talk" (plays right after the 1-ring chime)
    if (body.action === 'welcome') {
      let welcomeText =
        orgCtx?.welcomeMessage ||
        'नमस्ते! Nexus AI Call मा स्वागत छ। म तपाईंलाई कसरी सहयोग गर्न सक्छु? Welcome to Nexus AI Call! How can I help you?';
      if (!orgCtx) {
        try {
          const entries = await prisma.conciergeKnowledgeEntry.findMany({
            where: { isActive: true },
            orderBy: { updatedAt: 'desc' },
            take: 8,
          });
          const greetingEntry =
            entries.find((e) => /(?:welcome|स्वागत|namaste|नमस्ते|hello|greeting|helop)/i.test(`${e.title} ${e.content}`)) ||
            (entries.length === 1 && entries[0].content.trim().length <= 260 ? entries[0] : null);
          if (greetingEntry?.content.trim()) {
            welcomeText = greetingEntry.content.trim().slice(0, 320);
          }
        } catch {
          // Use default greeting if KB table is temporarily unavailable
        }
      }

      const cacheKey = `${organizationId || 'global'}:${welcomeText}`;
      const cached = welcomeAudioCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return NextResponse.json({
          reply: welcomeText,
          audioBase64: cached.audioBase64,
          mimeType: cached.mimeType,
          engine: 'nexus-engine',
        });
      }

      const tts = await synthesizeLockedConciergeSpeech(welcomeText);
      if (tts.audioBase64) {
        welcomeAudioCache.set(cacheKey, {
          audioBase64: tts.audioBase64,
          mimeType: tts.mimeType || 'audio/wav',
          expiresAt: Date.now() + 5 * 60 * 1000,
        });
        return NextResponse.json({
          reply: welcomeText,
          audioBase64: tts.audioBase64,
          mimeType: tts.mimeType || 'audio/wav',
          engine: tts.engine,
        });
      }
      return NextResponse.json({ reply: welcomeText, fallbackSpeech: true });
    }

    // Text-to-Speech path (locked to configured Nexus AI voice first)
    if (body.action === 'tts') {
      const speakText = (body.text || '').trim();
      if (!speakText) {
        return NextResponse.json({ error: 'No text provided.' }, { status: 400 });
      }

      const tts = await synthesizeLockedConciergeSpeech(speakText);
      if (tts.audioBase64) {
        return NextResponse.json({
          audioBase64: tts.audioBase64,
          mimeType: tts.mimeType || 'audio/wav',
          engine: tts.engine,
        });
      }

      return NextResponse.json({ fallbackSpeech: true });
    }

    // Conversational Chat / Voice LLM path
    const userMessage = (typeof body.message === 'string' ? body.message : '').trim();
    if (!userMessage) {
      return NextResponse.json({ error: 'Message is required.' }, { status: 400 });
    }
    if (userMessage.length > 4000) {
      return NextResponse.json({ error: 'Message must be 4,000 characters or fewer.' }, { status: 413 });
    }

    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : null;
    const visitorName = typeof body.visitorName === 'string' ? body.visitorName.trim() : null;
    const visitorContact = typeof body.visitorContact === 'string' ? body.visitorContact.trim() : null;

    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is { role: 'user' | 'assistant'; text: string } =>
              Boolean(item) &&
              (item.role === 'user' || item.role === 'assistant') &&
              typeof item.text === 'string' &&
              item.text.length <= 4000
          )
          .slice(-6)
      : [];

    if (orgCtx) {
      if (!orgCtx.chatEnabled) {
        return NextResponse.json({ error: 'Chat widget is disabled for this organization.' }, { status: 403 });
      }
      if (orgCtx.remainingMinutes <= 0) {
        return NextResponse.json(
          { error: 'Organization credit balance is exhausted. Please top up credits.' },
          { status: 402 }
        );
      }
    }

    const links = orgCtx ? [] : suggestLinksForQuery(userMessage);
    if (!orgCtx && isHumanHandoffRequest(userMessage)) {
      const reply = humanHandoffReply(isNepaliText(userMessage));
      await logConciergeEnquiry({
        sessionId,
        channel: 'CHAT',
        question: userMessage,
        answer: reply,
        engineUsed: 'Nexus Human Support',
        visitorName,
        visitorContact,
      });
      return NextResponse.json({
        reply,
        links: links.slice(0, 3),
        usedCloudEngine: false,
        engineLabel: 'Nexus Human Support',
      });
    }

    const [llmConfig, additionalKnowledge] = await Promise.all([
      resolveBestLlmConfig(),
      orgCtx ? Promise.resolve(orgCtx.knowledgeText) : loadConciergeKnowledge(),
    ]);
    const systemInstruction = orgCtx
      ? [
          `You are the official AI Assistant for ${orgCtx.organizationName}, powered by Nexus Engine.`,
          'STRICT LANGUAGE RULE: Default to warm, natural Nepali (Devanagari) for Nepali organizations and general greetings, and reply in the EXACT same language the visitor uses (Nepali, Romanized Nepali, Hindi, or English).',
          'CHAT STYLE: Be warm, concise (2-4 sentences), and answer using the organization knowledge base below.',
          additionalKnowledge,
        ]
          .filter(Boolean)
          .join('\n\n')
      : buildConciergeSystemInstruction(additionalKnowledge, false);

    const googleKey =
      llmConfig.apiKey || process.env.GOOGLE_CLOUD_API_KEY || process.env.GEMINI_API_KEY || '';
    const llmTarget = `${llmConfig.baseUrl} ${llmConfig.provider}`.toLowerCase();
    const isDialogflow = llmTarget.includes('dialogflow');
    const isGemini =
      llmTarget.includes('gemini') ||
      llmTarget.includes('generativelanguage') ||
      llmTarget.includes('nexus engine') ||
      (!llmConfig.baseUrl && Boolean(googleKey));

    if (isDialogflow && googleKey) {
      try {
        const { headers: googleAuthHeaders, projectId } = await getGoogleAuthHeaders(googleKey);
        const endpoint = llmConfig.baseUrl.includes(':detectIntent')
          ? llmConfig.baseUrl
          : `https://dialogflow.googleapis.com/v2/projects/${projectId}/agent/sessions/public-concierge:detectIntent`;
        const dfRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...googleAuthHeaders },
          body: JSON.stringify({
            queryInput: {
              text: {
                text: userMessage,
                languageCode: isNepaliText(userMessage) ? 'ne' : 'en',
              },
            },
          }),
        });
        const dfData = await dfRes.json();
        const reply = dfData?.queryResult?.fulfillmentText;
        if (dfRes.ok && reply) {
          await logConciergeEnquiry({
            sessionId,
            channel: 'CHAT',
            question: userMessage,
            answer: reply,
            engineUsed: 'Google Cloud Dialogflow',
            visitorName,
            visitorContact,
            organizationId,
            syncToCrm: orgCtx?.syncToCrm,
          });
          return NextResponse.json({
            reply,
            links,
            usedCloudEngine: true,
            engineLabel: 'Google Cloud Dialogflow',
          });
        }
      } catch (err) {
        console.warn('[Concierge Dialogflow] Fallback:', err);
      }
    }

    if (isGemini && googleKey) {
      const reply = await generateGeminiChatReply({
        apiKey: googleKey,
        configuredModel: llmConfig.modelId,
        configuredBaseUrl: llmConfig.baseUrl,
        systemInstruction,
        history,
        userMessage,
      });
      if (reply) {
        const label = llmConfig.provider || 'Nexus engine';
        await logConciergeEnquiry({
          sessionId,
          channel: 'CHAT',
          question: userMessage,
          answer: reply,
          engineUsed: label,
          visitorName,
          visitorContact,
          organizationId,
          syncToCrm: orgCtx?.syncToCrm,
        });
        return NextResponse.json({
          reply,
          links,
          usedCloudEngine: true,
          engineLabel: label,
        });
      }
    }

    if (llmConfig.baseUrl && llmConfig.apiKey && !isGemini && !isDialogflow) {
      try {
        const messages = [
          { role: 'system', content: systemInstruction },
          ...history.map((item) => ({
            role: item.role === 'assistant' ? 'assistant' : 'user',
            content: item.text,
          })),
        ];
        const lastMessage = history[history.length - 1];
        if (lastMessage?.role !== 'user' || lastMessage.text !== userMessage) {
          messages.push({ role: 'user', content: userMessage });
        }
        const response = await fetch(llmConfig.baseUrl, {
          method: 'POST',
          signal: AbortSignal.timeout(20000),
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${llmConfig.apiKey}`,
          },
          body: JSON.stringify({
            model: llmConfig.modelId,
            messages,
            temperature: 0.45,
            max_tokens: 650,
          }),
        });
        const providerData = await response.json();
        const reply = providerData?.choices?.[0]?.message?.content;
        if (response.ok && typeof reply === 'string' && reply.trim()) {
          const cleanReply = reply.trim();
          const label = llmConfig.provider || 'Configured AI Provider';
          await logConciergeEnquiry({
            sessionId,
            channel: 'CHAT',
            question: userMessage,
            answer: cleanReply,
            engineUsed: label,
            visitorName,
            visitorContact,
            organizationId,
            syncToCrm: orgCtx?.syncToCrm,
          });
          return NextResponse.json({
            reply: cleanReply,
            links,
            usedCloudEngine: true,
            engineLabel: label,
          });
        }
      } catch (providerError) {
        console.warn('[Concierge LLM] Configured provider request failed:', providerError);
      }
    }

    const fallback = orgCtx
      ? `नमस्ते! ${orgCtx.organizationName} मा स्वागत छ। कृपया आफ्नो प्रश्न वा फोन नम्बर लेख्नुहोस्, हाम्रो टोलीले तपाईंलाई सहयोग गर्नेछ।`
      : builtInFallbackReply(userMessage);
    await logConciergeEnquiry({
      sessionId,
      channel: 'CHAT',
      question: userMessage,
      answer: fallback,
      engineUsed: 'Nexus Guided Assistant',
      visitorName,
      visitorContact,
      organizationId,
      syncToCrm: orgCtx?.syncToCrm,
    });
    return NextResponse.json({
      reply: fallback,
      links,
      usedCloudEngine: false,
      engineLabel: 'Nexus Guided Assistant',
    });
  } catch (error) {
    console.error('[POST /api/public/concierge] Error:', error);
    return NextResponse.json(
      { error: 'Unable to process concierge request right now.' },
      { status: 500 }
    );
  }
}
