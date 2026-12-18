#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ENV_FILES = ['.env', '.env.production', '.env.local', '.env.production.local'];

function parseEnvFile(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    let val = match[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    if (val !== '') {
      result[key] = val;
    }
  }
  return result;
}

function maskDbUrl(rawUrl) {
  if (!rawUrl) return '<missing>';
  try {
    const u = new URL(rawUrl);
    return `${u.protocol}//***@${u.host}${u.pathname}`;
  } catch {
    return '<unparseable-url>';
  }
}

function run(cmd, extraEnv = {}, timeoutMs = 0) {
  console.log(`\n>>> ${cmd}`);
  execSync(cmd, {
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
    ...(timeoutMs > 0 ? { timeout: timeoutMs } : {}),
  });
}

function toSupabaseSessionPoolerUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes('pooler.supabase.com') && u.port === '6543') {
      u.port = '5432';
      u.searchParams.delete('pgbouncer');
      if (!u.searchParams.has('connect_timeout')) {
        u.searchParams.set('connect_timeout', '15');
      }
      return u.toString();
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

function main() {
  const cwd = process.cwd();
  console.log(`=== 1. LOADING ENV IN NEXT.JS PRECEDENCE ORDER (${cwd}) ===`);

  const merged = {};
  const sources = {};
  let bestNonLocalDbUrl = '';
  let bestNonLocalDbSource = '';
  for (const file of ENV_FILES) {
    const full = path.join(cwd, file);
    if (!fs.existsSync(full)) continue;
    const parsed = parseEnvFile(full);
    if (parsed.DATABASE_URL) {
      console.log(`Found DATABASE_URL in ${file} -> ${maskDbUrl(parsed.DATABASE_URL)}`);
      if (!parsed.DATABASE_URL.includes('localhost') && !parsed.DATABASE_URL.includes('127.0.0.1')) {
        bestNonLocalDbUrl = parsed.DATABASE_URL;
        bestNonLocalDbSource = file;
      }
    }
    for (const [k, v] of Object.entries(parsed)) {
      merged[k] = v;
      sources[k] = file;
    }
    console.log(`Loaded ${file} (${Object.keys(parsed).length} non-empty keys)`);
  }

  const dbUrl = bestNonLocalDbUrl || merged.DATABASE_URL || process.env.DATABASE_URL || '';
  const directUrl = merged.DIRECT_URL || process.env.DIRECT_URL || '';
  console.log(
    `Selected DATABASE_URL (${bestNonLocalDbSource || sources.DATABASE_URL || 'process.env'}) -> ${maskDbUrl(dbUrl)}`
  );
  if (directUrl) {
    console.log(`DIRECT_URL source: ${sources.DIRECT_URL || 'process.env'} -> ${maskDbUrl(directUrl)}`);
  }

  const nextAuth = merged.NEXTAUTH_SECRET || process.env.NEXTAUTH_SECRET || '';
  const encKey = merged.ENCRYPTION_KEY || process.env.ENCRYPTION_KEY || '';
  const supaSrv = merged.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  console.log(
    `Auth secret lengths -> NEXTAUTH_SECRET:${nextAuth.length} (${sources.NEXTAUTH_SECRET || 'unset'}), ENCRYPTION_KEY:${encKey.length}, SUPABASE_SERVICE_ROLE_KEY:${supaSrv.length}`
  );
  if (nextAuth.length > 0 && nextAuth.length < 32) {
    console.warn(`WARNING: NEXTAUTH_SECRET in ${sources.NEXTAUTH_SECRET || 'env'} has only ${nextAuth.length} chars (< 32)!`);
  }

  const smtpHost = merged.SMTP_HOST || process.env.SMTP_HOST || 'smtp.gmail.com(default)';
  const smtpPort = merged.SMTP_PORT || process.env.SMTP_PORT || '587(default)';
  const smtpUser = merged.SMTP_USER || process.env.SMTP_USER || '';
  const smtpPass = merged.SMTP_PASS || process.env.SMTP_PASS || '';
  console.log(
    `SMTP env -> host:${smtpHost}, port:${smtpPort}, user:${smtpUser ? 'set' : 'unset'} (${sources.SMTP_USER || 'unset'}), passLen:${smtpPass.length}`
  );

  let prismaDbUrl = dbUrl;
  if ((dbUrl.includes('pgbouncer=true') || dbUrl.includes(':6543')) && directUrl && !directUrl.includes('localhost')) {
    prismaDbUrl = directUrl;
    console.log('Detected pooler on DATABASE_URL; using DIRECT_URL for prisma db push.');
  } else if (dbUrl.includes('pooler.supabase.com') && dbUrl.includes(':6543')) {
    prismaDbUrl = toSupabaseSessionPoolerUrl(dbUrl);
    console.log(`Converted Supabase transaction pooler (:6543) to session pooler (:5432) -> ${maskDbUrl(prismaDbUrl)}`);
  }

  console.log('\n=== 2. NPM INSTALL ===');
  run('npm install --no-audit --no-fund');

  console.log('\n=== 3. PRISMA DB PUSH & GENERATE ===');
  if (!prismaDbUrl) {
    throw new Error('DATABASE_URL is missing across all .env* files.');
  }
  run('npx prisma db push --accept-data-loss', { DATABASE_URL: prismaDbUrl }, 90_000);
  run('npx prisma generate', { DATABASE_URL: prismaDbUrl }, 60_000);

  console.log('\n=== 4. NEXT.JS PRODUCTION BUILD ===');
  run('npm run build', {
    NODE_OPTIONS: process.env.NODE_OPTIONS || '--max-old-space-size=2048',
  });

  const requestedSha = (process.argv[2] || '').trim();
  if (requestedSha) {
    fs.writeFileSync(path.join(cwd, '.deploy-sha'), `${requestedSha}\n`, 'utf8');
    console.log(`Wrote .deploy-sha = ${requestedSha}`);
  }

  console.log('\n=== 5. PM2 RESTART ===');
  run('pm2 restart all --update-env');
  run('pm2 list');
  console.log('\n=== DEPLOY COMPLETED SUCCESSFULLY ===');
}

main();
