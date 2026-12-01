import { afterEach, describe, expect, it, vi } from 'vitest';

const { getCurrentUserMock } = vi.hoisted(() => ({ getCurrentUserMock: vi.fn() }));
vi.mock('../src/lib/authorization', () => ({ getCurrentUser: getCurrentUserMock }));

import { resolveVoiceProfileAccess } from '../src/lib/ai/voice-profile-access';

afterEach(() => vi.clearAllMocks());

describe('voice profile organization access', () => {
  it('limits organization admins to their own organization', async () => {
    getCurrentUserMock.mockResolvedValue({
      id: 'org-admin',
      role: 'ORGANIZATION_ADMIN',
      organizationId: 'org-own',
    });

    const ownAccess = await resolveVoiceProfileAccess();
    const crossOrgAccess = await resolveVoiceProfileAccess('org-other');

    expect(ownAccess).toMatchObject({ organizationId: 'org-own' });
    expect(crossOrgAccess).toMatchObject({ error: expect.any(String), status: 403 });
  });

  it('allows super admins to target an organization and denies other roles', async () => {
    getCurrentUserMock.mockResolvedValue({ id: 'super', role: 'SUPER_ADMIN' });
    await expect(resolveVoiceProfileAccess('org-target')).resolves.toMatchObject({
      organizationId: 'org-target',
    });

    getCurrentUserMock.mockResolvedValue({
      id: 'agent',
      role: 'AGENT',
      organizationId: 'org-own',
    });
    await expect(resolveVoiceProfileAccess('org-own')).resolves.toMatchObject({
      status: 403,
    });
  });
});
