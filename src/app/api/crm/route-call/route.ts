import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/authorization';
import { GATEWAY_TOKEN_HEADER, isTrustedGatewayRequest } from '@/lib/internal-gateway-auth';
import { routeCallToDepartment, type PriorityLevel } from '@/lib/crm/routingService';

export async function POST(req: Request) {
  try {
    const isGateway = await isTrustedGatewayRequest(
      '/api/crm/route-call',
      req.headers.get(GATEWAY_TOKEN_HEADER)
    );
    const body = (await req.json()) as {
      organizationId?: string;
      transcript?: string;
      phone?: string;
      title?: string;
      aiSuggestedDept?: string;
      aiPriority?: PriorityLevel;
      metadata?: Record<string, unknown>;
    };

    let organizationId = String(body.organizationId || '').trim();
    if (!isGateway) {
      const user = await getCurrentUser();
      if (!user || !user.organizationId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      organizationId = user.organizationId;
    }

    if (!organizationId || !body.transcript?.trim()) {
      return NextResponse.json(
        { error: 'organizationId and transcript are required' },
        { status: 400 }
      );
    }

    const record = await routeCallToDepartment({
      organizationId,
      transcript: body.transcript.trim(),
      phone: body.phone,
      title: body.title,
      aiSuggestedDept: body.aiSuggestedDept,
      aiPriority: body.aiPriority,
      metadata: body.metadata,
    });

    return NextResponse.json({ ok: true, record });
  } catch (error) {
    console.error('[POST /api/crm/route-call]', error);
    return NextResponse.json({ error: 'Failed to route call to department' }, { status: 500 });
  }
}
