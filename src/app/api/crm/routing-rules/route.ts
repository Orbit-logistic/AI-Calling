import { NextResponse } from 'next/server';
import { Role, TicketPriority } from '@prisma/client';
import { AuthorizationError, getCurrentUser } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { getOrganizationIndustry } from '@/lib/calendar/googleCalendarService';
import {
  INDUSTRY_CONFIG,
  INDUSTRY_TYPES,
  resolveIndustryTypeFromRaw,
  type IndustryType,
} from '@/lib/crm/industryConfig';

const VALID_PRIORITIES = new Set<string>(['low', 'medium', 'high', 'urgent']);

async function requireOrgMember() {
  const user = await getCurrentUser();
  if (!user || !user.organizationId) {
    throw new AuthorizationError('Organization access required.');
  }
  return { user, organizationId: user.organizationId };
}

async function requireOrgAdminOrSupervisor() {
  const { user, organizationId } = await requireOrgMember();
  if (
    user.role !== Role.ORGANIZATION_ADMIN &&
    user.role !== Role.SUPER_ADMIN &&
    user.role !== Role.SUPERVISOR
  ) {
    throw new AuthorizationError('Admin or Supervisor access required to manage departments.');
  }
  return { user, organizationId };
}

function normalizeKeywords(input: unknown): string[] {
  if (Array.isArray(input)) {
    return Array.from(
      new Set(input.map((k) => String(k || '').trim()).filter((k) => k.length > 0))
    );
  }
  if (typeof input === 'string') {
    return Array.from(
      new Set(
        input
          .split(',')
          .map((k) => k.trim())
          .filter((k) => k.length > 0)
      )
    );
  }
  return [];
}

