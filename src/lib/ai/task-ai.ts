import { resolveEngineConfig, type ResolvedEngineConfig } from '@/lib/ai/resolveEngine';
import { getGoogleAuthHeaders } from '@/lib/ai/googleAuth';
import type { TaskAiProtocol } from '@/lib/ai/presets';
import { TASK_AI_CATEGORY } from '@/lib/ai/voice-engine';

export interface TaskAiMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface TaskAiRequest {
  organizationId?: string;
  systemPrompt?: string;
  messages: TaskAiMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
  override?: {
    baseUrl: string;
    modelId: string;
    apiKey?: string;
    provider?: string;
    authType?: string | null;
    authHeaderName?: string | null;
    customHeadersJson?: string | null;
    protocol?: TaskAiProtocol;
  };
}

export interface TaskAiResult {
  ok: boolean;
  text: string;
  model: string;
  protocol: TaskAiProtocol;
  provider: string;
  latencyMs: number;
  status?: number;
  error?: string;
}

export function inferTaskAiProtocol(
  baseUrl?: string | null,
  explicit?: string | null
): TaskAiProtocol {
  const upper = String(explicit || '').toUpperCase();
  if (upper === 'ANTHROPIC' || upper === 'GEMINI' || upper === 'OPENAI_COMPATIBLE') {
    return upper;
  }
  const url = String(baseUrl || '').toLowerCase();
  if (url.includes('api.anthropic.com')) return 'ANTHROPIC';
  if (url.includes('generativelanguage.googleapis.com')) return 'GEMINI';
  return 'OPENAI_COMPATIBLE';
}

export function parseCustomHeaders(
  raw?: string | Record<string, string> | null
): Record<string, string> {
  if (!raw) return {};
  const obj =
    typeof raw === 'string'
      ? (() => {
          try {
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
              ? (parsed as Record<string, unknown>)
              : {};
          } catch {
            return {};
          }
        })()
      : raw;

  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = k.trim();
    if (!key || v === undefined || v === null) continue;
    out[key] = String(v);
  }
  return out;
}

function buildOpenAiChatUrl(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  return `${clean}/chat/completions`;
}

function buildAnthropicMessagesUrl(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/messages')) return clean;
  return `${clean}/messages`;
}

function buildGeminiGenerateUrl(baseUrl: string, modelId: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.includes(':generateContent')) return clean;
  const safeModel = modelId && modelId !== 'default' ? modelId : 'gemini-2.5-flash';
  const base = clean.endsWith('/models') ? clean : `${clean}/models`;
  return `${base}/${encodeURIComponent(safeModel)}:generateContent`;
}

/**
 * Strictly resolves the TASK_AI config for an organization (or global default TASK_AI).
 * Never touches REALTIME / Nexus engine voice credentials.
 */
export async function resolveTaskAiConfig(
  organizationId?: string
): Promise<ResolvedEngineConfig> {
  return resolveEngineConfig(TASK_AI_CATEGORY, { organizationId });
}

