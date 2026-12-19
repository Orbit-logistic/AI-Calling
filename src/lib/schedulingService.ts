import { prisma } from '@/lib/db';
import { INDUSTRY_CONFIG, IndustryType } from '@/lib/crm/industryConfig';
import { dispatchEventNotification } from '@/lib/notifications/notificationService';
import {
  BusyInterval,
  createCalendarEvent,
  getFreeBusyAndUpcoming,
  UpcomingGoogleEvent,
} from '@/lib/googleCalendar';

export class BookingConflictError extends Error {
  public readonly alternativeSlots: SlotOption[];
  constructor(message: string, alternativeSlots: SlotOption[] = []) {
    super(message);
    this.name = 'BookingConflictError';
    this.alternativeSlots = alternativeSlots;
  }
}

export interface SlotOption {
  startIso: string;
  endIso: string;
  label: string;
}

export interface ScheduleWindowInput {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  isActive: boolean;
}

export function getDayOfWeekInOffset(dateYmd: string, offsetStr = '+05:45'): number {
  const dt = new Date(`${dateYmd}T12:00:00${offsetStr}`);
  if (Number.isNaN(dt.getTime())) return new Date().getUTCDay();
  // Shift to target offset before getUTCDay
  const match = offsetStr.match(/^([+-])(\d{2}):(\d{2})$/);
  const sign = match?.[1] === '-' ? -1 : 1;
  const mins = (Number(match?.[2] || 5) * 60 + Number(match?.[3] || 45)) * sign;
  const shifted = new Date(dt.getTime() + mins * 60_000);
  return shifted.getUTCDay();
}

