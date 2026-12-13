import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { decryptSecret, encryptSecret } from '@/lib/encryption';
import { inferIndustryFromOrgName } from '@/lib/crm/industryProfiles';

export interface GoogleCalendarConfig {
  calendarId: string;
  oauthClientId: string;
  oauthClientSecret: string;
  oauthRefreshToken: string;
  timezone: string;
  slotDurationMinutes: number;
}

export interface BookedCalendarEvent {
  id: string;
  googleEventId: string;
  htmlLink: string | null;
  title: string;
  startIso: string;
  endIso: string;
  personName: string;
  personPhone: string;
  personEmail: string;
  purpose: string;
  status: 'CONFIRMED' | 'RESCHEDULED' | 'CANCELLED';
  source: 'AI_VOICE' | 'CRM_MANUAL';
  createdAt: string;
  contactId?: string | null;
}

function safeDecrypt(val?: string | null): string {
  if (!val) return '';
  try {
    return decryptSecret(val);
  } catch {
    return val;
  }
}

export async function getOrganizationIndustry(organizationId: string): Promise<string> {
  const [row, org] = await Promise.all([
    prisma.featureConfiguration.findUnique({
      where: { organizationId_featureKey: { organizationId, featureKey: 'CALL_NOTES' } },
      select: { configData: true },
    }),
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { name: true },
    }),
  ]);
  const cfg = (row?.configData as { industrySector?: string } | null) || {};
  const explicit = String(cfg.industrySector || '').trim();
  if (explicit) return explicit;
  const inferred = inferIndustryFromOrgName(org?.name, null);
  return inferred.label;
}

export async function saveOrganizationIndustry(organizationId: string, industrySector: string): Promise<void> {
  const existing = await prisma.featureConfiguration.findUnique({
    where: { organizationId_featureKey: { organizationId, featureKey: 'CALL_NOTES' } },
    select: { configData: true },
  });
  const prev = (existing?.configData as Record<string, unknown> | null) || {};
  await prisma.featureConfiguration.upsert({
    where: { organizationId_featureKey: { organizationId, featureKey: 'CALL_NOTES' } },
    create: {
      organizationId,
      featureKey: 'CALL_NOTES',
      configData: { ...prev, industrySector: industrySector.trim() } as Prisma.InputJsonValue,
    },
    update: {
      configData: { ...prev, industrySector: industrySector.trim() } as Prisma.InputJsonValue,
    },
  });
}

export async function getGoogleCalendarConfig(organizationId: string): Promise<{
  config: GoogleCalendarConfig;
  isConnected: boolean;
  bookings: BookedCalendarEvent[];
}> {
  const row = await prisma.featureConfiguration.findUnique({
    where: { organizationId_featureKey: { organizationId, featureKey: 'VOICE_BROADCASTING' } },
    select: { configData: true },
  });
  const raw = (row?.configData as Record<string, unknown> | null) || {};
  const config: GoogleCalendarConfig = {
    calendarId: String(raw.calendarId || 'primary'),
    oauthClientId: String(raw.oauthClientId || ''),
    oauthClientSecret: safeDecrypt(raw.oauthClientSecretEnc as string | undefined),
    oauthRefreshToken: safeDecrypt(raw.oauthRefreshTokenEnc as string | undefined),
    timezone: String(raw.timezone || 'Asia/Kathmandu'),
    slotDurationMinutes: Math.max(15, Math.min(120, Number(raw.slotDurationMinutes) || 30)),
  };
  const isConnected = Boolean(
    config.calendarId && config.oauthClientId && config.oauthClientSecret && config.oauthRefreshToken
  );
  const bookings = Array.isArray(raw.bookings) ? (raw.bookings as BookedCalendarEvent[]) : [];
  return { config, isConnected, bookings };
}

