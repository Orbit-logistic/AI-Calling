import { prisma } from '@/lib/db';
import { decryptSecret, encryptSecret } from '@/lib/encryption';
import { refreshGoogleAccessToken, resolveGoogleOAuthCredentials } from '@/lib/google/googleOAuth';

export interface BusyInterval {
  startMs: number;
  endMs: number;
}

export interface UpcomingGoogleEvent {
  id: string;
  title: string;
  startIso: string;
  endIso: string;
  htmlLink?: string | null;
  location?: string | null;
  description?: string | null;
}

export interface FreeBusyAndUpcomingResult {
  connected: boolean;
  googleEmail: string | null;
  calendarId: string;
  busyIntervals: BusyInterval[];
  upcomingEvents: UpcomingGoogleEvent[];
  syncToken: string | null;
  error?: string;
}

function safeDecrypt(value?: string | null): string {
  if (!value) return '';
  try {
    return decryptSecret(value);
  } catch {
    return value;
  }
}

export async function getGoogleIntegrationState(organizationId: string) {
  const row = await prisma.googleIntegration?.findUnique?.({
    where: { organizationId },
  }).catch(() => null);

  if (row && row.refreshTokenEnc) {
    return {
      connected: true,
      source: 'table' as const,
      googleEmail: row.googleEmail || null,
      calendarId: row.calendarId || 'primary',
      accessTokenEnc: row.accessTokenEnc,
      refreshTokenEnc: row.refreshTokenEnc,
      tokenExpiresAt: row.tokenExpiresAt,
      syncToken: row.syncToken || null,
    };
  }

  // Fallback bridge: read legacy VOICE_BROADCASTING FeatureConfiguration OAuth credentials
  const legacyRow = await prisma.featureConfiguration?.findUnique?.({
    where: { organizationId_featureKey: { organizationId, featureKey: 'VOICE_BROADCASTING' } },
    select: { configData: true },
  }).catch(() => null);

  const raw = (legacyRow?.configData as Record<string, unknown> | null) || {};
  const legacyRefreshEnc = typeof raw.oauthRefreshTokenEnc === 'string' ? raw.oauthRefreshTokenEnc : '';
  const legacyRefreshPlain = safeDecrypt(legacyRefreshEnc);
  if (legacyRefreshPlain) {
    return {
      connected: true,
      source: 'legacy' as const,
      googleEmail: null as string | null,
      calendarId: String(raw.calendarId || 'primary'),
      accessTokenEnc: '',
      refreshTokenEnc: legacyRefreshEnc,
      tokenExpiresAt: new Date(0),
      syncToken: null as string | null,
      legacyClientId: String(raw.oauthClientId || ''),
      legacyClientSecret: safeDecrypt(raw.oauthClientSecretEnc as string | undefined),
    };
  }

  return {
    connected: false,
    source: 'none' as const,
    googleEmail: null as string | null,
    calendarId: 'primary',
    accessTokenEnc: '',
    refreshTokenEnc: '',
    tokenExpiresAt: new Date(0),
    syncToken: null as string | null,
  };
}

