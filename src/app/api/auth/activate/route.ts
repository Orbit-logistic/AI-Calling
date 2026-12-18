import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { ACTIVATION_CODE_TTL_MS } from '@/lib/auth/activation-code';
import { applyEntitlementUnlock } from '@/lib/billing/entitlements';
import { prisma } from '@/lib/db';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PASSWORD_SETUP_TTL_MS = Math.max(ACTIVATION_CODE_TTL_MS, 60 * 60 * 1000);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const pendingId = typeof body.pendingId === 'string' ? body.pendingId.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const clientUserId = typeof body.userId === 'string' ? body.userId.trim() : '';

    const hasValidPassword = password.length >= 6;
    const hasValidClientUserId = UUID_REGEX.test(clientUserId);

    if (!pendingId || !email || (!hasValidPassword && !hasValidClientUserId)) {
      return NextResponse.json(
        {
          error:
            !hasValidPassword && !clientUserId
              ? 'Password must be at least 6 characters long.'
              : 'Invalid activation request.',
        },
        { status: 400 },
      );
    }

    const pending = await prisma.pendingRegistration.findUnique({
      where: { id: pendingId },
    });

    if (
      !pending ||
      pending.status !== 'APPROVED' ||
      pending.email.toLowerCase() !== email.toLowerCase() ||
      !pending.activationCodeVerifiedAt ||
      pending.activationCodeVerifiedAt.getTime() < Date.now() - PASSWORD_SETUP_TTL_MS
    ) {
      return NextResponse.json(
        { error: 'Verify your 6-digit OTP before setting your password.' },
        { status: 400 },
      );
    }

    const isColleagueInvite = Boolean(
      pending.invitedById || (pending.organizationId && pending.assignedRole !== Role.ORGANIZATION_ADMIN),
    );
    const cleanCompanyName = pending.companyName?.trim() || '';

    // Colleague invite links directly to organizationId; org signup checks id, case-insensitive name, or provisions org
    let org = pending.organizationId
      ? await prisma.organization.findUnique({ where: { id: pending.organizationId } })
      : null;

    if (!org && cleanCompanyName) {
      org = await prisma.organization.findFirst({
        where: {
          name: {
            equals: cleanCompanyName,
            mode: 'insensitive',
          },
        },
      });
    }

    if (!org && !isColleagueInvite && !pending.organizationId) {
      const fallbackOrgName =
        cleanCompanyName ||
        `${pending.firstName} ${pending.lastName}`.trim() ||
        pending.email.split('@')[0] ||
        'New Organization';
      org = await prisma.organization.create({
        data: {
          name: fallbackOrgName,
          isActive: true,
        },
      });
      await applyEntitlementUnlock({
        organizationId: org.id,
        modules: [],
        source: 'ADMIN',
        strictLock: true,
      });
    }

    if (!org) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 400 });
    }

    let resolvedUserId = clientUserId;

    // Preferred path: create/update user directly in Supabase Auth on the server so password is guaranteed saved & confirmed
    if (hasValidPassword) {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!supabaseUrl || !serviceRoleKey) {
        return NextResponse.json({ error: 'Authentication service is not configured.' }, { status: 500 });
      }

      const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const fullName = `${pending.firstName} ${pending.lastName}`.trim();
      const created = await supabaseAdmin.auth.admin.createUser({
        email: pending.email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });

      if (!created.error && created.data?.user?.id) {
        resolvedUserId = created.data.user.id;
      } else {
        // If user already exists in Supabase auth.users, update their password & confirm email
        const rows = await prisma.$queryRaw<Array<{ id: string }>>`
          SELECT id::text AS id FROM auth.users WHERE LOWER(email) = LOWER(${pending.email}) LIMIT 1
        `.catch(() => [] as Array<{ id: string }>);

        const existingAuthId = rows[0]?.id;
        if (!existingAuthId) {
          console.error('Supabase createUser failed:', created.error?.message);
          return NextResponse.json(
            { error: created.error?.message || 'Failed to create login credentials in Supabase.' },
            { status: 500 },
          );
        }

        const updated = await supabaseAdmin.auth.admin.updateUserById(existingAuthId, {
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName },
        });
        if (updated.error) {
          console.error('Supabase updateUserById failed:', updated.error.message);
          return NextResponse.json(
            { error: updated.error.message || 'Failed to save password in Supabase.' },
            { status: 500 },
          );
        }
        resolvedUserId = existingAuthId;
      }
    }

    if (!UUID_REGEX.test(resolvedUserId)) {
      return NextResponse.json({ error: 'Could not resolve Supabase user ID.' }, { status: 500 });
    }

    const targetRole = isColleagueInvite ? pending.assignedRole : Role.ORGANIZATION_ADMIN;
    const cleanPhone = pending.phone?.trim() || '';
    let safePhone: string | undefined;
    if (cleanPhone) {
      const phoneOwner = await prisma.user.findUnique({
        where: { phone: cleanPhone },
        select: { email: true },
      });
      if (!phoneOwner || phoneOwner.email.toLowerCase() === pending.email.toLowerCase()) {
        safePhone = cleanPhone;
      }
    }

    const userFields = {
      name: `${pending.firstName} ${pending.lastName}`,
      role: targetRole,
      organizationId: org.id,
      jobTitle: pending.jobTitle || null,
      department: pending.department || null,
      allowedModules: isColleagueInvite ? pending.allowedModules : [],
      allowedPermissions: isColleagueInvite ? pending.allowedPermissions : [],
      restrictModules: isColleagueInvite ? pending.restrictModules : false,
      ...(safePhone ? { phone: safePhone } : {}),
    };

    await prisma.user.upsert({
      where: { email: pending.email },
      update: {
        id: resolvedUserId,
        ...userFields,
      },
      create: {
        id: resolvedUserId,
        email: pending.email,
        ...userFields,
      },
    });

    // Ensure email_confirmed_at is set in Supabase auth.users
    try {
      await prisma.$executeRaw`UPDATE auth.users SET email_confirmed_at = COALESCE(email_confirmed_at, NOW()) WHERE id = CAST(${resolvedUserId} AS uuid)`;
    } catch (dbErr) {
      console.error('Failed to auto-confirm email:', dbErr);
    }

    // Mark pending registration as completed and permanently link its organization
    await prisma.pendingRegistration.update({
      where: { id: pendingId },
      data: {
        status: 'COMPLETED',
        organizationId: org.id,
        activationCodeHash: null,
        activationCodeExpiresAt: null,
        activationCodeAttempts: 0,
        activationCodeVerifiedAt: null,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Account activation failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
