import zlib from 'zlib';
import { prisma } from '@/lib/db';
import { scrapeWebsiteToKnowledge } from '@/lib/knowledge/webScraper';

export const URGENT_NOTICE_PREFIX = '[URGENT_NOTICE]';
export const URGENT_NOTICE_TTL_MS = 24 * 60 * 60 * 1000;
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
  expiresAt: string;
  rawContent: string;
}

export function isUrgentNoticeExpired(
  updatedAt: Date | string,
  now: Date = new Date()
): boolean {
  const ts = new Date(updatedAt).getTime();
  if (Number.isNaN(ts)) return false;
  return now.getTime() - ts >= URGENT_NOTICE_TTL_MS;
}

export async function purgeExpiredUrgentNotices(
  organizationId: string,
  now: Date = new Date()
): Promise<number> {
  const cutoff = new Date(now.getTime() - URGENT_NOTICE_TTL_MS);
  const res = await prisma.knowledgeBase
    ?.deleteMany?.({
      where: {
        organizationId,
        name: { startsWith: URGENT_NOTICE_PREFIX },
        updatedAt: { lt: cutoff },
      },
    })
    .catch(() => ({ count: 0 }));
  return res?.count || 0;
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

function decodePdfStringLiteral(raw: string): string {
  const unescaped = raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\([()\\])/g, '$1')
    .replace(/\\([0-7]{1,3})/g, (_, oct: string) => String.fromCharCode(parseInt(oct, 8)));

  if (unescaped.startsWith('\xfe\xff') && unescaped.length >= 4) {
    let out = '';
    for (let i = 2; i + 1 < unescaped.length; i += 2) {
      out += String.fromCharCode((unescaped.charCodeAt(i) << 8) | unescaped.charCodeAt(i + 1));
    }
    return out;
  }
  return unescaped;
}

function extractTextFromPdfStreamText(streamText: string, out: string[]) {
  // Match both literal strings `(hello)` and hex strings `<00480069>` inside BT..ET text blocks or Tj/TJ
  const textBlocks = streamText.match(/BT[\s\S]*?ET/g) || [streamText];
  for (const block of textBlocks) {
    const literalRegex = /\(((?:\\.|[^()\\])*)\)/g;
    let m: RegExpExecArray | null = literalRegex.exec(block);
    while (m !== null && out.length < 4000) {
      const decoded = decodePdfStringLiteral(m[1])
        .replace(/[^\x20-\x7E\n\r\t\u0900-\u097F]/g, ' ')
        .trim();
      if (decoded.length >= 1) out.push(decoded);
      m = literalRegex.exec(block);
    }
  }
}

function extractPdfText(buffer: Buffer): string {
  const latin1 = buffer.toString('latin1');
  const extracted: string[] = [];

  // 1. Decompress FlateDecode PDF streams using Node's built-in zlib
  let pos = 0;
  while (pos < buffer.length && extracted.length < 4000) {
    const streamIdx = latin1.indexOf('stream', pos);
    if (streamIdx === -1) break;
    let dataStart = streamIdx + 6;
    if (latin1[dataStart] === '\r' && latin1[dataStart + 1] === '\n') dataStart += 2;
    else if (latin1[dataStart] === '\n' || latin1[dataStart] === '\r') dataStart += 1;

    const endIdx = latin1.indexOf('endstream', dataStart);
    if (endIdx === -1) break;

    let dataEnd = endIdx;
    if (latin1[dataEnd - 1] === '\n') dataEnd -= 1;
    if (latin1[dataEnd - 1] === '\r') dataEnd -= 1;

    if (dataEnd > dataStart) {
      const slice = buffer.subarray(dataStart, dataEnd);
      let decodedStream: string | null = null;
      try {
        decodedStream = zlib.inflateSync(slice).toString('latin1');
      } catch {
        try {
          decodedStream = zlib.inflateRawSync(slice).toString('latin1');
        } catch {
          // Not zlib-compressed (or already plain text stream)
          if (slice.toString('latin1').includes('BT') && slice.toString('latin1').includes('Tj')) {
            decodedStream = slice.toString('latin1');
          }
        }
      }
      if (decodedStream) {
        extractTextFromPdfStreamText(decodedStream, extracted);
      }
    }
    pos = endIdx + 9;
  }

  // 2. Fallback: uncompressed literal strings in raw PDF
  if (extracted.length === 0) {
    extractTextFromPdfStreamText(latin1, extracted);
  }

  return extracted.join(' ').replace(/\s+/g, ' ').trim().slice(0, 40000);
}

