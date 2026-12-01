import { afterEach, describe, expect, it, vi } from 'vitest';

const { requireOrganizationMemberMock, knowledgeBaseFindManyMock, voiceProfileFindUniqueMock } =
  vi.hoisted(() => ({
    requireOrganizationMemberMock: vi.fn(),
    knowledgeBaseFindManyMock: vi.fn(),
    voiceProfileFindUniqueMock: vi.fn(),
  }));

vi.mock('../src/lib/authorization', () => ({
  requireOrganizationMember: requireOrganizationMemberMock,
  withAuth: (handler: (...args: never[]) => unknown) => handler,
}));

vi.mock('../src/lib/db', () => ({
  prisma: {
    knowledgeBase: { findMany: knowledgeBaseFindManyMock },
    voiceProfile: { findUnique: voiceProfileFindUniqueMock },
  },
}));

vi.mock('../src/lib/knowledge/urgentNotice', () => ({
  buildUrgentNoticeContent: vi.fn(),
  classifyKnowledgeDoc: (item: unknown) => item,
  extractReadableFileText: vi.fn(),
  FILE_DOC_PREFIX: 'FILE',
  parseUrgentNoticeRecord: vi.fn(),
  QA_DOC_PREFIX: 'QA',
  URGENT_NOTICE_PREFIX: 'URGENT_NOTICE',
  WEB_DOC_PREFIX: 'WEB',
}));

import { GET } from '../src/app/api/org/knowledge-base/route';

afterEach(() => vi.clearAllMocks());

describe('GET /api/org/knowledge-base voice profile permissions', () => {
  it('enables voice profile editing for the organization admin', async () => {
    requireOrganizationMemberMock.mockResolvedValue({
      user: { role: 'ORGANIZATION_ADMIN' },
      organizationId: 'org-1',
    });
    knowledgeBaseFindManyMock.mockResolvedValue([]);
    voiceProfileFindUniqueMock.mockResolvedValue(null);

    const response = await GET(new Request('http://localhost/api/org/knowledge-base'));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.canEditVoiceProfile).toBe(true);
    expect(voiceProfileFindUniqueMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-1' } })
    );
  });
});
