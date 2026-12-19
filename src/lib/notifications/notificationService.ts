import { prisma } from '@/lib/db';
import { decryptSecret } from '@/lib/encryption';
import { createSmtpTransporter, resolveDbSmtpOverride } from '@/lib/email';

export type NotifyEventType =
  | 'order_created'
  | 'complaint_created'
  | 'ticket_forwarded'
  | 'appointment_booked'
  | 'meeting_scheduled';

export interface NotifyPayload {
  organizationId: string;
  eventType: NotifyEventType;
  referenceId: string;
  department: string;
  title: string;
  summary: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  callerName?: string | null;
  callerPhone?: string | null;
  scheduledAt?: string | null;
  staffId?: string | null;
  departmentRuleOverride?: {
    notifyEmail?: string | null;
    notifyWhatsapp?: string | null;
  } | null;
}

function safeDecrypt(value?: string | null): string {
  if (!value) return '';
  try {
    return decryptSecret(value);
  } catch {
    return value;
  }
}

export function normalizeWhatsappDestination(raw: string): string {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10 && digits.startsWith('9')) {
    digits = `977${digits}`;
  }
  return digits;
}

interface WhatsAppCredentialsResolved {
  apiUrl: string;
  accessToken: string;
}

async function resolveWhatsAppCredentials(
  organizationId: string
): Promise<WhatsAppCredentialsResolved | null> {
  const integration = await Promise.resolve(
    prisma.omnichannelIntegration?.findUnique?.({
      where: {
        organizationId_provider: {
          organizationId,
          provider: 'WHATSAPP',
        },
      },
      select: { isActive: true, status: true, credentials: true },
    })
  ).catch(() => null);

  const credWrapper = integration?.credentials as { encrypted?: string } | null;
  if (integration?.isActive && integration.status === 'ACTIVE' && credWrapper?.encrypted) {
    try {
      const parsed = JSON.parse(safeDecrypt(credWrapper.encrypted)) as {
        phone_number_id?: string;
        access_token?: string;
      };
      if (parsed.phone_number_id && parsed.access_token) {
        return {
          apiUrl: `https://graph.facebook.com/v21.0/${encodeURIComponent(parsed.phone_number_id)}/messages`,
          accessToken: parsed.access_token,
        };
      }
    } catch {
      // Fallback to env config
    }
  }

  if (process.env.WHATSAPP_API_URL && process.env.WHATSAPP_ACCESS_TOKEN) {
    return {
      apiUrl: process.env.WHATSAPP_API_URL,
      accessToken: process.env.WHATSAPP_ACCESS_TOKEN,
    };
  }

  return null;
}

async function sendWhatsAppText(
  creds: WhatsAppCredentialsResolved | null,
  to: string,
  text: string
): Promise<void> {
  if (!creds) {
    throw new Error('WhatsApp Cloud integration is not configured for this organization.');
  }
  const cleanPhone = normalizeWhatsappDestination(to);
  if (!cleanPhone) {
    throw new Error('Invalid recipient WhatsApp number.');
  }
  const res = await fetch(creds.apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: cleanPhone,
      type: 'text',
      text: { body: text.slice(0, 3500) },
    }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`WhatsApp API returned ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`);
  }
}

async function writeNotificationLog(data: {
  organizationId: string;
  eventType: string;
  referenceId: string;
  department: string;
  recipientName: string;
  channel: 'email' | 'whatsapp';
  destination: string;
  subject?: string;
  messageBody: string;
  status: 'sent' | 'failed';
  error?: string;
}) {
  await Promise.resolve(
    prisma.notificationLog?.create?.({
      data,
    })
  ).catch(() => null);
}

