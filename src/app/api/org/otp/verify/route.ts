import { NextResponse } from 'next/server';
import { requireOrganizationMember } from '@/lib/authorization';
import { GATEWAY_TOKEN_HEADER, isTrustedGatewayRequest } from '@/lib/internal-gateway-auth';
import { dispatchDocumentsToClient, verifyClientOtp } from '@/lib/otp/emailOtpService';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      organizationId?: string;
      phone?: string;
      email?: string;
      code?: string;
      sendDocuments?: boolean;
      documentQuery?: string;
    };

    const trustedGateway = await isTrustedGatewayRequest(
      '/api/org/otp/verify',
      req.headers.get(GATEWAY_TOKEN_HEADER)
    );

    let organizationId = '';
    if (trustedGateway && body.organizationId) {
      organizationId = body.organizationId;
    } else {
      const user = await requireOrganizationMember();
      if (!user.organizationId) {
        return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
      }
      organizationId = user.organizationId;
    }

    if (!body.phone || !body.code) {
      return NextResponse.json({ error: 'Phone and OTP code are required' }, { status: 400 });
    }

    const verification = await verifyClientOtp({
      organizationId,
      phone: body.phone,
      code: body.code,
    });

    if (!verification.verified) {
      return NextResponse.json({ ...verification, dispatched: null }, { status: 400 });
    }

    let dispatched = null;
    if (body.sendDocuments) {
      dispatched = await dispatchDocumentsToClient({
        organizationId,
        phone: body.phone,
        email: body.email,
        documentQuery: body.documentQuery,
      });
    }

    return NextResponse.json({ ...verification, dispatched });
  } catch (err) {
    console.error('[POST /api/org/otp/verify]', err);
    return NextResponse.json({ error: 'Failed to verify OTP' }, { status: 500 });
  }
}
