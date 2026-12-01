import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, AuthorizationError } from '@/lib/authorization';

function tailDigits(phone: string | null | undefined): string {
  const d = String(phone || '').replace(/\D/g, '');
  return d.length > 9 ? d.slice(-9) : d;
}

export async function GET(req: Request) {
  try {
    const { organizationId } = await requireOrganizationMember();
    const { searchParams } = new URL(req.url);
    const contactId = searchParams.get('contactId');
    const phoneParam = searchParams.get('phone');

    let contact = contactId
      ? await prisma.crmContact.findFirst({ where: { id: contactId, organizationId } })
      : null;

    if (!contact && phoneParam) {
      const targetTail = tailDigits(phoneParam);
      const allContacts = await prisma.crmContact.findMany({
        where: { organizationId },
      });
      contact =
        allContacts.find(
          (c) =>
            c.phone === phoneParam ||
            (targetTail && tailDigits(c.phone) === targetTail)
        ) || null;
    }

    if (!contact && !phoneParam) {
      return NextResponse.json({ error: 'contactId or phone is required' }, { status: 400 });
    }

    const targetPhone = contact?.phone || phoneParam || '';
    const targetTail = tailDigits(targetPhone);

    const [notes, tickets, reminders, transactions, orgCalls] = await Promise.all([
      contact
        ? prisma.crmNote.findMany({
            where: { organizationId, contactId: contact.id },
            include: { author: { select: { name: true, email: true } } },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      contact
        ? prisma.crmTicket.findMany({
            where: { organizationId, contactId: contact.id },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      contact
        ? prisma.crmReminder.findMany({
            where: { organizationId, contactId: contact.id },
            orderBy: { dueDate: 'asc' },
          })
        : Promise.resolve([]),
      contact
        ? prisma.crmTransaction.findMany({
            where: { organizationId, contactId: contact.id },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
      targetTail
        ? prisma.call.findMany({
            where: { organizationId },
            orderBy: { createdAt: 'desc' },
            take: 100,
            select: {
              id: true,
              direction: true,
              fromNumber: true,
              toNumber: true,
              status: true,
              durationSeconds: true,
              summaryText: true,
              transcriptText: true,
              createdAt: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const calls = targetTail
      ? orgCalls.filter(
          (c) => tailDigits(c.fromNumber) === targetTail || tailDigits(c.toNumber) === targetTail
        )
      : [];

    return NextResponse.json({
      contact,
      calls,
      notes,
      tickets,
      reminders,
      transactions,
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : 'Failed to load Customer 360 profile';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