export async function dispatchEventNotification(payload: NotifyPayload) {
  const [staffRecipients, deptRule, waCreds] = await Promise.all([
    Promise.resolve(
      prisma.staffMember?.findMany?.({
        where: {
          organizationId: payload.organizationId,
          OR: [
            ...(payload.staffId ? [{ id: payload.staffId }] : []),
            { department: payload.department },
          ],
        },
        select: {
          id: true,
          name: true,
          email: true,
          whatsappPhone: true,
          notifyEmail: true,
          notifyWhatsapp: true,
        },
      }) ?? []
    ).catch(() => []),
    payload.departmentRuleOverride !== undefined
      ? Promise.resolve(payload.departmentRuleOverride)
      : Promise.resolve(
          prisma.departmentRoutingRule?.findFirst?.({
            where: {
              organizationId: payload.organizationId,
              departmentName: payload.department,
            },
            select: { notifyEmail: true, notifyWhatsapp: true },
          }) ?? null
        ).catch(() => null),
    resolveWhatsAppCredentials(payload.organizationId),
  ]);

  const emailTargets = new Map<string, string>();
  const whatsappTargets = new Map<string, string>();

  for (const person of Array.isArray(staffRecipients) ? staffRecipients : []) {
    if (person.notifyEmail && person.email?.trim()) {
      emailTargets.set(person.email.trim().toLowerCase(), person.name || payload.department);
    }
    if (person.notifyWhatsapp && person.whatsappPhone?.trim()) {
      const normalized = normalizeWhatsappDestination(person.whatsappPhone);
      if (normalized) {
        whatsappTargets.set(normalized, person.name || payload.department);
      }
    }
  }

  if (deptRule?.notifyEmail?.trim()) {
    const cleanEmail = deptRule.notifyEmail.trim().toLowerCase();
    if (!emailTargets.has(cleanEmail)) {
      emailTargets.set(cleanEmail, `${payload.department} Desk`);
    }
  }

  if (deptRule?.notifyWhatsapp?.trim()) {
    const normalized = normalizeWhatsappDestination(deptRule.notifyWhatsapp);
    if (normalized && !whatsappTargets.has(normalized)) {
      whatsappTargets.set(normalized, `${payload.department} Desk`);
    }
  }

  const badge =
    payload.priority === 'urgent' ? 'URGENT' : (payload.priority || 'medium').toUpperCase();
  const subject = `[${badge}] ${payload.title} -> ${payload.department}`;
  const messageBody = [
    `[${badge}] ${payload.title}`,
    `Department: ${payload.department}`,
    payload.callerName
      ? `Client: ${payload.callerName} (${payload.callerPhone || '-'})`
      : payload.callerPhone
        ? `Phone: ${payload.callerPhone}`
        : '',
    payload.scheduledAt ? `Time: ${payload.scheduledAt}` : '',
    `Details: ${payload.summary}`,
  ]
    .filter(Boolean)
    .join('\n');

  let emailSentCount = 0;
  let emailFailedCount = 0;
  let whatsappSentCount = 0;
  let whatsappFailedCount = 0;

  // Prepare SMTP transporter once if any email targets exist
  let smtpResolved: ReturnType<typeof createSmtpTransporter> | null = null;
  let smtpInitError: string | null = null;
  if (emailTargets.size > 0) {
    try {
      smtpResolved = createSmtpTransporter(await resolveDbSmtpOverride());
    } catch (err) {
      smtpInitError = err instanceof Error ? err.message : 'SMTP configuration unavailable';
    }
  }

  const tasks: Array<Promise<void>> = [];

  for (const [email, recipientName] of emailTargets.entries()) {
    tasks.push(
      (async () => {
        try {
          if (!smtpResolved) {
            throw new Error(smtpInitError || 'SMTP not configured');
          }
          await smtpResolved.transporter.sendMail({
            from: `"Nexus AI Alerts" <${smtpResolved.from}>`,
            to: email,
            subject,
            text: messageBody,
          });
          emailSentCount += 1;
          await writeNotificationLog({
            organizationId: payload.organizationId,
            eventType: payload.eventType,
            referenceId: payload.referenceId,
            department: payload.department,
            recipientName,
            channel: 'email',
            destination: email,
            subject,
            messageBody,
            status: 'sent',
          });
        } catch (err) {
          emailFailedCount += 1;
          await writeNotificationLog({
            organizationId: payload.organizationId,
            eventType: payload.eventType,
            referenceId: payload.referenceId,
            department: payload.department,
            recipientName,
            channel: 'email',
            destination: email,
            subject,
            messageBody,
            status: 'failed',
            error: err instanceof Error ? err.message : 'SMTP send failed',
          });
        }
      })()
    );
  }

  for (const [waPhone, recipientName] of whatsappTargets.entries()) {
    tasks.push(
      (async () => {
        try {
          await sendWhatsAppText(waCreds, waPhone, messageBody);
          whatsappSentCount += 1;
          await writeNotificationLog({
            organizationId: payload.organizationId,
            eventType: payload.eventType,
            referenceId: payload.referenceId,
            department: payload.department,
            recipientName,
            channel: 'whatsapp',
            destination: waPhone,
            subject,
            messageBody,
            status: 'sent',
          });
        } catch (err) {
          whatsappFailedCount += 1;
          await writeNotificationLog({
            organizationId: payload.organizationId,
            eventType: payload.eventType,
            referenceId: payload.referenceId,
            department: payload.department,
            recipientName,
            channel: 'whatsapp',
            destination: waPhone,
            subject,
            messageBody,
            status: 'failed',
            error: err instanceof Error ? err.message : 'WhatsApp send failed',
          });
        }
      })()
    );
  }

  await Promise.allSettled(tasks);

  return {
    recipientsEvaluated: emailTargets.size + whatsappTargets.size,
    emailSentCount,
    emailFailedCount,
    whatsappSentCount,
    whatsappFailedCount,
  };
}

export async function retryNotificationLog(organizationId: string, logId: string) {
  const row = await prisma.notificationLog.findFirst({
    where: { id: logId, organizationId },
  });
  if (!row) {
    throw new Error('Notification log not found.');
  }

  try {
    if (row.channel === 'whatsapp') {
      const waCreds = await resolveWhatsAppCredentials(organizationId);
      await sendWhatsAppText(waCreds, row.destination, row.messageBody || row.subject || 'Nexus Alert');
    } else {
      const smtp = createSmtpTransporter(await resolveDbSmtpOverride());
      await smtp.transporter.sendMail({
        from: `"Nexus AI Alerts" <${smtp.from}>`,
        to: row.destination,
        subject: row.subject || `[RETRY] ${row.eventType}`,
        text: row.messageBody || 'Nexus AI Alert notification',
      });
    }

    return prisma.notificationLog.update({
      where: { id: row.id },
      data: { status: 'sent', error: null },
    });
  } catch (err) {
    return prisma.notificationLog.update({
      where: { id: row.id },
      data: {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Retry failed',
      },
    });
  }
}
