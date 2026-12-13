import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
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

    // Unlock ONLY this verified caller's confidential CRM reports (never exposed pre-OTP)
    const phoneDigits = String(body.phone || '').replace(/\D/g, '');
    const tail = phoneDigits.length > 9 ? phoneDigits.slice(-9) : phoneDigits;
    const reportsRow = await prisma.featureConfiguration.findUnique({
      where: { organizationId_featureKey: { organizationId, featureKey: 'CALL_NOTES' } },
      select: { configData: true },
    });
    const storedTasks =
      ((reportsRow?.configData as {
        tasks?: Array<{
          title?: string;
          details?: string;
          recipientPhone?: string;
          priority?: string;
          status?: string;
        }>;
      } | null)?.tasks) || [];
    const verifiedReports = tail
      ? storedTasks
          .filter((t) => String(t.recipientPhone || '').replace(/\D/g, '').endsWith(tail))
          .slice(0, 5)
          .map((t) => ({ title: t.title, details: t.details, priority: t.priority, status: t.status }))
      : [];

    return NextResponse.json({ ...verification, dispatched, dispatch: dispatched, verifiedReports });
  } catch (err) {
    console.error('[POST /api/org/otp/verify]', err);
    return NextResponse.json({ error: 'Failed to verify OTP' }, { status: 500 });
  }
}
