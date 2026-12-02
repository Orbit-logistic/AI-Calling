import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, requireSuperAdminMock, encryptSecretMock } = vi.hoisted(() => {
  const prismaMock = {
    conciergeProviderConfig: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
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

import { GET, POST } from '../src/app/api/admin/concierge/providers/route';

beforeEach(() => {
  vi.resetAllMocks();
  requireSuperAdminMock.mockResolvedValue(undefined);
  prismaMock.$transaction.mockImplementation(
    (callback: (transaction: typeof prismaMock) => Promise<unknown>) => callback(prismaMock)
  );
});

describe('/api/admin/concierge/providers', () => {
  it('masks encrypted provider keys in the admin response', async () => {
    prismaMock.conciergeProviderConfig.findMany.mockResolvedValue([
      {
        id: 'provider-1',
        category: 'LLM',
        providerName: 'Google Gemini',
        baseUrl: 'https://example.com/generate',
        modelId: 'gemini-3.8-flash',
        encryptedApiKey: 'ciphertext-secret',
        voiceId: null,
        isDefault: true,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const response = await GET();
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result[0]).toMatchObject({ hasApiKey: true, isDefault: true });
    expect(result[0]).not.toHaveProperty('encryptedApiKey');
    expect(JSON.stringify(result)).not.toContain('ciphertext-secret');
  });

  it('explains when provider settings are unavailable because the migration is missing', async () => {
    prismaMock.conciergeProviderConfig.findMany.mockRejectedValue(
      Object.assign(new Error('The table does not exist in the current database.'), { code: 'P2021' })
    );

    const response = await GET();
    const result = await response.json();

    expect(response.status).toBe(503);
    expect(result.error).toContain('Apply the pending Prisma migration');
  });

  it('keeps the form error actionable when saving hits an unapplied migration', async () => {
    encryptSecretMock.mockReturnValue('encrypted-provider-key');
    prismaMock.conciergeProviderConfig.updateMany.mockRejectedValue(
      Object.assign(new Error('The table does not exist in the current database.'), { code: 'P2021' })
    );

    const response = await POST(
      new Request('http://localhost/api/admin/concierge/providers', {
        method: 'POST',
        body: JSON.stringify({
          category: 'LLM',
          providerName: 'Google Gemini',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
          modelId: 'gemini-3.8-flash',
          apiKey: 'plaintext-provider-key',
          isDefault: true,
        }),
      })
    );
    const result = await response.json();

    expect(response.status).toBe(503);
    expect(result.error).toContain('Apply the pending Prisma migration');
  });

  it('encrypts API keys before storing provider configuration', async () => {
    encryptSecretMock.mockReturnValue('encrypted-provider-key');
    prismaMock.conciergeProviderConfig.create.mockResolvedValue({
      id: 'provider-1',
      category: 'LLM',
      providerName: 'Google Gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
      modelId: 'gemini-3.8-flash',
      encryptedApiKey: 'encrypted-provider-key',
      voiceId: null,
      isDefault: true,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const response = await POST(
      new Request('http://localhost/api/admin/concierge/providers', {
        method: 'POST',
        body: JSON.stringify({
          category: 'LLM',
          providerName: 'Google Gemini',
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
          modelId: 'gemini-3.8-flash',
          apiKey: 'plaintext-provider-key',
          isDefault: true,
          isActive: true,
        }),
      })
    );
    const result = await response.json();

    expect(response.status).toBe(201);
    expect(encryptSecretMock).toHaveBeenCalledWith('plaintext-provider-key');
    expect(prismaMock.conciergeProviderConfig.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ encryptedApiKey: 'encrypted-provider-key' }),
      })
    );
    expect(result).not.toHaveProperty('encryptedApiKey');
    expect(JSON.stringify(result)).not.toContain('plaintext-provider-key');
  });

  it('rejects insecure or credential-bearing provider endpoints', async () => {
    const response = await POST(
      new Request('http://localhost/api/admin/concierge/providers', {
        method: 'POST',
        body: JSON.stringify({
          category: 'LLM',
          providerName: 'Unsafe endpoint',
          baseUrl: 'https://example.com/generate?api_key=secret',
          modelId: 'model',
          apiKey: 'secret',
        }),
      })
    );

    expect(response.status).toBe(400);
    expect(encryptSecretMock).not.toHaveBeenCalled();
    expect(prismaMock.conciergeProviderConfig.create).not.toHaveBeenCalled();
  });
});
