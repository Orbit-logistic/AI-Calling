import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/authorization';
import {
  extractUploadedKnowledgeFile,
  extractWebPageKnowledge,
} from '@/lib/ai/concierge-knowledge-extract';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  await requireSuperAdmin();
  const { id } = await params;
  const contentType = request.headers.get('content-type') || '';

  const data: {
    title?: string;
    content?: string;
    isActive?: boolean;
    sourceType?: string;
    sourceUrl?: string | null;
    fileName?: string | null;
  } = {};

  if (contentType.includes('multipart/form-data')) {
    const form = await request.formData();
    const rawTitle = form.get('title');
    const rawContent = form.get('content');
    const rawUrl = form.get('url');
    const rawIsActive = form.get('isActive');
    const fileEntry = form.get('file');

    if (typeof rawTitle === 'string' && rawTitle.trim()) {
      if (rawTitle.trim().length > 160) {
        return NextResponse.json({ error: 'Enter a title up to 160 characters.' }, { status: 400 });
      }
      data.title = rawTitle.trim();
    }
    if (typeof rawIsActive === 'string') {
      data.isActive = rawIsActive !== 'false';
    }

    const baseContent = typeof rawContent === 'string' ? rawContent.trim() : '';
    try {
      if (fileEntry && typeof fileEntry === 'object' && 'arrayBuffer' in fileEntry && (fileEntry as File).size > 0) {
        const extracted = await extractUploadedKnowledgeFile(fileEntry as File);
        data.sourceType = 'FILE';
        data.fileName = extracted.fileName;
        data.sourceUrl = null;
        if (!data.title) data.title = extracted.fileName.replace(/\.[^.]+$/, '').slice(0, 160);
        data.content = (
          baseContent
            ? `${baseContent}\n\n---\nAttached File (${extracted.fileName}):\n${extracted.content}`
            : extracted.content
        ).slice(0, 50000);
      } else if (typeof rawUrl === 'string' && rawUrl.trim()) {
        const extracted = await extractWebPageKnowledge(rawUrl.trim());
        data.sourceType = 'URL';
        data.sourceUrl = extracted.url;
        data.fileName = null;
        if (!data.title) data.title = (extracted.pageTitle || extracted.url).slice(0, 160);
        data.content = (
          baseContent
            ? `${baseContent}\n\n---\nWeb Source (${extracted.url}):\n${extracted.content}`
            : extracted.content
        ).slice(0, 50000);
      } else if (baseContent) {
        data.content = baseContent.slice(0, 50000);
      }
    } catch (extractErr) {
      return NextResponse.json(
        {
          error:
            extractErr instanceof Error
              ? extractErr.message
              : 'Could not extract content from attachment or web link.',
        },
        { status: 400 }
      );
    }
  } else {
    const body = (await request.json()) as {
      title?: unknown;
      content?: unknown;
      url?: unknown;
      isActive?: unknown;
    };

    if (body.title !== undefined) {
      if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 160) {
        return NextResponse.json({ error: 'Enter a title up to 160 characters.' }, { status: 400 });
      }
      data.title = body.title.trim();
    }
    if (typeof body.url === 'string' && body.url.trim()) {
      try {
        const extracted = await extractWebPageKnowledge(body.url.trim());
        data.sourceType = 'URL';
        data.sourceUrl = extracted.url;
        data.fileName = null;
        const notes = typeof body.content === 'string' ? body.content.trim() : '';
        data.content = (
          notes
            ? `${notes}\n\n---\nWeb Source (${extracted.url}):\n${extracted.content}`
            : extracted.content
        ).slice(0, 50000);
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : 'Invalid web URL.' },
          { status: 400 }
        );
      }
    } else if (body.content !== undefined) {
      if (typeof body.content !== 'string' || !body.content.trim() || body.content.trim().length > 50000) {
        return NextResponse.json({ error: 'Knowledge content must be between 1 and 50,000 characters.' }, { status: 400 });
      }
      data.content = body.content.trim();
    }
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== 'boolean') {
        return NextResponse.json({ error: 'isActive must be a boolean.' }, { status: 400 });
      }
      data.isActive = body.isActive;
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'Provide at least one field to update.' }, { status: 400 });
  }

  const existing = await prisma.conciergeKnowledgeEntry.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Knowledge entry not found.' }, { status: 404 });
  }
  const entry = await prisma.conciergeKnowledgeEntry.update({ where: { id }, data });
  return NextResponse.json(entry);
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  await requireSuperAdmin();
  const { id } = await params;
  const existing = await prisma.conciergeKnowledgeEntry.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Knowledge entry not found.' }, { status: 404 });
  }
  await prisma.conciergeKnowledgeEntry.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
