import { NextResponse } from 'next/server';
import { resolveEngineConfig } from '@/lib/ai/resolveEngine';
import { getGoogleAuthHeaders } from '@/lib/ai/googleAuth';
import { buildOrganizationKnowledgeContext } from '@/lib/knowledge/urgentNotice';
import { prisma } from '@/lib/db';
import {
  filterVoiceAudioTags,
  stripVoiceAudioTags,
  VOICE_CHARACTERS,
  voiceProfileFromRecord,
  type VoiceProfile,
} from '@/lib/ai/voice-profile';

function isGeminiEndpoint(url?: string | null, provider?: string | null): boolean {
  const target = `${url || ''} ${provider || ''}`.toLowerCase();
  return target.includes('generativelanguage.googleapis.com') || target.includes('gemini');
}

function isDialogflowEndpoint(url?: string | null, provider?: string | null): boolean {
  const target = `${url || ''} ${provider || ''}`.toLowerCase();
  return target.includes('dialogflow.googleapis.com') || target.includes('dialogflow');
}

function isOpenAIEndpoint(url?: string | null, provider?: string | null): boolean {
  const target = `${url || ''} ${provider || ''}`.toLowerCase();
  return target.includes('api.openai.com') || target.includes('openai');
}

function formatAgentResponse(text: string, profile: VoiceProfile | null) {
  const speechText = filterVoiceAudioTags(
    text,
    profile?.audioTags || [],
    Boolean(profile?.expressiveMode)
  );
  return { response: stripVoiceAudioTags(speechText), speechText };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { prompt, history, knowledgeContext, organizationId } = body;

    const callerSuppliedKb = typeof knowledgeContext === 'string' ? knowledgeContext.trim() : '';
    const MAX_LLM_KB_CHARS = 12000;
    let liveOrgKnowledge = '';
    let voiceProfile: VoiceProfile | null = null;
    if (organizationId && typeof organizationId === 'string') {
      if (callerSuppliedKb) {
        const savedVoiceProfile = await prisma.voiceProfile.findUnique({ where: { organizationId } });
        voiceProfile = voiceProfileFromRecord(savedVoiceProfile);
      } else {
        const [kbData, savedVoiceProfile] = await Promise.all([
          buildOrganizationKnowledgeContext(organizationId),
          prisma.voiceProfile.findUnique({ where: { organizationId } }),
        ]);
        liveOrgKnowledge = String(kbData.contextText || '').slice(0, MAX_LLM_KB_CHARS);
        voiceProfile = voiceProfileFromRecord(savedVoiceProfile);
      }
    }

    const mergedKnowledge = callerSuppliedKb
      ? callerSuppliedKb.slice(0, MAX_LLM_KB_CHARS)
      : liveOrgKnowledge;
    const recentHistory = Array.isArray(history) ? history.slice(-8) : [];
    const audioTagGuidance =
      voiceProfile?.expressiveMode && voiceProfile.audioTags.length > 0
        ? `Use only these tags sparingly, at most one per reply, placed before the sentence they modify: ${voiceProfile.audioTags.map((tag) => `[${tag}]`).join(', ')}.`
        : 'Do not use any audio tags in your replies.';
    const selectedCharacter = VOICE_CHARACTERS.find(
      (character) => character.id === voiceProfile?.character
    );
    const voiceCharacterGuidance = selectedCharacter
      ? `Use the ${selectedCharacter.label} voice character in your wording and delivery.`
      : '';

    // Construct System Prompt with Urgent Notice Board & Knowledge Base
    const systemPrompt = `You are a warm, friendly, professional AI receptionist. ${voiceCharacterGuidance} Start every reply with a short, natural acknowledgement in the caller's language; vary it naturally instead of repeating the same phrase. You MUST reply in the Nepali language (Devanagari script) unless the caller speaks English. Keep answers clear, conversational, and concise, as if speaking naturally to a caller. Do not use Markdown, headings, bullets, asterisks, hashtags, or decorative symbols because replies are spoken aloud. ${audioTagGuidance} Whenever the caller asks about today's notices, announcements, schedules, rules, or updates, check URGENT ACTIVE NOTICE BOARD first and answer using that exact information. If the caller asks to speak to a human agent or specific department extension, include [TRANSFER:EXT] at the end (for example [TRANSFER:100]).
    
${mergedKnowledge}`;

    const config = await resolveEngineConfig('LLM', body);

    // Google Dialogflow ES / CX
    if (isDialogflowEndpoint(config.baseUrl, config.provider)) {
      const cred = config.apiKey || process.env.GOOGLE_CLOUD_API_KEY || '';
      const { headers: googleAuthHeaders, projectId } = await getGoogleAuthHeaders(cred);

      if (!projectId && !config.baseUrl.includes('/projects/')) {
        throw new Error('Dialogflow requires a Google Service Account JSON containing project_id');
      }

      const sessionId = organizationId || 'default-session';
      const endpoint = config.baseUrl.includes(':detectIntent')
        ? config.baseUrl
        : `https://dialogflow.googleapis.com/v2/projects/${projectId}/agent/sessions/${sessionId}:detectIntent`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...googleAuthHeaders,
        },
        body: JSON.stringify({
          queryInput: {
            text: {
              text: stripVoiceAudioTags(String(prompt || '')),
              languageCode: config.modelId && config.modelId !== 'default' ? config.modelId : 'ne',
            },
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error?.message || 'Failed to detect intent via Google Dialogflow');
      }

      const fulfillment =
        data?.queryResult?.fulfillmentText ||
        data?.queryResult?.responseMessages
          ?.map((m: { text?: { text?: string[] } }) => (m.text?.text || []).join(' '))
          .join(' ') ||
        '';

      return NextResponse.json(formatAgentResponse(
        fulfillment || 'माफ गर्नुहोस्, मैले बुझ्न सकिन।',
        voiceProfile
      ));
    }

    const useGemini =
      isGeminiEndpoint(config.baseUrl, config.provider) ||
      (!config.baseUrl && !!process.env.GEMINI_API_KEY && !process.env.GROQ_API_KEY && !process.env.OPENAI_API_KEY);

    if (useGemini) {
      const geminiKey = config.apiKey || process.env.GEMINI_API_KEY || '';
      const model =
        config.modelId && config.modelId !== 'default' ? config.modelId : 'gemini-2.5-flash';

      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
      if (recentHistory.length > 0) {
        for (const msg of recentHistory) {
          contents.push({
            role: msg.role === 'agent' ? 'model' : 'user',
            parts: [{ text: stripVoiceAudioTags(String(msg.text || '')) }],
          });
        }
      }
      contents.push({ role: 'user', parts: [{ text: stripVoiceAudioTags(String(prompt || '')) }] });

      const callGroqFallback = async () => {
        if (!process.env.GROQ_API_KEY) return null;
        const messages = [{ role: 'system', content: systemPrompt }];
        if (recentHistory.length > 0) {
          recentHistory.forEach((msg: { role?: string; text?: string }) => {
            messages.push({
              role: msg.role === 'agent' ? 'assistant' : 'user',
              content: stripVoiceAudioTags(String(msg.text || '')),
            });
          });
        }
        messages.push({ role: 'user', content: stripVoiceAudioTags(String(prompt || '')) });

        const fallbackResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          },
          body: JSON.stringify({
            model: 'openai/gpt-oss-20b',
            messages,
            temperature: 0.5,
          }),
        });
        const fallbackData = await fallbackResponse.json();
        if (fallbackResponse.ok) {
          const fallbackReply = String(fallbackData.choices?.[0]?.message?.content || '').trim();
          if (fallbackReply) {
            return NextResponse.json(formatAgentResponse(fallbackReply, voiceProfile));
          }
        }
        return null;
      };

      let googleAuthHeaders: Record<string, string>;
      try {
        const authResult = await getGoogleAuthHeaders(
          geminiKey,
          ['https://www.googleapis.com/auth/cloud-platform', 'https://www.googleapis.com/auth/generative-language']
        );
        googleAuthHeaders = authResult.headers;
      } catch (authErr) {
        const groqRes = await callGroqFallback();
        if (groqRes) return groqRes;
        throw authErr;
      }

      const endpoint =
        config.baseUrl && config.baseUrl.includes('generativelanguage.googleapis.com')
          ? config.baseUrl
          : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

      const supportsThinkingConfig = /2\.5|3\./i.test(model);
      const generationConfig: Record<string, unknown> = {
        temperature: 0.45,
        maxOutputTokens: 250,
      };
      if (supportsThinkingConfig) {
        generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }

      const requestBody = JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents,
        generationConfig,
      });

      let activeModel = model;
      let response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...googleAuthHeaders,
        },
        body: requestBody,
      });
      let data = await response.json();

      if (!response.ok && response.status === 404 && model !== 'gemini-2.5-flash') {
        activeModel = 'gemini-2.5-flash';
        const retryEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`;
        response = await fetch(retryEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...googleAuthHeaders,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig: {
              temperature: 0.45,
              maxOutputTokens: 250,
              thinkingConfig: { thinkingBudget: 0 },
            },
          }),
        });
        data = await response.json();
      }

      if (!response.ok) {
        const geminiError = String(data.error?.message || 'Failed to generate response from Google Gemini');
        const groqRes = await callGroqFallback();
        if (groqRes) return groqRes;
        throw new Error(geminiError);
      }

      const replyText =
        data?.candidates?.[0]?.content?.parts
          ?.map((part: { text?: string }) => part.text || '')
          .join('')
          .trim() || '';

      if (!replyText) {
        throw new Error('Empty response returned by Google Gemini');
      }

      const um = data?.usageMetadata || {};
      const resHeaders = new Headers();
      if (um.promptTokenCount !== undefined) resHeaders.set('x-nexus-prompt-tokens', String(um.promptTokenCount));
      const outTok = um.candidatesTokenCount ?? um.responseTokenCount;
      if (outTok !== undefined) resHeaders.set('x-nexus-output-tokens', String(outTok));
      if (um.totalTokenCount !== undefined) resHeaders.set('x-nexus-total-tokens', String(um.totalTokenCount));
      resHeaders.set('x-nexus-llm-model', activeModel);

      return NextResponse.json(formatAgentResponse(replyText, voiceProfile), { headers: resHeaders });
    }

    // OpenAI or Groq (OpenAI-compatible chat completions)
    const messages = [{ role: 'system', content: systemPrompt }];

    if (recentHistory.length > 0) {
      recentHistory.forEach((msg: { role?: string; text?: string }) => {
        messages.push({
          role: msg.role === 'agent' ? 'assistant' : 'user',
          content: stripVoiceAudioTags(String(msg.text || '')),
        });
      });
    }

    messages.push({ role: 'user', content: stripVoiceAudioTags(String(prompt || '')) });

    const useOpenAI = isOpenAIEndpoint(config.baseUrl, config.provider);
    const endpoint =
      config.baseUrl ||
      (useOpenAI ? 'https://api.openai.com/v1/chat/completions' : 'https://api.groq.com/openai/v1/chat/completions');
    const apiKey =
      config.apiKey ||
      (useOpenAI ? process.env.OPENAI_API_KEY : process.env.GROQ_API_KEY) ||
      '';
    const model =
      config.modelId && config.modelId !== 'default'
        ? config.modelId
        : useOpenAI
          ? 'gpt-4o-mini'
          : 'openai/gpt-oss-20b';

    if (!apiKey) {
      throw new Error(`${useOpenAI ? 'OpenAI' : 'Groq'} API key is not configured`);
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.5,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || 'Failed to generate response');
    }

    const usage = data?.usage || {};
    const resHeaders = new Headers();
    if (usage.prompt_tokens !== undefined) resHeaders.set('x-nexus-prompt-tokens', String(usage.prompt_tokens));
    if (usage.completion_tokens !== undefined) resHeaders.set('x-nexus-output-tokens', String(usage.completion_tokens));
    if (usage.total_tokens !== undefined) resHeaders.set('x-nexus-total-tokens', String(usage.total_tokens));
    resHeaders.set('x-nexus-llm-model', model);

    return NextResponse.json(formatAgentResponse(String(data.choices[0].message.content || ''), voiceProfile), {
      headers: resHeaders,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
