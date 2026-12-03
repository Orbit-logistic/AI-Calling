import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '@prisma/client';

const { getCurrentUserMock, prismaMock, mkdirMock, writeFileMock, readFileMock } = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  prismaMock: {
    organization: { findUnique: vi.fn() },
    user: { update: vi.fn() },
  },
  mkdirMock: vi.fn(),
  writeFileMock: vi.fn(),
  readFileMock: vi.fn(),
}));

vi.mock('../src/lib/authorization', () => ({
  getCurrentUser: getCurrentUserMock,
}));
vi.mock('../src/lib/db', () => ({ prisma: prismaMock }));
vi.mock('fs/promises', () => ({
  default: { mkdir: mkdirMock, writeFile: writeFileMock, readFile: readFileMock },
  mkdir: mkdirMock,
  writeFile: writeFileMock,
  readFile: readFileMock,
}));

import { GET as profileGet, POST as profilePost } from '../src/app/api/user/profile/route';
import { GET as avatarGet } from '../src/app/api/user/avatar/[filename]/route';

beforeEach(() => {
  vi.resetAllMocks();
  getCurrentUserMock.mockResolvedValue({
    id: 'user-1',
    email: 'istuti@example.com',
    name: 'Istuti',
    phone: '9800000000',
    avatarUrl: '/api/user/avatar/avatar-user-1-123.jpg',
    jobTitle: 'IT Engineer',
    department: 'Infrastructure',
    role: Role.ORGANIZATION_ADMIN,
    organizationId: 'org-1',
  });
  prismaMock.organization.findUnique.mockResolvedValue({ id: 'org-1', name: 'Nexus Nepal' });
  prismaMock.user.update.mockResolvedValue({ id: 'user-1' });
  mkdirMock.mockResolvedValue(undefined);
  writeFileMock.mockResolvedValue(undefined);
});

describe('/api/user/profile & /api/user/avatar/[filename]', () => {
  it('returns jobTitle, department, avatarUrl, and organization from GET /api/user/profile', async () => {
    const res = await profileGet();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      email: 'istuti@example.com',
      name: 'Istuti',
      jobTitle: 'IT Engineer',
      department: 'Infrastructure',
      avatarUrl: '/api/user/avatar/avatar-user-1-123.jpg',
      role: Role.ORGANIZATION_ADMIN,
      organization: { id: 'org-1', name: 'Nexus Nepal' },
    });
  });

  it('saves uploaded avatar via multipart FormData and returns dynamic /api/user/avatar URL', async () => {
    const form = new FormData();
    form.append('file', new File([new Uint8Array([1, 2, 3, 4])], 'photo.jpg', { type: 'image/jpeg' }));

    const res = await profilePost(
      new Request('http://localhost/api/user/profile', {
        method: 'POST',
        body: form,
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.avatarUrl).toMatch(/^\/api\/user\/avatar\/avatar-user-1-\d+\.jpg$/);
    expect(mkdirMock).toHaveBeenCalled();
    expect(writeFileMock).toHaveBeenCalled();
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { avatarUrl: json.avatarUrl },
    });
  });

  it('updates jobTitle and department on JSON POST /api/user/profile', async () => {
    const res = await profilePost(
      new Request('http://localhost/api/user/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Istuti Baral',
          phone: '9811111111',
          jobTitle: 'Administrator',
          department: 'Operations',
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: {
        name: 'Istuti Baral',
        phone: '9811111111',
        jobTitle: 'Administrator',
        department: 'Operations',
      },
    });
  });

  it('rejects traversal filenames and serves valid avatar files cleanly', async () => {
    const badRes = await avatarGet(new Request('http://localhost/api/user/avatar/bad.txt'), {
      params: Promise.resolve({ filename: '../secret.env' }),
    });
    expect(badRes.status).toBe(400);

    readFileMock.mockResolvedValue(Buffer.from([0xff, 0xd8, 0xff]));
    const goodRes = await avatarGet(
      new Request('http://localhost/api/user/avatar/avatar-user-1-123.jpg'),
      { params: Promise.resolve({ filename: 'avatar-user-1-123.jpg' }) },
    );
    expect(goodRes.status).toBe(200);
    expect(goodRes.headers.get('Content-Type')).toBe('image/jpeg');
  });
});