export async function ensureValidGoogleAccessToken(organizationId: string): Promise<{
  accessToken: string;
  calendarId: string;
  googleEmail: string | null;
  syncToken: string | null;
}> {
  const state = await getGoogleIntegrationState(organizationId);
  if (!state.connected) {
    throw new Error('Google Calendar is not connected for this organization.');
  }

  const nowPlusBuffer = Date.now() + 60_000;
  const cachedAccess = state.accessTokenEnc ? safeDecrypt(state.accessTokenEnc) : '';
  if (cachedAccess && state.tokenExpiresAt.getTime() > nowPlusBuffer) {
    return {
      accessToken: cachedAccess,
      calendarId: state.calendarId,
      googleEmail: state.googleEmail,
      syncToken: state.syncToken,
    };
  }

  const refreshToken = safeDecrypt(state.refreshTokenEnc);
  if (!refreshToken) {
    throw new Error('Google Calendar refresh token is missing.');
  }

  const platformCreds = await resolveGoogleOAuthCredentials(organizationId);
  const clientId = ('legacyClientId' in state && state.legacyClientId) || platformCreds.clientId;
  const clientSecret = ('legacyClientSecret' in state && state.legacyClientSecret) || platformCreds.clientSecret;
  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth client credentials are not configured.');
  }

  const newAccessToken = await refreshGoogleAccessToken({
    clientId,
    clientSecret,
    refreshToken,
  });
  const newExpiresAt = new Date(Date.now() + 3500 * 1000);

  if (state.source === 'table' && prisma.googleIntegration?.update) {
    await prisma.googleIntegration
      .update({
        where: { organizationId },
        data: {
          accessTokenEnc: encryptSecret(newAccessToken),
          tokenExpiresAt: newExpiresAt,
        },
      })
      .catch(() => {});
  }

  return {
    accessToken: newAccessToken,
    calendarId: state.calendarId,
    googleEmail: state.googleEmail,
    syncToken: state.syncToken,
  };
}

