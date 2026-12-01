import { cache } from 'react'
import { createClient } from '@/utils/supabase/server'
import { Role } from '@prisma/client'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export class AuthorizationError extends Error {
  constructor(message: string = "Forbidden") {
    super(message)
    this.name = "AuthorizationError"
  }
}

export const getCurrentUser = cache(async () => {
  const supabase = await createClient()
  const {
    data: { session },
  } = await supabase.auth.getSession()

  let authUser =
    session?.user && (session.expires_at ?? 0) * 1000 > Date.now() + 15000
      ? session.user
      : null

  if (!authUser) {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      authUser = user ?? session?.user ?? null
    } catch {
      authUser = session?.user ?? null
    }
  }

  if (!authUser) return null

  // Fetch role and org info from our Prisma DB
  let dbUser = await prisma.user.findUnique({
    where: { id: authUser.id }
  })

  // Local Dev Fallback: If user exists in Supabase but not in local DB with that ID
  if (!dbUser && authUser.email) {
    try {
      dbUser = await prisma.user.upsert({
        where: { email: authUser.email },
        update: { id: authUser.id },
        create: {
          id: authUser.id,
          email: authUser.email,
          name: authUser.user_metadata?.full_name || 'Admin User',
          role: Role.VIEWER,
        }
      });
    } catch (e) {
      console.error('Failed to upsert user during auth fallback:', e);
      dbUser = await prisma.user.findUnique({ where: { email: authUser.email } });
    }
  }

  return dbUser
})

export async function getCurrentOrganization() {
  const user = await getCurrentUser()
  if (!user || !user.organizationId) {
    throw new AuthorizationError("User does not belong to an organization.")
  }
  return user.organizationId
}

export async function requireSuperAdmin() {
  const user = await getCurrentUser()
  if (!user || user.role !== Role.SUPER_ADMIN) {
    throw new AuthorizationError("Super Admin access required.")
  }
  return user
}

export async function requireOrganizationAdmin() {
  const user = await getCurrentUser()
  if (!user || user.role !== Role.ORGANIZATION_ADMIN) {
    throw new AuthorizationError("Organization Admin access required.")
  }
  if (!user.organizationId) {
    throw new AuthorizationError("User does not belong to an organization.")
  }
  return user.organizationId
}

export async function requireOrganizationMember() {
  const user = await getCurrentUser()
  if (!user || !user.organizationId) {
    throw new AuthorizationError("Organization member access required.")
  }
  return { user, organizationId: user.organizationId }
}

export function withAuth(handler: (req: Request, ...args: unknown[]) => Promise<NextResponse> | NextResponse) {
  return async (req: Request, ...args: unknown[]) => {
    try {
      return await handler(req, ...args)
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return new NextResponse(error.message, { status: 403 })
      }
      return new NextResponse("Internal Server Error", { status: 500 })
    }
  }
}
