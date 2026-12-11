import { NextResponse } from 'next/server';
import { requireOrganizationMember } from '@/lib/authorization';
import { GATEWAY_TOKEN_HEADER, isTrustedGatewayRequest } from '@/lib/internal-gateway-auth';
import { sendOtpToClient } from '@/lib/otp/emailOtpService';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      organizationId?: string;
      phone?: string;
      email?: string;
      purpose?: string;
    };

    const trustedGateway = await isTrustedGatewayRequest(
      '/api/org/otp/send',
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

    if (!body.phone && !body.email) {
      return NextResponse.json({ error: 'Phone or email is required' }, { status: 400 });
    }

    const result = await sendOtpToClient({
      organizationId,
      phone: body.phone || '',
      email: body.email,
      purpose: body.purpose,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error('[POST /api/org/otp/send]', err);
    return NextResponse.json({ error: 'Failed to send OTP' }, { status: 500 });
  }
}
