import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

interface TrialRequestBody {
  fullName?: string;
  designation?: string;
  workEmail?: string;
  mobilePhone?: string;
  organizationName?: string;
  industry?: string;
  officeLandline?: string;
  officialAddress?: string;
  teamSize?: string;
  websiteOrPan?: string;
  authorizedConsent?: boolean;
  requestType?: string;
  selectedPlanSummary?: string;
  companyFaxTrap?: string;
}

const BLOCKED_TEST_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'mailinator.com',
  'yopmail.com',
  'tempmail.com',
]);

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as TrialRequestBody;

    // Silent bot honeypot rejection (real humans never see or fill this field)
    if (body.companyFaxTrap && String(body.companyFaxTrap).trim().length > 0) {
      return NextResponse.json({ success: true, organizationName: body.organizationName || 'Received' });
    }

    const fullName = body.fullName?.trim() || '';
    const designation = body.designation?.trim() || '';
    const workEmail = body.workEmail?.trim().toLowerCase() || '';
    const mobilePhone = body.mobilePhone?.trim() || '';
    const organizationName = body.organizationName?.trim() || '';
    const industry = body.industry?.trim() || '';
    const officeLandline = body.officeLandline?.trim() || '';
    const officialAddress = body.officialAddress?.trim() || '';
    const teamSize = body.teamSize?.trim() || '';
    const websiteOrPan = body.websiteOrPan?.trim() || '';

    if (
      !fullName ||
      !designation ||
      !workEmail ||
      !mobilePhone ||
      !organizationName ||
      !industry ||
      !officeLandline ||
      !officialAddress ||
      !teamSize ||
      !websiteOrPan ||
      !body.authorizedConsent
    ) {
      return NextResponse.json(
        { error: 'Please complete all mandatory personal and official organization fields.' },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(workEmail)) {
      return NextResponse.json(
        { error: 'Please provide a valid work email address.' },
        { status: 400 }
      );
    }

    const emailDomain = workEmail.split('@')[1] || '';
    if (
      BLOCKED_TEST_DOMAINS.has(emailDomain) ||
      /^probe[-_.]?/i.test(workEmail) ||
      /^probe\b/i.test(fullName) ||
      /^test probe\b/i.test(fullName)
    ) {
      return NextResponse.json(
        { error: 'Please use a genuine official work or organization email address (test/disposable domains are not accepted).' },
        { status: 400 }
      );
    }

    const nameParts = fullName.split(/\s+/);
    const firstName = nameParts[0] || fullName;
    const lastName = nameParts.slice(1).join(' ') || '-';
    const reqLabel = body.requestType === 'DEMO' ? 'Demo Request' : 'Official Free Trial';
    const selectedPlan = body.selectedPlanSummary?.trim();
    const profilePayload = selectedPlan
      ? `${reqLabel} • ${selectedPlan} • ${industry} • ${teamSize}`
      : `${reqLabel} • ${industry} • ${teamSize}`;

    const saved = await prisma.pendingRegistration.upsert({
      where: { email: workEmail },
      update: {
        firstName,
        lastName,
        phone: `${mobilePhone} | Office: ${officeLandline}`,
        companyName: organizationName,
        website: websiteOrPan,
        jobTitle: designation,
        country: officialAddress,
        pbxProfile: profilePayload,
        status: 'PENDING',
      },
      create: {
        firstName,
        lastName,
        email: workEmail,
        phone: `${mobilePhone} | Office: ${officeLandline}`,
        companyName: organizationName,
        website: websiteOrPan,
        jobTitle: designation,
        country: officialAddress,
        pbxProfile: profilePayload,
        status: 'PENDING',
      },
    });

    return NextResponse.json({
      ok: true,
      id: saved.id,
      organizationName: saved.companyName,
      message: 'Official organization trial request received. Our team will review and activate your workspace shortly.',
    });
  } catch (error) {
    console.error('[POST /api/free-trial] Error:', error);
    return NextResponse.json(
      { error: 'Failed to submit organization trial request. Please try again.' },
      { status: 500 }
    );
  }
}
