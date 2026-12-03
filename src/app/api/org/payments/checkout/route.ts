import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { requireOrganizationMember, AuthorizationError } from '@/lib/authorization';
import {
  completePaymentAndUnlock,
  getPublicGatewaySettings,
  getServerGatewaySettings,
} from '@/lib/billing/paymentGateways';
import { NEXUS_MODULES, NexusModuleSlug } from '@/lib/billing/entitlements';

interface CheckoutBody {
  action?: 'PAYPAL_CREATE_ORDER' | 'PAYPAL_CAPTURE_ORDER' | 'PAYPAL_MANUAL_REF' | 'FONEPAY_INITIATE' | 'FONEPAY_VERIFY';
  modules?: NexusModuleSlug[];
  planName?: string;
  amountUsd?: number;
  amountNpr?: number;
  creditsMinutes?: number;
  orderId?: string;
  prn?: string;
  transactionRef?: string;
}

async function getPayPalAccessToken(clientId: string, clientSecret: string, mode: 'sandbox' | 'live') {
  const baseUrl = mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) {
    throw new Error('Failed to authenticate PayPal API credentials');
  }
  const data = (await res.json()) as { access_token: string };
  return { baseUrl, token: data.access_token };
}

function sanitizeModules(input?: NexusModuleSlug[]): NexusModuleSlug[] {
  const valid = new Set(NEXUS_MODULES.map((m) => m.slug));
  const picked = (input || []).filter((slug) => valid.has(slug));
  return picked.length > 0 ? picked : ['ai_pbx'];
}

