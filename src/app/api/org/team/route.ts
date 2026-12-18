import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { AuthorizationError, getCurrentUser } from '@/lib/authorization';
import { createActivationCode } from '@/lib/auth/activation-code';
import { getOrganizationEntitlements, NEXUS_MODULES } from '@/lib/billing/entitlements';
import { prisma } from '@/lib/db';
import { createActivationUrl, sendColleagueInviteEmail } from '@/lib/email';
import { getOrganizationIndustry } from '@/lib/calendar/googleCalendarService';
import { INDUSTRY_CONFIG, resolveIndustryTypeFromRaw } from '@/lib/crm/industryConfig';
import { CRM_PERMISSIONS, VALID_PERMISSION_KEYS } from '@/lib/crm/permissions';

const ALLOWED_INVITE_ROLES = new Set<Role>([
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

export async function GET() {
  try {
    const { user, organizationId } = await requireOrgAdminUser();

    const [organization, entitlements, members, pendingInvites, routingRules, rawSector] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true, industryType: true, slaHours: true },
      }),
      getOrganizationEntitlements(organizationId),
      prisma.user.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'asc' },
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
      }),
      prisma.pendingRegistration.findMany({
        where: { organizationId, status: 'APPROVED' },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          jobTitle: true,
          department: true,
          assignedRole: true,
          allowedModules: true,
          allowedPermissions: true,
          restrictModules: true,
          activationCodeExpiresAt: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.departmentRoutingRule.findMany({
        where: { organizationId },
        orderBy: { departmentName: 'asc' },
      }),
      getOrganizationIndustry(organizationId).catch(() => null),
    ]);

    const effectiveIndustry =
      organization?.industryType && organization.industryType !== 'others'
        ? organization.industryType
        : resolveIndustryTypeFromRaw(rawSector, organization?.name);
    const industryConfig = INDUSTRY_CONFIG[effectiveIndustry];
    const departmentNames = Array.from(
      new Set([
        ...routingRules.map((r) => r.departmentName),
        ...industryConfig.defaultDepartments,
      ])
    );

    return NextResponse.json({
      success: true,
      organization: organization
        ? { ...organization, effectiveIndustry, sectorLabel: industryConfig.label }
        : null,
      currentUserId: user.id,
      unlockedModules: entitlements.unlockedModules,
      strictLock: entitlements.strictLock,
      modulesCatalog: NEXUS_MODULES.map((m) => ({ slug: m.slug, label: m.label })),
      permissionsCatalog: CRM_PERMISSIONS,
      departments: departmentNames,
      routingRules,
      members,
      pendingInvites,
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error('[GET /api/org/team] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load team members.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user: adminUser, organizationId } = await requireOrgAdminUser();
    const body = await req.json();

    const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const jobTitle = typeof body.jobTitle === 'string' ? body.jobTitle.trim() : '';
    const department = typeof body.department === 'string' ? body.department.trim() : '';
    const requestedRole = typeof body.role === 'string' ? (body.role.trim() as Role) : Role.AGENT;
    const assignedRole = ALLOWED_INVITE_ROLES.has(requestedRole) ? requestedRole : Role.AGENT;
    const restrictModules = Boolean(body.restrictModules);
    const allowedModules: string[] = Array.isArray(body.allowedModules)
      ? Array.from(
          new Set<string>(
            (body.allowedModules as unknown[]).filter(
              (slug): slug is string => typeof slug === 'string' && VALID_MODULE_SLUGS.has(slug),
            ),
          ),
        )
      : [];
    const allowedPermissions: string[] = Array.isArray(body.allowedPermissions)
      ? Array.from(
          new Set<string>(
            (body.allowedPermissions as unknown[]).filter(
              (perm): perm is string => typeof perm === 'string' && VALID_PERMISSION_KEYS.has(perm),
            ),
          ),
        )
      : [];

    if (!firstName || !lastName) {
      return NextResponse.json({ success: false, error: 'First name and last name are required.' }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, error: 'Enter a valid email address.' }, { status: 400 });
    }
    if (!jobTitle) {
      return NextResponse.json({ success: false, error: 'Role / Designation (e.g. Accountant, Receptionist, Teacher) is required.' }, { status: 400 });
    }
    if (restrictModules && assignedRole !== Role.ORGANIZATION_ADMIN && allowedModules.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Select at least one module when custom module access is enabled.' },
        { status: 400 },
      );
    }

    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, organizationId: true },
    });
    if (existingUser) {
      return NextResponse.json(
        {
          success: false,
          error:
            existingUser.organizationId === organizationId
              ? 'This email already belongs to an active colleague in your organization.'
              : 'This email is already registered with another account.',
        },
        { status: 409 },
      );
    }

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true },
    });
    if (!org) {
      return NextResponse.json({ success: false, error: 'Organization not found.' }, { status: 404 });
    }

    const existingPending = await prisma.pendingRegistration.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, status: true, organizationId: true },
    });

    if (
      existingPending &&
      (existingPending.status === 'PENDING' ||
        (existingPending.status === 'APPROVED' && existingPending.organizationId !== organizationId))
    ) {
      return NextResponse.json(
        { success: false, error: 'This email already has a pending registration with another workspace.' },
        { status: 409 },
      );
    }

    const inviteId = existingPending?.id || randomUUID();
    const activation = createActivationCode(inviteId);

    const inviteData = {
      firstName,
      lastName,
      email,
      phone,
      companyName: org.name,
      website: '',
      jobTitle,
      department: department || null,
      country: '',
      pbxProfile: 'TEAM_INVITE',
      status: 'APPROVED',
      organizationId,
      assignedRole,
      allowedModules: assignedRole === Role.ORGANIZATION_ADMIN ? [] : allowedModules,
      allowedPermissions: assignedRole === Role.ORGANIZATION_ADMIN ? [] : allowedPermissions,
      restrictModules: assignedRole === Role.ORGANIZATION_ADMIN ? false : restrictModules,
      invitedById: adminUser.id,
      activationCodeHash: activation.hash,
      activationCodeExpiresAt: activation.expiresAt,
      activationCodeAttempts: 0,
      activationCodeVerifiedAt: null,
    };

    const invite = existingPending
      ? await prisma.pendingRegistration.update({
          where: { id: existingPending.id },
          data: inviteData,
        })
      : await prisma.pendingRegistration.create({
          data: { id: inviteId, ...inviteData },
        });

    let emailSent = false;
    try {
      await sendColleagueInviteEmail({
        to: email,
        firstName,
        organizationName: org.name,
        jobTitle,
        role: assignedRole,
        code: activation.code,
        activationUrl: createActivationUrl(invite.id),
      });
      emailSent = true;
    } catch (emailErr) {
      console.error('[POST /api/org/team] Failed to send OTP invite email:', emailErr);
    }

    return NextResponse.json({
      success: true,
      emailSent,
      invite: {
        id: invite.id,
        firstName: invite.firstName,
        lastName: invite.lastName,
        email: invite.email,
        phone: invite.phone,
        jobTitle: invite.jobTitle,
        department: invite.department,
        assignedRole: invite.assignedRole,
        allowedModules: invite.allowedModules,
        allowedPermissions: invite.allowedPermissions,
        restrictModules: invite.restrictModules,
        activationCodeExpiresAt: invite.activationCodeExpiresAt,
      },
      message: emailSent
        ? `Colleague invited! A 6-digit OTP and activation link were sent to ${email}.`
        : 'Colleague invite saved, but the OTP email could not be sent. Please check Gmail SMTP and click Resend OTP.',
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error('[POST /api/org/team] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to invite colleague.' }, { status: 500 });
  }
}
