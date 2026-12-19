import { NextResponse } from 'next/server';
import { Prisma, TicketPriority } from '@prisma/client';
import { AuthorizationError, getCurrentUser } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { createSmtpTransporter, resolveDbSmtpOverride } from '@/lib/email';
import { getOrganizationIndustry } from '@/lib/calendar/googleCalendarService';
import { INDUSTRY_CONFIG, resolveIndustryTypeFromRaw, type IndustryType } from '@/lib/crm/industryConfig';
import {
  hasGranularPermission,
  isUserDepartmentScoped,
  maskContactPii,
} from '@/lib/crm/permissions';

const VALID_PRIORITIES = new Set<string>(['low', 'medium', 'high', 'urgent']);

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
    }

    const organizationId = user.organizationId;
    const { searchParams } = new URL(req.url);
    const showAll = searchParams.get('all') === '1';
    const deptScoped = isUserDepartmentScoped(user);
    const twoHoursFromNow = new Date(Date.now() + 2 * 3600 * 1000);

    const [org, rawSector, rules, teamMembers] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true, industryType: true, slaHours: true },
      }),
      getOrganizationIndustry(organizationId).catch(() => null),
      prisma.departmentRoutingRule.findMany({
        where: { organizationId },
        orderBy: { departmentName: 'asc' },
        select: { departmentName: true, pbxExtension: true, priorityDefault: true },
      }),
      prisma.user.findMany({
        where: { organizationId },
        select: { id: true, name: true, department: true, role: true },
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
        ...(user.department ? [user.department] : []),
      ])
    );

    const where: Prisma.CrmRecordWhereInput = {
      organizationId,
      ...(deptScoped ? { assignedDept: user.department || '__UNASSIGNED__' } : {}),
    };

    if (!showAll) {
      where.OR = [
        { priority: { in: [TicketPriority.high, TicketPriority.urgent] } },
        { slaDueAt: { lte: twoHoursFromNow } },
      ];
    }

    const records = await prisma.crmRecord.findMany({
      where,
      orderBy: [{ priority: 'desc' }, { slaDueAt: 'asc' }, { createdAt: 'desc' }],
      take: 60,
      include: {
        events: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    const nowMs = Date.now();
    const canViewPii = hasGranularPermission(user, 'action.view_phone_pii');

    const tasks = records.map((r) => {
      const slaDueMs = r.slaDueAt ? r.slaDueAt.getTime() : null;
      const isClosed = /resolved|closed|delivered|completed|settled|restored|admitted|deployed/i.test(
        r.stage
      );
      const isSlaBreached = !isClosed && slaDueMs !== null && slaDueMs < nowMs;
      const isSlaDueSoon =
        !isClosed && slaDueMs !== null && slaDueMs >= nowMs && slaDueMs <= twoHoursFromNow.getTime();
      return {
        ...r,
        phone: canViewPii ? r.phone : maskContactPii(r.phone, user),
        isSlaBreached,
        isSlaDueSoon,
      };
    });

    const slaEscalationsCount = tasks.filter((t) => t.isSlaBreached || t.isSlaDueSoon).length;

    return NextResponse.json({
      ok: true,
      industryType: effectiveIndustry,
      industryConfig: {
        label: industryConfig.label,
        recipientLabel: industryConfig.recipientLabel,
        stages: industryConfig.stages,
        kpis: industryConfig.kpis,
      },
      departments,
      teamMembers,
      slaEscalationsCount,
      userScope: {
        role: user.role,
        department: user.department || null,
        deptScoped,
        allowedPermissions: user.allowedPermissions || [],
        canForward: hasGranularPermission(user, 'action.forward_dept'),
        canResolve: hasGranularPermission(user, 'action.resolve_close'),
        canExport: hasGranularPermission(user, 'action.export_reports'),
      },
      tasks,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[GET /api/dashboard/priority-tasks]', error);
    return NextResponse.json({ error: 'Failed to load priority tasks' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
    }

    const body = (await req.json()) as {
      recordId?: string;
      action?: 'forward' | 'update_stage' | 'escalate';
      toDept?: string;
      assignedUserId?: string | null;
      stage?: string;
      priority?: string;
      note?: string;
    };

    const recordId = String(body.recordId || '').trim();
    if (!recordId) {
      return NextResponse.json({ error: 'recordId is required' }, { status: 400 });
    }

    const existing = await prisma.crmRecord.findUnique({
      where: { id: recordId },
    });
    if (!existing || existing.organizationId !== user.organizationId) {
      return NextResponse.json({ error: 'Record not found' }, { status: 404 });
    }

    // Enforce department isolation for scoped staff
    const deptScoped = isUserDepartmentScoped(user);
    if (deptScoped && existing.assignedDept !== (user.department || '__UNASSIGNED__')) {
      return NextResponse.json(
        { error: 'Access denied: record belongs to another department.' },
        { status: 403 }
      );
    }

    const action = body.action || 'forward';
    if (action === 'forward') {
      if (!hasGranularPermission(user, 'action.forward_dept')) {
        return NextResponse.json(
          { error: 'Permission denied: Forward to Department authority required.' },
          { status: 403 }
        );
      }
      const toDept = String(body.toDept || '').trim();
      if (!toDept) {
        return NextResponse.json({ error: 'Target department (toDept) is required.' }, { status: 400 });
      }

      const updated = await prisma.crmRecord.update({
        where: { id: existing.id },
        data: {
          assignedDept: toDept,
          ...(body.assignedUserId !== undefined ? { assignedUserId: body.assignedUserId } : {}),
          events: {
            create: {
              eventType: 'forwarded',
              fromDept: existing.assignedDept,
              toDept,
              actorType: 'user',
              note:
                body.note?.trim() ||
                `Forwarded by ${user.name || user.email} from ${existing.assignedDept} to ${toDept}`,
            },
          },
        },
        include: {
          events: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
      });
      let emailNotified = false;
      let whatsappQueued = false;
      try {
        const rule = await prisma.departmentRoutingRule?.findFirst?.({
          where: { organizationId: user.organizationId, departmentName: toDept },
          select: { notifyEmail: true, notifyWhatsapp: true },
        });
        if (rule?.notifyEmail) {
          const { transporter, from } = createSmtpTransporter(await resolveDbSmtpOverride());
          await transporter.sendMail({
            from: `"Nexus AI CRM" <${from}>`,
            to: rule.notifyEmail,
            subject: `[Forwarded -> ${toDept}] ${existing.title}`,
            text: `Record: ${existing.id}\nFrom Dept: ${existing.assignedDept}\nTo Dept: ${toDept}\nNote: ${body.note?.trim() || 'Forwarded via Dashboard'}\nPhone: ${existing.phone || 'N/A'}`,
          });
          emailNotified = true;
        }
        if (rule?.notifyWhatsapp) {
          whatsappQueued = true;
        }
      } catch (alertErr) {
        console.warn('[priority-tasks] Forward alert email skipped:', alertErr instanceof Error ? alertErr.message : alertErr);
      }

      return NextResponse.json({
        ok: true,
        record: updated,
        notifications: { emailNotified, whatsappQueued },
      });
    }

    if (!hasGranularPermission(user, 'action.resolve_close')) {
      return NextResponse.json(
        { error: 'Permission denied: Resolve / Update Task authority required.' },
        { status: 403 }
      );
    }

    const nextPriority =
      body.priority && VALID_PRIORITIES.has(body.priority.toLowerCase())
        ? (body.priority.toLowerCase() as TicketPriority)
        : action === 'escalate'
          ? TicketPriority.urgent
          : existing.priority;

    const nextStage = body.stage?.trim() || existing.stage;
    const eventType = action === 'escalate' ? 'escalated' : 'stage_updated';

    const updated = await prisma.crmRecord.update({
      where: { id: existing.id },
      data: {
        stage: nextStage,
        priority: nextPriority,
        ...(action === 'escalate'
          ? { slaDueAt: new Date(Math.min(existing.slaDueAt?.getTime() || Infinity, Date.now() + 4 * 3600 * 1000)) }
          : {}),
        events: {
          create: {
            eventType,
            fromDept: existing.assignedDept,
            toDept: existing.assignedDept,
            actorType: 'user',
            note:
              body.note?.trim() ||
              `Updated by ${user.name || user.email} -> stage: ${nextStage}, priority: ${nextPriority}`,
          },
        },
      },
      include: {
        events: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });

    return NextResponse.json({ ok: true, record: updated });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[PATCH /api/dashboard/priority-tasks]', error);
    return NextResponse.json({ error: 'Failed to update task' }, { status: 500 });
  }
}
