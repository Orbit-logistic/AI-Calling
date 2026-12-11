export interface ScrapedWebsiteResult {
  url: string;
  ok: boolean;
  pagesScraped: number;
  content: string;
}

const PRIORITY_PATH_KEYWORDS = [
  'notice',
  'news',
  'service',
  'citizen',
  'charter',
  'contact',
  'about',
  'ward',
  'department',
  'staff',
  'officer',
  'faq',
  'info',
];

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<(br|p|div|li|tr|h[1-6])[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractTitle(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? stripHtmlToText(m[1]).slice(0, 140) : '';
}

function extractSameOriginLinks(html: string, baseUrl: URL): string[] {
  const seen = new Set<string>([baseUrl.href.replace(/\/$/, '')]);
  const candidates: Array<{ url: string; score: number }> = [];
  const hrefRegex = /href=["']([^"'#]+)["']/gi;
  let m: RegExpExecArray | null = hrefRegex.exec(html);

  while (m !== null && candidates.length < 80) {
    const rawHref = m[1].trim();
    if (
      rawHref &&
      !/^(mailto:|tel:|javascript:|data:)/i.test(rawHref) &&
      !/\.(pdf|jpg|jpeg|png|gif|svg|webp|zip|css|js|ico|woff2?)$/i.test(rawHref)
    ) {
      try {
        const resolved = new URL(rawHref, baseUrl);
        const normalized = resolved.href.replace(/\/$/, '');
        if (resolved.hostname === baseUrl.hostname && !seen.has(normalized)) {
          seen.add(normalized);
          const lower = resolved.pathname.toLowerCase();
          let score = 1;
          for (const kw of PRIORITY_PATH_KEYWORDS) {
            if (lower.includes(kw)) score += 5;
          }
          if (resolved.pathname.split('/').filter(Boolean).length <= 2) score += 2;
          candidates.push({ url: resolved.href, score });
        }
      } catch {
        // ignore invalid href
      }
    }
    m = hrefRegex.exec(html);
  }

  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((c) => c.url);
}

async function fetchHtmlPage(url: string, timeoutMs = 10000): Promise<string | null> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; NexusAIBot/1.0; +https://nexusaicall.com)',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.includes('text/html') && !contentType.includes('xhtml')) {
      return null;
    }
    return await res.text();
  } catch {
    return null;
  }
}

export async function scrapeWebsiteToKnowledge(rawUrl: string): Promise<ScrapedWebsiteResult> {
  const trimmed = rawUrl.trim();
  const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let baseUrl: URL;
  try {
    baseUrl = new URL(normalizedUrl);
  } catch {
    return {
      url: trimmed,
      ok: false,
      pagesScraped: 0,
      content: `Indexed website source URL: ${trimmed}`,
    };
  }

  const mainHtml = await fetchHtmlPage(baseUrl.href, 12000);
  if (!mainHtml) {
    return {
      url: baseUrl.href,
      ok: false,
      pagesScraped: 0,
      content: `Indexed website source URL: ${baseUrl.href}`,
    };
  }

  const sections: string[] = [];
  const mainTitle = extractTitle(mainHtml);
  const mainText = stripHtmlToText(mainHtml).slice(0, 12000);
  if (mainText) {
    sections.push(
      `[PAGE: ${mainTitle || baseUrl.href}]\nURL: ${baseUrl.href}\n${mainText}`
    );
  }

  const subLinks = extractSameOriginLinks(mainHtml, baseUrl);
  let pagesScraped = mainText ? 1 : 0;

  if (subLinks.length > 0) {
    const subPages = await Promise.allSettled(
      subLinks.map(async (link) => {
        const html = await fetchHtmlPage(link, 8000);
        if (!html) return null;
        const title = extractTitle(html);
        const text = stripHtmlToText(html).slice(0, 4500);
        if (text.length < 40) return null;
        return `[PAGE: ${title || link}]\nURL: ${link}\n${text}`;
      })
    );
    for (const item of subPages) {
      if (item.status === 'fulfilled' && item.value) {
        sections.push(item.value);
        pagesScraped += 1;
      }
    }
  }

  const combined = [
    `WEBSITE KNOWLEDGE SOURCE: ${baseUrl.href}`,
    `LAST SYNCED: ${new Date().toISOString()}`,
    ...sections,
  ]
    .join('\n\n')
    .slice(0, 35000);

  return {
    url: baseUrl.href,
    ok: pagesScraped > 0,
    pagesScraped,
    content: combined,
  };
}
