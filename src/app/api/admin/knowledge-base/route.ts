import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { scrapeWebsiteToKnowledge } from '@/lib/knowledge/webScraper';
import { WEB_DOC_PREFIX } from '@/lib/knowledge/urgentNotice';

const prisma = new PrismaClient();

async function createKnowledgeBase(req: Request) {
  await requireSuperAdmin();
  const body = await req.json();
  const { organizationId, name, content } = body;

  if (!organizationId || !name || !content) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  let finalName = String(name).trim();
  let finalContent = String(content).trim();

  if (finalContent.startsWith('[URL source]') || /^https?:\/\/\S+$/i.test(finalContent)) {
    const rawUrl = finalContent.replace(/^\[URL source\]\s*/i, '').trim();
    const scraped = await scrapeWebsiteToKnowledge(rawUrl);
    if (!finalName.startsWith(WEB_DOC_PREFIX)) {
      finalName = `${WEB_DOC_PREFIX} ${scraped.url}`;
    }
    finalContent = scraped.content;
  }

  const kb = await prisma.knowledgeBase.create({
    data: {
      organizationId,
      name: finalName,
      content: finalContent,
    }
  });

  return NextResponse.json(kb);
}

export const POST = withAuth(createKnowledgeBase);
