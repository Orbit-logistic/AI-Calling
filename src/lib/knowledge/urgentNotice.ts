import { prisma } from '@/lib/db';

export const URGENT_NOTICE_PREFIX = '[URGENT_NOTICE]';
export const FILE_DOC_PREFIX = '[FILE]';
export const WEB_DOC_PREFIX = '[WEB]';
export const QA_DOC_PREFIX = '[QA]';

export type KnowledgeEntryType = 'URGENT_NOTICE' | 'FILE' | 'WEB' | 'QA';

export interface ParsedUrgentNotice {
  id: string;
  title: string;
  noticeText: string;
  attachmentName: string | null;
  attachmentExcerpt: string | null;
  updatedAt: string;
  rawContent: string;
}

export interface KnowledgeDocSummary {
  id: string;
  name: string;
  displayName: string;
  type: KnowledgeEntryType;
  chunks: number;
  status: 'Indexed';
  preview: string;
  updatedAt: string;
}

export function extractReadableFileText(fileName: string, buffer: Buffer): string {
  const lower = fileName.toLowerCase();
  const rawUtf8 = buffer.toString('utf8');

  if (
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.json') ||
    lower.endsWith('.log') ||
    lower.endsWith('.xml') ||
    lower.endsWith('.html')
  ) {
    return rawUtf8.replace(/\u0000/g, '').trim().slice(0, 60000);
  }

  // Fallback for PDF / DOC / DOCX binary streams: extract clean printable text sequences
  const latin1 = buffer.toString('latin1');
  if (lower.endsWith('.pdf')) {
    const literalMatches: string[] = [];
    const regex = /\(([^()\\]{2,200})\)/g;
    let m: RegExpExecArray | null = regex.exec(latin1);
    while (m !== null && literalMatches.length < 600) {
      const cleaned = m[1].replace(/[^\x20-\x7E\u0900-\u097F\s]/g, ' ').trim();
      if (cleaned.length >= 3) literalMatches.push(cleaned);
      m = regex.exec(latin1);
    }
    if (literalMatches.length > 0) {
      return literalMatches.join(' ').replace(/\s+/g, ' ').trim().slice(0, 40000);
    }
  }

  // Generic UTF-8 readable segment extraction (supports DOCX XML text / Nepali text / ASCII text)
  const stripped = rawUtf8
    .replace(/<[^>]+>/g, ' ')
    .replace(/[^\x20-\x7E\n\r\t\u0900-\u097F]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  if (stripped.length >= 20) {
    return stripped.slice(0, 40000);
  }

  return `[Attached file: ${fileName} (${Math.max(1, Math.round(buffer.length / 1024))} KB) indexed for reference]`;
}

export function buildUrgentNoticeContent(params: {
  title: string;
  noticeText: string;
  attachmentName?: string | null;
  attachmentText?: string | null;
}): string {
  const sections: string[] = [
    `NOTICE TITLE: ${params.title.trim() || 'Urgent Active Notice'}`,
    `UPDATED AT: ${new Date().toISOString()}`,
    `NOTICE MESSAGE:\n${params.noticeText.trim()}`,
  ];

  if (params.attachmentName) {
    sections.push(`ATTACHMENT FILE: ${params.attachmentName}`);
  }
  if (params.attachmentText && params.attachmentText.trim()) {
    sections.push(`ATTACHED DOCUMENT DETAILS:\n${params.attachmentText.trim()}`);
  }

  return sections.join('\n\n---\n\n');
}

export function parseUrgentNoticeRecord(record: {
  id: string;
  name: string;
  content: string;
  updatedAt: Date;
}): ParsedUrgentNotice {
  const cleanTitle = record.name.replace(URGENT_NOTICE_PREFIX, '').trim() || 'Daily Urgent Notice';
  const raw = record.content || '';

  const messageMatch = raw.match(/NOTICE MESSAGE:\n([\s\S]*?)(?:\n\n---\n\nATTACHMENT FILE:|\n\n---\n\nATTACHED DOCUMENT DETAILS:|$)/);
  const attachNameMatch = raw.match(/ATTACHMENT FILE:\s*(.+)/);
  const attachDetailMatch = raw.match(/ATTACHED DOCUMENT DETAILS:\n([\s\S]*)$/);

  return {
    id: record.id,
    title: cleanTitle,
    noticeText: messageMatch ? messageMatch[1].trim() : raw,
    attachmentName: attachNameMatch ? attachNameMatch[1].trim() : null,
    attachmentExcerpt: attachDetailMatch ? attachDetailMatch[1].trim() : null,
    updatedAt: record.updatedAt.toISOString(),
    rawContent: raw,
  };
}

export function classifyKnowledgeDoc(item: {
  id: string;
  name: string;
  content: string;
  updatedAt: Date;
}): KnowledgeDocSummary {
  let type: KnowledgeEntryType = 'FILE';
  let displayName = item.name;

  if (item.name.startsWith(URGENT_NOTICE_PREFIX)) {
    type = 'URGENT_NOTICE';
    displayName = `URGENT NOTICE: ${item.name.replace(URGENT_NOTICE_PREFIX, '').trim() || 'Active Notice'}`;
  } else if (item.name.startsWith(WEB_DOC_PREFIX)) {
    type = 'WEB';
    displayName = item.name.replace(WEB_DOC_PREFIX, '').trim();
  } else if (item.name.startsWith(QA_DOC_PREFIX)) {
    type = 'QA';
    displayName = item.name.replace(QA_DOC_PREFIX, '').trim();
  } else if (item.name.startsWith(FILE_DOC_PREFIX)) {
    type = 'FILE';
    displayName = item.name.replace(FILE_DOC_PREFIX, '').trim();
  }

  const chunks = Math.max(1, Math.ceil((item.content || '').length / 350));

  return {
    id: item.id,
    name: item.name,
    displayName,
    type,
    chunks,
    status: 'Indexed',
    preview: (item.content || '').slice(0, 160),
    updatedAt: item.updatedAt.toISOString(),
  };
}

/**
 * Loads all active Urgent Notices + Knowledge Base documents for an organization,
 * prioritizing Urgent Notices first so every AI voice/chat bot answers accurately.
 */
export async function buildOrganizationKnowledgeContext(organizationId: string): Promise<{
  contextText: string;
  urgentNotices: ParsedUrgentNotice[];
  allDocsCount: number;
}> {
  const rows = await prisma.knowledgeBase.findMany({
    where: { organizationId },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      name: true,
      content: true,
      updatedAt: true,
    },
  });

  const urgentRows = rows.filter((r) => r.name.startsWith(URGENT_NOTICE_PREFIX));
  const regularRows = rows.filter((r) => !r.name.startsWith(URGENT_NOTICE_PREFIX));

  const parts: string[] = [];
  if (urgentRows.length > 0) {
    parts.push(
      '=== URGENT ACTIVE NOTICE BOARD (HIGHEST PRIORITY TODAY) ===\n' +
        urgentRows.map((u) => `[${u.name.replace(URGENT_NOTICE_PREFIX, '').trim()}]\n${u.content}`).join('\n\n')
    );
  }
  if (regularRows.length > 0) {
    parts.push(
      '=== ORGANIZATION KNOWLEDGE BASE DOCUMENTS ===\n' +
        regularRows.map((d) => `[${d.name}]\n${d.content}`).join('\n\n')
    );
  }

  return {
    contextText: parts.join('\n\n'),
    urgentNotices: urgentRows.map(parseUrgentNoticeRecord),
    allDocsCount: rows.length,
  };
}