export async function saveGoogleCalendarConfig(
  organizationId: string,
  input: Partial<GoogleCalendarConfig>
): Promise<{ isConnected: boolean }> {
  const { config: current, bookings } = await getGoogleCalendarConfig(organizationId);
  const next: GoogleCalendarConfig = {
    calendarId: input.calendarId !== undefined ? String(input.calendarId).trim() || 'primary' : current.calendarId,
    oauthClientId:
      input.oauthClientId !== undefined ? String(input.oauthClientId).trim() : current.oauthClientId,
    oauthClientSecret:
      input.oauthClientSecret && !input.oauthClientSecret.includes('••')
        ? String(input.oauthClientSecret).trim()
        : current.oauthClientSecret,
    oauthRefreshToken:
      input.oauthRefreshToken && !input.oauthRefreshToken.includes('••')
        ? String(input.oauthRefreshToken).trim()
        : current.oauthRefreshToken,
    timezone: input.timezone !== undefined ? String(input.timezone).trim() || 'Asia/Kathmandu' : current.timezone,
    slotDurationMinutes:
      input.slotDurationMinutes !== undefined
        ? Math.max(15, Math.min(120, Number(input.slotDurationMinutes) || 30))
        : current.slotDurationMinutes,
  };

  await prisma.featureConfiguration.upsert({
    where: { organizationId_featureKey: { organizationId, featureKey: 'VOICE_BROADCASTING' } },
    create: {
      organizationId,
      featureKey: 'VOICE_BROADCASTING',
      configData: {
        calendarId: next.calendarId,
        oauthClientId: next.oauthClientId,
        oauthClientSecretEnc: next.oauthClientSecret ? encryptSecret(next.oauthClientSecret) : '',
        oauthRefreshTokenEnc: next.oauthRefreshToken ? encryptSecret(next.oauthRefreshToken) : '',
        timezone: next.timezone,
        slotDurationMinutes: next.slotDurationMinutes,
        bookings,
      } as unknown as Prisma.InputJsonValue,
    },
    update: {
      configData: {
        calendarId: next.calendarId,
        oauthClientId: next.oauthClientId,
        oauthClientSecretEnc: next.oauthClientSecret ? encryptSecret(next.oauthClientSecret) : '',
        oauthRefreshTokenEnc: next.oauthRefreshToken ? encryptSecret(next.oauthRefreshToken) : '',
        timezone: next.timezone,
        slotDurationMinutes: next.slotDurationMinutes,
        bookings,
      } as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    isConnected: Boolean(
      next.calendarId && next.oauthClientId && next.oauthClientSecret && next.oauthRefreshToken
    ),
  };
}

async function fetchGoogleAccessToken(cfg: GoogleCalendarConfig): Promise<string> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cfg.oauthClientId,
      client_secret: cfg.oauthClientSecret,
      refresh_token: cfg.oauthRefreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const data = (await res.json()) as { access_token?: string; error_description?: string };
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || 'Google Calendar OAuth token refresh failed.');
  }
  return data.access_token;
}

export async function getAvailableGoogleSlots(organizationId: string, dateYmd: string): Promise<{
  connected: boolean;
  date: string;
  availableSlots: string[];
  error?: string;
}> {
  const { config, isConnected } = await getGoogleCalendarConfig(organizationId);
  if (!isConnected) {
    return {
      connected: false,
      date: dateYmd,
      availableSlots: [],
      error: 'Google Calendar is not connected for this organization. Please configure OAuth credentials first.',
    };
  }

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { businessHours: true },
  });
  const bh = (org?.businessHours as { start?: string; end?: string } | null) || {};
  const startHour = Number(String(bh.start || '09:00').split(':')[0]) || 9;
  const endHour = Number(String(bh.end || '17:00').split(':')[0]) || 17;

  const dayStartIso = `${dateYmd}T${String(startHour).padStart(2, '0')}:00:00+05:45`;
  const dayEndIso = `${dateYmd}T${String(endHour).padStart(2, '0')}:00:00+05:45`;

  const accessToken = await fetchGoogleAccessToken(config);
  const fbRes = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      timeMin: new Date(dayStartIso).toISOString(),
      timeMax: new Date(dayEndIso).toISOString(),
      timeZone: config.timezone,
      items: [{ id: config.calendarId }],
    }),
  });
  const fbData = (await fbRes.json()) as {
    calendars?: Record<string, { busy?: Array<{ start: string; end: string }> }>;
    error?: { message?: string };
  };
  if (!fbRes.ok) {
    throw new Error(fbData.error?.message || 'Google Calendar FreeBusy lookup failed.');
  }

  const busyIntervals = (fbData.calendars?.[config.calendarId]?.busy || []).map((b) => ({
    start: new Date(b.start).getTime(),
    end: new Date(b.end).getTime(),
  }));

  const stepMs = config.slotDurationMinutes * 60_000;
  const cursorStart = new Date(dayStartIso).getTime();
  const cursorEnd = new Date(dayEndIso).getTime();
  const availableSlots: string[] = [];

  for (let t = cursorStart; t + stepMs <= cursorEnd; t += stepMs) {
    const slotEnd = t + stepMs;
    const overlaps = busyIntervals.some((b) => t < b.end && slotEnd > b.start);
    if (!overlaps) {
      availableSlots.push(new Date(t).toISOString());
    }
  }

  return { connected: true, date: dateYmd, availableSlots };
}

