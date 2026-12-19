import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { findManyMock, deleteManyMock } = vi.hoisted(() => ({
  findManyMock: vi.fn(),
  deleteManyMock: vi.fn(),
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    knowledgeBase: {
      findMany: findManyMock,
      deleteMany: deleteManyMock,
    },
  },
}));

import {
  buildOrganizationKnowledgeContext,
  isUrgentNoticeExpired,
  URGENT_NOTICE_TTL_MS,
} from '../src/lib/knowledge/urgentNotice';

const require = createRequire(import.meta.url);
const { RapidXSession } = require('../voice-engines/rapidx/engine.js') as {
  RapidXSession: new (opts: Record<string, unknown>) => {
    _onToolCalls: (calls: Array<{ id: string; name: string; args?: Record<string, unknown> }>) => Promise<void>;
    client: { sendToolResponse: (responses: Array<Record<string, unknown>>) => void };
    pendingAction: unknown;
  };
};

describe('24h Urgent Notice TTL & Closed-Day Transfer Lock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deleteManyMock.mockResolvedValue({ count: 1 });
  });

  it('marks >24h urgent notices as expired and purges them from organization KB context', async () => {
    const now = new Date('2026-12-19T06:00:00.000Z');
    const oldDate = new Date(now.getTime() - URGENT_NOTICE_TTL_MS - 60_000);
    const freshDate = new Date(now.getTime() - 2 * 3600_000);

    expect(isUrgentNoticeExpired(oldDate, now)).toBe(true);
    expect(isUrgentNoticeExpired(freshDate, now)).toBe(false);

    // Suppose DB returns only remaining post-purge rows (fresh urgent + office doc)
    findManyMock.mockResolvedValue([
      {
        id: 'kb-fresh',
        name: '[URGENT_NOTICE] Fresh Notice',
        content: 'NOTICE MESSAGE:\nFresh notice valid today.',
        updatedAt: freshDate,
      },
      {
        id: 'kb-stale',
        name: '[URGENT_NOTICE] Old Notice',
        content: 'NOTICE MESSAGE:\nOld 5-day notice.',
        updatedAt: new Date(Date.now() - URGENT_NOTICE_TTL_MS - 5000),
      },
    ]);

    const res = await buildOrganizationKnowledgeContext('org-gov');
    expect(deleteManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: 'org-gov',
          name: { startsWith: '[URGENT_NOTICE]' },
        }),
      })
    );
    expect(res.urgentNotices).toHaveLength(1);
    expect(res.urgentNotices[0].id).toBe('kb-fresh');
    expect(res.contextText).not.toContain('Old 5-day notice.');
  });

  it('blocks RapidX AI transfer_call tool when office is CLOSED / on holiday', async () => {
    const sentToolResponses: Array<Array<Record<string, unknown>>> = [];
    const onTransfer = vi.fn();

    const session = new RapidXSession({
      callState: {
        callId: 'closed-call-1',
        routing: { isOfficeOpen: false },
        history: [],
      },
      sendFrame: () => {},
      onTransfer,
      config: { apiKey: 'dummy' },
    });

    session.client = {
      sendToolResponse: (responses) => {
        sentToolResponses.push(responses);
      },
    };

    await session._onToolCalls([
      { id: 'call-t1', name: 'transfer_call', args: { extension: '101' } },
    ]);

    expect(onTransfer).not.toHaveBeenCalled();
    expect(session.pendingAction).toBeNull();
    expect(sentToolResponses[0][0].response).toMatchObject({
      ok: false,
      error: expect.stringContaining('CLOSED'),
    });
  });
});
