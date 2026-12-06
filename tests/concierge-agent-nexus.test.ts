import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  prismaMock,
  requireSuperAdminMock,
  runNexusVoiceTurnMock,
  fetchMock,
} = vi.hoisted(() => ({
  prismaMock: {
    conciergeKnowledgeEntry: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    conciergeProviderConfig: {
      findFirst: vi.fn(),
    },
    aIEngineConfig: {
      findFirst: vi.fn(),
    },
    organizationAiNode: {
      findFirst: vi.fn(),
    },
    conciergeEnquiry: {
      create: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  },
  requireSuperAdminMock: vi.fn(),
  runNexusVoiceTurnMock: vi.fn(),
  fetchMock: vi.fn(),
}));

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/authorization', () => ({
  requireSuperAdmin: requireSuperAdminMock,
}));
vi.mock('../src/lib/encryption', () => ({
  decryptSecret: (val: string) => val.replace(/^enc:/, ''),
  encryptSecret: (val: string) => `enc:${val}`,
}));
vi.mock('../src/lib/ai/concierge-nexus-voice', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/ai/concierge-nexus-voice')>();
  return {
    ...actual,
    runNexusEngineVoiceTurn: runNexusVoiceTurnMock,
  };
});

import { POST as kbPost } from '../src/app/api/admin/concierge/knowledge/route';
import { POST as publicConciergePost, GET as publicConciergeGet } from '../src/app/api/public/concierge/route';
import { GET as enquiriesGet } from '../src/app/api/admin/concierge/enquiries/route';
import { PATCH as enquiryPatch } from '../src/app/api/admin/concierge/enquiries/[id]/route';
import { encodePcmToWav } from '../src/lib/ai/concierge-nexus-voice';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  requireSuperAdminMock.mockResolvedValue(undefined);
  prismaMock.conciergeProviderConfig.findFirst.mockResolvedValue(null);
  prismaMock.conciergeKnowledgeEntry.findMany.mockResolvedValue([
    {
      id: 'kb-1',
      title: 'Nepal Call Rate',
      content: 'Voice call and messaging cost Rs 8 per minute in Nepal.',
      sourceType: 'TEXT',
      sourceUrl: null,
      fileName: null,
    },
  ]);
  prismaMock.aIEngineConfig.findFirst.mockImplementation(async ({ where }: { where?: { category?: string } }) => {
    if (where?.category === 'REALTIME') {
      return {
        id: 'nexus-1',
        category: 'REALTIME',
        providerName: 'Nexus engine',
        baseUrl: 'nexus://realtime',
        modelId: 'default',
        voiceId: 'Kore',
        apiKey: 'enc:test-gemini-key',
      };
    }
    return null;
  });
  prismaMock.conciergeEnquiry.create.mockResolvedValue({ id: 'enq-1' });
});

