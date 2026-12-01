import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { resolveEngineConfig } from '@/lib/ai/resolveEngine';
import { ensureSharedVoiceAvailable } from '@/lib/ai/voice-library';
import { resolveVoiceProfileAccess } from '@/lib/ai/voice-profile-access';
import {
  normalizeVoiceProfile,
  validateVoiceProfileInput,
  voiceProfileFromRecord,
} from '@/lib/ai/voice-profile';

export async function GET(request: Request) {
  try {
    const organizationId = new URL(request.url).searchParams.get('organizationId') || undefined;
    const access = await resolveVoiceProfileAccess(organizationId);
    if ('error' in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const savedProfile = await prisma.voiceProfile.findUnique({
      where: { organizationId: access.organizationId },
      include: { updatedByUser: { select: { name: true, email: true } } },
    });
    return NextResponse.json({ voiceProfile: voiceProfileFromRecord(savedProfile) });
  } catch (error) {
    console.error('[GET /api/voice-profile] Failed to load profile', error);
    return NextResponse.json({ error: 'Could not load the organization voice profile.' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as { organizationId?: unknown; voiceProfile?: unknown };
    const requestedOrganizationId =
      typeof body.organizationId === 'string' ? body.organizationId : undefined;
    const access = await resolveVoiceProfileAccess(requestedOrganizationId);
    if ('error' in access) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const validationError = validateVoiceProfileInput(body.voiceProfile);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }
    const profile = normalizeVoiceProfile(body.voiceProfile);
    const ttsConfig = await resolveEngineConfig('TTS', { organizationId: access.organizationId });
    const modelId = profile.expressiveMode
      ? 'eleven_v3'
      : ttsConfig.modelId && ttsConfig.modelId !== 'default'
        ? ttsConfig.modelId
        : 'eleven_multilingual_v2';
    let voiceId = profile.voice?.id ?? null;

    if (profile.voice) {
      const registration = await ensureSharedVoiceAvailable(access.organizationId, profile.voice);
      if (!registration.ok) {
        return NextResponse.json({ error: registration.error }, { status: registration.status });
      }
      voiceId = registration.voiceId;
    }

    const savedProfile = await prisma.voiceProfile.upsert({
      where: { organizationId: access.organizationId },
      update: {
        voiceId,
        voiceName: profile.voice?.name ?? null,
        publicOwnerId: profile.voice?.publicOwnerId ?? null,
        previewUrl: profile.voice?.previewUrl ?? null,
        language: profile.voice?.language ?? null,
        gender: profile.voice?.gender ?? null,
        age: profile.voice?.age ?? null,
        category: profile.voice?.category ?? null,
        voiceCharacter: profile.character,
        expressiveMode: profile.expressiveMode,
        stability: profile.stability,
        similarityBoost: profile.similarityBoost,
        styleIntensity: profile.style,
        speed: profile.speed,
        selectedAudioTags: profile.audioTags,
        modelId,
        updatedBy: access.user.id,
      },
      create: {
        organizationId: access.organizationId,
        voiceId,
        voiceName: profile.voice?.name ?? null,
        publicOwnerId: profile.voice?.publicOwnerId ?? null,
        previewUrl: profile.voice?.previewUrl ?? null,
        language: profile.voice?.language ?? null,
        gender: profile.voice?.gender ?? null,
        age: profile.voice?.age ?? null,
        category: profile.voice?.category ?? null,
        voiceCharacter: profile.character,
        expressiveMode: profile.expressiveMode,
        stability: profile.stability,
        similarityBoost: profile.similarityBoost,
        styleIntensity: profile.style,
        speed: profile.speed,
        selectedAudioTags: profile.audioTags,
        modelId,
        updatedBy: access.user.id,
      },
      include: { updatedByUser: { select: { name: true, email: true } } },
    });

    return NextResponse.json({ success: true, voiceProfile: voiceProfileFromRecord(savedProfile) });
  } catch (error) {
    console.error('[PUT /api/voice-profile] Failed to save profile', error);
    return NextResponse.json({ error: 'Could not save the organization voice profile.' }, { status: 500 });
  }
}
