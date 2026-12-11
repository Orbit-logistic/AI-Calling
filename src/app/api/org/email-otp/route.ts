import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireOrganizationMember, withAuth } from '@/lib/authorization';
import { extractReadableFileText } from '@/lib/knowledge/urgentNotice';
import {
  dispatchDocumentsToClient,
  getEmailOtpConfig,
  saveEmailOtpConfig,
  sendOtpToClient,
  VAULT_DOC_PREFIX,
} from '@/lib/otp/emailOtpService';

async function getEmailOtpHandler() {
  const user = await requireOrganizationMember();
  if (!user.organizationId) {
    return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
  }

  const [config, vaultDocs, logs, waIntegration] = await Promise.all([
    getEmailOtpConfig(user.organizationId),
    prisma.knowledgeBase.findMany({
      where: {
        organizationId: user.organizationId,
        name: { startsWith: VAULT_DOC_PREFIX },
      },
      orderBy: { updatedAt: 'desc' },
      take: 40,
      select: { id: true, name: true, content: true, updatedAt: true },
    }),
    prisma.webhookEvent.findMany({
      where: {
        organizationId: user.organizationId,
        eventType: { in: ['OTP_CHALLENGE', 'DOC_DISPATCH'] },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    prisma.omnichannelIntegration.findUnique({
      where: {
        organizationId_provider: {
          organizationId: user.organizationId,
          provider: 'WHATSAPP',
        },
      },
      select: { isActive: true, status: true },
    }),
  ]);

  return NextResponse.json({
    config: {
      ...config,
      smsApiToken: config.smsApiToken ? '••••••••' : '',
      smtpPass: config.smtpPass ? '••••••••' : '',
      externalDocApiKey: config.externalDocApiKey ? '••••••••' : '',
      hasSmsToken: Boolean(config.smsApiToken),
      hasSmtpPass: Boolean(config.smtpPass),
      hasExternalApiKey: Boolean(config.externalDocApiKey),
    },
    whatsappConnected: Boolean(waIntegration?.isActive && waIntegration.status === 'ACTIVE'),
    vaultDocs: vaultDocs.map((d) => ({
      id: d.id,
      title: d.name.replace(VAULT_DOC_PREFIX, '').trim(),
      preview: d.content.slice(0, 160),
      updatedAt: d.updatedAt,
    })),
    logs: logs.map((l) => ({
      id: l.id,
      eventType: l.eventType,
      status: l.status,
      payload: l.payload,
      createdAt: l.createdAt,
    })),
  });
}

async function postEmailOtpHandler(req: Request) {
  const user = await requireOrganizationMember();
  if (!user.organizationId) {
    return NextResponse.json({ error: 'Organization access required' }, { status: 403 });
  }

  const contentType = req.headers.get('content-type') || '';

  if (contentType.includes('multipart/form-data')) {
    const form = await req.formData();
    const title = String(form.get('title') || '').trim();
    const clientPhone = String(form.get('clientPhone') || '').trim();
    const fileUrl = String(form.get('fileUrl') || '').trim();
    const fileEntry = form.get('file');

    let extracted = '';
    let fileName = '';
    if (fileEntry && typeof fileEntry === 'object' && 'arrayBuffer' in fileEntry) {
      const f = fileEntry as File;
      if (f.size > 0) {
        fileName = f.name;
        const buf = Buffer.from(await f.arrayBuffer());
        extracted = extractReadableFileText(f.name, buf);
      }
    }

    const docTitle = title || fileName || 'Client Document';
    const content = [
      `CLIENT_PHONE: ${clientPhone || 'ANY'}`,
      fileUrl ? `FILE_URL: ${fileUrl}` : '',
      extracted || String(form.get('notes') || '').trim(),
    ]
      .filter(Boolean)
      .join('\n');

    const created = await prisma.knowledgeBase.create({
      data: {
        organizationId: user.organizationId,
        name: `${VAULT_DOC_PREFIX} ${docTitle}`,
        content,
      },
    });
    return NextResponse.json({ success: true, id: created.id });
  }

  const body = (await req.json()) as {
    action?: string;
    config?: Record<string, unknown>;
    docId?: string;
    phone?: string;
    email?: string;
    documentQuery?: string;
    purpose?: string;
  };

  if (body.action === 'delete_vault_doc' && body.docId) {
    await prisma.knowledgeBase.deleteMany({
      where: { id: body.docId, organizationId: user.organizationId },
    });
    return NextResponse.json({ success: true });
  }

  if (body.action === 'manual_send_otp' && body.phone) {
    const res = await sendOtpToClient({
      organizationId: user.organizationId,
      phone: body.phone,
      email: body.email,
      purpose: body.purpose || 'Manual Verification',
    });
    return NextResponse.json(res);
  }

  if (body.action === 'manual_send_docs' && (body.phone || body.email)) {
    const res = await dispatchDocumentsToClient({
      organizationId: user.organizationId,
      phone: body.phone || '',
      email: body.email,
      documentQuery: body.documentQuery,
    });
    return NextResponse.json(res);
  }

  await saveEmailOtpConfig(user.organizationId, (body.config || {}) as Record<string, never>);
  return NextResponse.json({ success: true, message: 'Email & OTP settings saved.' });
}

export const GET = withAuth(getEmailOtpHandler);
export const POST = withAuth(postEmailOtpHandler);
