import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import { GATEWAY_TOKEN_HEADER, isTrustedGatewayRequest } from '@/lib/internal-gateway-auth';
import { BookingConflictError, bookAppointmentConflictFree } from '@/lib/schedulingService';
import { syncOrgCalendarToKnowledgeBase } from '@/lib/googleCalendar';

const BookAppointmentSchema = z.object({
  organizationId: z.string().trim().min(1).optional(),
  staffId: z.string().trim().optional().nullable(),
  staffQuery: z.string().trim().max(120).optional().nullable(),
  callerName: z.string().trim().min(1, 'callerName is required').max(140),
  callerPhone: z.string().trim().max(40).optional().nullable(),
  callerEmail: z.string().trim().email().optional().nullable(),
  purpose: z.string().trim().min(1, 'purpose is required').max(200),
  startIso: z.string().trim().min(1, 'startIso is required'),
  endIso: z.string().trim().optional(),
  crmRecordId: z.string().trim().optional().nullable(),
  source: z.enum(['ai_voice', 'manual', 'web']).optional(),
});

export async function POST(req: Request) {
  try {
    const gatewayHeader = req.headers.get(GATEWAY_TOKEN_HEADER);
    const trustedGateway =
      gatewayHeader !== null &&
      ((await isTrustedGatewayRequest('/api/appointments/book-from-call', gatewayHeader)) ||
        (await isTrustedGatewayRequest('/api/appointments/book', gatewayHeader)));

    let sessionOrgId = '';
    if (!trustedGateway) {
      const auth = await requireOrganizationMember();
      sessionOrgId = auth.organizationId;
    }

    const body: unknown = await req.json().catch(() => ({}));
    const parsed = BookAppointmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid booking payload' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const organizationId = trustedGateway ? data.organizationId || '' : sessionOrgId;
    if (!organizationId) {
      return NextResponse.json({ error: 'organizationId is required' }, { status: 400 });
    }

    const result = await bookAppointmentConflictFree({
      organizationId,
      staffId: data.staffId || null,
      staffQuery: data.staffQuery || null,
      callerName: data.callerName,
      callerPhone: data.callerPhone || null,
      callerEmail: data.callerEmail || null,
      purpose: data.purpose,
      startIso: data.startIso,
      endIso: data.endIso,
      crmRecordId: data.crmRecordId || null,
      source: trustedGateway ? 'ai_voice' : data.source || 'manual',
    });

    await syncOrgCalendarToKnowledgeBase(organizationId).catch(() => {});

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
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
      { error: error instanceof Error ? error.message : 'Could not book appointment' },
      { status: 500 }
    );
  }
}
