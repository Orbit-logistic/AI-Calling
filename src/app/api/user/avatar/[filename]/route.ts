import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';

const SAFE_AVATAR_FILE = /^avatar-[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif)$/i;

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> },
) {
  try {
    const { filename } = await context.params;
    const base = path.basename(filename || '');
    if (!SAFE_AVATAR_FILE.test(base)) {
      return NextResponse.json({ error: 'Invalid avatar filename' }, { status: 400 });
    }

    const filePath = path.join(process.cwd(), 'public', 'uploads', 'avatars', base);
    const data = await readFile(filePath);
    const ext = path.extname(base).toLowerCase();

    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': MIME_BY_EXT[ext] || 'image/jpeg',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Avatar not found' }, { status: 404 });
  }
}
