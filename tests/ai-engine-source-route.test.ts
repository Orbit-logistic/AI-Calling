import { afterEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, requireSuperAdminMock, encryptSecretMock } = vi.hoisted(() => {
  const prismaMock = {
    aIEngineConfig: {
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    organizationAiNode: {
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    organizationSipTrunk: {
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return {
    prismaMock,
    requireSuperAdminMock: vi.fn(),
    encryptSecretMock: vi.fn(),
  };
});

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/authorization', () => ({ requireSuperAdmin: requireSuperAdminMock }));
vi.mock('../src/lib/encryption', () => ({ encryptSecret: encryptSecretMock }));

import { DELETE, PATCH } from '../src/app/api/admin/ai-engines/[id]/route';

const existingNode = {
  id: 'node-1',
  category: 'TTS',
  providerName: 'ElevenLabs TTS',
  baseUrl: 'https://api.elevenlabs.io/v1/text-to-speech',
  modelId: 'eleven_multilingual_v2',
  apiKey: 'encrypted-old-key',
  isDefault: false,
};

afterEach(() => {
  vi.clearAllMocks();
});

describe('/api/admin/ai-engines/[id]', () => {
  it('updates the engine and existing organization bindings without replacing a blank key', async () => {
    prismaMock.aIEngineConfig.findUnique.mockResolvedValue(existingNode);
    prismaMock.aIEngineConfig.update.mockResolvedValue({
      ...existingNode,
      providerName: 'ElevenLabs Office Voice',
    });
    prismaMock.organizationAiNode.updateMany.mockResolvedValue({ count: 2 });
    prismaMock.$transaction.mockImplementation(async (callback) => callback(prismaMock));

    const response = await PATCH(
      new Request('http://localhost/api/admin/ai-engines/node-1', {
        method: 'PATCH',
        body: JSON.stringify({
          providerName: 'ElevenLabs Office Voice',
          category: 'TTS',
          baseUrl: existingNode.baseUrl,
          modelId: existingNode.modelId,
          apiKey: '',
        }),
      }),
      { params: Promise.resolve({ id: 'node-1' }) }
    );

    expect(response.status).toBe(200);
    expect(prismaMock.aIEngineConfig.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'node-1' },
        data: expect.not.objectContaining({ apiKey: expect.anything() }),
      })
    );
    expect(prismaMock.organizationAiNode.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          nodeType: 'TTS',
          nodeName: 'ElevenLabs TTS',
          baseUrl: existingNode.baseUrl,
        },
        data: expect.objectContaining({
          nodeName: 'ElevenLabs Office Voice',
          encryptedAuthToken: 'encrypted-old-key',
        }),
      })
    );
  });

  it('encrypts a replacement API key before updating the source', async () => {
    prismaMock.aIEngineConfig.findUnique.mockResolvedValue(existingNode);
    prismaMock.aIEngineConfig.update.mockResolvedValue({
      ...existingNode,
      apiKey: 'encrypted-new-key',
    });
    prismaMock.organizationAiNode.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.$transaction.mockImplementation(async (callback) => callback(prismaMock));
    encryptSecretMock.mockReturnValue('encrypted-new-key');

    await PATCH(
      new Request('http://localhost/api/admin/ai-engines/node-1', {
        method: 'PATCH',
        body: JSON.stringify({
          providerName: existingNode.providerName,
          category: existingNode.category,
          baseUrl: existingNode.baseUrl,
          modelId: existingNode.modelId,
          apiKey: 'new-api-key',
        }),
      }),
      { params: Promise.resolve({ id: 'node-1' }) }
    );

    expect(encryptSecretMock).toHaveBeenCalledWith('new-api-key');
    expect(prismaMock.aIEngineConfig.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ apiKey: 'encrypted-new-key' }),
      })
    );
  });

  it('deletes the source and removes organization and SIP trunk references', async () => {
    prismaMock.aIEngineConfig.findUnique.mockResolvedValue(existingNode);
    prismaMock.organizationAiNode.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.organizationSipTrunk.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.aIEngineConfig.delete.mockResolvedValue(existingNode);
    prismaMock.$transaction.mockImplementation((operations) => Promise.all(operations));

    const response = await DELETE(
      new Request('http://localhost/api/admin/ai-engines/node-1', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'node-1' }) }
    );
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result).toMatchObject({ success: true, removedAssignments: 4, deletedId: 'node-1' });
    expect(prismaMock.organizationSipTrunk.updateMany).toHaveBeenCalledTimes(3);
    expect(prismaMock.aIEngineConfig.delete).toHaveBeenCalledWith({ where: { id: 'node-1' } });
  });
});
