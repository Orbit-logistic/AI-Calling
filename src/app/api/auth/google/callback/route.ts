import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { encryptSecret } from '@/lib/encryption';
import { saveGoogleCalendarConfig } from '@/lib/calendar/googleCalendarService';
import { syncOrgCalendarToKnowledgeBase } from '@/lib/googleCalendar';
import {
  resolveGoogleOAuthCredentials,
  verifyGoogleOAuthState,
} from '@/lib/google/googleOAuth';

export async function GET(req: NextRequest) {
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    req.nextUrl.origin;

  const code = req.nextUrl.searchParams.get('code');
  const stateParam = req.nextUrl.searchParams.get('state');
  const oauthErr = req.nextUrl.searchParams.get('error');

  const state = verifyGoogleOAuthState(stateParam);
  const fallbackTarget = new URL(state?.returnTo || '/capabilities/email-otp', origin);

  if (oauthErr || !code || !state) {
    fallbackTarget.searchParams.set('googleError', oauthErr || 'invalid_state');
    return NextResponse.redirect(fallbackTarget);
  }

  const { clientId, clientSecret, configured } = await resolveGoogleOAuthCredentials(state.organizationId);
  if (!configured) {
    fallbackTarget.searchParams.set('googleError', 'not_configured');
    return NextResponse.redirect(fallbackTarget);
  }

  try {
    const redirectUri = `${origin.replace(/\/$/, '')}/api/auth/google/callback`;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
    };

    if (!tokenRes.ok || !tokenData.access_token) {
      fallbackTarget.searchParams.set('googleError', tokenData.error || 'token_exchange_failed');
      return NextResponse.redirect(fallbackTarget);
    }

    let googleEmail = '';
    let googleName = '';
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (profileRes.ok) {
      const profile = (await profileRes.json()) as { email?: string; name?: string };
      googleEmail = String(profile.email || '').trim();
      googleName = String(profile.name || '').trim();
    }

    const expiresAt = new Date(Date.now() + Math.max(300, Number(tokenData.expires_in) || 3500) * 1000);
    const existingGoogle = await prisma.googleIntegration?.findUnique?.({
      where: { organizationId: state.organizationId },
      select: { refreshTokenEnc: true },
    }).catch(() => null);
    const refreshEnc = tokenData.refresh_token
      ? encryptSecret(tokenData.refresh_token)
      : existingGoogle?.refreshTokenEnc || '';

    if (refreshEnc && prisma.googleIntegration?.upsert) {
      await prisma.googleIntegration.upsert({
        where: { organizationId: state.organizationId },
        create: {
          organizationId: state.organizationId,
          userId: state.userId,
          googleEmail: googleEmail || 'primary',
          calendarId: 'primary',
          accessTokenEnc: encryptSecret(tokenData.access_token),
          refreshTokenEnc: refreshEnc,
          tokenExpiresAt: expiresAt,
        },
        update: {
          userId: state.userId,
          ...(googleEmail ? { googleEmail } : {}),
          accessTokenEnc: encryptSecret(tokenData.access_token),
          ...(tokenData.refresh_token ? { refreshTokenEnc: encryptSecret(tokenData.refresh_token) } : {}),
          tokenExpiresAt: expiresAt,
        },
      });
    }

    if (tokenData.refresh_token) {
      await saveGoogleCalendarConfig(state.organizationId, {
        calendarId: 'primary',
        oauthClientId: clientId,
        oauthClientSecret: clientSecret,
        oauthRefreshToken: tokenData.refresh_token,
      });

      const existingMsg = await prisma.featureConfiguration.findUnique({
        where: {
          organizationId_featureKey: {
            organizationId: state.organizationId,
            featureKey: 'PERSONALIZED_MESSAGES',
          },
        },
        select: { configData: true },
      });
      const prev = (existingMsg?.configData as Record<string, unknown> | null) || {};
      await prisma.featureConfiguration.upsert({
        where: {
          organizationId_featureKey: {
            organizationId: state.organizationId,
            featureKey: 'PERSONALIZED_MESSAGES',
          },
        },
        create: {
          organizationId: state.organizationId,
          featureKey: 'PERSONALIZED_MESSAGES',
          configData: {
            ...prev,
            fromEmail: googleEmail || prev.fromEmail || '',
            fromName: googleName || prev.fromName || 'Nexus AI Verification',
            gmailConnectedEmail: googleEmail,
            gmailOAuthRefreshTokenEnc: encryptSecret(tokenData.refresh_token),
          } as Prisma.InputJsonValue,
        },
        update: {
          configData: {
            ...prev,
            fromEmail: googleEmail || prev.fromEmail || '',
            fromName: googleName || prev.fromName || 'Nexus AI Verification',
            gmailConnectedEmail: googleEmail,
            gmailOAuthRefreshTokenEnc: encryptSecret(tokenData.refresh_token),
          } as Prisma.InputJsonValue,
        },
      });
    }

    await syncOrgCalendarToKnowledgeBase(state.organizationId).catch(() => {});

    fallbackTarget.searchParams.set('googleConnected', '1');
    if (googleEmail) fallbackTarget.searchParams.set('googleEmail', googleEmail);
    return NextResponse.redirect(fallbackTarget);
  } catch {
    fallbackTarget.searchParams.set('googleError', 'callback_exception');
    return NextResponse.redirect(fallbackTarget);
  }
}