export function computeCandidateSlotsForDate(params: {
  dateYmd: string;
  schedules: ScheduleWindowInput[];
  existingAppointments: Array<{ startAt: Date; endAt: Date }>;
  busyIntervals: BusyInterval[];
  offsetStr?: string;
  skipPast?: boolean;
}): SlotOption[] {
  const offset = params.offsetStr || '+05:45';
  const dow = getDayOfWeekInOffset(params.dateYmd, offset);
  const matching = params.schedules.filter((s) => s.isActive && s.dayOfWeek === dow);
  if (matching.length === 0) return [];

  const nowMs = Date.now();
  const seen = new Set<string>();
  const freeSlots: SlotOption[] = [];

  for (const win of matching) {
    const startMatch = win.startTime.match(/^(\d{1,2}):(\d{2})$/);
    const endMatch = win.endTime.match(/^(\d{1,2}):(\d{2})$/);
    if (!startMatch || !endMatch) continue;

    const startH = String(Math.min(23, Math.max(0, Number(startMatch[1])))).padStart(2, '0');
    const startM = String(Math.min(59, Math.max(0, Number(startMatch[2])))).padStart(2, '0');
    const endH = String(Math.min(23, Math.max(0, Number(endMatch[1])))).padStart(2, '0');
    const endM = String(Math.min(59, Math.max(0, Number(endMatch[2])))).padStart(2, '0');

    const startMs = new Date(`${params.dateYmd}T${startH}:${startM}:00${offset}`).getTime();
    const endMs = new Date(`${params.dateYmd}T${endH}:${endM}:00${offset}`).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) continue;

    const stepMs = Math.max(10, Math.min(180, win.slotMinutes || 30)) * 60_000;

    for (let cursor = startMs; cursor + stepMs <= endMs; cursor += stepMs) {
      const slotEnd = cursor + stepMs;
      if (params.skipPast && cursor <= nowMs) continue;

      const overlapsDb = params.existingAppointments.some(
        (appt) => cursor < appt.endAt.getTime() && slotEnd > appt.startAt.getTime()
      );
      if (overlapsDb) continue;

      const overlapsGoogle = params.busyIntervals.some(
        (b) => cursor < b.endMs && slotEnd > b.startMs
      );
      if (overlapsGoogle) continue;

      const startIso = new Date(cursor).toISOString();
      if (seen.has(startIso)) continue;
      seen.add(startIso);

      // Compute local label in target offset
      const match = offset.match(/^([+-])(\d{2}):(\d{2})$/);
      const sign = match?.[1] === '-' ? -1 : 1;
      const offsetMins = (Number(match?.[2] || 5) * 60 + Number(match?.[3] || 45)) * sign;
      const localStart = new Date(cursor + offsetMins * 60_000);
      const localEnd = new Date(slotEnd + offsetMins * 60_000);
      const fmt = (d: Date) =>
        `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;

      freeSlots.push({
        startIso,
        endIso: new Date(slotEnd).toISOString(),
        label: `${fmt(localStart)} - ${fmt(localEnd)}`,
      });
    }
  }

  return freeSlots.sort((a, b) => a.startIso.localeCompare(b.startIso));
}

async function resolveStaffMemberWithAliases(params: {
  organizationId: string;
  staffId?: string | null;
  staffQuery?: string | null;
}) {
  if (params.staffId) {
    const exact = await prisma.staffMember.findFirst({
      where: { id: params.staffId, organizationId: params.organizationId },
      include: { schedules: { where: { isActive: true } } },
    });
    if (exact) return exact;
  }

  const query = String(params.staffQuery || params.staffId || '').trim().toLowerCase();
  if (query && prisma.staffMember?.findMany) {
    const allStaff = await prisma.staffMember
      .findMany({
        where: { organizationId: params.organizationId },
        include: { schedules: { where: { isActive: true } } },
        orderBy: { createdAt: 'asc' },
      })
      .catch(() => []);

    if (allStaff.length > 0) {
      const isDeputyQuery = /उपप्रमुख|उपमेयर|deputy|upa[\s-]*pramukh/.test(query);
      const isMayorQuery =
        !isDeputyQuery && /नगरप्रमुख|मेयर|mayor|nagar[\s-]*pramukh/.test(query);
      const isCaoQuery = /प्रमुख प्रशासकीय|cao|chief admin|हाकिम/.test(query);

      const matched = allStaff.find((s) => {
        const hay = `${s.name} ${s.designation} ${s.department} ${s.pbxExtension || ''}`.toLowerCase();
        if (isDeputyQuery) return /उपप्रमुख|उपमेयर|deputy|upa[\s-]*pramukh/.test(hay);
        if (isMayorQuery) {
          return /नगरप्रमुख|मेयर|mayor|nagar[\s-]*pramukh/.test(hay) && !/उपप्रमुख|उपमेयर|deputy/.test(hay);
        }
        if (isCaoQuery) return /प्रमुख प्रशासकीय|cao|chief admin|हाकिम/.test(hay);
        return hay.includes(query);
      });
      if (matched) return matched;
    }
  }

  if (params.staffId) return null;

  return prisma.staffMember.findFirst({
    where: { organizationId: params.organizationId },
    include: { schedules: { where: { isActive: true } } },
    orderBy: { createdAt: 'asc' },
  });
}

export async function getStaffAvailability(params: {
  organizationId: string;
  staffId?: string | null;
  staffQuery?: string | null;
  dateYmd: string;
  skipPast?: boolean;
}): Promise<{
  date: string;
  staff: { id: string; name: string; designation: string; department: string } | null;
  googleConnected: boolean;
  googleEmail: string | null;
  availableSlots: SlotOption[];
  upcomingEvents: UpcomingGoogleEvent[];
  calendarError?: string;
}> {
  const { organizationId, staffId, staffQuery, dateYmd } = params;
  const dayStart = new Date(`${dateYmd}T00:00:00+05:45`);
  const dayEnd = new Date(`${dateYmd}T23:59:59+05:45`);

  const staff = await resolveStaffMemberWithAliases({
    organizationId,
    staffId,
    staffQuery,
  });

  const [existingAppointments, cal] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        organizationId,
        ...(staff ? { staffId: staff.id } : {}),
        status: 'confirmed',
        startAt: { lt: dayEnd },
        endAt: { gt: dayStart },
      },
      select: { startAt: true, endAt: true },
    }),
    getFreeBusyAndUpcoming(organizationId, staff?.id || null, {
      timeMinIso: dayStart.toISOString(),
      timeMaxIso: dayEnd.toISOString(),
      maxResults: 20,
    }),
  ]);

  const effectiveSchedules: ScheduleWindowInput[] =
    staff && staff.schedules.length > 0
      ? staff.schedules.map((s) => ({
          dayOfWeek: s.dayOfWeek,
          startTime: s.startTime,
          endTime: s.endTime,
          slotMinutes: s.slotMinutes,
          isActive: s.isActive,
        }))
      : [0, 1, 2, 3, 4, 5].map((dow) => ({
          dayOfWeek: dow,
          startTime: '10:00',
          endTime: '16:00',
          slotMinutes: 30,
          isActive: true,
        }));

  const availableSlots = computeCandidateSlotsForDate({
    dateYmd,
    schedules: effectiveSchedules,
    existingAppointments,
    busyIntervals: cal.busyIntervals,
    skipPast: params.skipPast ?? false,
  });

  return {
    date: dateYmd,
    staff: staff
      ? {
          id: staff.id,
          name: staff.name,
          designation: staff.designation,
          department: staff.department,
        }
      : null,
    googleConnected: cal.connected,
    googleEmail: cal.googleEmail,
    availableSlots,
    upcomingEvents: cal.upcomingEvents,
    ...(cal.error ? { calendarError: cal.error } : {}),
  };
}

export async function bookAppointmentConflictFree(params: {
  organizationId: string;
  staffId?: string | null;
  staffQuery?: string | null;
  callerName: string;
  callerPhone?: string | null;
  callerEmail?: string | null;
  purpose: string;
  startIso: string;
  endIso?: string;
  crmRecordId?: string | null;
  source?: 'ai_voice' | 'manual' | 'web';
}) {
  const startAt = new Date(params.startIso);
  if (Number.isNaN(startAt.getTime())) {
    throw new Error('Invalid startIso date/time.');
  }

  let staff = await resolveStaffMemberWithAliases({
    organizationId: params.organizationId,
    staffId: params.staffId,
    staffQuery: params.staffQuery,
  });

  if (!staff && !params.staffId && !params.staffQuery) {
    staff = await prisma.staffMember.create({
      data: {
        organizationId: params.organizationId,
        name: 'General Reception Desk',
        designation: 'Duty Coordinator',
        department: 'General Desk',
        schedules: {
          create: [0, 1, 2, 3, 4, 5].map((dayOfWeek) => ({
            dayOfWeek,
            startTime: '10:00',
            endTime: '16:00',
            slotMinutes: 30,
            isActive: true,
          })),
        },
      },
      include: { schedules: { where: { isActive: true } } },
    });
  }

  if (!staff) {
    throw new Error('Staff member not found for this organization.');
  }

  const defaultMinutes = staff.schedules[0]?.slotMinutes || 30;
  const endAt = params.endIso
    ? new Date(params.endIso)
    : new Date(startAt.getTime() + defaultMinutes * 60_000);
  if (Number.isNaN(endAt.getTime()) || endAt <= startAt) {
    throw new Error('endIso must be after startIso.');
  }

  // Compute Nepal local YYYY-MM-DD for fallback slots & Google lookup
  const localMs = startAt.getTime() + (5 * 60 + 45) * 60_000;
  const dateYmd = new Date(localMs).toISOString().slice(0, 10);
  const dayStart = new Date(`${dateYmd}T00:00:00+05:45`);
  const dayEnd = new Date(`${dateYmd}T23:59:59+05:45`);

  const cal = await getFreeBusyAndUpcoming(params.organizationId, staff.id, {
    timeMinIso: dayStart.toISOString(),
    timeMaxIso: dayEnd.toISOString(),
  });

  const googleOverlap = cal.busyIntervals.some(
    (b) => startAt.getTime() < b.endMs && endAt.getTime() > b.startMs
  );

  if (googleOverlap) {
    const existingForDay = await prisma.appointment.findMany({
      where: {
        organizationId: params.organizationId,
        staffId: staff.id,
        status: 'confirmed',
        startAt: { lt: dayEnd },
        endAt: { gt: dayStart },
      },
      select: { startAt: true, endAt: true },
    });
    const alternatives = computeCandidateSlotsForDate({
      dateYmd,
      schedules: staff.schedules.length > 0 ? staff.schedules : [{ dayOfWeek: getDayOfWeekInOffset(dateYmd), startTime: '10:00', endTime: '16:00', slotMinutes: defaultMinutes, isActive: true }],
      existingAppointments: existingForDay,
      busyIntervals: cal.busyIntervals,
    }).slice(0, 5);
    throw new BookingConflictError(
      'Selected slot conflicts with an existing Google Calendar event.',
      alternatives
    );
  }

  const org = await prisma.organization.findUnique({
    where: { id: params.organizationId },
    select: { industryType: true },
  });
  const industryType: IndustryType =
    (org?.industryType as IndustryType) || 'others';
  const sectorLabel = INDUSTRY_CONFIG[industryType]?.label || 'General';

  const txResult = await prisma.$transaction(async (tx) => {
    const overlap = await tx.appointment.findFirst({
      where: {
        organizationId: params.organizationId,
        staffId: staff.id,
        status: 'confirmed',
        startAt: { lt: endAt },
        endAt: { gt: startAt },
      },
      select: { id: true, startAt: true, endAt: true },
    });

    if (overlap) {
      const existingForDay = await tx.appointment.findMany({
        where: {
          organizationId: params.organizationId,
          staffId: staff.id,
          status: 'confirmed',
          startAt: { lt: dayEnd },
          endAt: { gt: dayStart },
        },
        select: { startAt: true, endAt: true },
      });
      const alternatives = computeCandidateSlotsForDate({
        dateYmd,
        schedules: staff.schedules.length > 0 ? staff.schedules : [{ dayOfWeek: getDayOfWeekInOffset(dateYmd), startTime: '10:00', endTime: '16:00', slotMinutes: defaultMinutes, isActive: true }],
        existingAppointments: existingForDay,
        busyIntervals: cal.busyIntervals,
      }).slice(0, 5);
      throw new BookingConflictError(
        'This time slot is already booked for the selected staff member.',
        alternatives
      );
    }

    let linkedCrmRecordId = params.crmRecordId || null;
    if (linkedCrmRecordId) {
      const existingRec = await tx.crmRecord.findFirst({
        where: { id: linkedCrmRecordId, organizationId: params.organizationId },
        select: { id: true },
      });
      if (!existingRec) linkedCrmRecordId = null;
    }

    if (!linkedCrmRecordId) {
      const createdRecord = await tx.crmRecord.create({
        data: {
          organizationId: params.organizationId,
          industryType,
          title: `${params.purpose} — ${params.callerName}`,
          phone: params.callerPhone || null,
          stage: 'Booked',
          priority: 'medium',
          assignedDept: staff.department,
          metadataJson: {
            sector: sectorLabel,
            staffName: staff.name,
            designation: staff.designation,
            appointmentStartIso: startAt.toISOString(),
          },
        },
        select: { id: true },
      });
      linkedCrmRecordId = createdRecord.id;
    }

    const appointment = await tx.appointment.create({
      data: {
        organizationId: params.organizationId,
        staffId: staff.id,
        crmRecordId: linkedCrmRecordId,
        callerName: params.callerName,
        callerPhone: params.callerPhone || null,
        purpose: params.purpose,
        startAt,
        endAt,
        status: 'confirmed',
        source: params.source || 'ai_voice',
        calendarSyncStatus: cal.connected ? 'pending' : 'pending',
      },
    });

    await tx.crmRecordEvent.create({
      data: {
        crmRecordId: linkedCrmRecordId,
        eventType: 'appointment_booked',
        toDept: staff.department,
        actorType: params.source === 'ai_voice' ? 'ai' : 'user',
        note: `Appointment confirmed with ${staff.name} (${staff.designation}) at ${startAt.toISOString()}`,
      },
    });

    return { appointment, linkedCrmRecordId };
  });

  // Sync outward to Google Calendar (best effort after DB lock commit)
  let updatedAppointment = txResult.appointment;
  if (cal.connected) {
    const ev = await createCalendarEvent({
      organizationId: params.organizationId,
      summary: `${params.purpose} — ${params.callerName} (${staff.name})`,
      description: `Staff: ${staff.name} (${staff.designation})\nDepartment: ${staff.department}\nCaller: ${params.callerName}\nPhone: ${params.callerPhone || 'N/A'}\nSource: ${params.source || 'ai_voice'}`,
      startAt,
      endAt,
      attendeeEmail: params.callerEmail || undefined,
    });

    updatedAppointment = await prisma.appointment.update({
      where: { id: txResult.appointment.id },
      data: {
        googleEventId: ev.ok ? ev.googleEventId || null : null,
        calendarSyncStatus: ev.ok ? 'synced' : 'failed',
      },
    });
  }

  // Unified Email & WhatsApp alert dispatch (Staff + Department + NotificationLog)
  let emailAlertSent = false;
  let whatsappHookQueued = false;
  try {
    const notifyRes = await dispatchEventNotification({
      organizationId: params.organizationId,
      eventType: /meeting|program|briefing|review/i.test(params.purpose)
        ? 'meeting_scheduled'
        : 'appointment_booked',
      referenceId: updatedAppointment.id,
      department: staff.department,
      title: `New Appointment: ${params.purpose} — ${staff.name}`,
      summary: `Staff: ${staff.name} (${staff.designation})\nCalendar Sync: ${updatedAppointment.calendarSyncStatus}`,
      priority: 'medium',
      callerName: params.callerName,
      callerPhone: params.callerPhone || null,
      scheduledAt: `${startAt.toISOString()} - ${endAt.toISOString()}`,
      staffId: staff.id,
    });
    emailAlertSent = notifyRes.emailSentCount > 0;
    whatsappHookQueued =
      notifyRes.whatsappSentCount > 0 || notifyRes.whatsappFailedCount > 0;
  } catch (err) {
    console.warn('Appointment alert skipped:', err instanceof Error ? err.message : err);
  }

  return {
    appointment: updatedAppointment,
    staff: {
      id: staff.id,
      name: staff.name,
      designation: staff.designation,
      department: staff.department,
    },
    crmRecordId: txResult.linkedCrmRecordId,
    notifications: { emailAlertSent, whatsappHookQueued },
  };
}
