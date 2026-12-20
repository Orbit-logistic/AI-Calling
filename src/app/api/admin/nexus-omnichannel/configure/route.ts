import { NextResponse } from 'next/server';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { encryptSecret } from '@/lib/encryption';
import {
  isOmnichannelProvider,
  OMNICHANNEL_CREDENTIAL_FIELDS,
} from '@/lib/omnichannel-credentials';
import {
  ensureNexusOfficialOrg,
  NEXUS_OFFICIAL_ORG_ID,
} from '@/lib/ai/omnichannel-ai-reply';

export async function POST(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    await ensureNexusOfficialOrg();

    const body = await request.json();
    const provider = body.provider;

    if (!isOmnichannelProvider(provider)) {
      return NextResponse.json({ error: 'A valid provider is required.' }, { status: 400 });
    }
    if (!body.credentials || typeof body.credentials !== 'object' || Array.isArray(body.credentials)) {
      return NextResponse.json({ error: 'Integration credentials are required.' }, { status: 400 });
    }

    const credentials: Record<string, string> = {};
    for (const field of OMNICHANNEL_CREDENTIAL_FIELDS[provider]) {
      const value = body.credentials[field.key];
      if (typeof value !== 'string' || !value.trim()) {
        return NextResponse.json({ error: `${field.label} is required.` }, { status: 400 });
      }
      const normalized = value.trim();
      if (field.type === 'url') {
        try {
          const parsed = new URL(normalized);
          if (parsed.protocol !== 'https:') throw new Error('HTTPS required');
        } catch {
          return NextResponse.json({ error: 'Webhook URL must be a valid HTTPS URL.' }, { status: 400 });
        }
      }
      credentials[field.key] = normalized;
    }

    const encrypted = encryptSecret(JSON.stringify(credentials));

    await prisma.omnichannelIntegration.upsert({
      where: {
        organizationId_provider: {
          organizationId: NEXUS_OFFICIAL_ORG_ID,
          provider,
        },
      },
      update: {
        credentials: { encrypted },
        isActive: true,
        status: 'ACTIVE',
        requestedBy: admin.email || 'Super Admin',
      },
      create: {
        organizationId: NEXUS_OFFICIAL_ORG_ID,
        provider,
        credentials: { encrypted },
        isActive: true,
        status: 'ACTIVE',
        requestedBy: admin.email || 'Super Admin',
      },
    });

    let telegramWebhookSet = false;
    let metaPageSubscribed = false;
    if ((provider === 'MESSENGER' || provider === 'INSTAGRAM') && credentials.access_token && credentials.phone_number_id) {
      try {
        const subRes = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(credentials.phone_number_id)}/subscribed_apps?subscribed_fields=messages,messaging_postbacks&access_token=${encodeURIComponent(credentials.access_token)}`,
          { method: 'POST' }
        );
        metaPageSubscribed = subRes.ok;
      } catch {
        metaPageSubscribed = false;
      }
    }

    if (provider === 'TELEGRAM' && credentials.access_token) {
      try {
        const origin = process.env.NEXT_PUBLIC_APP_URL || 'https://nexusaicall.com';
        const webhookUrl = `${origin.replace(/\/+$/, '')}/api/webhooks/telegram?orgId=${NEXUS_OFFICIAL_ORG_ID}`;
        const tgRes = await fetch(
          `https://api.telegram.org/bot${encodeURIComponent(credentials.access_token)}/setWebhook`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url: webhookUrl,
              secret_token: credentials.webhook_secret,
            }),
          }
        );
        telegramWebhookSet = tgRes.ok;
      } catch {
        telegramWebhookSet = false;
      }
    }

    return NextResponse.json({
      success: true,
      status: 'ACTIVE',
      telegramWebhookSet,
      metaPageSubscribed,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Nexus Omnichannel Configure Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
