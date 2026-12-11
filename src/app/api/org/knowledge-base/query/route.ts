import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import { requireOrganizationMember, withAuth } from '@/lib/authorization';
import { resolveEngineConfig } from '@/lib/ai/resolveEngine';
import { getGoogleAuthHeaders } from '@/lib/ai/googleAuth';
import { buildOrganizationKnowledgeContext } from '@/lib/knowledge/urgentNotice';

function buildLocalGroundedFallback(params: {
  query: string;
  contextText: string;
  urgentNotices: Array<{ title: string; noticeText: string; attachmentName: string | null; attachmentExcerpt: string | null }>;
}): string {
  const q = params.query.toLowerCase();
  const isNepali = /[\u0900-\u097F]/.test(params.query);

  if (params.urgentNotices.length > 0) {
    const active = params.urgentNotices[0];
    const asksNotice =
      q.includes('notice') ||
      q.includes('urgent') ||
      q.includes('today') ||
      q.includes('सूचना') ||
      q.includes('नोटिस') ||
      q.includes('आज');

    if (asksNotice) {
      return isNepali
        ? `📢 सक्रिय अर्जेन्ट नोटिस (${active.title}):\n${active.noticeText}${active.attachmentName ? `\n\n📎 संलग्न फाइल (${active.attachmentName}):\n${(active.attachmentExcerpt || '').slice(0, 500)}` : ''}`
        : `📢 Active Urgent Notice (${active.title}):\n${active.noticeText}${active.attachmentName ? `\n\n📎 Attached File (${active.attachmentName}):\n${(active.attachmentExcerpt || '').slice(0, 500)}` : ''}`;
    }
  }

  if (!params.contextText.trim()) {
    return isNepali
      ? 'अहिले तपाईंको नलेज बेस र अर्जेन्ट नोटिस बोर्डमा कुनै जानकारी थपिएको छैन। कृपया माथि अर्जेन्ट नोटिस वा फाइल अपलोड गर्नुहोस्।'
      : 'No documents or Urgent Notices have been added yet. Please add an Urgent Notice or upload a file above so the AI Bot can answer using it.';
  }

  // Score sentences / sections from urgent notices + KB documents by keyword match
  const tokens = params.query
    .toLowerCase()
    .split(/[\s,?.!।]+/)
    .filter((w) => w.length >= 2);

  const chunks = params.contextText
    .split(/\n{2,}/)
    .map((c) => c.trim())
    .filter((c) => c.length > 12 && !c.startsWith('==='));

  const ranked = chunks
    .map((chunk) => {
      const lc = chunk.toLowerCase();
      let score = 0;
      for (const t of tokens) {
        if (lc.includes(t)) score += 3;
      }
      if (chunk.includes('NOTICE TITLE:') || chunk.includes('NOTICE MESSAGE:')) score += 2;
      return { chunk, score };
    })
    .sort((a, b) => b.score - a.score);

  const best = ranked.filter((r) => r.score > 0).slice(0, 2);
  if (best.length > 0) {
    const excerpt = best.map((b) => b.chunk).join('\n\n');
    return isNepali
      ? `नलेज बेस र अर्जेन्ट नोटिस बोर्ड अनुसार:\n\n${excerpt.slice(0, 900)}`
      : `Based on your Urgent Notice Board & Knowledge Base:\n\n${excerpt.slice(0, 900)}`;
  }

  const firstNotice = params.urgentNotices[0];
  if (firstNotice) {
    return isNepali
      ? `नलेज बेसमा प्रत्यक्ष मेल नदेखिए पनि आजको सक्रिय अर्जेन्ट नोटिस (${firstNotice.title}) यस्तो छ:\n${firstNotice.noticeText}`
      : `Here is today's active Urgent Notice (${firstNotice.title}) from your Knowledge Base:\n${firstNotice.noticeText}`;
  }

  return isNepali
    ? 'नलेज बेसमा यस प्रश्नसँग मेल खाने सन्दर्भ फेला परेन। कृपया थप स्पष्ट शब्द वा अर्जेन्ट नोटिस अपडेट गर्नुहोस्।'
    : 'I could not find an exact match in your Knowledge Base. Try updating the Urgent Notice Board or uploading more detailed documents.';
}

