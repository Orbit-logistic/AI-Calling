import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { AuthorizationError, requireOrganizationMember } from '@/lib/authorization';

export async function POST() {
  try {
    const { organizationId } = await requireOrganizationMember();

    const [calRow, msgRow] = await Promise.all([
      prisma.featureConfiguration.findUnique({
        where: { organizationId_featureKey: { organizationId, featureKey: 'VOICE_BROADCASTING' } },
        select: { configData: true },
      }),
      prisma.featureConfiguration.findUnique({
        where: { organizationId_featureKey: { organizationId, featureKey: 'PERSONALIZED_MESSAGES' } },
        select: { configData: true },
      }),
    ]);

    if (calRow?.configData) {
      const prevCal = calRow.configData as Record<string, unknown>;
      await prisma.featureConfiguration.update({
        where: { organizationId_featureKey: { organizationId, featureKey: 'VOICE_BROADCASTING' } },
        data: {
          configData: {
            ...prevCal,
            oauthRefreshTokenEnc: '',
          } as Prisma.InputJsonValue,
        },
      });
    }

    if (msgRow?.configData) {
      const prevMsg = msgRow.configData as Record<string, unknown>;
      await prisma.featureConfiguration.update({
        where: { organizationId_featureKey: { organizationId, featureKey: 'PERSONALIZED_MESSAGES' } },
        data: {
          configData: {
            ...prevMsg,
            gmailConnectedEmail: '',
            gmailOAuthRefreshTokenEnc: '',
          } as Prisma.InputJsonValue,
        },
      });
    }

    await prisma.googleIntegration?.deleteMany?.({
      where: { organizationId },
    }).catch(() => {});

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    return NextResponse.json({ error: 'Failed to disconnect Google account' }, { status: 500 });
  }
}
