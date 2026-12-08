import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';

export const dynamic = 'force-dynamic';

const startedAt = new Date().toISOString();

async function readTrimmed(file: string): Promise<string | null> {
  try {
    const value = (await readFile(path.join(process.cwd(), file), 'utf8')).trim();
    return value || null;
  } catch {
    return null;
  }
}

/**
 * Public, non-sensitive build fingerprint so we can prove which commit the
 * live domain (nexusaicall.com) is actually serving after a deploy.
 */
export async function GET() {
  const [commit, buildId] = await Promise.all([readTrimmed('.deploy-sha'), readTrimmed('.next/BUILD_ID')]);
  return NextResponse.json(
    {
      commit: commit ? commit.slice(0, 7) : null,
      buildId,
      startedAt,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