export async function getFreeBusyAndUpcoming(
  organizationId: string,
  _staffId?: string | null,
  dateRange?: { timeMinIso?: string; timeMaxIso?: string; timezone?: string; maxResults?: number }
): Promise<FreeBusyAndUpcomingResult> {
  const state = await getGoogleIntegrationState(organizationId);
  if (!state.connected) {
    return {
      connected: false,
      googleEmail: null,
      calendarId: 'primary',
      busyIntervals: [],
      upcomingEvents: [],
      syncToken: null,
    };
  }

  try {
    const { accessToken, calendarId, googleEmail, syncToken } =
      await ensureValidGoogleAccessToken(organizationId);

    const now = new Date();
    const timeMinIso = dateRange?.timeMinIso || now.toISOString();
    const timeMaxIso =
      dateRange?.timeMaxIso || new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString();
    const timeZone = dateRange?.timezone || 'Asia/Kathmandu';
    const maxResults = Math.min(50, Math.max(5, dateRange?.maxResults ?? 20));

    const [fbRes, evRes] = await Promise.all([
      fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          timeMin: timeMinIso,
          timeMax: timeMaxIso,
          timeZone,
          items: [{ id: calendarId }],
        }),
      }),
      fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?` +
          new URLSearchParams({
            singleEvents: 'true',
            orderBy: 'startTime',
            timeMin: timeMinIso,
            timeMax: timeMaxIso,
            maxResults: String(maxResults),
          }).toString(),
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      ),
    ]);

    let busyIntervals: BusyInterval[] = [];
    if (fbRes.ok) {
      const fbJson = (await fbRes.json()) as {
        calendars?: Record<string, { busy?: Array<{ start: string; end: string }> }>;
      };
      busyIntervals = (fbJson.calendars?.[calendarId]?.busy || [])
        .map((b) => ({
          startMs: new Date(b.start).getTime(),
          endMs: new Date(b.end).getTime(),
        }))
        .filter((b) => !Number.isNaN(b.startMs) && !Number.isNaN(b.endMs));
    }

    let upcomingEvents: UpcomingGoogleEvent[] = [];
    let nextSyncToken = syncToken;
    if (evRes.ok) {
      const evJson = (await evRes.json()) as {
        nextSyncToken?: string;
        items?: Array<{
          id?: string;
          summary?: string;
          description?: string;
          location?: string;
          htmlLink?: string;
          start?: { dateTime?: string; date?: string };
          end?: { dateTime?: string; date?: string };
        }>;
      };
      upcomingEvents = (evJson.items || [])
        .filter((e) => e.id && (e.start?.dateTime || e.start?.date))
        .map((e) => ({
          id: String(e.id),
          title: e.summary || 'Scheduled Event',
          startIso: String(e.start?.dateTime || `${e.start?.date}T00:00:00+05:45`),
          endIso: String(e.end?.dateTime || `${e.end?.date}T23:59:59+05:45`),
          htmlLink: e.htmlLink || null,
          location: e.location || null,
          description: e.description || null,
        }));

      if (evJson.nextSyncToken && state.source === 'table' && prisma.googleIntegration?.update) {
        nextSyncToken = evJson.nextSyncToken;
        await prisma.googleIntegration
          .update({
            where: { organizationId },
            data: { syncToken: evJson.nextSyncToken },
          })
          .catch(() => {});
      }
    }

    return {
      connected: true,
      googleEmail,
      calendarId,
      busyIntervals,
      upcomingEvents,
      syncToken: nextSyncToken,
    };
  } catch (error) {
    return {
      connected: true,
      googleEmail: state.googleEmail,
      calendarId: state.calendarId,
      busyIntervals: [],
      upcomingEvents: [],
      syncToken: state.syncToken,
      error: error instanceof Error ? error.message : 'Google Calendar lookup failed.',
    };
  }
}

export async function createCalendarEvent(params: {
  organizationId: string;
  summary: string;
  description?: string;
  startAt: Date;
  endAt: Date;
  attendeeEmail?: string;
  timezone?: string;
}): Promise<{ ok: boolean; googleEventId?: string; htmlLink?: string; error?: string }> {
  const state = await getGoogleIntegrationState(params.organizationId);
  if (!state.connected) {
    return { ok: false, error: 'Google Calendar is not connected.' };
  }

  try {
    const { accessToken, calendarId } = await ensureValidGoogleAccessToken(params.organizationId);
    const timeZone = params.timezone || 'Asia/Kathmandu';
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          summary: params.summary,
          description: params.description || 'Booked via Nexus AI Scheduling',
          start: { dateTime: params.startAt.toISOString(), timeZone },
          end: { dateTime: params.endAt.toISOString(), timeZone },
          ...(params.attendeeEmail ? { attendees: [{ email: params.attendeeEmail }] } : {}),
        }),
      }
    );
    const data = (await res.json()) as {
      id?: string;
      htmlLink?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.id) {
      return {
        ok: false,
        error: data.error?.message || `Google Calendar event API returned ${res.status}.`,
      };
    }
    return { ok: true, googleEventId: data.id, htmlLink: data.htmlLink };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to create Google Calendar event.',
    };
  }
}

export async function syncOrgCalendarToKnowledgeBase(organizationId: string): Promise<{
  synced: boolean;
  eventCount: number;
}> {
  const now = new Date();
  const in14Days = new Date(now.getTime() + 14 * 24 * 3600 * 1000);

  const [cal, appointments, staffList] = await Promise.all([
    getFreeBusyAndUpcoming(organizationId, null, {
      timeMinIso: now.toISOString(),
      timeMaxIso: in14Days.toISOString(),
      maxResults: 25,
    }),
    prisma.appointment
      ?.findMany?.({
        where: {
          organizationId,
          status: 'confirmed',
          startAt: { gte: now, lte: in14Days },
        },
        include: { staff: { select: { name: true, designation: true, department: true } } },
        orderBy: { startAt: 'asc' },
        take: 25,
      })
      .catch(() => []),
    prisma.staffMember
      ?.findMany?.({
        where: { organizationId },
        include: { schedules: { where: { isActive: true } } },
      })
      .catch(() => []),
  ]);

  const lines: string[] = [
    `LIVE GOOGLE CALENDAR & STAFF SCHEDULE SYNC (${new Date().toISOString().slice(0, 10)})`,
    `Google Calendar Status: ${cal.connected ? `Connected (${cal.googleEmail || cal.calendarId})` : 'Not Connected (Using Local Schedules)'}`,
    'IMPORTANT RULE FOR AI BOOKING: Never confirm any appointment slot from memory or this static text alone. Always call get_availability / check_calendar_slots for live DB + Google Calendar slots, then call book_appointment.',
    '',
    'STAFF AVAILABILITY WINDOWS (RECURRING):',
  ];

  if (Array.isArray(staffList) && staffList.length > 0) {
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (const s of staffList) {
      const schedText = (s.schedules || [])
        .map((w) => `${dayNames[w.dayOfWeek] || w.dayOfWeek} ${w.startTime}-${w.endTime} (${w.slotMinutes}m)`)
        .join(', ');
      const roleStr = `${s.name} ${s.designation} ${s.department}`.toLowerCase();
      let aliasHint = '';
      if ((/नगरप्रमुख|मेयर|mayor/.test(roleStr)) && !/उपप्रमुख|उपमेयर|deputy/.test(roleStr)) {
        aliasHint =
          ' [AI Booking Aliases: मेयर, नगरप्रमुख, Mayor, Nagar Pramukh, नगरप्रमुख सचिवालय — Caller asking for Mayor/Nagar Pramukh appointment books this StaffID]';
      } else if (/उपप्रमुख|उपमेयर|deputy|upa.?pramukh/.test(roleStr)) {
        aliasHint =
          ' [AI Booking Aliases: उपमेयर, उपप्रमुख, Deputy Mayor, Upa-Pramukh, उपप्रमुख सचिवालय — Caller asking for Deputy Mayor/Upa-Pramukh appointment books this StaffID]';
      } else if (/प्रमुख प्रशासकीय|cao|chief admin/.test(roleStr)) {
        aliasHint =
          ' [AI Booking Aliases: प्रमुख प्रशासकीय अधिकृत, हाकिम, CAO, Chief Admin Officer]';
      }
      lines.push(
        `- [StaffID: ${s.id}] ${s.name} (${s.designation}, Dept: ${s.department}${s.pbxExtension ? `, Ext: ${s.pbxExtension}` : ''}): ${schedText || 'By appointment'}${aliasHint}`
      );
    }
  } else {
    lines.push('- No custom staff schedules configured yet.');
  }

  const in7DaysMs = now.getTime() + 7 * 24 * 3600 * 1000;
  const next7DaysEvents = cal.upcomingEvents.filter((ev) => new Date(ev.startIso).getTime() <= in7DaysMs);
  lines.push('', `UPCOMING 7-DAY BUSY SUMMARY (${next7DaysEvents.length} calendar events):`);
  if (next7DaysEvents.length > 0) {
    for (const ev of next7DaysEvents.slice(0, 20)) {
      lines.push(`- BUSY: ${ev.title} (${ev.startIso} to ${ev.endIso})`);
    }
  } else {
    lines.push('- No busy Google Calendar blocks in the next 7 days.');
  }

  lines.push('', 'UPCOMING GOOGLE CALENDAR EVENTS (14 DAYS):');
  if (cal.upcomingEvents.length > 0) {
    for (const ev of cal.upcomingEvents) {
      lines.push(`- ${ev.title}: ${ev.startIso} to ${ev.endIso}${ev.location ? ` @ ${ev.location}` : ''}`);
    }
  } else {
    lines.push('- No upcoming Google Calendar events in the next 14 days.');
  }

  if (Array.isArray(appointments) && appointments.length > 0) {
    lines.push('', 'CONFIRMED APPOINTMENTS:');
    for (const appt of appointments) {
      lines.push(
        `- ${appt.purpose} with ${appt.staff?.name || 'Staff'} (${appt.callerName}): ${appt.startAt.toISOString()} - ${appt.endAt.toISOString()}`
      );
    }
  }

  const content = lines.join('\n');
  const kbName = 'Google Calendar & Staff Schedule (Live Sync)';
  const existing = await prisma.knowledgeBase?.findFirst?.({
    where: { organizationId, name: kbName },
    select: { id: true },
  });
  if (existing) {
    await prisma.knowledgeBase.update({
      where: { id: existing.id },
      data: { content },
    });
  } else if (prisma.knowledgeBase?.create) {
    await prisma.knowledgeBase.create({
      data: {
        organizationId,
        name: kbName,
        content,
      },
    });
  }

  return {
    synced: true,
    eventCount: cal.upcomingEvents.length + (Array.isArray(appointments) ? appointments.length : 0),
  };
}
