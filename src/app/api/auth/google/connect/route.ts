import { NextRequest, NextResponse } from 'next/server';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';
import {
  GOOGLE_OAUTH_SCOPES,
  resolveGoogleOAuthCredentials,
  signGoogleOAuthState,
} from '@/lib/google/googleOAuth';

export async function GET(req: NextRequest) {
  try {
    const { user, organizationId } = await requireOrganizationMember();
    const rawReturnTo = req.nextUrl.searchParams.get('returnTo') || '/capabilities/email-otp';
    const returnTo = rawReturnTo.startsWith('/') ? rawReturnTo : '/capabilities/email-otp';

    const { clientId, configured } = await resolveGoogleOAuthCredentials(organizationId);
    const origin =
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      req.nextUrl.origin;

    if (!configured) {
      const target = new URL(returnTo, origin);
      target.searchParams.set('googleError', 'not_configured');
      return NextResponse.redirect(target);
    }

    const redirectUri = `${origin.replace(/\/$/, '')}/api/auth/google/callback`;
    const state = signGoogleOAuthState({
      organizationId,
      userId: user.id,
      returnTo,
    });

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', GOOGLE_OAUTH_SCOPES);
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('prompt', 'consent');
    authUrl.searchParams.set('include_granted_scopes', 'true');
    authUrl.searchParams.set('state', state);

    return NextResponse.redirect(authUrl);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: 'Failed to initiate Google OAuth' }, { status: 500 });
  }
}
