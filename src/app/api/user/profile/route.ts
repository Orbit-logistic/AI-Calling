import { NextResponse } from 'next/server';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/authorization';

export async function GET() {
  try {
    const dbUser = await getCurrentUser();
    if (!dbUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const org = dbUser.organizationId
      ? await prisma.organization.findUnique({
          where: { id: dbUser.organizationId },
          select: { id: true, name: true },
        })
      : null;

    return NextResponse.json({
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name || '',
      phone: dbUser.phone || '',
      avatarUrl: dbUser.avatarUrl || '',
      jobTitle: dbUser.jobTitle || '',
      department: dbUser.department || '',
      role: dbUser.role,
      organization: org,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const dbUser = await getCurrentUser();
    if (!dbUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const contentType = req.headers.get('content-type') || '';

    // Handle direct profile photo upload
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const fileEntry = form.get('file');
      if (!fileEntry || typeof fileEntry !== 'object' || !('arrayBuffer' in fileEntry)) {
        return NextResponse.json({ error: 'Please choose an image file.' }, { status: 400 });
      }
      const file = fileEntry as File;
      if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
        return NextResponse.json({ error: 'Image must be under 5MB.' }, { status: 400 });
      }

      const ext = path.extname(file.name || '').toLowerCase() || '.png';
      const safeExt = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext) ? ext : '.png';
      const fileName = `avatar-${dbUser.id}-${Date.now()}${safeExt}`;
      const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'avatars');
      await mkdir(uploadDir, { recursive: true });
      const buffer = Buffer.from(await file.arrayBuffer());
      await writeFile(path.join(uploadDir, fileName), buffer);

      const avatarUrl = `/api/user/avatar/${fileName}`;
      await prisma.user.update({
        where: { id: dbUser.id },
        data: { avatarUrl },
      });

      return NextResponse.json({ success: true, avatarUrl });
    }

    const data = (await req.json()) as {
      name?: string;
      phone?: string;
      avatarUrl?: string;
      jobTitle?: string;
      department?: string;
    };

    const updatedUser = await prisma.user.update({
      where: { id: dbUser.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
        ...(data.jobTitle !== undefined ? { jobTitle: data.jobTitle } : {}),
        ...(data.department !== undefined ? { department: data.department } : {}),
      },
    });

    return NextResponse.json({ success: true, user: updatedUser });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Profile update error';
    console.error('Profile update error:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