export async function bookGoogleCalendarAppointment(
  organizationId: string,
  params: {
    startIso: string;
    personName: string;
    personPhone: string;
    personEmail?: string;
    purpose: string;
    source?: 'AI_VOICE' | 'CRM_MANUAL';
  }
): Promise<{
  ok: boolean;
  booking?: BookedCalendarEvent;
  error?: string;
}> {
  const { config, isConnected, bookings } = await getGoogleCalendarConfig(organizationId);
  if (!isConnected) {
    return {
      ok: false,
      error: 'Google Calendar OAuth is required before booking appointments. Please connect Google Calendar first.',
    };
  }

  const startDate = new Date(params.startIso);
  if (Number.isNaN(startDate.getTime())) {
    return { ok: false, error: 'Invalid appointment date/time.' };
  }
  const endDate = new Date(startDate.getTime() + config.slotDurationMinutes * 60_000);
  const accessToken = await fetchGoogleAccessToken(config);

  const eventRes = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(config.calendarId)}/events`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        summary: `${params.purpose} — ${params.personName}`,
        description: `Booked via Nexus AI (${params.source || 'AI_VOICE'})\nName: ${params.personName}\nPhone: ${params.personPhone}\nEmail: ${params.personEmail || 'N/A'}`,
        start: { dateTime: startDate.toISOString(), timeZone: config.timezone },
        end: { dateTime: endDate.toISOString(), timeZone: config.timezone },
        ...(params.personEmail ? { attendees: [{ email: params.personEmail }] } : {}),
      }),
    }
  );
  const evData = (await eventRes.json()) as {
    id?: string;
    htmlLink?: string;
    error?: { message?: string };
  };
  if (!eventRes.ok || !evData.id) {
    return { ok: false, error: evData.error?.message || 'Google Calendar event creation failed.' };
  }

  // Sync to CRM Contact + Reminder + Note
  const cleanPhone = params.personPhone.trim();
  const tail = cleanPhone.replace(/\D/g, '').slice(-9);
  let contact = await prisma.crmContact.findFirst({
    where: {
      organizationId,
      OR: [
        ...(cleanPhone ? [{ phone: cleanPhone }] : []),
        ...(tail ? [{ phone: { endsWith: tail } }] : []),
        ...(params.personEmail ? [{ email: params.personEmail }] : []),
      ],
    },
    select: { id: true },
  });
  if (!contact) {
    contact = await prisma.crmContact.create({
      data: {
        organizationId,
        name: params.personName || cleanPhone || 'Guest',
        phone: cleanPhone || null,
        email: params.personEmail || null,
      },
      select: { id: true },
    });
  }

  const author = await prisma.user.findFirst({
    where: { organizationId },
    select: { id: true },
  });

  await Promise.all([
    prisma.crmReminder.create({
      data: {
        organizationId,
        contactId: contact.id,
        type: 'REMINDER',
        title: `Appointment: ${params.purpose}`,
        description: `Google Calendar Event (${evData.id}) | ${params.personName} (${cleanPhone})`,
        dueDate: startDate,
        status: 'PENDING',
      },
    }),
    author
      ? prisma.crmNote.create({
          data: {
            organizationId,
            contactId: contact.id,
            authorId: author.id,
            content: `[GOOGLE CALENDAR BOOKED] ${params.purpose} at ${startDate.toISOString()} (${evData.htmlLink || evData.id})`,
          },
        })
      : Promise.resolve(),
  ]);

  const booking: BookedCalendarEvent = {
    id: `gcal-${Date.now()}`,
    googleEventId: evData.id,
    htmlLink: evData.htmlLink || null,
    title: params.purpose,
    startIso: startDate.toISOString(),
    endIso: endDate.toISOString(),
    personName: params.personName,
    personPhone: cleanPhone,
    personEmail: params.personEmail || '',
    purpose: params.purpose,
    status: 'CONFIRMED',
    source: params.source || 'AI_VOICE',
    createdAt: new Date().toISOString(),
    contactId: contact.id,
  };

  const row = await prisma.featureConfiguration.findUnique({
    where: { organizationId_featureKey: { organizationId, featureKey: 'VOICE_BROADCASTING' } },
    select: { configData: true },
  });
  const prev = (row?.configData as Record<string, unknown> | null) || {};
  await prisma.featureConfiguration.update({
    where: { organizationId_featureKey: { organizationId, featureKey: 'VOICE_BROADCASTING' } },
    data: {
      configData: {
        ...prev,
        bookings: [booking, ...bookings].slice(0, 150),
      } as unknown as Prisma.InputJsonValue,
    },
  });

  return { ok: true, booking };
}

export async function updateOrCancelGoogleAppointment(
  organizationId: string,
  params: { bookingId: string; action: 'RESCHEDULE' | 'CANCEL'; newStartIso?: string; newTitle?: string }
): Promise<{ ok: boolean; error?: string }> {
  const { config, isConnected, bookings } = await getGoogleCalendarConfig(organizationId);
  if (!isConnected) return { ok: false, error: 'Google Calendar is not connected.' };
  const idx = bookings.findIndex((b) => b.id === params.bookingId);
  if (idx < 0) return { ok: false, error: 'Booking not found.' };

  const target = bookings[idx];
  const accessToken = await fetchGoogleAccessToken(config);

  if (params.action === 'CANCEL') {
    await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(config.calendarId)}/events/${encodeURIComponent(target.googleEventId)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } }
    ).catch(() => {});
    bookings[idx] = { ...target, status: 'CANCELLED' };
  } else if (params.action === 'RESCHEDULE' && params.newStartIso) {
    const startDate = new Date(params.newStartIso);
    const endDate = new Date(startDate.getTime() + config.slotDurationMinutes * 60_000);
    await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(config.calendarId)}/events/${encodeURIComponent(target.googleEventId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...(params.newTitle ? { summary: `${params.newTitle} — ${target.personName}` } : {}),
          start: { dateTime: startDate.toISOString(), timeZone: config.timezone },
          end: { dateTime: endDate.toISOString(), timeZone: config.timezone },
        }),
      }
    );
    bookings[idx] = {
      ...target,
      title: params.newTitle || target.title,
      purpose: params.newTitle || target.purpose,
      startIso: startDate.toISOString(),
      endIso: endDate.toISOString(),
      status: 'RESCHEDULED',
    };
  }

  const row = await prisma.featureConfiguration.findUnique({
    where: { organizationId_featureKey: { organizationId, featureKey: 'VOICE_BROADCASTING' } },
    select: { configData: true },
  });
  const prev = (row?.configData as Record<string, unknown> | null) || {};
  await prisma.featureConfiguration.update({
    where: { organizationId_featureKey: { organizationId, featureKey: 'VOICE_BROADCASTING' } },
    data: {
      configData: { ...prev, bookings } as unknown as Prisma.InputJsonValue,
    },
  });

  return { ok: true };
}
