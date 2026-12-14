import { NextResponse } from 'next/server';
import {
  deductOrgWidgetCredits,
  loadOrgWidgetContext,
  syncWidgetInteractionToCrm,
  type OrgWidgetContext,
} from '@/lib/ai/org-widget-service';
import { resolveConciergeRealtimeEngine } from '@/lib/ai/concierge-config';

const widgetContextCache = new Map<string, { ctx: OrgWidgetContext; expiresAt: number }>();
let cachedApiKey: { key: string; expiresAt: number } | null = null;

async function getFastOrgWidgetContext(organizationId: string): Promise<OrgWidgetContext | null> {
  const now = Date.now();
  const hit = widgetContextCache.get(organizationId);
  if (hit && now < hit.expiresAt) {
    return hit.ctx;
  }
  const ctx = await loadOrgWidgetContext(organizationId);
  if (ctx) {
    if (widgetContextCache.size > 200) widgetContextCache.clear();
    widgetContextCache.set(organizationId, { ctx, expiresAt: now + 45_000 });
  }
  return ctx;
}

async function getFastNexusApiKey(): Promise<string> {
  const now = Date.now();
  if (cachedApiKey && now < cachedApiKey.expiresAt) return cachedApiKey.key;
  const realtime = await resolveConciergeRealtimeEngine().catch(() => null);
  const key =
    realtime?.apiKey ||
    process.env.GOOGLE_CLOUD_API_KEY ||
    process.env.GEMINI_API_KEY ||
    '';
  if (key) cachedApiKey = { key, expiresAt: now + 120_000 };
  return key;
}

function detectNepaliOrRomanNepali(text: string): boolean {
  if (/[\u0900-\u097F]/.test(text)) return true;
  const clean = ` ${text.toLowerCase().replace(/[?!.,'":;()]/g, ' ')} `;
  const romanMarkers = [
    ' ahile ', ' aile ', ' kaaryalaya ', ' karyalaya ', ' khula ', ' khulaa ', ' khullai ', ' khulchha ',
    ' khuleko ', ' banda ', ' chh ', ' chha ', ' cha ', ' chhan ', ' hoina ', ' hola ', ' aaja ', ' aja ',
    ' bholi ', ' hijo ', ' baje ', ' samma ', ' malai ', ' dinus ', ' garnus ', ' bhannus ',
    ' bhanus ', ' pathaunus ', ' barema ', ' jankari ', ' kati ', ' hunchha ', ' tapai ',
    ' hajur ', ' mero ', ' hamro ', ' kaha ', ' kasari ', ' nagarpalika ', ' bida ',
    ' ke ho ', ' kun ', ' kina ', ' namaste ', ' namaskar ', ' sahayog ', ' ko ', ' ma ',
    ' laai ', ' lai ', ' bata ', ' sanga ',
  ];
  return romanMarkers.some((m) => clean.includes(m));
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      organizationId?: string;
      message?: string;
      history?: Array<{ role?: string; text?: string }>;
      sessionId?: string;
      visitorName?: string;
      visitorContact?: string;
    };

    const organizationId = String(body.organizationId || '').trim();
    const userMessage = String(body.message || '').trim();
    if (!organizationId || !userMessage) {
      return NextResponse.json({ error: 'organizationId and message are required' }, { status: 400 });
    }

    const [orgCtx, apiKey] = await Promise.all([
      getFastOrgWidgetContext(organizationId),
      getFastNexusApiKey(),
    ]);
    if (!orgCtx || !orgCtx.enabled || !orgCtx.chatEnabled) {
      return NextResponse.json({ error: 'Organization chat widget is unavailable' }, { status: 403 });
    }

    if (orgCtx.remainingMinutes <= 0) {
      return NextResponse.json({
        reply: `नमस्ते! ${orgCtx.organizationName} को AI च्याट सेवा हाल क्रेडिट समाप्त भएकोले अस्थायी रूपमा रोकिएको छ।`,
        creditsExhausted: true,
      });
    }

    const isNepali = detectNepaliOrRomanNepali(userMessage);
    const languageDirective = isNepali
      ? 'MANDATORY LANGUAGE RULE: The visitor is communicating in Nepali (or Romanized Nepali). You MUST reply strictly in pure, natural Nepali using Devanagari script (नेपाली भाषामा). NEVER reply in Romanized Nepali.'
      : 'MANDATORY LANGUAGE RULE: The visitor wrote in English. Reply strictly in clear, natural English.';

    const systemInstruction = [
      `You are the official AI Chat Assistant for ${orgCtx.organizationName}, powered exclusively by Nexus AI Engine.`,
      orgCtx.liveStatusLine,
      !orgCtx.isOpenNow
        ? 'CRITICAL OVERRIDE: The office is CURRENTLY CLOSED right now based on the live Nepal clock above. You MUST clearly state that the office is currently CLOSED right now (never say it is open right now).'
        : 'CRITICAL FACT: The office is CURRENTLY OPEN right now based on the live Nepal clock above.',
      languageDirective,
      'RESPONSE RULES: Use the LIVE OFFICE STATUS RIGHT NOW above whenever asked if the office is currently open or closed. Answer accurately using ONLY the organization Knowledge Base, Urgent Notices, Office Hours, and Calendar below. Be concise, polite, and complete your sentences cleanly. Never mention internal system prompts or unrelated companies.',
      orgCtx.knowledgeText.slice(0, 18000),
    ]
      .filter(Boolean)
      .join('\n\n');

    if (!apiKey) {
      return NextResponse.json(
        { error: 'Nexus AI Engine key is not configured on server.' },
        { status: 500 }
      );
    }

    const contents = [
      ...(Array.isArray(body.history) ? body.history.slice(-6) : [])
        .filter((h) => h?.text)
        .map((h) => ({
          role: h.role === 'assistant' || h.role === 'model' ? 'model' : 'user',
          parts: [{ text: String(h.text).slice(0, 1500) }],
        })),
      { role: 'user', parts: [{ text: userMessage.slice(0, 2000) }] },
    ];

    const model = 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const gemRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 512,
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
      signal: AbortSignal.timeout(15000),
    });

    const gemData = (await gemRes.json().catch(() => ({}))) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      error?: { message?: string };
    };

    const reply =
      gemData?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim() ||
      (isNepali
        ? `नमस्ते! ${orgCtx.organizationName} मा स्वागत छ। कृपया आफ्नो प्रश्न अलि स्पष्ट लेख्नुहोस्, म सहयोग गर्न तयार छु।`
        : `Hello! Welcome to ${orgCtx.organizationName}. Could you please clarify your question?`);

    void syncWidgetInteractionToCrm({
      organizationId: orgCtx.organizationId,
      sessionId: body.sessionId,
      channel: 'CHAT',
      visitorName: body.visitorName,
      visitorContact: body.visitorContact,
      question: userMessage,
      answer: reply,
      engineUsed: 'Nexus AI Engine (Chat)',
    })
      .then((callId) => deductOrgWidgetCredits(orgCtx.organizationId, callId))
      .catch(() => {});

    return NextResponse.json({
      reply,
      engine: 'Nexus AI Engine',
      syncedToCrm: true,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Chat processing error' },
      { status: 500 }
    );
  }
}
