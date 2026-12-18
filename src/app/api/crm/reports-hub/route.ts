import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { dispatchDocumentsToClient, sendOtpToClient } from '@/lib/otp/emailOtpService';
import { getOrganizationIndustry } from '@/lib/calendar/googleCalendarService';
import {
  hasGranularPermission,
  isUserDepartmentScoped,
  maskContactPii,
} from '@/lib/crm/permissions';
import { resolveIndustryProfile } from '@/lib/crm/industryProfiles';

export type ReportPriority = 'CRITICAL' | 'IMPORTANT' | 'STANDARD';
export type ReportQueueType = 'URGENT_DOC' | 'CALLBACK' | 'GENERAL';
export type ReportExecMode = 'AUTO' | 'MANUAL';
export type ReportChannel = 'CALL' | 'MESSAGE' | 'EMAIL';
export type RecipientCategory = string;

export interface CrmReportTask {
  id: string;
  title: string;
  details: string;
  recipientName: string;
  recipientPhone: string;
  recipientEmail: string;
  recipientType: RecipientCategory;
  queueType: ReportQueueType;
  priority: ReportPriority;
  mode: ReportExecMode;
  scheduledAt: string | null;
  channel: ReportChannel;
  requiresOtp: boolean;
  status: 'PENDING_APPROVAL' | 'SCHEDULED' | 'DISPATCHED';
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  contactId?: string | null;
}

interface StoredReportsState {
  autoReplyApproved?: boolean;
  autoReplyApprovedBy?: string | null;
  autoReplyApprovedAt?: string | null;
  tasks?: CrmReportTask[];
}

function cleanDigits(raw: string | null | undefined): string {
  const d = String(raw || '').replace(/\D/g, '');
  return d.length > 10 ? d.slice(-10) : d;
}

async function loadReportsState(organizationId: string): Promise<StoredReportsState> {
  const row = await prisma.featureConfiguration.findUnique({
    where: {
      organizationId_featureKey: {
        organizationId,
        featureKey: 'CALL_NOTES',
      },
    },
    select: { configData: true },
  });
  return ((row?.configData as StoredReportsState | null) || {});
}

async function saveReportsState(organizationId: string, state: StoredReportsState): Promise<void> {
  await prisma.featureConfiguration.upsert({
    where: {
      organizationId_featureKey: {
        organizationId,
        featureKey: 'CALL_NOTES',
      },
    },
    create: {
      organizationId,
      featureKey: 'CALL_NOTES',
      configData: state as unknown as Prisma.InputJsonValue,
    },
    update: {
      configData: state as unknown as Prisma.InputJsonValue,
    },
  });
}