describe('AI Agent Space, Nexus Engine Voice/Chat, File/URL KB & Enquiries', () => {
  it('indexes an attached document file in Admin Concierge Knowledge Base', async () => {
    prismaMock.conciergeKnowledgeEntry.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'kb-file-1',
      ...data,
    }));

    const form = new FormData();
    form.append('title', 'Service Guide');
    form.append('file', new File(['नेक्सस कल र मेसेज प्रति मिनेट रू ८ पर्छ।'], 'guide.txt', { type: 'text/plain' }));

    const res = await kbPost(
      new Request('http://localhost/api/admin/concierge/knowledge', {
        method: 'POST',
        body: form,
      }),
    );

    expect(res.status).toBe(201);
    expect(prismaMock.conciergeKnowledgeEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        title: 'Service Guide',
        sourceType: 'FILE',
        fileName: 'guide.txt',
        content: expect.stringContaining('रू ८'),
      }),
    });
  });

  it('fetches and indexes a public web link URL into Admin Concierge Knowledge Base', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html><head><title>Nexus Pricing</title></head><body><h1>Plans</h1><p>Call rate Rs 8/min</p></body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
    );
    prismaMock.conciergeKnowledgeEntry.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'kb-url-1',
      ...data,
    }));

    const res = await kbPost(
      new Request('http://localhost/api/admin/concierge/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://nexusaicall.com/pricing' }),
      }),
    );

    expect(res.status).toBe(201);
    expect(prismaMock.conciergeKnowledgeEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        title: 'Nexus Pricing',
        sourceType: 'URL',
        sourceUrl: 'https://nexusaicall.com/pricing',
        content: expect.stringContaining('Call rate Rs 8/min'),
      }),
    });
  });

  it('reports nexusEngineConnected on GET /api/public/concierge', async () => {
    const res = await publicConciergeGet();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      ok: true,
      nexusEngineConnected: true,
      voiceReady: true,
      engineLabel: 'Nexus engine',
    });
  });

  it('uses Nexus engine for multilingual chat queries and logs ConciergeEnquiry', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: 'नेक्ससमा कल र मेसेज प्रति मिनेट रू ८ पर्छ।' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await publicConciergePost(
      new Request('http://localhost/api/public/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'chat',
          sessionId: 'sess-np-1',
          visitorName: 'Sita',
          visitorContact: '9800000001',
          message: 'कल को रेट कति हो?',
        }),
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.reply).toContain('रू ८');
    expect(json.engineLabel).toBe('Nexus engine');
    expect(prismaMock.conciergeEnquiry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        sessionId: 'sess-np-1',
        channel: 'CHAT',
        language: 'ne',
        visitorName: 'Sita',
        visitorContact: '9800000001',
        question: 'कल को रेट कति हो?',
        engineUsed: 'Nexus engine',
      }),
    });
  });

  it('routes Lets Talk WAV audio through Nexus engine and logs VOICE enquiry', async () => {
    runNexusVoiceTurnMock.mockResolvedValue({
      ok: true,
      inputTranscript: 'तपाईंको सेवा बारे बताउनुहोस्',
      outputTranscript: 'नेक्सस AI ले तपाईंको व्यवसायका कल र च्याट २४ सै घण्टा सम्हाल्छ।',
      audioBase64: 'UklGRg==',
      mimeType: 'audio/wav',
    });

    const pcm = new Int16Array(1600);
    const wavBuf = encodePcmToWav(pcm, 16000);
    const form = new FormData();
    form.append('file', new File([new Uint8Array(wavBuf)], 'query.wav', { type: 'audio/wav' }));
    form.append('sessionId', 'sess-voice-1');

    const res = await publicConciergePost(
      new Request('http://localhost/api/public/concierge', {
        method: 'POST',
        body: form,
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      transcript: 'तपाईंको सेवा बारे बताउनुहोस्',
      reply: 'नेक्सस AI ले तपाईंको व्यवसायका कल र च्याट २४ सै घण्टा सम्हाल्छ।',
      audioBase64: 'UklGRg==',
      engineLabel: 'Nexus engine',
    });
    expect(prismaMock.conciergeEnquiry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        sessionId: 'sess-voice-1',
        channel: 'VOICE',
        language: 'ne',
        engineUsed: 'Nexus engine',
      }),
    });
  });

  it('lists and updates client enquiries in Super Admin panel', async () => {
    prismaMock.conciergeEnquiry.findMany.mockResolvedValue([{ id: 'enq-1', question: 'Price?', status: 'NEW' }]);
    prismaMock.conciergeEnquiry.count.mockResolvedValue(1);
    prismaMock.conciergeEnquiry.findUnique.mockResolvedValue({ id: 'enq-1', status: 'NEW' });
    prismaMock.conciergeEnquiry.update.mockResolvedValue({ id: 'enq-1', status: 'CONTACTED' });

    const listRes = await enquiriesGet(new Request('http://localhost/api/admin/concierge/enquiries?status=NEW'));
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.enquiries).toHaveLength(1);

    const patchRes = await enquiryPatch(
      new Request('http://localhost/api/admin/concierge/enquiries/enq-1', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CONTACTED', adminNotes: 'Called on WhatsApp' }),
      }),
      { params: Promise.resolve({ id: 'enq-1' }) },
    );
    expect(patchRes.status).toBe(200);
    expect(prismaMock.conciergeEnquiry.update).toHaveBeenCalledWith({
      where: { id: 'enq-1' },
      data: { status: 'CONTACTED', adminNotes: 'Called on WhatsApp' },
    });
  });
});
