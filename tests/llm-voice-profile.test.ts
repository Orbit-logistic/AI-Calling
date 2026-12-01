import { afterEach, describe, expect, it, vi } from 'vitest';

const { voiceProfileFindUniqueMock, resolveEngineConfigMock, googleAuthHeadersMock, knowledgeContextMock } =
  vi.hoisted(() => ({
    voiceProfileFindUniqueMock: vi.fn(),
    resolveEngineConfigMock: vi.fn(),
    googleAuthHeadersMock: vi.fn(),
    knowledgeContextMock: vi.fn(),
  }));

vi.mock('../src/lib/db', () => ({
  prisma: { voiceProfile: { findUnique: voiceProfileFindUniqueMock } },
}));
vi.mock('../src/lib/ai/resolveEngine', () => ({ resolveEngineConfig: resolveEngineConfigMock }));
vi.mock('../src/lib/ai/googleAuth', () => ({ getGoogleAuthHeaders: googleAuthHeadersMock }));
vi.mock('../src/lib/knowledge/urgentNotice', () => ({
  buildOrganizationKnowledgeContext: knowledgeContextMock,
}));

import { POST } from '../src/app/api/proxy/llm/route';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('POST /api/proxy/llm voice tags', () => {
  it('instructs Gemini with the selected tags and separates speech from transcript text', async () => {
    voiceProfileFindUniqueMock.mockResolvedValue({
      voiceCharacter: 'friendly',
      expressiveMode: true,
      selectedAudioTags: ['warmly'],
      stability: 0.4,
      similarityBoost: 0.8,
      styleIntensity: 0.3,
      speed: 1,
      modelId: 'eleven_v3',
    });
    resolveEngineConfigMock.mockResolvedValue({
      provider: 'Gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.0-flash:generateContent',
      modelId: 'gemini-3.0-flash',
      apiKey: 'server-only-key',
    });
    googleAuthHeadersMock.mockResolvedValue({ headers: { Authorization: 'Bearer test' } });
    knowledgeContextMock.mockResolvedValue({ contextText: '' });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '[warmly] Hi [chuckles] there.' }] } }],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(
      new Request('http://localhost/api/proxy/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Hello', organizationId: 'org-1' }),
      })
    );
    const result = await response.json();
    const geminiPayload = JSON.parse(fetchMock.mock.calls[0][1].body as string);

    expect(response.status).toBe(200);
    expect(geminiPayload.systemInstruction.parts[0].text).toContain(
      'Use only these tags sparingly, at most one per reply'
    );
    expect(geminiPayload.systemInstruction.parts[0].text).toContain('[warmly]');
    expect(result).toEqual({ response: 'Hi there.', speechText: '[warmly] Hi there.' });
  });
});
