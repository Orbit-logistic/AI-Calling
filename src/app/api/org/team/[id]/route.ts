import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { AuthorizationError, getCurrentUser } from '@/lib/authorization';
import { NEXUS_MODULES } from '@/lib/billing/entitlements';
import { prisma } from '@/lib/db';
import { VALID_PERMISSION_KEYS } from '@/lib/crm/permissions';

const ALLOWED_ROLES = new Set<Role>([
  Role.ORGANIZATION_ADMIN,
  Role.SUPERVISOR,
  Role.AGENT,
  Role.VIEWER,
]);
const VALID_MODULE_SLUGS = new Set<string>(NEXUS_MODULES.map((m) => m.slug));

async function requireOrgAdminUser() {
  const user = await getCurrentUser();
  if (!user || user.role !== Role.ORGANIZATION_ADMIN || !user.organizationId) {
    throw new AuthorizationError('Organization Admin access required.');
  }
  return { user, organizationId: user.organizationId };
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user: adminUser, organizationId } = await requireOrgAdminUser();
    const { id } = await params;
    const body = await req.json();

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, organizationId: true, role: true },
    });
    if (!target || target.organizationId !== organizationId) {
      return NextResponse.json({ success: false, error: 'Colleague not found in your organization.' }, { status: 404 });
    }

    const nextRole =
      typeof body.role === 'string' && ALLOWED_ROLES.has(body.role as Role)
        ? (body.role as Role)
        : target.role;

    if (target.id === adminUser.id && nextRole !== Role.ORGANIZATION_ADMIN) {
      return NextResponse.json(
        { success: false, error: 'You cannot remove your own Organization Admin access.' },
        { status: 400 },
      );
    }

    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim() : undefined;
    const department = typeof body.department === 'string' ? body.department.trim() : undefined;
    const restrictModules =
      nextRole === Role.ORGANIZATION_ADMIN ? false : Boolean(body.restrictModules);
    const allowedModules: string[] | undefined =
      nextRole === Role.ORGANIZATION_ADMIN
        ? []
        : Array.isArray(body.allowedModules)
        ? Array.from(
            new Set<string>(
              (body.allowedModules as unknown[]).filter(
                (slug): slug is string => typeof slug === 'string' && VALID_MODULE_SLUGS.has(slug),
              ),
            ),
          )
        : undefined;
    const allowedPermissions: string[] | undefined =
      nextRole === Role.ORGANIZATION_ADMIN
        ? []
        : Array.isArray(body.allowedPermissions)
        ? Array.from(
            new Set<string>(
              (body.allowedPermissions as unknown[]).filter(
                (perm): perm is string => typeof perm === 'string' && VALID_PERMISSION_KEYS.has(perm),
              ),
            ),
          )
        : undefined;

    if (restrictModules && allowedModules && allowedModules.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Select at least one module when custom module access is enabled.' },
        { status: 400 },
      );
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        role: nextRole,
        ...(jobTitle !== undefined ? { jobTitle: jobTitle || null } : {}),
        ...(department !== undefined ? { department: department || null } : {}),
        restrictModules,
        ...(allowedModules !== undefined ? { allowedModules } : {}),
        ...(allowedPermissions !== undefined ? { allowedPermissions } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        jobTitle: true,
        department: true,
        allowedModules: true,
        allowedPermissions: true,
        restrictModules: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ success: true, member: updated });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error('[PATCH /api/org/team/[id]] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update colleague access.' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user: adminUser, organizationId } = await requireOrgAdminUser();
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const kind = searchParams.get('kind');

    if (kind === 'invite') {
      const result = await prisma.pendingRegistration.deleteMany({
        where: { id, organizationId, status: 'APPROVED' },
      });
      if (result.count === 0) {
        return NextResponse.json({ success: false, error: 'Invitation not found.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, message: 'Invitation cancelled.' });
    }

    if (id === adminUser.id) {
      return NextResponse.json(
        { success: false, error: 'You cannot remove yourself from the organization.' },
        { status: 400 },
      );
    }

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, organizationId: true },
    });
    if (!target || target.organizationId !== organizationId) {
      return NextResponse.json({ success: false, error: 'Colleague not found in your organization.' }, { status: 404 });
    }

    await prisma.user.update({
      where: { id },
      data: {
        organizationId: null,
        role: Role.VIEWER,
        allowedModules: [],
        restrictModules: false,
      },
    });

    return NextResponse.json({ success: true, message: 'Colleague removed from organization.' });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error('[DELETE /api/org/team/[id]] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to remove colleague.' }, { status: 500 });
  }
}