export async function runTaskAi(req: TaskAiRequest): Promise<TaskAiResult> {
  const start = Date.now();
  const resolved: ResolvedEngineConfig = req.override
    ? {
        baseUrl: req.override.baseUrl,
        modelId: req.override.modelId,
        apiKey: req.override.apiKey || '',
        provider: req.override.provider || 'Task AI',
        authType: req.override.authType,
        authHeaderName: req.override.authHeaderName,
        customHeadersJson: req.override.customHeadersJson,
      }
    : await resolveTaskAiConfig(req.organizationId);

  const baseUrl = String(resolved.baseUrl || '').trim();
  const model = String(resolved.modelId || '').trim() || 'default';
  const apiKey = String(resolved.apiKey || '').trim();
  const provider = resolved.provider || 'Task AI';

  const customHeaders = {
    ...parseCustomHeaders(resolved.customHeadersJson),
    ...parseCustomHeaders(resolved.headersJson),
  };
  const protocol = inferTaskAiProtocol(
    baseUrl,
    req.override?.protocol || customHeaders['x-nexus-protocol']
  );
  delete customHeaders['x-nexus-protocol'];

  if (!baseUrl) {
    return {
      ok: false,
      text: '',
      model,
      protocol,
      provider,
      latencyMs: Date.now() - start,
      error: 'No TASK_AI Base URL configured for this organization or global catalog.',
    };
  }

  const timeoutMs = req.timeoutMs ?? 20_000;
  const temperature = req.temperature ?? 0.3;
  const maxTokens = req.maxTokens ?? 1024;

  try {
    // 1. Anthropic Claude (/v1/messages)
    if (protocol === 'ANTHROPIC') {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'anthropic-version': customHeaders['anthropic-version'] || '2023-06-01',
        ...customHeaders,
      };
      if (apiKey) {
        const headerName = resolved.authHeaderName || 'x-api-key';
        headers[headerName] = apiKey;
      }

      const res = await fetch(buildAnthropicMessagesUrl(baseUrl), {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model: model === 'default' ? 'claude-3-5-sonnet-latest' : model,
          max_tokens: maxTokens,
          temperature,
          ...(req.systemPrompt ? { system: req.systemPrompt } : {}),
          messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        content?: Array<{ type?: string; text?: string }>;
        model?: string;
        error?: { message?: string };
      };
      const text =
        data.content
          ?.filter((c) => c.type === 'text' && c.text)
          .map((c) => c.text)
          .join('')
          .trim() || '';

      return {
        ok: res.ok && Boolean(text),
        text,
        model: data.model || model,
        protocol,
        provider,
        latencyMs: Date.now() - start,
        status: res.status,
        error: res.ok
          ? text
            ? undefined
            : 'Empty response from Anthropic API.'
          : data.error?.message || `HTTP ${res.status}`,
      };
    }

    // 2. Google Gemini REST (:generateContent)
    if (protocol === 'GEMINI') {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...customHeaders,
      };
      if (apiKey) {
        if (apiKey.trim().startsWith('{')) {
          const { headers: googleAuthHeaders } = await getGoogleAuthHeaders(apiKey);
          Object.assign(headers, googleAuthHeaders);
        } else {
          headers[resolved.authHeaderName || 'x-goog-api-key'] = apiKey;
        }
      }

      const res = await fetch(buildGeminiGenerateUrl(baseUrl, model), {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          ...(req.systemPrompt ? { systemInstruction: { parts: [{ text: req.systemPrompt }] } } : {}),
          contents: req.messages.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
          })),
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
            ...(req.jsonMode ? { responseMimeType: 'application/json' } : {}),
          },
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        error?: { message?: string };
      };
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim() || '';

      return {
        ok: res.ok && Boolean(text),
        text,
        model,
        protocol,
        provider,
        latencyMs: Date.now() - start,
        status: res.status,
        error: res.ok
          ? text
            ? undefined
            : 'Empty response from Gemini API.'
          : data.error?.message || `HTTP ${res.status}`,
      };
    }

    // 3. OpenAI-compatible (FreeAI, OpenAI GPT, xAI Grok, Groq, DeepSeek, Ollama, custom)
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...customHeaders,
    };
    const authType = String(resolved.authType || (apiKey ? 'BEARER_TOKEN' : 'NONE')).toUpperCase();
    if (apiKey && authType !== 'NONE') {
      if (authType === 'API_KEY_HEADER' && resolved.authHeaderName) {
        headers[resolved.authHeaderName] = apiKey;
      } else if (authType === 'BASIC_AUTH') {
        headers['Authorization'] = `Basic ${Buffer.from(apiKey).toString('base64')}`;
      } else {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }
    }

    const openAiMessages = [
      ...(req.systemPrompt ? [{ role: 'system', content: req.systemPrompt }] : []),
      ...req.messages.map((m) => ({ role: m.role, content: m.content })),
    ];

    const res = await fetch(buildOpenAiChatUrl(baseUrl), {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model,
        messages: openAiMessages,
        temperature,
        max_tokens: maxTokens,
        ...(req.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
      model?: string;
      error?: { message?: string } | string;
    };
    const text = data.choices?.[0]?.message?.content?.trim() || '';
    const errMsg =
      typeof data.error === 'string'
        ? data.error
        : data.error?.message || `HTTP ${res.status}`;

    return {
      ok: res.ok && Boolean(text),
      text,
      model: data.model || model,
      protocol,
      provider,
      latencyMs: Date.now() - start,
      status: res.status,
      error: res.ok ? (text ? undefined : 'Empty response from AI server.') : errMsg,
    };
  } catch (err) {
    return {
      ok: false,
      text: '',
      model,
      protocol,
      provider,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Task AI request failed.',
    };
  }
}

export async function pingTaskAi(
  override: NonNullable<TaskAiRequest['override']>
): Promise<TaskAiResult> {
  return runTaskAi({
    override,
    systemPrompt: 'Reply strictly with: OK',
    messages: [{ role: 'user', content: 'ping' }],
    temperature: 0,
    maxTokens: 16,
    timeoutMs: 12_000,
  });
}
