import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, requireSuperAdminMock } = vi.hoisted(() => {
  const prismaMock = {
    conciergeKnowledgeEntry: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  };
  return { prismaMock, requireSuperAdminMock: vi.fn() };
});

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/authorization', () => ({ requireSuperAdmin: requireSuperAdminMock }));

import { GET, POST } from '../src/app/api/admin/concierge/knowledge/route';

beforeEach(() => {
  vi.clearAllMocks();
  requireSuperAdminMock.mockResolvedValue(undefined);
});

describe('/api/admin/concierge/knowledge', () => {
  it('lists the global concierge knowledge entries', async () => {
    prismaMock.conciergeKnowledgeEntry.findMany.mockResolvedValue([{ id: 'entry-1', title: 'About Nexus' }]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([{ id: 'entry-1', title: 'About Nexus' }]);
    expect(prismaMock.conciergeKnowledgeEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: [{ updatedAt: 'desc' }] })
    );
  });

  it('creates global knowledge without requiring an organization', async () => {
    prismaMock.conciergeKnowledgeEntry.create.mockResolvedValue({
      id: 'entry-1',
      title: 'About Nexus',
      content: 'Verified company information.',
    });

    const response = await POST(
      new Request('http://localhost/api/admin/concierge/knowledge', {
        method: 'POST',
        body: JSON.stringify({ title: 'About Nexus', content: 'Verified company information.' }),
      })
    );

    expect(response.status).toBe(201);
    expect(prismaMock.conciergeKnowledgeEntry.create).toHaveBeenCalledWith({
      data: { title: 'About Nexus', content: 'Verified company information.' },
    });
  });

  it('auto-derives a title from content when title is left blank', async () => {
    prismaMock.conciergeKnowledgeEntry.create.mockResolvedValue({
      id: 'entry-2',
      title: 'Welcome to Nexus AI Call',
      content: 'Welcome to Nexus AI Call\nMore details here.',
    });

    const response = await POST(
      new Request('http://localhost/api/admin/concierge/knowledge', {
        method: 'POST',
        body: JSON.stringify({ title: '', content: 'Welcome to Nexus AI Call\nMore details here.' }),
      })
    );

    expect(response.status).toBe(201);
    expect(prismaMock.conciergeKnowledgeEntry.create).toHaveBeenCalledWith({
      data: {
        title: 'Welcome to Nexus AI Call',
        content: 'Welcome to Nexus AI Call\nMore details here.',
      },
    });
  });

  it('rejects empty or oversized knowledge content', async () => {
    const response = await POST(
      new Request('http://localhost/api/admin/concierge/knowledge', {
        method: 'POST',
        body: JSON.stringify({ title: 'Too long', content: 'x'.repeat(50001) }),
      })
    );

    expect(response.status).toBe(400);
    expect(prismaMock.conciergeKnowledgeEntry.create).not.toHaveBeenCalled();
  });
});
