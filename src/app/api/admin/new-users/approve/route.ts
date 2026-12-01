import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import nodemailer from 'nodemailer';
import { requireSuperAdmin } from '@/lib/authorization';
import { applyEntitlementUnlock, NexusModuleSlug, PLAN_TO_MODULES } from '@/lib/billing/entitlements';

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    await requireSuperAdmin();
    const { id, companyName, isOmnichannelActive, isCommerceActive, initialMinutes } = await req.json();

    const pending = await prisma.pendingRegistration.findUnique({ where: { id } });
    if (!pending) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const finalCompanyName = companyName || pending.companyName;
    const startingMinutes = parseInt(initialMinutes) || 0;

    // Mark as approved and update company name in case it was edited
    await prisma.pendingRegistration.update({
      where: { id },
      data: { 
        status: 'APPROVED',
        companyName: finalCompanyName
      }
    });

    // Create the Organization with settings
    const org = await prisma.organization.create({
      data: {
        name: finalCompanyName,
        isActive: true,
        isOmnichannelActive: Boolean(isOmnichannelActive),
        isCommerceActive: Boolean(isCommerceActive),
        commerceMinutes: isCommerceActive ? 500 : 0
      }
    });

    // Preserve the visitor's chosen Pricing / Trial plan in WebhookEvent billing request log
    if (pending.pbxProfile) {
      const normalizedPlan = pending.pbxProfile.trim().toLowerCase();
      const matchedKey = Object.keys(PLAN_TO_MODULES).find(
        (key) => normalizedPlan.includes(key.toLowerCase()),
      );
      const baseModules: NexusModuleSlug[] = matchedKey
        ? PLAN_TO_MODULES[matchedKey]
        : ['ai_pbx'];
      const initialModules = isOmnichannelActive
        ? Array.from(new Set<NexusModuleSlug>([...baseModules, 'omnichannel']))
        : baseModules;

      await prisma.webhookEvent.create({
        data: {
          organizationId: org.id,
          eventType: 'BILLING_PLAN_REQUEST',
          status: 'APPROVED',
          payload: {
            planName: pending.pbxProfile,
            suite: 'Onboarding Selection',
            currency: 'NPR',
            priceLabel: 'Approved Onboarding',
            status: 'APPROVED_ONBOARDING',
            selectedModules: initialModules,
            requestedByEmail: pending.email,
            requestedAt: new Date().toISOString(),
          },
        },
      });

      await applyEntitlementUnlock({
        organizationId: org.id,
        modules: initialModules,
        source: 'ADMIN',
        strictLock: true,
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

    // Send Approval Email using NodeMailer (Requires SMTP env vars in Vercel)
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_PORT === '465', // true for 465, false for other ports
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });

      const mailOptions = {
        from: `"Nexus Admin" <${process.env.SMTP_USER}>`,
        to: pending.email,
        subject: 'Your Nexus Account has been Approved!',
        text: `Hello ${pending.firstName},\n\nYour request for the Nexus Enterprise platform has been approved!\n\nYou can now log in to the activate your account here: https://${req.headers.get('host')}/activate/${pending.id}\n\nThank you,\nNexus Team`,
        html: `<p>Hello <strong>${pending.firstName}</strong>,</p>
               <p>Your request for the Nexus Enterprise platform has been <strong>approved</strong>!</p>
               <p>You can now log in to the <a href="https://${req.headers.get('host')}/activate/${pending.id}">activate your account</a>.</p>
               <p>Thank you,<br/>Nexus Team</p>`
      };

      await transporter.sendMail(mailOptions).catch((err: unknown) => {
        console.error("Failed to send approval email", err);
      });
    } else {
      console.warn("SMTP environment variables not configured. Skipping email sending.");
    }

    return NextResponse.json({ success: true, orgId: org.id });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
