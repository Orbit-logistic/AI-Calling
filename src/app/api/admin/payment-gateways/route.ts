import { NextResponse } from 'next/server';
import { requireSuperAdmin, AuthorizationError } from '@/lib/authorization';
import {
  getPublicGatewaySettings,
  saveGatewaySettings,
  PayPalGatewaySettings,
  FonepayGatewaySettings,
} from '@/lib/billing/paymentGateways';

export async function GET() {
  try {
    await requireSuperAdmin();
    const config = await getPublicGatewaySettings();
    return NextResponse.json(config);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[GET /api/admin/payment-gateways]', error);
    return NextResponse.json({ error: 'Failed to load payment gateways' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await requireSuperAdmin();
    const body = (await req.json()) as {
      paypal?: Partial<PayPalGatewaySettings>;
      fonepay?: Partial<FonepayGatewaySettings>;
    };
    const updated = await saveGatewaySettings(body);
    return NextResponse.json({ success: true, config: updated });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[POST /api/admin/payment-gateways]', error);
    return NextResponse.json({ error: 'Failed to save payment gateway config' }, { status: 500 });
  }
}
