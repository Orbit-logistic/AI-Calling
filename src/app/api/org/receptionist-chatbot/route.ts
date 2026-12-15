import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requireOrganizationMember } from '@/lib/authorization';
import {
  CALENDAR_EVENTS_PREFIX,
  OFFICE_HOURS_PREFIX,
  parseCalendarEventsFromKbContent,
  parseOfficeHoursFromKbContent,
} from '@/lib/knowledge/nepaliCalendar';

export async function GET() {
  try {
    const user = await requireOrganizationMember();
    if (!user.organizationId) {
      return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
    }

    const [
      receptionistFeature,
      chatbotFeature,
      extensions,
      kbCount,
      pendingRemindersCount,
      openTicketsCount,
      org,
      kbScheduleRows,
      kbDocsRaw,
      openTicketsRaw,
    ] = await Promise.all([
      prisma.featureConfiguration.findUnique({
        where: {
          organizationId_featureKey: {
            organizationId: user.organizationId,
            featureKey: 'TRANSFERS',
          },
        },
      }),
      prisma.featureConfiguration.findUnique({
        where: {
          organizationId_featureKey: {
            organizationId: user.organizationId,
            featureKey: 'CLICK_TO_CALL',
          },
        },
      }),
      prisma.officeExtension.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { extensionNumber: 'asc' },
        select: { id: true, extensionNumber: true, label: true, status: true },
      }),
      prisma.knowledgeBase.count({ where: { organizationId: user.organizationId } }),
      prisma.crmReminder.count({
        where: { organizationId: user.organizationId, status: 'PENDING' },
      }),
      prisma.crmTicket.count({
        where: { organizationId: user.organizationId, status: 'OPEN' },
      }),
      prisma.organization.findUnique({
        where: { id: user.organizationId },
        select: { id: true, name: true },
      }),
      prisma.knowledgeBase.findMany({
        where: {
          organizationId: user.organizationId,
          OR: [
            { name: { startsWith: OFFICE_HOURS_PREFIX } },
            { name: { startsWith: CALENDAR_EVENTS_PREFIX } },
          ],
        },
        orderBy: { updatedAt: 'desc' },
        select: { name: true, content: true },
      }),
      prisma.knowledgeBase.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { updatedAt: 'desc' },
        take: 25,
        select: { id: true, name: true, content: true, updatedAt: true },
      }),
      prisma.crmTicket.findMany({
        where: { organizationId: user.organizationId, status: 'OPEN' },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          title: true,
          priority: true,
          status: true,
          createdAt: true,
          contact: { select: { name: true, phone: true } },
        },
      }),
    ]);

    const officeHoursRow = kbScheduleRows.find((r) => r.name.startsWith(OFFICE_HOURS_PREFIX));
    const calendarRow = kbScheduleRows.find((r) => r.name.startsWith(CALENDAR_EVENTS_PREFIX));
    const parsedSchedule = officeHoursRow ? parseOfficeHoursFromKbContent(officeHoursRow.content) : null;
    const firstOpenDay = parsedSchedule?.find((d) => d.open);
    const closedDays = parsedSchedule
      ? parsedSchedule.filter((d) => !d.open).map((d) => d.day.slice(0, 3))
      : [];
    const kbWorkingHours = parsedSchedule
      ? firstOpenDay
        ? `${firstOpenDay.openTime} - ${firstOpenDay.closeTime}`
        : 'Closed'
      : null;

    const todayIso = new Date().toISOString().slice(0, 10);
    const upcomingHolidays = calendarRow
      ? parseCalendarEventsFromKbContent(calendarRow.content)
          .filter((ev) => ev.adDate >= todayIso)
          .slice(0, 3)
      : [];

    return NextResponse.json({
      organizationId: user.organizationId,
      organizationName: org?.name || 'Organization',
      extensions,
      kbDocs: kbDocsRaw.map((d) => ({
        id: d.id,
        name: d.name,
        preview: (d.content || '').slice(0, 120),
        updatedAt: d.updatedAt,
      })),
      openTickets: openTicketsRaw,
      stats: {
        kbCount,
        pendingRemindersCount,
        openTicketsCount,
      },
      receptionist: {
        enabled: receptionistFeature?.isEnabledByAdmin ?? true,
        config: {
          greeting:
            'नमस्ते! स्वागत छ। तपाईं कुन सेवा वा विभागको बारेमा बुझ्न चाहनुहुन्छ? आवश्यक परे म तपाईंको कल सिधै सम्बन्धित डेस्कमा पठाइदिनेछु।',
          language: 'ne-NP',
          voiceTonePreset: 'neutral',
          afterHoursAutoAnswer: true,
          firstRingPickup: true,
          defaultTransferExt: extensions[0]?.extensionNumber || '',
          autoBookReminders: true,
          autoCreateTickets: true,
          workingHours: kbWorkingHours || '10:00 - 17:00',
          closedDays,
          upcomingHolidays,
          ...((receptionistFeature?.configData as Record<string, unknown>) || {}),
          ...(kbWorkingHours ? { workingHours: kbWorkingHours } : {}),
        },
      },
      chatbot: {
        enabled: chatbotFeature?.isEnabledByAdmin ?? true,
        config: (chatbotFeature?.configData as Record<string, unknown>) || {
          widgetTitle: `${org?.name || 'Nexus'} AI Assistant`,
          welcomeMessage:
            'Hello! Ask anything by voice or chat about our services, timings, or follow-ups.',
          language: 'bilingual',
          voiceEnabled: true,
          chatEnabled: true,
          syncToCrm: true,
          allowedDomain: '',
        },
      },
    });
  } catch (error) {
    console.error('[GET /api/org/receptionist-chatbot]', error);
    return NextResponse.json({ error: 'Unauthorized or failed to load config' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireOrganizationMember();
    if (!user.organizationId) {
      return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
    }

    const body = (await request.json()) as {
      action?: string;
      ticketId?: string;
      section?: 'receptionist' | 'website-chatbot';
      enabled?: boolean;
      config?: Record<string, unknown>;
    };

    if (body.action === 'resolve_ticket' && body.ticketId) {
      await prisma.crmTicket.updateMany({
        where: { id: body.ticketId, organizationId: user.organizationId },
        data: { status: 'RESOLVED' },
      });
      return NextResponse.json({ success: true });
    }

    if (body.section !== 'receptionist' && body.section !== 'website-chatbot') {
      return NextResponse.json({ error: 'Invalid section' }, { status: 400 });
    }

    const featureKey = body.section === 'receptionist' ? 'TRANSFERS' : 'CLICK_TO_CALL';
    const existingFeature = await prisma.featureConfiguration.findUnique({
      where: {
        organizationId_featureKey: {
          organizationId: user.organizationId,
          featureKey,
        },
      },
      select: { configData: true },
    });
    const existingConfig =
      existingFeature?.configData &&
      typeof existingFeature.configData === 'object' &&
      !Array.isArray(existingFeature.configData)
        ? (existingFeature.configData as Record<string, unknown>)
        : {};
    const configData = {
      ...existingConfig,
      ...(body.config || {}),
    } as Prisma.InputJsonObject;

    const saved = await prisma.featureConfiguration.upsert({
      where: {
        organizationId_featureKey: {
          organizationId: user.organizationId,
          featureKey,
        },
      },
      update: {
        isEnabledByAdmin: body.enabled ?? true,
        configData,
      },
      create: {
        organizationId: user.organizationId,
        featureKey,
        isEnabledByAdmin: body.enabled ?? true,
        isUnlockedByPayment: true,
        configData,
      },
    });

    // Also sync Receptionist settings straight into primary AIAgent & Organization businessHours for live SIP calls
    if (body.section === 'receptionist' && body.config) {
      const cfg = body.config as {
        greeting?: string;
        workingHours?: string;
        defaultTransferExt?: string;
      };
      const firstAgent = await prisma.aIAgent.findFirst({
        where: { organizationId: user.organizationId },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (firstAgent) {
        await prisma.aIAgent.update({
          where: { id: firstAgent.id },
          data: {
            ...(cfg.greeting ? { greeting: String(cfg.greeting) } : {}),
            ...(cfg.defaultTransferExt !== undefined
              ? { fallbackTarget: cfg.defaultTransferExt ? `Ext ${cfg.defaultTransferExt}` : 'Voicemail' }
              : {}),
          },
        });
      }
      if (cfg.workingHours) {
        const match = String(cfg.workingHours).match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
        if (match) {
          const toMins = (v: string) => {
            const [h, m] = v.split(':').map(Number);
            return h * 60 + m;
          };
          const validClock = (v: string) => {
            const [h, m] = v.split(':').map(Number);
            return h >= 0 && h <= 23 && m >= 0 && m <= 59;
          };
          const startHm = match[1].padStart(5, '0');
          let endHm = match[2].padStart(5, '0');
          // A bare end earlier than start (e.g. "09:00 - 04:00") means afternoon (16:00)
          if (validClock(endHm) && toMins(endHm) <= toMins(startHm) && toMins(endHm) < 720) {
            endHm = `${String(Number(endHm.slice(0, 2)) + 12).padStart(2, '0')}:${endHm.slice(3)}`;
          }
          if (validClock(startHm) && validClock(endHm) && toMins(startHm) < toMins(endHm)) {
            const org = await prisma.organization.findUnique({
              where: { id: user.organizationId },
              select: { businessHours: true },
            });
            const prev =
              org?.businessHours && typeof org.businessHours === 'object' && !Array.isArray(org.businessHours)
                ? (org.businessHours as Record<string, unknown>)
                : {};
            await prisma.organization.update({
              where: { id: user.organizationId },
              data: {
                businessHours: {
                  ...prev,
                  start: startHm,
                  end: endHm,
                } as Prisma.InputJsonObject,
              },
            });
          }
        }
      }
    }

    return NextResponse.json({
      ok: true,
      enabled: saved.isEnabledByAdmin,
      config: saved.configData,
    });
  } catch (error) {
    console.error('[POST /api/org/receptionist-chatbot]', error);
    return NextResponse.json({ error: 'Failed to save configuration' }, { status: 500 });
  }
}
