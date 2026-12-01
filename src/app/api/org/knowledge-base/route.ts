import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, withAuth } from '@/lib/authorization';
import { voiceProfileFromRecord } from '@/lib/ai/voice-profile';
import {
  buildUrgentNoticeContent,
  classifyKnowledgeDoc,
  extractReadableFileText,
  FILE_DOC_PREFIX,
  parseUrgentNoticeRecord,
  QA_DOC_PREFIX,
  URGENT_NOTICE_PREFIX,
  WEB_DOC_PREFIX,
} from '@/lib/knowledge/urgentNotice';

async function getKnowledgeBaseHandler() {
  const { user, organizationId } = await requireOrganizationMember();
  if (!organizationId) {
    return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
  }

  const [items, voiceSettings] = await Promise.all([
    prisma.knowledgeBase.findMany({
      where: { organizationId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        name: true,
        content: true,
        updatedAt: true,
      },
    }),
    prisma.voiceProfile.findUnique({
      where: {
        organizationId,
      },
      include: { updatedByUser: { select: { name: true, email: true } } },
    }),
  ]);

  const urgentRow = items.find((item) => item.name.startsWith(URGENT_NOTICE_PREFIX));
  const urgentNotice = urgentRow ? parseUrgentNoticeRecord(urgentRow) : null;
  const documents = items.map(classifyKnowledgeDoc);

  return NextResponse.json({
    data: items,
    urgentNotice,
    documents,
    voiceProfile: voiceProfileFromRecord(voiceSettings),
    canEditVoiceProfile: user.role === Role.ORGANIZATION_ADMIN,
  });
}

