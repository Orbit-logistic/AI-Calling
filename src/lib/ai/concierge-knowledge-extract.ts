import net from 'node:net';
import { extractReadableFileText } from '@/lib/knowledge/urgentNotice';

const MAX_KB_FILE_BYTES = 8 * 1024 * 1024;
const MAX_URL_CONTENT_CHARS = 35000;

function isPrivateHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map((n) => Number(n));
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  } else if (ipVersion === 6) {
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

export function normalizePublicWebUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    if (isPrivateHostname(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function stripHtmlToText(html: string): { pageTitle: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';

  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(?:br|p|div|li|h[1-6]|tr|section|article)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
    .slice(0, MAX_URL_CONTENT_CHARS);

  return { pageTitle, text };
}

export async function extractWebPageKnowledge(rawUrl: string): Promise<{
  url: string;
  pageTitle: string;
  content: string;
  fetched: boolean;
}> {
  const safeUrl = normalizePublicWebUrl(rawUrl);
  if (!safeUrl) {
    throw new Error('Please enter a valid public http(s) web link.');
  }

  try {
    const res = await fetch(safeUrl, {
      signal: AbortSignal.timeout(9000),
      headers: {
        'User-Agent': 'NexusAI-KnowledgeIndexer/1.0 (+https://nexusaicall.com)',
        Accept: 'text/html, text/plain, application/json;q=0.9',
      },
    });

    if (!res.ok) {
      return {
        url: safeUrl,
        pageTitle: '',
        content: `Reference web source: ${safeUrl} (HTTP ${res.status} when fetching)`,
        fetched: false,
      };
    }

    const cType = (res.headers.get('content-type') || '').toLowerCase();
    const rawBody = (await res.text()).slice(0, 1024 * 1024);

    if (cType.includes('text/plain') || cType.includes('application/json') || cType.includes('text/markdown')) {
      return {
        url: safeUrl,
        pageTitle: new URL(safeUrl).hostname,
        content: rawBody.trim().slice(0, MAX_URL_CONTENT_CHARS),
        fetched: true,
      };
    }

    const { pageTitle, text } = stripHtmlToText(rawBody);
    return {
      url: safeUrl,
      pageTitle: pageTitle || new URL(safeUrl).hostname,
      content: text || `Reference web source: ${safeUrl}`,
      fetched: Boolean(text),
    };
  } catch {
    return {
      url: safeUrl,
      pageTitle: new URL(safeUrl).hostname,
      content: `Reference web source: ${safeUrl}`,
      fetched: false,
    };
  }
}

export async function extractUploadedKnowledgeFile(file: File): Promise<{
  fileName: string;
  content: string;
}> {
  if (file.size <= 0) {
    throw new Error('Uploaded file is empty.');
  }
  if (file.size > MAX_KB_FILE_BYTES) {
    throw new Error('File size must be 8 MB or smaller.');
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const fileName = file.name || 'document.txt';
  const content = extractReadableFileText(fileName, buffer).trim();
  if (!content) {
    throw new Error(`Could not extract readable text from "${fileName}".`);
  }
  return { fileName, content };
}
