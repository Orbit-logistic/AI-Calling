import { Role } from '@prisma/client';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/authorization';
import { resolveEngineConfig } from '@/lib/ai/resolveEngine';

const VOICE_LIBRARY_URL = 'https://api.elevenlabs.io/v1/shared-voices';
const PAGE_SIZE = 24;
const allowedUseCases = new Set([
  'conversational',
  'narration',
  'characters_animation',
  'social_media',
  'educational',
  'advertisement',
  'entertainment',
  'audiobook',
]);

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (
      !user ||
      (user.role !== Role.SUPER_ADMIN && user.role !== Role.ORGANIZATION_ADMIN)
    ) {
      return NextResponse.json({ error: 'Organization admin access required' }, { status: 403 });
    }

    const incoming = new URL(request.url).searchParams;
    const requestedOrganizationId = incoming.get('organizationId');
    const organizationId =
      user.role === Role.SUPER_ADMIN ? requestedOrganizationId || undefined : user.organizationId || undefined;
    const ttsConfig = await resolveEngineConfig('TTS', { organizationId });
    const provider = `${ttsConfig.provider} ${ttsConfig.baseUrl}`.toLowerCase().replace(/[\s_-]/g, '');
    const apiKey = ttsConfig.apiKey || process.env.ELEVENLABS_API_KEY || '';

    if (!provider.includes('elevenlabs') && !process.env.ELEVENLABS_API_KEY) {
      return NextResponse.json(
        {
          error:
            'ElevenLabs is not assigned to this organization yet. In Super Admin → AI Engines, add an ElevenLabs TTS node with your API key, then assign it to this organization.',
        },
        { status: 400 }
      );
    }
    if (!apiKey) {
      return NextResponse.json(
        { error: 'ElevenLabs API key is missing. Add it to the organization’s ElevenLabs TTS node in Super Admin → AI Engines.' },
        { status: 400 }
      );
    }

    const pageValue = Number(incoming.get('page') || 0);
    const page = Number.isInteger(pageValue) ? Math.min(1000, Math.max(0, pageValue)) : 0;
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(PAGE_SIZE),
      sort: 'trending',
    });

    const search = (incoming.get('search') || '').trim().slice(0, 100);
    const gender = incoming.get('gender') || '';
    const age = incoming.get('age') || '';
    const language = incoming.get('language') || '';
    const category = incoming.get('quality') === 'high_quality' ? 'high_quality' : '';
    const useCase = incoming.get('useCase') || '';
    const minNoticePeriodDays = Number(incoming.get('minNoticePeriodDays') || 0);

    if (search) params.set('search', search);
    if (gender) params.set('gender', gender);
    if (age) params.set('age', age);
    if (language) params.set('language', language);
    if (category) params.set('category', category);
    if (allowedUseCases.has(useCase)) params.set('use_cases', JSON.stringify([useCase]));
    if (Number.isInteger(minNoticePeriodDays) && minNoticePeriodDays > 0) {
      params.set('min_notice_period_days', String(Math.min(365, minNoticePeriodDays)));
    }

    const response = await fetch(`${VOICE_LIBRARY_URL}?${params.toString()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      headers: { Accept: 'application/json', 'xi-api-key': apiKey },
    });
    if (!response.ok) {
      console.error('[GET /api/voice-library] ElevenLabs returned', response.status);
      const status = response.status === 429 ? 503 : 502;
      return NextResponse.json(
        {
          error:
            response.status === 401 || response.status === 403
              ? 'ElevenLabs rejected the API key. Check that the key is valid and has voice-library read access.'
              : response.status === 429
                ? 'ElevenLabs rate limit reached. Wait briefly, then retry.'
                : 'Voice library is temporarily unavailable.',
        },
        { status }
      );
    }

    const data = (await response.json()) as {
      voices?: Array<Record<string, unknown>>;
      has_more?: boolean;
      total_count?: number;
    };
    const voices = (Array.isArray(data.voices) ? data.voices : []).map((voice) => ({
      id: typeof voice.voice_id === 'string' ? voice.voice_id : '',
      publicOwnerId: typeof voice.public_owner_id === 'string' ? voice.public_owner_id : '',
      name: typeof voice.name === 'string' ? voice.name : '',
      category: typeof voice.category === 'string' ? voice.category : '',
      gender: typeof voice.gender === 'string' ? voice.gender : '',
      age: typeof voice.age === 'string' ? voice.age : '',
      accent: typeof voice.accent === 'string' ? voice.accent : '',
      description: typeof voice.description === 'string' ? voice.description : '',
      descriptive: typeof voice.descriptive === 'string' ? voice.descriptive : '',
      useCase: typeof voice.use_case === 'string' ? voice.use_case : '',
      language: typeof voice.language === 'string' ? voice.language : '',
      noticePeriod:
        typeof voice.notice_period === 'number' ? voice.notice_period : null,
      previewUrl: typeof voice.preview_url === 'string' ? voice.preview_url : '',
    }));

    return NextResponse.json(
      { voices, hasMore: data.has_more === true, totalCount: data.total_count ?? null },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    console.error('[GET /api/voice-library]', error);
    return NextResponse.json({ error: 'Failed to load the voice library.' }, { status: 502 });
  }
}
