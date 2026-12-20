import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { applyEntitlementUnlock } from '@/lib/billing/entitlements';
import { prisma } from '@/lib/db';
import {
  saveOrganizationTaskAiNode,
  TaskAiAssignmentError,
  validateTaskAiAssignmentInput,
  type TaskAiAssignmentInput,
} from '@/lib/ai/task-ai-assignment';
import { isTaskAiCategory } from '@/lib/ai/voice-engine';

export async function POST(req: Request) {
  try {
    await requireSuperAdmin();
    const data = await req.json();
    const {
      name, adminEmail, adminName, adminPassword, adminPhone,
      isOmnichannelActive, isCommerceActive, initialMinutes,
      taskAi,
    } = data as {
      name?: string;
      adminEmail?: string;
      adminName?: string;
      adminPassword?: string;
      adminPhone?: string;
      isOmnichannelActive?: boolean;
      isCommerceActive?: boolean;
      initialMinutes?: number;
      taskAi?: TaskAiAssignmentInput;
    };

    if (!name || !adminEmail || !adminPassword) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (taskAi && taskAi.mode && taskAi.mode !== 'global_default') {
      validateTaskAiAssignmentInput(taskAi);
      if (taskAi.mode === 'global_node' && taskAi.globalNodeId) {
        const globalNode = await prisma.aIEngineConfig.findUnique({
          where: { id: String(taskAi.globalNodeId).trim() },
          select: { id: true, category: true },
        });
        if (!globalNode || !isTaskAiCategory(globalNode.category)) {
          throw new TaskAiAssignmentError('Selected Global Task AI node was not found.', 404);
        }
      }
    }

    // 1. Create the Organization in Prisma
    const org = await prisma.organization.create({
      data: {
        name,
        isActive: true,
        isOmnichannelActive: Boolean(isOmnichannelActive),
        isCommerceActive: Boolean(isCommerceActive),
        commerceMinutes: isCommerceActive ? 500 : 0
      }
    });

    await applyEntitlementUnlock({
      organizationId: org.id,
      modules: isOmnichannelActive ? ['omnichannel'] : [],
      source: 'ADMIN',
      strictLock: true,
    });

    // 2. Setup Balance
    const startingMinutes = Number(initialMinutes) || 0;
    if (startingMinutes > 0) {
      await prisma.organizationBalance.create({
        data: {
          organizationId: org.id,
          remainingMinutes: startingMinutes // Free tier / trial
        }
      });
      
      // Give them a starter package
      const starterPkg = await prisma.package.findFirst({ where: { isActive: true } });
      if (starterPkg) {
        await prisma.packageAssignment.create({
          data: {
            organizationId: org.id,
            packageId: starterPkg.id,
            purchasedMinutes: startingMinutes,
            usedMinutes: 0,
            remainingMinutes: startingMinutes,
            packagePrice: starterPkg.calculatedPrice || 0,
            ratePerMinuteAtPurchase: starterPkg.ratePerMinute || 0,
            status: 'ACTIVE'
          }
        });
      }
    }

    // 2.5 Optional Organization-Specific Task AI (Non-Voice)
    if (taskAi && taskAi.mode && taskAi.mode !== 'global_default') {
      await saveOrganizationTaskAiNode(org.id, taskAi);
    }

    // 3. Setup Supabase Auth for Admin User
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { get(name) { return cookieStore.get(name)?.value; } } }
    );

    // Create user in Supabase
    const { error: authError } = await supabase.auth.signUp({
      email: adminEmail,
      password: adminPassword,
      options: {
        data: {
          full_name: adminName,
          phone: adminPhone
        }
      }
    });

    if (authError) {
      // If error is user exists, we'll try to find them and just attach them to the org
      if (authError.message === 'User already registered') {
        // Just attach existing user
      } else {
        throw new Error(authError.message);
      }
    }

    // Auto-confirm the email
    await prisma.$executeRawUnsafe(`
      UPDATE auth.users 
      SET email_confirmed_at = NOW()
      WHERE email = $1;
    `, adminEmail);

    // Get the user ID
    const users = await prisma.$queryRawUnsafe<Array<{ id: string }>>(`
      SELECT id FROM auth.users WHERE email = $1 LIMIT 1;
    `, adminEmail);

    if (users && users.length > 0) {
      const userId = users[0].id;

      // 4. Create/Update Prisma User
      await prisma.user.upsert({
        where: { email: adminEmail },
        update: {
          id: userId,
          organizationId: org.id,
          role: Role.ORGANIZATION_ADMIN,
          name: adminName || 'Admin'
        },
        create: {
          id: userId,
          email: adminEmail,
          name: adminName || 'Admin',
          role: Role.ORGANIZATION_ADMIN,
          organizationId: org.id
        }
      });
    }

    return NextResponse.json({ success: true, organizationId: org.id });

  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    if (error instanceof TaskAiAssignmentError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Create Org Error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
