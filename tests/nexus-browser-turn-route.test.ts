/**
 * Integration: the Voice Agent Call Simulator's Nexus engine route, end to end over a real
 * WebSocket (stand-in realtime server speaking the Live protocol) and real Postgres.
 * Only the Super Admin check is mocked. Skipped when DATABASE_URL is not set.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';
import type { AddressInfo } from 'net';

vi.mock('../src/lib/authorization', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/authorization')>()),
  requireSuperAdmin: vi.fn(async () => ({ role: 'SUPER_ADMIN' })),
}));

import { prisma } from '../src/lib/db';
import { encryptSecret } from '../src/lib/encryption';
import { GET, POST } from '../src/app/api/admin/ai-engines/realtime-turn/route';

type Setup = { model: string; generationConfig: { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: string } } } }; systemInstruction: { parts: { text: string }[] } };
type Seen = { url: string; setup?: Setup; texts: string[]; audioBytes: number; streamEnded: boolean };

const TAG = `nexus-turn-${Date.now()}`;
const sessions: Seen[] = [];
let server: WebSocketServer;
let orgId = '';
let nodeId = '';

function reply(ws: WebSocket, transcript: string, userText?: string) {
  if (userText) ws.send(JSON.stringify({ serverContent: { inputTranscription: { text: userText } } }));
  const pcm = Buffer.from(new Int16Array(4800).fill(900).buffer).toString('base64'); // 200 ms @ 24 kHz
  ws.send(JSON.stringify({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm } }] }, outputTranscription: { text: transcript } } }));
  ws.send(JSON.stringify({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm } }] }, turnComplete: true } }));
}

const call = (body: unknown) =>
  POST(new Request('http://localhost/api/admin/ai-engines/realtime-turn', { method: 'POST', body: JSON.stringify(body) }));
const availability = async (org: string) =>
  (await (await GET(new Request(`http://localhost/api/admin/ai-engines/realtime-turn?organizationId=${org}`))).json()) as { available: boolean };

describe.skipIf(!process.env.DATABASE_URL)('Simulator on the Nexus engine (real ws + Postgres)', () => {
  beforeAll(async () => {
    server = new WebSocketServer({ port: 0 });
    server.on('connection', (ws, req) => {
      const seen: Seen = { url: req.url || '', texts: [], audioBytes: 0, streamEnded: false };
      sessions.push(seen);
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.setup) {
          seen.setup = msg.setup;
          ws.send(JSON.stringify({ setupComplete: {} }));
        } else if (msg.clientContent) {
          seen.texts.push(msg.clientContent.turns[0].parts[0].text);
          reply(ws, 'Namaste, Acme ma swagat chha');
        } else if (msg.realtimeInput?.audio) {
          seen.audioBytes += Buffer.from(msg.realtimeInput.audio.data, 'base64').length;
        } else if (msg.realtimeInput?.audioStreamEnd) {
          seen.streamEnded = true;
          reply(ws, 'Office das baje khulchha', 'office kati baje khulchha');
        }
      });
    });
    process.env.RAPIDX_LIVE_ENDPOINT = `ws://127.0.0.1:${(server.address() as AddressInfo).port}`;
    delete process.env.GEMINI_API_KEY;
    delete process.env.RAPIDX_GEMINI_API_KEY;

    // Global Nexus engine node + this client's assignment, exactly as Admin > AI Engines saves them.
    const org = await prisma.organization.create({ data: { name: `${TAG} Acme` } });
    orgId = org.id;
    const node = await prisma.aIEngineConfig.create({
      data: {
        category: 'REALTIME', providerType: 'PRECONFIGURED', providerName: `${TAG} Nexus`, baseUrl: 'nexus://realtime',
        authType: 'API_KEY_HEADER', apiKey: encryptSecret('node-secret'), modelId: 'live-model-x', voiceId: 'Puck', status: 'ACTIVE',
      },
    });
    nodeId = node.id;
    await prisma.organizationAiNode.create({
      data: { organizationId: orgId, nodeType: 'REALTIME', nodeName: `${TAG} Nexus`, baseUrl: 'nexus://realtime', encryptedAuthToken: encryptSecret('node-secret') },
    });
  });

  afterAll(async () => {
    await prisma.aIEngineConfig.deleteMany({ where: { providerName: { startsWith: TAG } } });
    await prisma.organization.deleteMany({ where: { name: { startsWith: TAG } } });
    await prisma.$disconnect();
    server.close();
    delete process.env.RAPIDX_LIVE_ENDPOINT;
  });

  it('reports the Nexus engine as available for the client', async () => {
    expect(await availability(orgId)).toEqual({ available: true });
  });

  it("speaks the greeting with the node's key, model and voice, and returns playable WAV", async () => {
    const res = await call({ organizationId: orgId, greeting: 'नमस्ते, Acme मा स्वागत छ' });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.agentText).toBe('Namaste, Acme ma swagat chha');
    const wav = Buffer.from(body.audioWavBase64, 'base64');
    expect(wav.subarray(0, 4).toString()).toBe('RIFF');
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.length).toBe(44 + 9600 * 2);

    const s = sessions[sessions.length - 1];
    expect(s.url).toContain('key=node-secret'); // decrypted from the saved node
    expect(s.setup!.model).toBe('models/live-model-x');
    expect(s.setup!.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe('Puck');
    expect(s.setup!.systemInstruction.parts[0].text).toContain(`${TAG} Acme`);
    expect(s.texts[0]).toContain('नमस्ते, Acme मा स्वागत छ');
  });

  it("sends the caller's recorded speech and returns the model's spoken answer with both transcripts", async () => {
    const pcm = Buffer.from(new Int16Array(24000).fill(700).buffer); // 1.5 s @ 16 kHz
    const res = await call({
      organizationId: orgId,
      audioPcm16kBase64: pcm.toString('base64'),
      history: [{ role: 'agent', text: 'Namaste' }],
    });
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, userText: 'office kati baje khulchha', agentText: 'Office das baje khulchha' });
    const s = sessions[sessions.length - 1];
    expect(s.audioBytes).toBe(pcm.length + 16000 * 2); // speech + 1 s trailing silence
    expect(s.streamEnded).toBe(true);
    expect(s.setup!.systemInstruction.parts[0].text).toContain('You: Namaste');
  });

  it('says clearly when no Nexus engine is set up, so the simulator uses the classic pipeline', async () => {
    await prisma.aIEngineConfig.update({ where: { id: nodeId }, data: { status: 'INACTIVE' } });
    await prisma.organizationAiNode.updateMany({ where: { organizationId: orgId }, data: { encryptedAuthToken: null } });
    expect(await availability(orgId)).toEqual({ available: false });
    const res = await call({ organizationId: orgId, greeting: 'hi' });
    expect(res.status).toBe(409);
  });
});
