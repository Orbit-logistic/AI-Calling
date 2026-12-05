import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, requireOrganizationMemberMock, MockAuthorizationError } = vi.hoisted(() => {
  class MockAuthorizationError extends Error {
    constructor(message = 'Forbidden') {
      super(message);
      this.name = 'AuthorizationError';
    }
  }

  return {
    MockAuthorizationError,
    requireOrganizationMemberMock: vi.fn(),
    prismaMock: {
      omnichannelConversation: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      omnichannelMessage: {
        create: vi.fn(),
      },
      omnichannelIntegration: {
        findUnique: vi.fn(),
      },
    },
  };
});

vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('../src/lib/authorization', () => ({
  AuthorizationError: MockAuthorizationError,
  requireOrganizationMember: requireOrganizationMemberMock,
}));

import { GET as inboxGet } from '../src/app/api/org/omnichannel/inbox/route';
import { POST as replyPost } from '../src/app/api/org/omnichannel/reply/route';

beforeEach(() => {
  vi.resetAllMocks();
  requireOrganizationMemberMock.mockResolvedValue({
    organizationId: 'org-changu',
    user: { id: 'u1', email: 'staff@changu.gov.np' },
  });
});

describe('Omnichannel per-platform inbox and reply', () => {
  it('filters conversations by platform when ?platform=WHATSAPP is passed', async () => {
    prismaMock.omnichannelConversation.findMany.mockResolvedValue([
      {
        id: 'conv-1',
        platform: 'WHATSAPP',
        contactId: '9779800000001',
        contactName: 'Sita',
        aiStatus: 'AI_ACTIVE',
        lastMessageAt: new Date().toISOString(),
        messages: [{ id: 'm1', senderType: 'CUSTOMER', content: 'Hello', createdAt: new Date().toISOString() }],
      },
    ]);

    const res = await inboxGet(new Request('http://localhost/api/org/omnichannel/inbox?platform=WHATSAPP'));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(prismaMock.omnichannelConversation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-changu', platform: 'WHATSAPP' },
      })
    );
    expect(body.conversations).toHaveLength(1);
  });

  it('returns all conversations when no platform filter is given', async () => {
    prismaMock.omnichannelConversation.findMany.mockResolvedValue([]);

    const res = await inboxGet(new Request('http://localhost/api/org/omnichannel/inbox'));

    expect(res.status).toBe(200);
    expect(prismaMock.omnichannelConversation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-changu' },
      })
    );
  });

  it('saves a human reply and switches conversation to HUMAN_TAKEOVER', async () => {
    prismaMock.omnichannelConversation.findFirst.mockResolvedValue({
      id: 'conv-1',
      organizationId: 'org-changu',
      platform: 'MESSENGER',
      contactId: 'psid-123',
    });
    prismaMock.omnichannelMessage.create.mockResolvedValue({
      id: 'msg-2',
      senderType: 'HUMAN_AGENT',
      content: 'Namaste, how can we help?',
    });

    const res = await replyPost(
      new Request('http://localhost/api/org/omnichannel/reply', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: 'conv-1',
          text: 'Namaste, how can we help?',
          takeover: true,
        }),
      })
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(prismaMock.omnichannelConversation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'conv-1' },
        data: { aiStatus: 'HUMAN_TAKEOVER' },
      })
    );
    expect(prismaMock.omnichannelMessage.create).toHaveBeenCalledWith({
      data: {
        conversationId: 'conv-1',
        senderType: 'HUMAN_AGENT',
        content: 'Namaste, how can we help?',
        status: 'SENT',
      },
    });
  });
});