async function queryKnowledgeBaseHandler(req: Request) {
  const user = await requireOrganizationMember();
  if (!user.organizationId) {
    return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
  }

  const body = (await req.json()) as { query?: string; history?: Array<{ role?: string; text?: string }> };
  const query = String(body.query || '').trim();
  if (!query) {
    return NextResponse.json({ error: 'Query is required' }, { status: 400 });
  }

  const { contextText, urgentNotices, allDocsCount } = await buildOrganizationKnowledgeContext(
    user.organizationId
  );

  const systemPrompt = `You are an accurate, helpful AI Assistant connected directly to this organization's Knowledge Base and Urgent Active Notice Board.
- Always check the URGENT ACTIVE NOTICE BOARD first. Urgent Notices can change daily and contain the highest-priority updates for clients.
- Reply in the same language as the user's question (Nepali Devanagari if asked in Nepali, English if asked in English).
- Give clear, direct answers grounded strictly in the provided context. If information is missing from the Knowledge Base, state that clearly.

${contextText || 'No knowledge base documents or urgent notices uploaded yet.'}`;

  try {
    const [config, realtimeNode] = await Promise.all([
      resolveEngineConfig('LLM', { organizationId: user.organizationId }),
      prisma.aIEngineConfig.findFirst({
        where: { category: 'REALTIME', status: 'ACTIVE' },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        select: { apiKey: true },
      }),
    ]);
    const target = `${config.baseUrl || ''} ${config.provider || ''}`.toLowerCase();
    let realtimeApiKey = '';
    if (realtimeNode?.apiKey) {
      try {
        realtimeApiKey = decryptSecret(realtimeNode.apiKey);
      } catch {
        realtimeApiKey = realtimeNode.apiKey;
      }
    }
    const geminiKey =
      config.apiKey ||
      realtimeApiKey ||
      process.env.GEMINI_API_KEY ||
      process.env.RAPIDX_GEMINI_API_KEY ||
      '';
    const useGemini =
      target.includes('gemini') ||
      target.includes('generativelanguage.googleapis.com') ||
      (Boolean(geminiKey) && !process.env.GROQ_API_KEY && !process.env.OPENAI_API_KEY);

    if (useGemini) {
      if (geminiKey) {
        const { headers: googleAuthHeaders } = await getGoogleAuthHeaders(geminiKey);
        const model =
          config.modelId && config.modelId !== 'default' && !config.modelId.includes('live')
            ? config.modelId
            : 'gemini-2.0-flash';
        const endpoint =
          config.baseUrl && config.baseUrl.includes('generativelanguage.googleapis.com')
            ? config.baseUrl
            : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...googleAuthHeaders },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: query }] }],
            generationConfig: { temperature: 0.3 },
          }),
        });
        const data = (await response.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const replyText =
          data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '';
        if (response.ok && replyText) {
          return NextResponse.json({
            answer: replyText,
            source: 'gemini-rag',
            urgentNoticeActive: urgentNotices.length > 0,
            allDocsCount,
          });
        }
      }
    }

    const useOpenAI = target.includes('openai');
    const apiKey =
      config.apiKey ||
      (useOpenAI ? process.env.OPENAI_API_KEY : process.env.GROQ_API_KEY) ||
      '';
    if (apiKey) {
      const endpoint =
        config.baseUrl ||
        (useOpenAI ? 'https://api.openai.com/v1/chat/completions' : 'https://api.groq.com/openai/v1/chat/completions');
      const model =
        config.modelId && config.modelId !== 'default'
          ? config.modelId
          : useOpenAI
            ? 'gpt-4o-mini'
            : 'llama-3.3-70b-versatile';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: query },
          ],
          temperature: 0.3,
        }),
      });
      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const answer = data?.choices?.[0]?.message?.content?.trim() || '';
      if (response.ok && answer) {
        return NextResponse.json({
          answer,
          source: useOpenAI ? 'openai-rag' : 'groq-rag',
          urgentNoticeActive: urgentNotices.length > 0,
          allDocsCount,
        });
      }
    }
  } catch (err) {
    console.warn('[KB Query] LLM call skipped/fallback used:', err);
  }

  // Grounded KB & Urgent Notice Board fallback when external LLM key is not set
  return NextResponse.json({
    answer: buildLocalGroundedFallback({ query, contextText, urgentNotices }),
    source: 'kb-grounded-index',
    urgentNoticeActive: urgentNotices.length > 0,
    allDocsCount,
  });
}

export const POST = withAuth(queryKnowledgeBaseHandler);