export async function GET() {
  try {
    const { organizationId } = await requireOrgMember();
    const [org, rules, rawSector, teamMembers] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true, industryType: true, slaHours: true },
      }),
      prisma.departmentRoutingRule.findMany({
        where: { organizationId },
        orderBy: { departmentName: 'asc' },
      }),
      getOrganizationIndustry(organizationId).catch(() => null),
      prisma.user.findMany({
        where: { organizationId },
        select: { id: true, name: true, email: true, department: true, role: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const effectiveIndustry =
      org?.industryType && org.industryType !== 'others'
        ? (org.industryType as IndustryType)
        : resolveIndustryTypeFromRaw(rawSector, org?.name);
    const industryConfig = INDUSTRY_CONFIG[effectiveIndustry];

    const departments = Array.from(
      new Set([
        ...rules.map((r) => r.departmentName),
        ...industryConfig.defaultDepartments,
      ])
    );

    return NextResponse.json({
      ok: true,
      industryType: effectiveIndustry,
      slaHours: org?.slaHours ?? 24,
      industryConfig: {
        label: industryConfig.label,
        recipientLabel: industryConfig.recipientLabel,
        defaultDepartments: industryConfig.defaultDepartments,
        stages: industryConfig.stages,
        kpis: industryConfig.kpis,
      },
      departments,
      rules,
      teamMembers,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[GET /api/crm/routing-rules]', error);
    return NextResponse.json({ error: 'Failed to load department rules' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrgAdminOrSupervisor();
    const body = (await req.json()) as {
      action?: string;
      industryType?: string;
      slaHours?: number;
      departmentName?: string;
      keywords?: string[] | string;
      wardOrBranch?: string | null;
      assigneeUserId?: string | null;
      priorityDefault?: string;
      pbxExtension?: string | null;
      notifyEmail?: string | null;
      notifyWhatsapp?: string | null;
    };

    if (body.action === 'seed_sector_defaults') {
      const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, industryType: true },
      });
      const rawSector = await getOrganizationIndustry(organizationId).catch(() => null);
      const effectiveIndustry =
        body.industryType && (INDUSTRY_TYPES as readonly string[]).includes(body.industryType)
          ? (body.industryType as IndustryType)
          : org?.industryType && org.industryType !== 'others'
            ? (org.industryType as IndustryType)
            : resolveIndustryTypeFromRaw(rawSector, org?.name);

      if (body.industryType || body.slaHours) {
        await prisma.organization.update({
          where: { id: organizationId },
          data: {
            industryType: effectiveIndustry,
            ...(typeof body.slaHours === 'number' && body.slaHours > 0
              ? { slaHours: Math.min(168, Math.round(body.slaHours)) }
              : {}),
          },
        });
      }

      const defaults = INDUSTRY_CONFIG[effectiveIndustry].defaultDepartments;
      const existing = await prisma.departmentRoutingRule.findMany({
        where: { organizationId },
        select: { departmentName: true },
      });
      const existingSet = new Set(existing.map((e) => e.departmentName.toLowerCase()));
      const created = [];
      for (const dept of defaults) {
        if (existingSet.has(dept.toLowerCase())) continue;
        const row = await prisma.departmentRoutingRule.create({
          data: {
            organizationId,
            departmentName: dept,
            keywordsJson: [dept.toLowerCase()],
            priorityDefault: 'medium',
          },
        });
        created.push(row);
      }
      return NextResponse.json({ ok: true, seededCount: created.length, created });
    }

    if (body.action === 'update_org_sector') {
      const nextIndustry =
        body.industryType && (INDUSTRY_TYPES as readonly string[]).includes(body.industryType)
          ? (body.industryType as IndustryType)
          : undefined;
      const nextSla =
        typeof body.slaHours === 'number' && body.slaHours >= 1 && body.slaHours <= 720
          ? Math.round(body.slaHours)
          : undefined;
      const updatedOrg = await prisma.organization.update({
        where: { id: organizationId },
        data: {
          ...(nextIndustry ? { industryType: nextIndustry } : {}),
          ...(nextSla ? { slaHours: nextSla } : {}),
        },
        select: { id: true, industryType: true, slaHours: true },
      });
      return NextResponse.json({ ok: true, organization: updatedOrg });
    }

    const departmentName = String(body.departmentName || '').trim();
    if (!departmentName) {
      return NextResponse.json({ error: 'Department name is required.' }, { status: 400 });
    }

    const keywords = normalizeKeywords(body.keywords);
    const priority = VALID_PRIORITIES.has(String(body.priorityDefault || '').toLowerCase())
      ? (String(body.priorityDefault).toLowerCase() as TicketPriority)
      : TicketPriority.medium;

    const rule = await prisma.departmentRoutingRule.upsert({
      where: {
        organizationId_departmentName: {
          organizationId,
          departmentName,
        },
      },
      update: {
        keywordsJson: keywords,
        wardOrBranch: body.wardOrBranch ? String(body.wardOrBranch).trim() : null,
        assigneeUserId: body.assigneeUserId ? String(body.assigneeUserId).trim() : null,
        priorityDefault: priority,
        pbxExtension: body.pbxExtension ? String(body.pbxExtension).trim() : null,
        notifyEmail: body.notifyEmail ? String(body.notifyEmail).trim() : null,
        notifyWhatsapp: body.notifyWhatsapp ? String(body.notifyWhatsapp).trim() : null,
      },
      create: {
        organizationId,
        departmentName,
        keywordsJson: keywords,
        wardOrBranch: body.wardOrBranch ? String(body.wardOrBranch).trim() : null,
        assigneeUserId: body.assigneeUserId ? String(body.assigneeUserId).trim() : null,
        priorityDefault: priority,
        pbxExtension: body.pbxExtension ? String(body.pbxExtension).trim() : null,
        notifyEmail: body.notifyEmail ? String(body.notifyEmail).trim() : null,
        notifyWhatsapp: body.notifyWhatsapp ? String(body.notifyWhatsapp).trim() : null,
      },
    });

    return NextResponse.json({ ok: true, rule });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[POST /api/crm/routing-rules]', error);
    return NextResponse.json({ error: 'Failed to save department rule' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { organizationId } = await requireOrgAdminOrSupervisor();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Rule id is required' }, { status: 400 });
    }
    await prisma.departmentRoutingRule.deleteMany({
      where: { id, organizationId },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[DELETE /api/crm/routing-rules]', error);
    return NextResponse.json({ error: 'Failed to delete department rule' }, { status: 500 });
  }
}
