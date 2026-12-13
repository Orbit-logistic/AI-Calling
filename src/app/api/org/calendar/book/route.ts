import { NextResponse } from 'next/server';
import { requireOrganizationMember } from '@/lib/authorization';
import { GATEWAY_TOKEN_HEADER, isTrustedGatewayRequest } from '@/lib/internal-gateway-auth';
import {
  bookGoogleCalendarAppointment,
  updateOrCancelGoogleAppointment,
} from '@/lib/calendar/googleCalendarService';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      organizationId?: string;
      startIso?: string;
      personName?: string;
      personPhone?: string;
      personEmail?: string;
      purpose?: string;
      source?: 'AI_VOICE' | 'CRM_MANUAL';
    };
    const trustedGateway = await isTrustedGatewayRequest(
      '/api/org/calendar/book',
      req.headers.get(GATEWAY_TOKEN_HEADER)
    );

    let organizationId = '';
    if (trustedGateway && body.organizationId) {
      organizationId = body.organizationId;
    } else {
      const user = await requireOrganizationMember();
      organizationId = user.organizationId;
    }

    if (!body.startIso || !body.personPhone) {
      return NextResponse.json({ error: 'startIso and personPhone are required' }, { status: 400 });
    }

    const result = await bookGoogleCalendarAppointment(organizationId, {
      startIso: body.startIso,
      personName: body.personName || 'Guest',
      personPhone: body.personPhone,
      personEmail: body.personEmail,
      purpose: body.purpose || 'Scheduled Appointment',
      source: trustedGateway ? 'AI_VOICE' : body.source || 'CRM_MANUAL',
    });

    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to book Google Calendar appointment' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const body = (await req.json()) as {
      bookingId?: string;
      action?: 'RESCHEDULE' | 'CANCEL';
      newStartIso?: string;
      newTitle?: string;
    };
    if (!body.bookingId || !body.action) {
      return NextResponse.json({ error: 'bookingId and action are required' }, { status: 400 });
    }
    const result = await updateOrCancelGoogleAppointment(organizationId, {
      bookingId: body.bookingId,
      action: body.action,
      newStartIso: body.newStartIso,
      newTitle: body.newTitle,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update booking' },
      { status: 500 }
    );
  }
}
