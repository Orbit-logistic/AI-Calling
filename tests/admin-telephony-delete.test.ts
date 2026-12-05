import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, requireSuperAdminMock } = vi.hoisted(() => ({
  prismaMock: {
    organizationSipTrunk: {
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
  },
  requireSuperAdminMock: vi.fn(),
}));

vi.mock('@/lib/db', () => ({ prisma: prismaMock }));
vi.mock('@/lib/authorization', () => ({
  requireSuperAdmin: requireSuperAdminMock,
  withAuth: (handler: unknown) => handler,
}));
vi.mock('next/server', () => ({
  NextResponse: {
    json: (body: unknown, init?: ResponseInit) =>
      new Response(JSON.stringify(body), {
        ...init,
        headers: { 'Content-Type': 'application/json' },
      }),
  },
}));

import { DELETE } from '../src/app/api/admin/providers/telephony/route';

function deleteRequest(organizationName?: string) {
  return new Request('http://localhost/api/admin/providers/telephony?id=trunk-1', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(organizationName === undefined ? {} : { organizationName }),
  });
}

describe('admin SIP trunk deletion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireSuperAdminMock.mockResolvedValue({ id: 'admin-1' });
    prismaMock.organizationSipTrunk.findUnique.mockResolvedValue({
      id: 'trunk-1',
      organization: { name: 'Changu Municipality' },
    });
  });

  it('requires the organization name before deleting', async () => {
    const response = await DELETE(deleteRequest());

    expect(response.status).toBe(400);
    expect(prismaMock.organizationSipTrunk.delete).not.toHaveBeenCalled();
  });

  it('does not delete when the organization name does not match', async () => {
    const response = await DELETE(deleteRequest('Other organization'));

    expect(response.status).toBe(400);
    expect(prismaMock.organizationSipTrunk.delete).not.toHaveBeenCalled();
  });

  it('deletes only after the organization name matches', async () => {
    prismaMock.organizationSipTrunk.delete.mockResolvedValue({ id: 'trunk-1' });

    const response = await DELETE(deleteRequest('Changu Municipality'));

    expect(response.status).toBe(200);
    expect(prismaMock.organizationSipTrunk.delete).toHaveBeenCalledWith({
      where: { id: 'trunk-1' },
    });
  });
});
