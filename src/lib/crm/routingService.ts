import { prisma } from '@/lib/db';
import { getOrganizationIndustry } from '@/lib/calendar/googleCalendarService';
import { dispatchEventNotification } from '@/lib/notifications/notificationService';
import { INDUSTRY_CONFIG, resolveIndustryTypeFromRaw, type IndustryType } from './industryConfig';

export type PriorityLevel = 'low' | 'medium' | 'high' | 'urgent';

const URGENT_KEYWORDS = [
  'urgent',
  'emergency',
  'critical',
  'immediately',
  'asap',
  'accident',
  'outage',
  'अत्यावश्यक',
  'तुरुन्त',
  'इमर्जेन्सी',
  'आकस्मिक',
];

const HIGH_KEYWORDS = [
  'complaint',
  'problem',
  'delay',
  'failed',
  'not working',
  'refund',
  'गुनासो',
  'समस्या',
  'ढिला',
];

function inferPriorityFromTranscript(transcript: string): PriorityLevel {
  const lower = transcript.toLowerCase();
  if (URGENT_KEYWORDS.some((kw) => lower.includes(kw))) return 'urgent';
  if (HIGH_KEYWORDS.some((kw) => lower.includes(kw))) return 'high';
  return 'medium';
}

export async function routeCallToDepartment(params: {
  organizationId: string;
  transcript: string;
  phone?: string;
  title?: string;
  aiSuggestedDept?: string;
  aiPriority?: PriorityLevel;
  metadata?: Record<string, unknown>;
}) {
  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: params.organizationId },
    include: { routingRules: true },
  });

  // Resolve effective industryType (sync from org profile / CALL_NOTES if still 'others')
  let effectiveIndustry: IndustryType = org.industryType as IndustryType;
  if (effectiveIndustry === 'others') {
    const rawSector = await getOrganizationIndustry(org.id).catch(() => null);
    effectiveIndustry = resolveIndustryTypeFromRaw(rawSector, org.name);
  }

  const sectorCfg = INDUSTRY_CONFIG[effectiveIndustry] || INDUSTRY_CONFIG.others;
  const text = String(params.transcript || '').toLowerCase();

  const matchedRule = org.routingRules.find((rule) => {
    const keywords = Array.isArray(rule.keywordsJson) ? (rule.keywordsJson as string[]) : [];
    return keywords.some((kw) => {
      const clean = String(kw || '').trim().toLowerCase();
      return clean.length > 0 && text.includes(clean);
    });
  });

  const targetDept =
    matchedRule?.departmentName ||
    (params.aiSuggestedDept && params.aiSuggestedDept.trim()) ||
    sectorCfg.defaultDepartments[0] ||
    'General Desk';

  const priority: PriorityLevel =
    matchedRule?.priorityDefault || params.aiPriority || inferPriorityFromTranscript(text);

  const baseSla = Number(org.slaHours) > 0 ? Number(org.slaHours) : 24;
  const slaHours = priority === 'urgent' ? 4 : priority === 'high' ? Math.min(8, baseSla) : baseSla;
  const slaDueAt = new Date(Date.now() + slaHours * 3600 * 1000);

  const stage =
    priority === 'urgent'
      ? sectorCfg.stages.find((s) => /urgent|triage/i.test(s)) || 'Urgent Assigned'
      : sectorCfg.stages[1] || sectorCfg.stages[0] || 'Follow-up';

  const record = await prisma.crmRecord.create({
    data: {
      organizationId: org.id,
      industryType: effectiveIndustry,
      title: params.title?.trim() || `Call Inquiry (${params.phone ?? 'Unknown'})`,
      phone: params.phone ?? null,
      stage,
      priority,
      assignedDept: targetDept,
      assignedUserId: matchedRule?.assigneeUserId ?? null,
      slaDueAt,
      metadataJson: {
        transcript: params.transcript,
        pbxExtension: matchedRule?.pbxExtension ?? null,
        wardOrBranch: matchedRule?.wardOrBranch ?? null,
        ...(params.metadata || {}),
      },
      events: {
        create: {
          eventType: 'ai_routed',
          toDept: targetDept,
          actorType: 'ai',
          note: matchedRule
            ? `Matched department rule "${matchedRule.departmentName}" (${matchedRule.id})`
            : 'Fallback industry/AI department routing',
        },
      },
    },
    include: {
      events: true,
    },
  });

  // Unified Email & WhatsApp alert dispatch (Staff + Department Rule + NotificationLog)
  const inferredEventType =
    priority === 'urgent' || /complaint|गुनासो|समस्या/i.test(text)
      ? 'complaint_created'
      : /order|अर्डर|booking|अपोइन्टमेन्ट/i.test(text)
        ? 'order_created'
        : 'complaint_created';

  await dispatchEventNotification({
    organizationId: org.id,
    eventType: inferredEventType,
    referenceId: record.id,
    department: targetDept,
    title: params.title?.trim() || 'New CRM Task',
    summary: `Org: ${org.name} | Sector: ${sectorCfg.label} | SLA Due: ${slaDueAt.toISOString()}\n${params.transcript}`,
    priority,
    callerPhone: params.phone ?? null,
    departmentRuleOverride: matchedRule
      ? {
          notifyEmail: matchedRule.notifyEmail,
          notifyWhatsapp: matchedRule.notifyWhatsapp,
        }
      : null,
  }).catch((err) => {
    console.warn('[routeCallToDepartment] Notification dispatch skipped:', err);
  });

  return record;
}
