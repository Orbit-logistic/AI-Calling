import { NextRequest, NextResponse } from 'next/server';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { GATEWAY_TOKEN_HEADER, isTrustedGatewayRequest } from '@/lib/internal-gateway-auth';
import { getStaffAvailability } from '@/lib/schedulingService';

export async function GET(req: NextRequest) {
  try {
    const gatewayHeader = req.headers.get(GATEWAY_TOKEN_HEADER);
    const trustedGateway =
      gatewayHeader !== null &&
      ((await isTrustedGatewayRequest('/api/appointments/availability', gatewayHeader)) ||
        (await isTrustedGatewayRequest('/api/calendar/availability', gatewayHeader)));

    const sp = req.nextUrl.searchParams;
    let organizationId = '';
    if (trustedGateway) {
      organizationId = String(sp.get('organizationId') || '').trim();
    } else {
      const auth = await requireOrganizationMember();
      organizationId = auth.organizationId;
    }

    if (!organizationId) {
      return NextResponse.json({ error: 'organizationId is required' }, { status: 400 });
    }

    const staffId = sp.get('staffId')?.trim() || null;
    const staffQuery = sp.get('staffQuery')?.trim() || sp.get('role')?.trim() || null;
    const rawDate = sp.get('date')?.trim() || new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 });
    }

    const result = await getStaffAvailability({
      organizationId,
      staffId,
      staffQuery,
      dateYmd: rawDate,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch availability' },
      { status: 500 }
    );
  }
}
