import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { GATEWAY_TOKEN_HEADER, isGatewayProxyPath, isTrustedGatewayRequest } from '@/lib/internal-gateway-auth'

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // External signed webhooks & public SEO crawler files do not use browser Supabase cookies
  if (
    pathname.startsWith('/api/webhooks/') ||
    pathname === '/api/integrations/contacts-sync' ||
    pathname === '/api/calls/route-ticket' ||
    pathname === '/api/crm/route-call'
  ) {
    return NextResponse.next({ request });
  }

  // The VPS SIP gateway has no browser session: let it reach ONLY the AI proxy
  // routes (/api/proxy/tts|stt|llm) when it presents a valid HMAC gateway token.
  if (isGatewayProxyPath(request.nextUrl.pathname)) {
    const gatewayToken = request.headers.get(GATEWAY_TOKEN_HEADER)
    if (gatewayToken && (await isTrustedGatewayRequest(request.nextUrl.pathname, gatewayToken))) {
      return NextResponse.next({ request })
    }
  }

  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const code = request.nextUrl.searchParams.get('code')

  if (code && !request.nextUrl.pathname.startsWith('/api/auth/google/')) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      let next = request.nextUrl.searchParams.get('next')
      if (!next) {
        if (request.nextUrl.pathname === '/update-password' || request.nextUrl.pathname === '/activate') {
          next = request.nextUrl.pathname
        } else {
          next = '/admin'
        }
      }

      const redirectUrl = request.nextUrl.clone()
      redirectUrl.pathname = next
      redirectUrl.searchParams.delete('code')
      redirectUrl.searchParams.delete('next')
      return NextResponse.redirect(redirectUrl)
    } else {
      const redirectUrl = request.nextUrl.clone()
      redirectUrl.pathname = '/login'
      redirectUrl.searchParams.delete('code')
      redirectUrl.searchParams.set('error', error.message)
      return NextResponse.redirect(redirectUrl)
    }
  }

  const publicPrefixes = [
    '/login',
    '/register',
    '/forgot-password',
    '/update-password',
    '/activate',
    '/api/auth',
    '/auth',
    '/products',
    '/solutions',
    '/resources',
    '/integrations',
    '/pricing',
    '/free-trial',
    '/embed',
    '/privacy-policy',
    '/terms-and-conditions',
    '/help',
    '/agents',
    '/sitemap.xml',
    '/robots.txt',
    '/llms.txt',
    '/api/free-trial',
    '/api/public',
    '/api/webhooks',
    '/demo',
    '/api/demo',
  ]

  const isPublicPath =
    request.nextUrl.pathname === '/' ||
    publicPrefixes.some((prefix) => request.nextUrl.pathname.startsWith(prefix))

  const isPrefetch =
    request.headers.get('purpose') === 'prefetch' ||
    request.headers.has('next-router-prefetch') ||
    request.headers.get('x-middleware-prefetch') === '1'

  const {
    data: { session },
  } = await supabase.auth.getSession()

  const hasValidLocalSession =
    Boolean(session?.user) && ((session?.expires_at ?? 0) * 1000 > Date.now() + 15000)

  // Avoid hammering Supabase Auth & racing refresh tokens on parallel Link prefetches or unexpired active sessions
  if (isPrefetch || hasValidLocalSession) {
    if (!session?.user && !isPublicPath) {
      if (request.nextUrl.pathname.startsWith('/api/')) {
        return NextResponse.json(
          { error: 'Session expired. Please refresh the page and sign in again.' },
          { status: 401 }
        )
      }
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      return NextResponse.redirect(url)
    }
    return supabaseResponse
  }

  // Only perform remote getUser / refresh when local access token is absent or near expiry
  let resolvedUser = session?.user ?? null
  try {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()

    if (user) {
      resolvedUser = user
    } else if (error) {
      const msg = error.message?.toLowerCase() || ''
      const isRefreshRace =
        msg.includes('already used') ||
        msg.includes('fetch') ||
        msg.includes('network') ||
        msg.includes('timeout') ||
        (error.status !== undefined && error.status >= 500)

      if (isRefreshRace && session?.user) {
        // Preserve session across transient network/refresh-token races; do not return cookie-wiping response
        return NextResponse.next({ request })
      }
      resolvedUser = null
    } else {
      resolvedUser = null
    }
  } catch {
    if (session?.user) {
      return NextResponse.next({ request })
    }
    resolvedUser = null
  }

  if (!resolvedUser && !isPublicPath) {
    if (request.nextUrl.pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Session expired. Please refresh the page and sign in again.' },
        { status: 401 }
      )
    }
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
