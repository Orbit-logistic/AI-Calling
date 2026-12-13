import { NextResponse } from 'next/server';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import {
  getGoogleCalendarConfig,
  getOrganizationIndustry,
  saveGoogleCalendarConfig,
  saveOrganizationIndustry,
} from '@/lib/calendar/googleCalendarService';
import { resolveIndustryProfile } from '@/lib/crm/industryProfiles';

export async function GET() {
  try {
    const { organizationId } = await requireOrganizationMember();
    const [{ config, isConnected, bookings }, industryRaw] = await Promise.all([
      getGoogleCalendarConfig(organizationId),
      getOrganizationIndustry(organizationId),
    ]);

    return NextResponse.json({
      isConnected,
      industrySector: industryRaw || 'IT, Software & SaaS',
      industryProfile: resolveIndustryProfile(industryRaw),
      config: {
        calendarId: config.calendarId,
        oauthClientId: config.oauthClientId,
        oauthClientSecret: config.oauthClientSecret ? '••••••••' : '',
        oauthRefreshToken: config.oauthRefreshToken ? '••••••••' : '',
        hasClientSecret: Boolean(config.oauthClientSecret),
        hasRefreshToken: Boolean(config.oauthRefreshToken),
        timezone: config.timezone,
        slotDurationMinutes: config.slotDurationMinutes,
      },
      bookings,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: 'Failed to load Google Calendar config' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body = (await req.json()) as {
      calendarId?: string;
      oauthClientId?: string;
      oauthClientSecret?: string;
      oauthRefreshToken?: string;
      timezone?: string;
      slotDurationMinutes?: number;
      industrySector?: string;
    };

    if (body.industrySector !== undefined) {
      await saveOrganizationIndustry(organizationId, String(body.industrySector));
    }

    const result = await saveGoogleCalendarConfig(organizationId, body);
    return NextResponse.json({ success: true, isConnected: result.isConnected });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: 'Failed to save Google Calendar config' }, { status: 500 });
  }
}
