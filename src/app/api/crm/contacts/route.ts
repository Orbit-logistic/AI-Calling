import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/authorization';

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const limit = Math.min(Math.max(Number(searchParams.get('limit')) || 200, 1), 500);
    const contacts = await prisma.crmContact.findMany({
      where: { organizationId: user.organizationId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        jobTitle: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            notes: true,
            tickets: true,
            reminders: true,
            transactions: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: limit,
    });
    return NextResponse.json({ contacts });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load contacts';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { name, email, phone, jobTitle } = await req.json();
    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: 'Name required' }, { status: 400 });
    }
    const contact = await prisma.crmContact.create({
      data: {
        organizationId: user.organizationId,
        name: String(name).trim(),
        email: email ? String(email).trim() : null,
        phone: phone ? String(phone).trim() : null,
        jobTitle: jobTitle ? String(jobTitle).trim() : null,
      },
    });
    return NextResponse.json({ contact });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create contact';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { id, name, email, phone, jobTitle } = await req.json();
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

    const existing = await prisma.crmContact.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!existing) return NextResponse.json({ error: 'Contact not found' }, { status: 404 });

    const updated = await prisma.crmContact.update({
      where: { id: existing.id },
      data: {
        name: name !== undefined ? String(name).trim() : existing.name,
        email: email !== undefined ? (email ? String(email).trim() : null) : existing.email,
        phone: phone !== undefined ? (phone ? String(phone).trim() : null) : existing.phone,
        jobTitle: jobTitle !== undefined ? (jobTitle ? String(jobTitle).trim() : null) : existing.jobTitle,
      },
    });
    return NextResponse.json({ contact: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update contact';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

    await prisma.crmContact.deleteMany({
      where: { id, organizationId: user.organizationId },
    });
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete contact';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