export async function GET() {
  try {
    const { user, organizationId } = await requireOrganizationMember();
    const role = user.role;

    const [state, tickets, calls, reminders] = await Promise.all([
      loadReportsState(organizationId),
      prisma.crmTicket.findMany({
        where: { organizationId, status: { in: ['OPEN', 'IN_PROGRESS'] } },
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: { contact: { select: { id: true, name: true, phone: true, email: true } } },
      }),
      prisma.call.findMany({
        where: { organizationId },
        orderBy: { startedAt: 'desc' },
        take: 40,
        select: {
          id: true,
          fromNumber: true,
          status: true,
          summaryText: true,
          startedAt: true,
        },
      }),
      prisma.crmReminder.findMany({
        where: { organizationId, status: 'PENDING' },
        orderBy: { dueDate: 'asc' },
        take: 30,
        include: { contact: { select: { id: true, name: true, phone: true, email: true } } },
      }),
    ]);

    const industrySector = await getOrganizationIndustry(organizationId);
    const industryProfile = resolveIndustryProfile(industrySector);
    const defaultRecipient = industryProfile.recipientLabel;

    const storedTasks = Array.isArray(state.tasks) ? state.tasks : [];
    const existingIds = new Set(storedTasks.map((t) => t.id));
    const derivedTasks: CrmReportTask[] = [];

    for (const t of tickets) {
      const tid = `ticket-${t.id}`;
      if (existingIds.has(tid)) continue;
      const pUpper = String(t.priority || '').toUpperCase();
      const priority: ReportPriority =
        pUpper === 'URGENT' || pUpper === 'HIGH' ? 'CRITICAL' : 'IMPORTANT';
      derivedTasks.push({
        id: tid,
        title: t.title,
        details: t.description || 'Pending support follow-up.',
        recipientName: t.contact?.name || defaultRecipient,
        recipientPhone: t.contact?.phone || '',
        recipientEmail: t.contact?.email || '',
        recipientType: defaultRecipient,
        queueType: priority === 'CRITICAL' ? 'URGENT_DOC' : 'CALLBACK',
        priority,
        mode: 'MANUAL',
        scheduledAt: null,
        channel: t.contact?.phone ? 'CALL' : 'EMAIL',
        requiresOtp: true,
        status: 'PENDING_APPROVAL',
        approvedBy: null,
        approvedAt: null,
        createdAt: t.createdAt.toISOString(),
        contactId: t.contactId,
      });
    }

    for (const c of calls) {
      const cid = `call-${c.id}`;
      if (existingIds.has(cid)) continue;
      if (c.status === 'FAILED' || c.status === 'NO_ANSWER' || c.status === 'BUSY') {
        const callerNum = c.fromNumber || '';
        derivedTasks.push({
          id: cid,
          title: `Missed / Callback Request (${callerNum || 'Unknown'})`,
          details: c.summaryText || 'Caller requires follow-up callback.',
          recipientName: callerNum ? `${defaultRecipient} ${callerNum}` : `Unknown ${defaultRecipient}`,
          recipientPhone: callerNum,
          recipientEmail: '',
          recipientType: defaultRecipient,
          queueType: 'CALLBACK',
          priority: 'IMPORTANT',
          mode: 'MANUAL',
          scheduledAt: null,
          channel: 'CALL',
          requiresOtp: true,
          status: 'PENDING_APPROVAL',
          approvedBy: null,
          approvedAt: null,
          createdAt: (c.startedAt || new Date()).toISOString(),
        });
      }
    }

    for (const r of reminders) {
      const rid = `rem-${r.id}`;
      if (existingIds.has(rid)) continue;
      derivedTasks.push({
        id: rid,
        title: r.title,
        details: r.description || 'Scheduled CRM follow-up reminder.',
        recipientName: r.contact?.name || defaultRecipient,
        recipientPhone: r.contact?.phone || '',
        recipientEmail: r.contact?.email || '',
        recipientType: defaultRecipient,
        queueType: 'CALLBACK',
        priority: 'STANDARD',
        mode: 'MANUAL',
        scheduledAt: r.dueDate.toISOString(),
        channel: r.contact?.phone ? 'CALL' : 'MESSAGE',
        requiresOtp: true,
        status: 'SCHEDULED',
        approvedBy: null,
        approvedAt: null,
        createdAt: r.createdAt.toISOString(),
        contactId: r.contactId,
      });
    }

    const allReportsRaw = [...storedTasks, ...derivedTasks].sort((a, b) => {
      const rank = { CRITICAL: 0, IMPORTANT: 1, STANDARD: 2 };
      if (rank[a.priority] !== rank[b.priority]) return rank[a.priority] - rank[b.priority];
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    // Enforce granular CRM report permissions + PII masking for restricted staff
    const deptScoped = isUserDepartmentScoped(user);
    const canUrgentDoc = hasGranularPermission(user, 'crm.complaints_urgent') || hasGranularPermission(user, 'crm.otp_docs');
    const canCallback = hasGranularPermission(user, 'crm.reception_queue') || hasGranularPermission(user, 'crm.opd_appointments') || hasGranularPermission(user, 'crm.sales_leads');
    const userDeptLower = String(user.department || '').trim().toLowerCase();

    const allReports = allReportsRaw
      .filter((r) => {
        if (!canUrgentDoc && r.queueType === 'URGENT_DOC') return false;
        if (!canCallback && r.queueType === 'CALLBACK') return false;
        if (deptScoped && userDeptLower) {
          const text = `${r.title} ${r.details}`.toLowerCase();
          // Keep general unassigned items or items matching user's department context
          return text.includes(userDeptLower) || r.queueType === 'CALLBACK';
        }
        return true;
      })
      .map((r) => ({
        ...r,
        recipientPhone: maskContactPii(r.recipientPhone, user) || '',
        recipientEmail: maskContactPii(r.recipientEmail, user) || '',
      }));

    const summary = {
      total: allReports.length,
      criticalCount: allReports.filter((r) => r.priority === 'CRITICAL').length,
      importantCount: allReports.filter((r) => r.priority === 'IMPORTANT').length,
      standardCount: allReports.filter((r) => r.priority === 'STANDARD').length,
      pendingApprovalCount: allReports.filter((r) => r.status === 'PENDING_APPROVAL').length,
    };

    return NextResponse.json({
      isAdmin: role === 'ORGANIZATION_ADMIN' || role === 'SUPER_ADMIN',
      department: user.department || null,
      deptScoped,
      allowedPermissions: user.allowedPermissions || [],
      industrySector,
      industryProfile,
      autoReplyApproved: Boolean(state.autoReplyApproved),
      autoReplyApprovedBy: state.autoReplyApprovedBy || null,
      autoReplyApprovedAt: state.autoReplyApprovedAt || null,
      summary,
      urgentDocsQueue: allReports.filter((r) => r.queueType === 'URGENT_DOC'),
      callbackQueue: allReports.filter((r) => r.queueType === 'CALLBACK'),
      allReports,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: 'Failed to load CRM Reports Hub' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user, organizationId } = await requireOrganizationMember();
    const userId = user.id;
    const email = user.email;
    const isAdmin = user.role === 'ORGANIZATION_ADMIN' || user.role === 'SUPER_ADMIN';
    const body = (await req.json()) as {
      action?: string;
      approved?: boolean;
      taskId?: string;
      task?: Partial<CrmReportTask>;
      mode?: ReportExecMode;
      scheduledAt?: string | null;
      channel?: ReportChannel;
      priority?: ReportPriority;
    };

    const state = await loadReportsState(organizationId);
    const tasks = Array.isArray(state.tasks) ? [...state.tasks] : [];

    if (body.action === 'toggle-auto-reply') {
      if (!isAdmin) {
        return NextResponse.json(
          { error: 'Only an Organization Admin can approve or pause AI Auto-Reply.' },
          { status: 403 }
        );
      }
      const nextApproved = Boolean(body.approved);
      await saveReportsState(organizationId, {
        ...state,
        autoReplyApproved: nextApproved,
        autoReplyApprovedBy: nextApproved ? email : null,
        autoReplyApprovedAt: nextApproved ? new Date().toISOString() : null,
        tasks,
      });
      return NextResponse.json({ success: true, autoReplyApproved: nextApproved });
    }

    if (body.action === 'create-task') {
      const t = body.task || {};
      const title = String(t.title || '').trim();
      if (!title) {
        return NextResponse.json({ error: 'Report or task title is required' }, { status: 400 });
      }
      const newTask: CrmReportTask = {
        id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        details: String(t.details || '').trim(),
        recipientName: String(t.recipientName || 'Recipient').trim(),
        recipientPhone: String(t.recipientPhone || '').trim(),
        recipientEmail: String(t.recipientEmail || '').trim(),
        recipientType: (t.recipientType as RecipientCategory) || 'Client',
        queueType: (t.queueType as ReportQueueType) || 'URGENT_DOC',
        priority: (t.priority as ReportPriority) || 'IMPORTANT',
        mode: (t.mode as ReportExecMode) || 'MANUAL',
        scheduledAt: t.scheduledAt || null,
        channel: (t.channel as ReportChannel) || 'CALL',
        requiresOtp: t.requiresOtp !== false,
        status: isAdmin && t.mode === 'AUTO' ? 'SCHEDULED' : 'PENDING_APPROVAL',
        approvedBy: isAdmin && t.mode === 'AUTO' ? email : null,
        approvedAt: isAdmin && t.mode === 'AUTO' ? new Date().toISOString() : null,
        createdAt: new Date().toISOString(),
        contactId: t.contactId || null,
      };
      await saveReportsState(organizationId, { ...state, tasks: [newTask, ...tasks] });
      return NextResponse.json({ success: true, task: newTask });
    }

    if (body.action === 'approve-and-dispatch') {
      if (!isAdmin) {
        return NextResponse.json(
          { error: 'Only an Organization Admin can approve and dispatch CRM reports.' },
          { status: 403 }
        );
      }

      const incoming = body.task;
      const taskId = String(body.taskId || incoming?.id || '').trim();
      let idx = tasks.findIndex((x) => x.id === taskId);
      let target: CrmReportTask | null = idx >= 0 ? tasks[idx] : null;

      if (!target && incoming?.title) {
        target = {
          id: taskId || `rep-${Date.now()}`,
          title: incoming.title,
          details: incoming.details || '',
          recipientName: incoming.recipientName || 'Recipient',
          recipientPhone: incoming.recipientPhone || '',
          recipientEmail: incoming.recipientEmail || '',
          recipientType: incoming.recipientType || 'Client',
          queueType: incoming.queueType || 'URGENT_DOC',
          priority: incoming.priority || 'IMPORTANT',
          mode: body.mode || incoming.mode || 'AUTO',
          scheduledAt: body.scheduledAt ?? incoming.scheduledAt ?? null,
          channel: body.channel || incoming.channel || 'CALL',
          requiresOtp: incoming.requiresOtp !== false,
          status: 'PENDING_APPROVAL',
          approvedBy: null,
          approvedAt: null,
          createdAt: incoming.createdAt || new Date().toISOString(),
          contactId: incoming.contactId || null,
        };
        tasks.unshift(target);
        idx = 0;
      }

      if (!target) {
        return NextResponse.json({ error: 'Report task not found' }, { status: 404 });
      }

      const execMode: ReportExecMode = body.mode || target.mode || 'AUTO';
      const channel: ReportChannel = body.channel || target.channel || 'CALL';
      const scheduledAt = body.scheduledAt !== undefined ? body.scheduledAt : target.scheduledAt;
      const nowIso = new Date().toISOString();
      const digits = cleanDigits(target.recipientPhone);

      let dispatchNote = '';
      let finalStatus: CrmReportTask['status'] = 'SCHEDULED';

      if (channel === 'CALL' && digits.length >= 7) {
        let campaign = await prisma.campaign.findFirst({
          where: { organizationId, name: 'CRM Auto Follow-Up & Urgent Queue' },
        });
        if (!campaign) {
          campaign = await prisma.campaign.create({
            data: {
              organizationId,
              name: 'CRM Auto Follow-Up & Urgent Queue',
              type: 'AI_COLD_CALLING',
              status: 'PENDING',
              pitchScript:
                'Hello! This is an official follow-up call. For your security, please verify your identity with a 6-digit OTP sent to your mobile before we share any confidential report details.',
            },
          });
        }
        const existingLead = await prisma.coldCallLead.findFirst({
          where: { organizationId, campaignId: campaign.id, phoneNumber: digits },
        });
        if (!existingLead) {
          await prisma.coldCallLead.create({
            data: {
              organizationId,
              campaignId: campaign.id,
              name: target.recipientName,
              phoneNumber: digits,
              company: `${target.priority} (${target.recipientType})`,
              status: 'PENDING',
            },
          });
        }
        if (execMode === 'MANUAL' && scheduledAt) {
          const dialerCfg = await prisma.featureConfiguration.findUnique({
            where: { organizationId_featureKey: { organizationId, featureKey: 'SMART_DIALER' } },
            select: { configData: true },
          });
          const prevCfg = (dialerCfg?.configData as Record<string, unknown> | null) || {};
          const prevSched = (prevCfg.campaignSchedules as Record<string, unknown> | undefined) || {};
          await prisma.featureConfiguration.upsert({
            where: { organizationId_featureKey: { organizationId, featureKey: 'SMART_DIALER' } },
            create: {
              organizationId,
              featureKey: 'SMART_DIALER',
              configData: {
                ...prevCfg,
                campaignSchedules: { ...prevSched, [campaign.id]: { scheduledAt, autoStart: true } },
              } as Prisma.InputJsonValue,
            },
            update: {
              configData: {
                ...prevCfg,
                campaignSchedules: { ...prevSched, [campaign.id]: { scheduledAt, autoStart: true } },
              } as Prisma.InputJsonValue,
            },
          });
        }
        dispatchNote = `Approved & queued for AI Cold Calling (${execMode}${scheduledAt ? ` @ ${scheduledAt}` : ' On-Time'}).`;
      } else if ((channel === 'MESSAGE' || channel === 'EMAIL') && execMode === 'AUTO') {
        if (target.requiresOtp && target.recipientPhone) {
          await sendOtpToClient({
            organizationId,
            phone: target.recipientPhone,
            email: target.recipientEmail || undefined,
            purpose: target.title,
          });
          dispatchNote = `OTP sent to ${target.recipientPhone} before sharing confidential report/document.`;
        } else {
          const res = await dispatchDocumentsToClient({
            organizationId,
            phone: target.recipientPhone || '',
            email: target.recipientEmail || undefined,
            documentQuery: target.title,
          });
          const sentChannels = [
            ...(res.whatsappSent ? ['WhatsApp'] : []),
            ...(res.emailSent ? ['Email'] : []),
          ];
          dispatchNote = `Dispatched via ${sentChannels.join(', ') || channel}.`;
          finalStatus = 'DISPATCHED';
        }
      } else {
        dispatchNote = `Scheduled (${execMode}${scheduledAt ? ` @ ${scheduledAt}` : ''}) via ${channel}.`;
      }

      if (target.contactId) {
        await Promise.all([
          prisma.crmReminder.create({
            data: {
              organizationId,
              contactId: target.contactId,
              type: target.queueType === 'CALLBACK' ? 'REMINDER' : 'STAY_IN_TOUCH',
              title: `[${target.priority}] ${target.title}`,
              dueDate: scheduledAt ? new Date(scheduledAt) : new Date(),
              status: finalStatus === 'DISPATCHED' ? 'COMPLETED' : 'PENDING',
              description: dispatchNote,
            },
          }),
          prisma.crmNote.create({
            data: {
              organizationId,
              contactId: target.contactId,
              authorId: userId,
              content: `[CRM REPORT APPROVED] ${target.title} | ${dispatchNote}`,
            },
          }),
        ]);
      }

      tasks[idx] = {
        ...target,
        priority: body.priority || target.priority,
        mode: execMode,
        scheduledAt,
        channel,
        status: finalStatus,
        approvedBy: email,
        approvedAt: nowIso,
      };
      await saveReportsState(organizationId, { ...state, tasks });

      return NextResponse.json({ success: true, message: dispatchNote, task: tasks[idx] });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: 'Failed to update CRM Reports Hub' }, { status: 500 });
  }
}