function extractZipXmlText(buffer: Buffer): string {
  const texts: string[] = [];
  let offset = 0;
  // Walk ZIP local file headers (PK\x03\x04)
  while (offset + 30 <= buffer.length && texts.length < 200) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) break;
    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + fileNameLen + extraLen;
    const fileName = buffer.subarray(nameStart, nameStart + fileNameLen).toString('utf8').toLowerCase();

    if (compressedSize > 0 && dataStart + compressedSize <= buffer.length) {
      const isTextXml =
        fileName.endsWith('word/document.xml') ||
        fileName.endsWith('xl/sharedstrings.xml') ||
        (fileName.startsWith('xl/worksheets/') && fileName.endsWith('.xml'));
      if (isTextXml) {
        const rawSlice = buffer.subarray(dataStart, dataStart + compressedSize);
        let xml = '';
        try {
          xml =
            compression === 8
              ? zlib.inflateRawSync(rawSlice).toString('utf8')
              : compression === 0
                ? rawSlice.toString('utf8')
                : '';
        } catch {
          xml = '';
        }
        if (xml) {
          const clean = xml
            .replace(/<w:p\b[^>]*>/g, '\n')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/[ \t]{2,}/g, ' ')
            .trim();
          if (clean) texts.push(clean);
        }
      }
      offset = dataStart + compressedSize;
    } else {
      break;
    }
  }
  return texts.join('\n').trim().slice(0, 40000);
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

  if (lower.endsWith('.pdf')) {
    const pdfText = extractPdfText(buffer);
    if (pdfText.length >= 10) {
      return pdfText;
    }
  }

  if (lower.endsWith('.docx') || lower.endsWith('.xlsx')) {
    const zipText = extractZipXmlText(buffer);
    if (zipText.length >= 10) {
      return zipText;
    }
  }

  // Generic UTF-8 readable segment extraction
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
    expiresAt: new Date(record.updatedAt.getTime() + URGENT_NOTICE_TTL_MS).toISOString(),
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
  await purgeExpiredUrgentNotices(organizationId);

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

  // Auto-hydrate any [WEB] / [URL source] entries that only have a placeholder URL or are >30m stale
  const THIRTY_MINS_MS = 30 * 60 * 1000;
  for (const r of rows) {
    const isWebDoc = r.name.startsWith(WEB_DOC_PREFIX) || r.content.startsWith('[URL source]');
    if (!isWebDoc) continue;
    const isPlaceholder =
      r.content.startsWith('Indexed website source URL:') ||
      r.content.startsWith('[URL source]') ||
      r.content.trim().length < 220;
    const isStale = Date.now() - r.updatedAt.getTime() > THIRTY_MINS_MS;
    if (!isPlaceholder && !isStale) continue;

    const rawUrl = r.name.startsWith(WEB_DOC_PREFIX)
      ? r.name.slice(WEB_DOC_PREFIX.length).trim()
      : r.content.replace(/^\[URL source\]\s*/i, '').trim();
    if (!/^https?:\/\/|^[a-z0-9.-]+\.[a-z]{2,}/i.test(rawUrl)) continue;

    if (isPlaceholder) {
      const scraped = await scrapeWebsiteToKnowledge(rawUrl).catch(() => null);
      if (scraped?.ok) {
        r.content = scraped.content;
        await prisma.knowledgeBase
          .update({ where: { id: r.id }, data: { content: scraped.content } })
          .catch(() => {});
      }
    } else if (isStale) {
      // Refresh stale website content in background so live queries never block
      void scrapeWebsiteToKnowledge(rawUrl)
        .then((scraped) => {
          if (scraped.ok) {
            return prisma.knowledgeBase.update({
              where: { id: r.id },
              data: { content: scraped.content },
            });
          }
          return null;
        })
        .catch(() => {});
    }
  }

  const urgentRows = rows.filter(
    (r) => r.name.startsWith(URGENT_NOTICE_PREFIX) && !isUrgentNoticeExpired(r.updatedAt)
  );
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
