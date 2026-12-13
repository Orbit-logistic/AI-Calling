import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, withAuth } from '@/lib/authorization';
import { getOrganizationIndustry } from '@/lib/calendar/googleCalendarService';
import { resolveIndustryProfile } from '@/lib/crm/industryProfiles';

function cleanDigits(raw: string | null | undefined): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0')) return digits.slice(1);
  if (digits.startsWith('977') && digits.length > 10) return digits.slice(3);
  return digits;
}

async function getCrmDashboardSummary() {
  const user = await requireOrganizationMember();
  if (!user.organizationId) {
    return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
  }
  const organizationId = user.organizationId;

  const [contacts, tickets, reminders, calls, otpEvents, coldCampaigns] = await Promise.all([
    prisma.crmContact.findMany({
      where: { organizationId },
      orderBy: { updatedAt: 'desc' },
      take: 250,
      include: {
        _count: { select: { notes: true, tickets: true, reminders: true } },
        notes: { select: { content: true }, orderBy: { createdAt: 'desc' }, take: 3 },
      },
    }),
    prisma.crmTicket.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 250,
      include: { contact: { select: { id: true, name: true, phone: true, email: true } } },
    }),
    prisma.crmReminder.findMany({
      where: { organizationId },
      orderBy: { dueDate: 'asc' },
      take: 250,
      include: { contact: { select: { id: true, name: true, phone: true, email: true } } },
    }),
    prisma.call.findMany({
      where: { organizationId },
      orderBy: { startedAt: 'desc' },
      take: 250,
      select: {
        id: true,
        direction: true,
        fromNumber: true,
        toNumber: true,
        status: true,
        summaryText: true,
        startedAt: true,
      },
    }),
    prisma.webhookEvent.findMany({
      where: {
        organizationId,
        eventType: { in: ['OTP_CHALLENGE', 'DOC_DISPATCH'] },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.campaign.findMany({
      where: { organizationId, type: 'AI_COLD_CALLING' },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
  ]);

  const urgentTickets = tickets.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS');
  const resolvedTickets = tickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED');
  const pendingReminders = reminders.filter((r) => r.status === 'PENDING');
  const verifiedAndDispatched = otpEvents.filter(
    (e) => e.status === 'VERIFIED' || e.status === 'DELIVERED'
  ).length;

  // Build Follow-Up & Urgent Client Groups
  const followUpClientsMap = new Map<
    string,
    {
      contactId: string;
      name: string;
      phone: string | null;
      email: string | null;
      group: 'FOLLOW_UP' | 'URGENT';
      source: string;
      statusLabel: string;
    }
  >();

  for (const t of urgentTickets) {
    if (t.contact) {
      followUpClientsMap.set(t.contact.id, {
        contactId: t.contact.id,
        name: t.contact.name,
        phone: t.contact.phone,
        email: t.contact.email,
        group: 'URGENT',
        source: 'Ticket',
        statusLabel: t.priority === 'URGENT' || t.priority === 'HIGH' ? 'Urgent' : 'Assigned',
      });
    }
  }

  for (const r of pendingReminders) {
    if (r.contact && !followUpClientsMap.has(r.contact.id)) {
      followUpClientsMap.set(r.contact.id, {
        contactId: r.contact.id,
        name: r.contact.name,
        phone: r.contact.phone,
        email: r.contact.email,
        group: 'FOLLOW_UP',
        source: 'Reminder',
        statusLabel: 'Follow-Up',
      });
    }
  }

  for (const c of contacts.slice(0, 12)) {
    if (!followUpClientsMap.has(c.id)) {
      const isWeb = String(c.phone || '').startsWith('web-');
      const noteText = (c.notes || []).map((n) => n.content).join(' ');
      followUpClientsMap.set(c.id, {
        contactId: c.id,
        name: c.name,
        phone: c.phone,
        email: c.email,
        group: 'FOLLOW_UP',
        source: isWeb ? 'Website AI' : 'Phone Inbound',
        statusLabel: noteText.includes('[OTP_VERIFIED]') ? 'Verified' : 'Follow-Up',
      });
    }
  }

  const actionClients = Array.from(followUpClientsMap.values());
  const followUpGroup = actionClients.filter((c) => c.group === 'FOLLOW_UP');
  const urgentGroup = actionClients.filter((c) => c.group === 'URGENT');

  // Auto-Sync Urgent & Follow-Up contacts with valid phone numbers to AI Cold Calling Queue
  let autoSyncedCount = 0;
  try {
    const validPhoneClients = actionClients.filter((c) => cleanDigits(c.phone).length >= 7);
    if (validPhoneClients.length > 0) {
      let targetCampaign =
        coldCampaigns.find((c) => c.name === 'CRM Auto Follow-Up & Urgent Queue') ||
        coldCampaigns[0];
      if (!targetCampaign) {
        targetCampaign = await prisma.campaign.create({
          data: {
            organizationId,
            name: 'CRM Auto Follow-Up & Urgent Queue',
            type: 'AI_COLD_CALLING',
            status: 'PENDING',
            pitchScript:
              'नमस्ते! म Nexus AI सहायक बोल्दैछु। तपाईंको अघिल्लो सोधपुछ / फलो-अपको विषयमा सहयोग गर्न फोन गरिएको हो।',
          },
        });
      }

      const existingLeads = await prisma.coldCallLead.findMany({
        where: { organizationId, campaignId: targetCampaign.id },
        select: { phoneNumber: true },
      });
      const existingSet = new Set(existingLeads.map((l) => cleanDigits(l.phoneNumber)));
      const toInsert = validPhoneClients.filter((c) => !existingSet.has(cleanDigits(c.phone)));
      if (toInsert.length > 0) {
        await prisma.coldCallLead.createMany({
          data: toInsert.map((c) => ({
            organizationId,
            campaignId: targetCampaign.id,
            name: c.name,
            phoneNumber: String(c.phone),
            company: `${c.group === 'URGENT' ? 'Urgent' : 'Follow-Up'} (${c.source})`,
            status: 'PENDING',
          })),
        });
        autoSyncedCount = toInsert.length;
      }
    }
  } catch (syncErr) {
    console.warn('[CRM Auto-Sync Cold Calling] Skipped:', syncErr);
  }

  // Contact Sources breakdown
  let phoneCount = 0;
  let webCount = 0;
  let coldCount = 0;
  let waCount = 0;
  let manualCount = 0;
  for (const c of contacts) {
    const p = String(c.phone || '').toLowerCase();
    const notes = (c.notes || []).map((n) => n.content).join(' ').toLowerCase();
    if (p.startsWith('web-') || notes.includes('website')) webCount += 1;
    else if (notes.includes('whatsapp')) waCount += 1;
    else if (notes.includes('cold')) coldCount += 1;
    else if (p) phoneCount += 1;
    else manualCount += 1;
  }

  // Monthly Call & Engagement Trend (last 6 months)
  const now = new Date();
  const trend: Array<{ label: string; count: number }> = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = d.toLocaleString('en-US', { month: 'short' });
    const count = calls.filter((call) => {
      if (!call.startedAt) return false;
      const cd = new Date(call.startedAt);
      return cd.getFullYear() === d.getFullYear() && cd.getMonth() === d.getMonth();
    }).length;
    trend.push({ label, count });
  }

  const coldQueuedCount = await prisma.coldCallLead.count({
    where: { organizationId, status: 'PENDING' },
  });
  const industrySector = await getOrganizationIndustry(organizationId);
  const industryProfile = resolveIndustryProfile(industrySector);

  return NextResponse.json({
    industrySector,
    industryProfile,
    kpis: {
      totalContacts: contacts.length,
      followUpCount: followUpGroup.length + pendingReminders.length,
      urgentAssignedCount: urgentTickets.length,
      verifiedAndDocsCount: verifiedAndDispatched,
    },
    funnel: [
      { label: `Total ${industryProfile.recipientPlural}`, count: contacts.length },
      { label: 'Follow-Up Group', count: followUpGroup.length },
      { label: 'Urgent Assigned', count: urgentTickets.length },
      { label: 'Cold Call Queue', count: coldQueuedCount },
      { label: 'Resolved / Verified', count: resolvedTickets.length + verifiedAndDispatched },
    ],
    trend,
    priorityStages: [
      { label: 'Follow-Up', count: followUpGroup.length, color: '#3b82f6' },
      { label: 'Urgent Assigned', count: urgentGroup.length, color: '#7c3aed' },
      { label: 'Cold Call Ready', count: coldQueuedCount, color: '#f97316' },
      { label: 'OTP Verified', count: verifiedAndDispatched, color: '#22c55e' },
      { label: 'Resolved', count: resolvedTickets.length, color: '#eab308' },
    ],
    sources: [
      { label: 'Phone Inbound', count: phoneCount, color: '#7c3aed' },
      { label: 'Website AI', count: webCount, color: '#3b82f6' },
      { label: 'AI Cold Call', count: coldCount, color: '#22c55e' },
      { label: 'WhatsApp', count: waCount, color: '#f97316' },
      { label: 'Manual', count: manualCount, color: '#94a3b8' },
    ],
    followUpGroup: followUpGroup.slice(0, 10),
    urgentGroup: urgentGroup.slice(0, 10),
    upcomingTasks: reminders.slice(0, 8).map((r) => ({
      id: r.id,
      title: r.title,
      dueDate: r.dueDate,
      status: r.status,
      contactName: r.contact?.name || null,
    })),
    autoSyncedCount,
  });
}

export const GET = withAuth(getCrmDashboardSummary);