export async function GET() {
  try {
    await requireOrganizationMember();
    const gateways = await getPublicGatewaySettings();
    return NextResponse.json(gateways);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireOrganizationMember();
    if (process.env.ENABLE_SELF_SERVICE_PAYMENTS !== 'true') {
      return NextResponse.json(
        {
          error:
            'Online self-checkout (Fonepay / PayPal) is currently disabled. Please click Request Unlock from Super Admin.',
        },
        { status: 403 }
      );
    }
    const body = (await req.json()) as CheckoutBody;
    const modules = sanitizeModules(body.modules);
    const planName =
      body.planName?.trim() ||
      modules
        .map((m) => NEXUS_MODULES.find((def) => def.slug === m)?.label || m)
        .join(' + ');
    const creditsMinutes = Number(body.creditsMinutes) || modules.length * 500;
    const { paypal, fonepay } = await getServerGatewaySettings();

    // 1. PayPal REST v2 Order Creation (International Customers)
    if (body.action === 'PAYPAL_CREATE_ORDER') {
      if (!paypal.enabled) {
        return NextResponse.json(
          { error: 'PayPal gateway is not enabled by Platform Super Admin yet.' },
          { status: 400 }
        );
      }
      const totalUsd = Math.max(
        5,
        Number(body.amountUsd) ||
          modules.reduce(
            (sum, slug) => sum + (NEXUS_MODULES.find((m) => m.slug === slug)?.usdMonthly || 25),
            0
          )
      );

      if (paypal.clientId && paypal.clientSecret) {
        const { baseUrl, token } = await getPayPalAccessToken(
          paypal.clientId,
          paypal.clientSecret,
          paypal.mode
        );
        const origin = req.headers.get('origin') || 'http://localhost:3000';
        const modParam = encodeURIComponent(modules.join(','));
        const planParam = encodeURIComponent(planName);
        const orderRes = await fetch(`${baseUrl}/v2/checkout/orders`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            intent: 'CAPTURE',
            purchase_units: [
              {
                description: `Nexus AI Services: ${planName}`,
                amount: { currency_code: 'USD', value: totalUsd.toFixed(2) },
              },
            ],
            application_context: {
              return_url: `${origin}/billing?paypalStatus=success&modules=${modParam}&plan=${planParam}&usd=${totalUsd}&mins=${creditsMinutes}`,
              cancel_url: `${origin}/billing?paypalStatus=cancelled`,
            },
          }),
        });
        const orderData = (await orderRes.json()) as {
          id?: string;
          links?: Array<{ rel: string; href: string }>;
          message?: string;
        };
        if (!orderRes.ok || !orderData.id) {
          return NextResponse.json(
            { error: orderData.message || 'Could not initiate PayPal order.' },
            { status: 400 }
          );
        }
        const approvalUrl =
          orderData.links?.find((l) => l.rel === 'approve')?.href || '';
        return NextResponse.json({
          mode: 'API_ORDER',
          orderId: orderData.id,
          approvalUrl,
          totalUsd,
        });
      }

      // Direct PayPal.me / Email manual submission fallback when REST keys are omitted
      return NextResponse.json({
        mode: 'DIRECT_PAYPAL_ACCOUNT',
        paypalEmailOrLink: paypal.paypalEmailOrLink,
        totalUsd,
        modules,
        planName,
      });
    }

    // 2. PayPal REST v2 Capture & Automatic Service Unlock
    if (body.action === 'PAYPAL_CAPTURE_ORDER' && body.orderId) {
      if (!paypal.clientId || !paypal.clientSecret) {
        return NextResponse.json({ error: 'PayPal API credentials missing' }, { status: 400 });
      }
      const { baseUrl, token } = await getPayPalAccessToken(
        paypal.clientId,
        paypal.clientSecret,
        paypal.mode
      );
      const capRes = await fetch(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(body.orderId)}/capture`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const capData = (await capRes.json()) as { status?: string; id?: string; message?: string };
      if (!capRes.ok || capData.status !== 'COMPLETED') {
        return NextResponse.json(
          { error: capData.message || 'PayPal payment capture not completed.' },
          { status: 400 }
        );
      }

      const amountLabel = `$${Number(body.amountUsd || 0).toFixed(2)} USD`;
      const event = await completePaymentAndUnlock({
        organizationId: auth.organizationId,
        eventType: 'PAYMENT_PAYPAL',
        planName,
        modules,
        creditsMinutes,
        amountLabel,
        currency: 'USD',
        referenceId: capData.id || body.orderId,
        status: 'SUCCESS',
        extraPayload: { gateway: 'PayPal Auto-Capture', payerEmail: auth.user.email },
      });

      return NextResponse.json({
        success: true,
        autoUnlocked: true,
        unlockedModules: modules,
        eventId: event.id,
      });
    }

    // 3. Direct PayPal Reference Submission -> Super Admin Queue
    if (body.action === 'PAYPAL_MANUAL_REF') {
      const ref = body.transactionRef?.trim();
      if (!ref) {
        return NextResponse.json({ error: 'Please enter your PayPal Transaction ID.' }, { status: 400 });
      }
      const totalUsd = Number(body.amountUsd) || 25;
      const event = await completePaymentAndUnlock({
        organizationId: auth.organizationId,
        eventType: 'PAYMENT_PAYPAL',
        planName,
        modules,
        creditsMinutes,
        amountLabel: `$${totalUsd.toFixed(2)} USD`,
        currency: 'USD',
        referenceId: ref,
        status: 'PENDING',
        extraPayload: { gateway: 'PayPal Manual Verification', payerEmail: auth.user.email },
      });
      return NextResponse.json({
        success: true,
        autoUnlocked: false,
        pendingApproval: true,
        eventId: event.id,
      });
    }

    // 4. Fonepay Initiate (Nepal NPR QR + Signed PRN Payload)
    if (body.action === 'FONEPAY_INITIATE') {
      if (!fonepay.enabled) {
        return NextResponse.json(
          { error: 'Fonepay gateway is not enabled by Platform Super Admin yet.' },
          { status: 400 }
        );
      }
      const totalNpr = Math.max(
        500,
        Number(body.amountNpr) ||
          modules.reduce(
            (sum, slug) => sum + (NEXUS_MODULES.find((m) => m.slug === slug)?.nprMonthly || 3500),
            0
          )
      );
      const prn = `NX-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const dt = new Date().toLocaleDateString('en-US', {
        month: '2-digit',
        day: '2-digit',
        year: 'numeric',
      });
      const rawToSign = `${fonepay.merchantCode || 'NEXUS'},P,${prn},${totalNpr},NPR,${dt},Nexus,${planName}`;
      const dv = fonepay.secretKey
        ? crypto.createHmac('sha512', fonepay.secretKey).update(rawToSign).digest('hex')
        : '';

      return NextResponse.json({
        prn,
        totalNpr,
        merchantCode: fonepay.merchantCode,
        merchantName: fonepay.merchantName,
        bankDetails: fonepay.bankDetails,
        mode: fonepay.mode,
        autoVerifySandbox: fonepay.autoVerifySandbox,
        qrDataString: `FONEPAY|PID=${fonepay.merchantCode || 'NEXUS'}|PRN=${prn}|AMT=${totalNpr}|CUR=NPR|NAME=${fonepay.merchantName}`,
        dv,
      });
    }

    // 5. Fonepay Verify / Submit Trace Reference
    if (body.action === 'FONEPAY_VERIFY') {
      const prn = body.prn?.trim() || body.transactionRef?.trim();
      const traceId = body.transactionRef?.trim() || prn || '';
      if (!traceId) {
        return NextResponse.json({ error: 'Fonepay PRN or Trace Reference ID is required.' }, { status: 400 });
      }
      const totalNpr = Number(body.amountNpr) || 3500;
      const shouldAutoUnlock = fonepay.mode === 'sandbox' && fonepay.autoVerifySandbox;

      const event = await completePaymentAndUnlock({
        organizationId: auth.organizationId,
        eventType: 'PAYMENT_FONEPAY',
        planName,
        modules,
        creditsMinutes,
        amountLabel: `रू ${totalNpr.toLocaleString()} NPR`,
        currency: 'NPR',
        referenceId: traceId,
        status: shouldAutoUnlock ? 'SUCCESS' : 'PENDING',
        extraPayload: {
          gateway: shouldAutoUnlock ? 'Fonepay Sandbox Auto-Verified' : 'Fonepay QR Transfer',
          prn,
          payerEmail: auth.user.email,
        },
      });

      return NextResponse.json({
        success: true,
        autoUnlocked: shouldAutoUnlock,
        pendingApproval: !shouldAutoUnlock,
        unlockedModules: shouldAutoUnlock ? modules : [],
        eventId: event.id,
      });
    }

    return NextResponse.json({ error: 'Invalid checkout action' }, { status: 400 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('[POST /api/org/payments/checkout]', error);
    return NextResponse.json({ error: 'Checkout processing failed' }, { status: 500 });
  }
}
