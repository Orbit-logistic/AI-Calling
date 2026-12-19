import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { getFreeBusyAndUpcoming, syncOrgCalendarToKnowledgeBase } from '@/lib/googleCalendar';
import { BookingConflictError, bookAppointmentConflictFree } from '@/lib/schedulingService';

const CreateScheduleSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('RECURRING_STAFF'),
    staffId: z.string().trim().optional(),
    name: z.string().trim().min(1, 'Staff name is required').max(120),
    designation: z.string().trim().min(1, 'Designation is required').max(120),
    department: z.string().trim().min(1, 'Department is required').max(120),
    email: z.string().trim().email().optional().nullable().or(z.literal('')),
    whatsappPhone: z.string().trim().max(40).optional().nullable(),
    notifyEmail: z.boolean().optional().default(true),
    notifyWhatsapp: z.boolean().optional().default(true),
    pbxExtension: z.string().trim().max(30).optional().nullable(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1),
    startTime: z.string().regex(/^\d{1,2}:\d{2}$/),
    endTime: z.string().regex(/^\d{1,2}:\d{2}$/),
    slotMinutes: z.coerce.number().int().min(10).max(180).default(30),
  }),
  z.object({
    mode: z.literal('ONE_OFF_APPOINTMENT'),
    staffId: z.string().trim().min(1, 'Please select a staff member'),
    callerName: z.string().trim().min(1, 'Attendee / Caller name is required').max(140),
    callerPhone: z.string().trim().max(40).optional().nullable(),
    purpose: z.string().trim().min(1, 'Purpose is required').max(200),
    startIso: z.string().trim().min(1),
    endIso: z.string().trim().optional(),
  }),
  z.object({
    mode: z.literal('SYNC_KB'),
  }),
]);

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const now = new Date();
    const in14Days = new Date(now.getTime() + 14 * 24 * 3600 * 1000);

    const [staffMembers, appointments, extensions, googleCal] = await Promise.all([
      prisma.staffMember.findMany({
        where: { organizationId },
        include: { schedules: { where: { isActive: true }, orderBy: { dayOfWeek: 'asc' } } },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.appointment.findMany({
        where: {
          organizationId,
          status: { in: ['confirmed', 'rescheduled'] },
          endAt: { gte: now },
        },
        include: {
          staff: { select: { id: true, name: true, designation: true, department: true } },
        },
        orderBy: { startAt: 'asc' },
        take: 25,
      }),
      prisma.officeExtension.findMany({
        where: { organizationId },
        select: { extensionNumber: true, label: true, department: true, assignedName: true },
        orderBy: { extensionNumber: 'asc' },
      }),
      getFreeBusyAndUpcoming(organizationId, null, {
        timeMinIso: now.toISOString(),
        timeMaxIso: in14Days.toISOString(),
        maxResults: 20,
      }),
    ]);

    return NextResponse.json({
      ok: true,
      googleConnected: googleCal.connected,
      googleEmail: googleCal.googleEmail,
      calendarError: googleCal.error || null,
      upcomingGoogleEvents: googleCal.upcomingEvents,
      staffMembers,
      appointments,
      extensions,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load schedules' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body: unknown = await req.json().catch(() => ({}));
    const parsed = CreateScheduleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid schedule payload' },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (input.mode === 'SYNC_KB') {
      const result = await syncOrgCalendarToKnowledgeBase(organizationId);
      return NextResponse.json({ ok: true, ...result });
    }

    if (input.mode === 'ONE_OFF_APPOINTMENT') {
      const booked = await bookAppointmentConflictFree({
        organizationId,
        staffId: input.staffId,
        callerName: input.callerName,
        callerPhone: input.callerPhone || null,
        purpose: input.purpose,
        startIso: input.startIso,
        endIso: input.endIso,
        source: 'manual',
      });
      await syncOrgCalendarToKnowledgeBase(organizationId).catch(() => {});
      return NextResponse.json({ ok: true, ...booked }, { status: 201 });
    }

    // RECURRING_STAFF
    let staff = input.staffId
      ? await prisma.staffMember.findFirst({ where: { id: input.staffId, organizationId } })
      : null;

    if (!staff) {
      staff = await prisma.staffMember.create({
        data: {
          organizationId,
          name: input.name,
          designation: input.designation,
          department: input.department,
          email: input.email || null,
          whatsappPhone: input.whatsappPhone || null,
          notifyEmail: input.notifyEmail ?? true,
          notifyWhatsapp: input.notifyWhatsapp ?? true,
          pbxExtension: input.pbxExtension || null,
        },
      });
    } else {
      staff = await prisma.staffMember.update({
        where: { id: staff.id },
        data: {
          name: input.name,
          designation: input.designation,
          department: input.department,
          email: input.email || null,
          whatsappPhone: input.whatsappPhone || null,
          notifyEmail: input.notifyEmail ?? true,
          notifyWhatsapp: input.notifyWhatsapp ?? true,
          pbxExtension: input.pbxExtension || null,
        },
      });
    }

    await prisma.staffSchedule.deleteMany({
      where: { staffId: staff.id, dayOfWeek: { in: input.daysOfWeek } },
    });

    await prisma.staffSchedule.createMany({
      data: input.daysOfWeek.map((dayOfWeek) => ({
        staffId: staff.id,
        dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
        slotMinutes: input.slotMinutes,
        isActive: true,
      })),
    });

    await syncOrgCalendarToKnowledgeBase(organizationId).catch(() => {});
    const fullStaff = await prisma.staffMember.findUnique({
      where: { id: staff.id },
      include: { schedules: { orderBy: { dayOfWeek: 'asc' } } },
    });
    return NextResponse.json({ ok: true, staff: fullStaff }, { status: 201 });
  } catch (error) {
    if (error instanceof BookingConflictError) {
      return NextResponse.json(
        {
          ok: false,
          code: 'SLOT_CONFLICT',
          error: error.message,
          alternativeSlots: error.alternativeSlots,
        },
        { status: 409 }
      );
    }
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save schedule' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const kind = req.nextUrl.searchParams.get('kind');
    const id = req.nextUrl.searchParams.get('id');
    if (!kind || !id) {
      return NextResponse.json({ error: 'kind and id are required' }, { status: 400 });
    }

    if (kind === 'appointment') {
      await prisma.appointment.updateMany({
        where: { id, organizationId },
        data: { status: 'cancelled' },
      });
    } else if (kind === 'staff') {
      await prisma.staffMember.deleteMany({
        where: { id, organizationId },
      });
    } else {
      return NextResponse.json({ error: 'Unsupported delete kind' }, { status: 400 });
    }

    await syncOrgCalendarToKnowledgeBase(organizationId).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: 'Failed to remove item' }, { status: 500 });
  }
}
