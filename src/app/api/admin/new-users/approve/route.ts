import { NextResponse } from 'next/server';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { createActivationCode } from '@/lib/auth/activation-code';
import { createActivationUrl, sendActivationCodeEmail } from '@/lib/email';
import { prisma } from '@/lib/db';
import { applyEntitlementUnlock, NexusModuleSlug, PLAN_TO_MODULES } from '@/lib/billing/entitlements';
import { saveOrganizationIndustry } from '@/lib/calendar/googleCalendarService';
import { formatSafeSmtpErrorMessage } from '@/lib/smtp-diagnostics';

export async function POST(req: Request) {
  try {
    await requireSuperAdmin();
    const { id, companyName, isOmnichannelActive, isCommerceActive, initialMinutes } = await req.json();

    const pending = await prisma.pendingRegistration.findUnique({ where: { id } });
    if (!pending) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (pending.status !== 'PENDING') {
      return NextResponse.json(
        { error: 'This registration is already approved. Use the approved registrations tab to resend its code.' },
        { status: 409 },
      );
    }

    const finalCompanyName = (companyName || pending.companyName || '').trim() || 'New Organization';
    const startingMinutes = parseInt(initialMinutes) || 0;
    const activation = createActivationCode(pending.id);

    // Mark as approved and update company name in case it was edited
    const approval = await prisma.pendingRegistration.updateMany({
      where: { id, status: 'PENDING' },
      data: { 
        status: 'APPROVED',
        companyName: finalCompanyName,
        activationCodeHash: activation.hash,
        activationCodeExpiresAt: activation.expiresAt,
        activationCodeAttempts: 0,
        activationCodeVerifiedAt: null,
      }
    });
    if (approval.count !== 1) {
      return NextResponse.json(
        { error: 'This registration has already been approved. Refresh the list and resend its code if needed.' },
        { status: 409 },
      );
    }

    // Reuse an existing org with matching name (case-insensitive) or create a new Organization
    let org = await prisma.organization.findFirst?.({
      where: { name: { equals: finalCompanyName, mode: 'insensitive' } },
    });
    let orgCreated = false;
    if (!org) {
      org = await prisma.organization.create({
        data: {
          name: finalCompanyName,
          isActive: true,
          isOmnichannelActive: Boolean(isOmnichannelActive),
          isCommerceActive: Boolean(isCommerceActive),
          commerceMinutes: isCommerceActive ? 500 : 0
        }
      });
      orgCreated = true;
    }

    await prisma.pendingRegistration.update?.({
      where: { id },
      data: { organizationId: org.id },
    });

    if (pending.pbxProfile) {
      try {
        const parsedProfile = JSON.parse(pending.pbxProfile) as { industry?: string };
        if (parsedProfile?.industry) {
          await saveOrganizationIndustry(org.id, parsedProfile.industry);
        }
      } catch {
        // non-JSON plan string
      }
    }

    // All new organizations start locked (strictLock=true); modules open only when Super Admin approves a request or manually unlocks them.
    if (orgCreated) {
      const explicitlyGranted: NexusModuleSlug[] = isOmnichannelActive ? ['omnichannel'] : [];
      await applyEntitlementUnlock({
        organizationId: org.id,
        modules: explicitlyGranted,
        source: 'ADMIN',
        strictLock: true,
        replaceExisting: true,
      });
    }

    // Preserve the visitor's chosen Pricing / Trial plan as a PENDING unlock request for Super Admin review
    if (pending.pbxProfile && prisma.webhookEvent?.create) {
      const normalizedPlan = pending.pbxProfile.trim().toLowerCase();
      const matchedKey = Object.keys(PLAN_TO_MODULES).find(
        (key) => normalizedPlan.includes(key.toLowerCase()),
      );
      const requestedModules: NexusModuleSlug[] = matchedKey
        ? PLAN_TO_MODULES[matchedKey]
        : ['ai_pbx'];

      await prisma.webhookEvent.create({
        data: {
          organizationId: org.id,
          eventType: 'BILLING_PLAN_REQUEST',
          status: 'PENDING',
          payload: {
            planName: pending.pbxProfile,
            suite: 'Onboarding Selection',
            currency: 'NPR',
            priceLabel: 'Pending Super Admin Approval',
            status: 'PENDING_REVIEW',
            selectedModules: requestedModules,
            requestedByEmail: pending.email,
            requestedAt: new Date().toISOString(),
          },
        },
      });
    }

    // Setup Balance
    if (startingMinutes > 0) {
      await prisma.organizationBalance.create({
        data: {
          organizationId: org.id,
          remainingMinutes: startingMinutes
        }
      });
      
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

    const activationUrl = createActivationUrl(pending.id);
    let emailSent = false;
    let smtpDiagnostic: string | null = null;
    try {
      await sendActivationCodeEmail({
        to: pending.email,
        firstName: pending.firstName,
        code: activation.code,
        activationUrl,
      });
      emailSent = true;
    } catch (emailError) {
      smtpDiagnostic = formatSafeSmtpErrorMessage(
        emailError,
        'Could not send the activation email. Check SMTP Settings and resend the code.'
      );
      console.error('Failed to send activation code email after approval:', emailError);
    }

    return NextResponse.json({
      success: true,
      orgId: org.id,
      emailSent,
      ...(smtpDiagnostic ? { smtpDiagnostic } : {}),
      ...(!emailSent
        ? {
            manualFallback: {
              code: activation.code,
              activationUrl,
            },
          }
        : {}),
      message: emailSent
        ? 'Registration approved and activation code email accepted by SMTP.'
        : `Registration approved, but the activation email could not be sent (${smtpDiagnostic}). Check SMTP settings or share the fallback code/link below.`,
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 403 });
    }
    console.error('Failed to approve registration:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
