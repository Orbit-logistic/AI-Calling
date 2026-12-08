import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/authorization';
import { conciergeDatabaseErrorMessage } from '@/lib/ai/concierge-db-error';
import {
  extractUploadedKnowledgeFile,
  extractWebPageKnowledge,
} from '@/lib/ai/concierge-knowledge-extract';

export async function GET() {
  await requireSuperAdmin();
  try {
    const entries = await prisma.conciergeKnowledgeEntry.findMany({
      orderBy: [{ updatedAt: 'desc' }],
    });
    return NextResponse.json(entries);
  } catch (error) {
    console.error('[Admin Concierge] Could not load knowledge:', error);
    return NextResponse.json(
      { error: conciergeDatabaseErrorMessage(error, 'Could not load concierge knowledge.') },
      { status: 503 }
    );
  }
}

export async function POST(request: Request) {
  await requireSuperAdmin();
  const contentType = request.headers.get('content-type') || '';

  let title = '';
  let content = '';
  let webUrl = '';
  let isActive = true;
  let uploadedFile: File | null = null;

  if (contentType.includes('multipart/form-data')) {
    const form = await request.formData();
    title = String(form.get('title') || '').trim();
    content = String(form.get('content') || '').trim();
    webUrl = String(form.get('url') || '').trim();
    const isActiveVal = form.get('isActive');
    if (typeof isActiveVal === 'string') {
      isActive = isActiveVal !== 'false';
    }
    const fileEntry = form.get('file');
    if (fileEntry && typeof fileEntry === 'object' && 'arrayBuffer' in fileEntry) {
      const f = fileEntry as File;
      if (f.size > 0) uploadedFile = f;
    }
  } else {
    const body = (await request.json()) as {
      title?: unknown;
      content?: unknown;
      url?: unknown;
      isActive?: unknown;
    };
    title = typeof body.title === 'string' ? body.title.trim() : '';
    content = typeof body.content === 'string' ? body.content.trim() : '';
    webUrl = typeof body.url === 'string' ? body.url.trim() : '';
    if (typeof body.isActive === 'boolean') isActive = body.isActive;
  }

  let sourceType: 'TEXT' | 'FILE' | 'URL' = 'TEXT';
  let sourceUrl: string | null = null;
  let fileName: string | null = null;

  try {
    if (uploadedFile) {
      const extracted = await extractUploadedKnowledgeFile(uploadedFile);
      fileName = extracted.fileName;
      sourceType = 'FILE';
      if (!title) {
        title = extracted.fileName.replace(/\.[^.]+$/, '').slice(0, 160) || 'Uploaded Document';
      }
      content = (
        content
          ? `${content}\n\n---\nAttached File (${extracted.fileName}):\n${extracted.content}`
          : extracted.content
      ).slice(0, 50000);
    } else if (webUrl) {
      const extracted = await extractWebPageKnowledge(webUrl);
      sourceUrl = extracted.url;
      sourceType = 'URL';
      if (!title) {
        title = (extracted.pageTitle || extracted.url).slice(0, 160);
      }
      content = (
        content
          ? `${content}\n\n---\nWeb Source (${extracted.url}):\n${extracted.content}`
          : extracted.content
      ).slice(0, 50000);
    }
  } catch (extractErr) {
    return NextResponse.json(
      {
        error:
          extractErr instanceof Error
            ? extractErr.message
            : 'Could not extract content from the attached file or web link.',
      },
      { status: 400 }
    );
  }

  content = content.trim();
  if (!title && content) {
    title = content.split(/\r?\n/)[0].trim().slice(0, 80) || 'Knowledge Entry';
  }

  if (!title || title.length > 160) {
    return NextResponse.json({ error: 'Enter a title up to 160 characters.' }, { status: 400 });
  }
  if (!content || content.length > 50000) {
    return NextResponse.json(
      { error: 'Knowledge content must be between 1 and 50,000 characters.' },
      { status: 400 }
    );
  }

  try {
    const createData =
      sourceType === 'TEXT' && isActive
        ? { title, content }
        : {
            title,
            content,
            sourceType,
            sourceUrl,
            fileName,
            isActive,
          };

    const entry = await prisma.conciergeKnowledgeEntry.create({
      data: createData,
    });
    return NextResponse.json(entry, { status: 201 });
  } catch (error) {
    console.error('[Admin Concierge] Could not create knowledge entry:', error);
    return NextResponse.json(
      { error: conciergeDatabaseErrorMessage(error, 'Could not save concierge knowledge.') },
      { status: 503 }
    );
  }
}