async function createOrUpdateKnowledgeBaseHandler(req: Request) {
  const user = await requireOrganizationMember();
  if (!user.organizationId) {
    return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
  }
  const organizationId = user.organizationId;

  const contentType = req.headers.get('content-type') || '';

  let kind = 'CUSTOM';
  let title = '';
  let textContent = '';
  let question = '';
  let answer = '';
  let webUrl = '';
  let attachmentName: string | null = null;
  let attachmentText: string | null = null;
  let clearAttachment = false;

  if (contentType.includes('multipart/form-data')) {
    const form = await req.formData();
    kind = String(form.get('kind') || 'URGENT_NOTICE').toUpperCase();
    title = String(form.get('title') || form.get('name') || '').trim();
    textContent = String(form.get('noticeText') || form.get('content') || '').trim();
    clearAttachment = String(form.get('clearAttachment') || '') === 'true';

    const fileEntry = form.get('file');
    if (fileEntry && typeof fileEntry === 'object' && 'arrayBuffer' in fileEntry) {
      const f = fileEntry as File;
      if (f.size > 0) {
        const buffer = Buffer.from(await f.arrayBuffer());
        attachmentName = f.name;
        attachmentText = extractReadableFileText(f.name, buffer);
      }
    }
  } else {
    const body = (await req.json()) as {
      kind?: string;
      name?: string;
      title?: string;
      content?: string;
      noticeText?: string;
      question?: string;
      answer?: string;
      url?: string;
      attachmentName?: string | null;
      attachmentText?: string | null;
      clearAttachment?: boolean;
    };

    kind = String(body.kind || 'CUSTOM').toUpperCase();
    title = String(body.title || body.name || '').trim();
    textContent = String(body.noticeText || body.content || '').trim();
    question = String(body.question || '').trim();
    answer = String(body.answer || '').trim();
    webUrl = String(body.url || '').trim();
    attachmentName = body.attachmentName || null;
    attachmentText = body.attachmentText || null;
    clearAttachment = Boolean(body.clearAttachment);
  }

  if (kind === 'VOICE_PROFILE') {
    return NextResponse.json(
      { error: 'Voice profiles are saved through /api/voice-profile.' },
      { status: 410 }
    );
  }

  // 1. URGENT NOTICE BOARD: Upserts the organization's active daily Urgent Notice inside KnowledgeBase
  if (kind === 'URGENT_NOTICE') {
    const existingNotice = await prisma.knowledgeBase.findFirst({
      where: {
        organizationId,
        name: { startsWith: URGENT_NOTICE_PREFIX },
      },
      orderBy: { updatedAt: 'desc' },
    });

    let effectiveAttachmentName = attachmentName;
    let effectiveAttachmentText = attachmentText;

    if (!attachmentName && !clearAttachment && existingNotice) {
      const parsedPrev = parseUrgentNoticeRecord(existingNotice);
      effectiveAttachmentName = parsedPrev.attachmentName;
      effectiveAttachmentText = parsedPrev.attachmentExcerpt;
    }

    if (!textContent && !effectiveAttachmentName) {
      return NextResponse.json(
        { error: 'Please write an urgent notice or attach a notice file.' },
        { status: 400 }
      );
    }

    const finalTitle = title || 'Today Urgent Notice Board';
    const recordName = `${URGENT_NOTICE_PREFIX} ${finalTitle}`;
    const formattedContent = buildUrgentNoticeContent({
      title: finalTitle,
      noticeText: textContent || `See attached urgent notice document: ${effectiveAttachmentName}`,
      attachmentName: effectiveAttachmentName,
      attachmentText: effectiveAttachmentText,
    });

    const saved = existingNotice
      ? await prisma.knowledgeBase.update({
          where: { id: existingNotice.id },
          data: {
            name: recordName,
            content: formattedContent,
          },
        })
      : await prisma.knowledgeBase.create({
          data: {
            organizationId,
            name: recordName,
            content: formattedContent,
          },
        });

    return NextResponse.json({
      success: true,
      message: 'Urgent Notice saved and synced with Knowledge Base & AI Bot.',
      urgentNotice: parseUrgentNoticeRecord(saved),
      document: classifyKnowledgeDoc(saved),
    });
  }

  // 2. FILE UPLOAD into Knowledge Base
  if (kind === 'FILE') {
    if (!attachmentName || !attachmentText) {
      return NextResponse.json({ error: 'Please select a document file to upload.' }, { status: 400 });
    }
    const created = await prisma.knowledgeBase.create({
      data: {
        organizationId,
        name: `${FILE_DOC_PREFIX} ${attachmentName}`,
        content: attachmentText,
      },
    });
    return NextResponse.json({
      success: true,
      message: 'File indexed into Knowledge Base.',
      document: classifyKnowledgeDoc(created),
    });
  }

  // 3. WEB SCRAPER URL into Knowledge Base
  if (kind === 'WEB') {
    const cleanUrl = webUrl || title;
    if (!cleanUrl) {
      return NextResponse.json({ error: 'Website URL is required' }, { status: 400 });
    }

    let fetchedText = textContent;
    if (!fetchedText && /^https?:\/\//i.test(cleanUrl)) {
      try {
        const res = await fetch(cleanUrl, { signal: AbortSignal.timeout(5000) });
        if (res.ok) {
          const html = await res.text();
          fetchedText = html
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 20000);
        }
      } catch {
        // Store reference URL cleanly if site is unreachable
      }
    }

    const created = await prisma.knowledgeBase.create({
      data: {
        organizationId,
        name: `${WEB_DOC_PREFIX} ${cleanUrl}`,
        content: fetchedText || `Indexed website source URL: ${cleanUrl}`,
      },
    });
    return NextResponse.json({
      success: true,
      message: 'Website source indexed into Knowledge Base.',
      document: classifyKnowledgeDoc(created),
    });
  }

  // 4. MANUAL Q&A into Knowledge Base
  if (kind === 'QA') {
    if (!question || !answer) {
      return NextResponse.json({ error: 'Both Question and Answer are required' }, { status: 400 });
    }
    const created = await prisma.knowledgeBase.create({
      data: {
        organizationId,
        name: `${QA_DOC_PREFIX} ${question.slice(0, 90)}`,
        content: `Question: ${question}\nAnswer: ${answer}`,
      },
    });
    return NextResponse.json({
      success: true,
      message: 'Q&A pair added to Knowledge Base.',
      document: classifyKnowledgeDoc(created),
    });
  }

  // 5. Generic direct KnowledgeBase creation (backwards-compatible)
  if (!title || !textContent) {
    return NextResponse.json({ error: 'Name and content are required' }, { status: 400 });
  }
  const newKB = await prisma.knowledgeBase.create({
    data: {
      name: title,
      content: textContent,
      organizationId,
    },
  });

  return NextResponse.json({
    success: true,
    message: 'Knowledge base created',
    data: newKB,
    document: classifyKnowledgeDoc(newKB),
  });
}

async function deleteKnowledgeBaseHandler(req: Request) {
  const user = await requireOrganizationMember();
  if (!user.organizationId) {
    return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
  }

  const url = new URL(req.url);
  const id = url.searchParams.get('id') || '';
  if (!id) {
    return NextResponse.json({ error: 'Missing document id' }, { status: 400 });
  }

  const existing = await prisma.knowledgeBase.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: 'Knowledge document not found' }, { status: 404 });
  }

  await prisma.knowledgeBase.delete({ where: { id: existing.id } });
  return NextResponse.json({ success: true, deletedId: existing.id });
}

export const GET = withAuth(getKnowledgeBaseHandler);
export const POST = withAuth(createOrUpdateKnowledgeBaseHandler);
export const DELETE = withAuth(deleteKnowledgeBaseHandler);
