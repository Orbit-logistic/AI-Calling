import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AuthorizationError, requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { decryptSecret, encryptSecret } from '@/lib/encryption';
import { createSmtpTransporter } from '@/lib/email';
import { extractSmtpErrorCode, formatSafeSmtpErrorMessage } from '@/lib/smtp-diagnostics';

const smtpConfigSchema = z.object({
  host: z
    .string()
    .trim()
    .min(3, 'SMTP Host is required.')
    .max(255)
    .regex(/^[a-z0-9.-]+$/i, 'SMTP Host must be a valid hostname (e.g. smtp.gmail.com).'),
  port: z.coerce.number().int().min(1).max(65535).default(587),
  user: z.string().trim().min(1, 'SMTP Username / Email is required.').max(255),
  fromEmail: z
    .string()
    .trim()
    .email('From Email must be a valid email address.')
    .optional()
    .or(z.literal('')),
  password: z.string().trim().max(512).optional().default(''),
});

function serializePublicConfig(params: {
  source: 'database' | 'env' | 'unconfigured';
  host: string;
  port: number;
  user: string;
  fromEmail: string;
  hasPassword: boolean;
  updatedAt?: Date | null;
}) {
  return {
    source: params.source,
    host: params.host,
    port: params.port,
    user: params.user,
    fromEmail: params.fromEmail,
    hasPassword: params.hasPassword,
    updatedAt: params.updatedAt ? params.updatedAt.toISOString() : null,
  };
}

export async function GET() {
  try {
    await requireSuperAdmin();
    const row = await prisma.systemSmtpConfig.findUnique({ where: { id: 'default' } });
    if (row && row.isActive) {
      return NextResponse.json({
        success: true,
        config: serializePublicConfig({
          source: 'database',
          host: row.host,
          port: row.port,
          user: row.user,
          fromEmail: row.fromEmail || row.user,
          hasPassword: Boolean(row.encryptedPass),
          updatedAt: row.updatedAt,
        }),
      });
    }

    const envHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const envPort = Number(process.env.SMTP_PORT) || 587;
    const envUser = (process.env.SMTP_USER || '').trim();
    const envFrom = (process.env.SMTP_FROM || envUser || 'nexusaicall@gmail.com').trim();
    const envHasPass = Boolean(process.env.SMTP_PASS?.trim());

    return NextResponse.json({
      success: true,
      config: serializePublicConfig({
        source: envUser && envHasPass ? 'env' : 'unconfigured',
        host: envHost,
        port: envPort,
        user: envUser,
        fromEmail: envFrom,
        hasPassword: envHasPass,
      }),
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Failed to load SMTP config:', error);
    return NextResponse.json({ error: 'Could not load SMTP settings.' }, { status: 500 });
  }
}

async function saveSmtpConfig(req: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body: unknown = await req.json();
    const parsed = smtpConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid SMTP configuration.' },
        { status: 400 }
      );
    }

    const { host, port, user, fromEmail, password } = parsed.data;
    const effectiveFrom = (fromEmail || user).trim();

    const existing = await prisma.systemSmtpConfig.findUnique({ where: { id: 'default' } });
    let plainPassword = password.trim();
    if (!plainPassword) {
      if (existing?.encryptedPass) {
        plainPassword = decryptSecret(existing.encryptedPass);
      } else {
        return NextResponse.json(
          { error: 'SMTP App Password is required for initial setup.' },
          { status: 400 }
        );
      }
    }

    // Validate rules & construct transporter before persisting
    let transporter;
    try {
      ({ transporter } = createSmtpTransporter({
        host,
        port,
        user,
        pass: plainPassword,
        from: effectiveFrom,
        source: 'db',
      }));
    } catch (validationError: unknown) {
      return NextResponse.json(
        {
          error:
            validationError instanceof Error
              ? validationError.message
              : 'Invalid SMTP settings.',
        },
        { status: 400 }
      );
    }

    const encryptedPass = encryptSecret(plainPassword);
    const saved = await prisma.systemSmtpConfig.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        host,
        port,
        user,
        fromEmail: effectiveFrom,
        encryptedPass,
        isActive: true,
        updatedBy: admin.id,
      },
      update: {
        host,
        port,
        user,
        fromEmail: effectiveFrom,
        encryptedPass,
        isActive: true,
        updatedBy: admin.id,
      },
    });

    let verified = false;
    let diagnostic: string | null = null;
    let code: string | undefined;
    try {
      await transporter.verify();
      verified = true;
    } catch (verifyErr: unknown) {
      code = extractSmtpErrorCode(verifyErr);
      diagnostic = formatSafeSmtpErrorMessage(verifyErr, 'SMTP connection verification failed.');
    }

    return NextResponse.json({
      success: true,
      verified,
      ...(code ? { code } : {}),
      diagnostic,
      message: verified
        ? 'SMTP settings saved and verified successfully!'
        : `SMTP settings saved, but live check failed: ${diagnostic}`,
      config: serializePublicConfig({
        source: 'database',
        host: saved.host,
        port: saved.port,
        user: saved.user,
        fromEmail: saved.fromEmail || saved.user,
        hasPassword: true,
        updatedAt: saved.updatedAt,
      }),
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Failed to save SMTP config:', error);
    return NextResponse.json({ error: 'Could not save SMTP settings.' }, { status: 500 });
  }
}

export const PUT = saveSmtpConfig;
export const POST = saveSmtpConfig;

export async function DELETE() {
  try {
    await requireSuperAdmin();
    await prisma.systemSmtpConfig.deleteMany({ where: { id: 'default' } });
    return NextResponse.json({
      success: true,
      message: 'Cleared database SMTP settings; reverted to server .env configuration.',
    });
  } catch (error: unknown) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error('Failed to delete SMTP config:', error);
    return NextResponse.json({ error: 'Could not reset SMTP settings.' }, { status: 500 });
  }
}
