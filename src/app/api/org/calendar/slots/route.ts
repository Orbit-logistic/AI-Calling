import { NextResponse } from 'next/server';
import { requireOrganizationMember } from '@/lib/authorization';
import { GATEWAY_TOKEN_HEADER, isTrustedGatewayRequest } from '@/lib/internal-gateway-auth';
import { getAvailableGoogleSlots } from '@/lib/calendar/googleCalendarService';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { organizationId?: string; date?: string };
    const trustedGateway = await isTrustedGatewayRequest(
      '/api/org/calendar/slots',
      req.headers.get(GATEWAY_TOKEN_HEADER)
    );

    let organizationId = '';
    if (trustedGateway && body.organizationId) {
      organizationId = body.organizationId;
    } else {
      const user = await requireOrganizationMember();
      organizationId = user.organizationId;
    }

    const dateYmd = String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const result = await getAvailableGoogleSlots(organizationId, dateYmd);
    return NextResponse.json(result, { status: result.connected ? 200 : 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to check Google Calendar slots' },
      { status: 500 }
    );
  }
}
