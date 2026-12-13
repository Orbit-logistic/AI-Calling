'use client';

import React, { useEffect, useState } from 'react';
import { ClientModuleGate } from '@/components/layout/ClientModuleGate';
import { GoogleOneClickConnectButton } from '@/components/integrations/GoogleOneClickConnectButton';
import { SIGNUP_INDUSTRY_OPTIONS } from '@/lib/crm/industryProfiles';
import {
  CheckCircle2,
  FileUp,
  KeyRound,
  Mail,
  MailCheck,
  MessageSquare,
  RefreshCw,
  Send,
  Server,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

interface EmailOtpConfigState {
  smsProvider: 'SPARROW' | 'AAKASH' | 'TWILIO' | 'CUSTOM_HTTP';
  smsApiUrl: string;
  smsApiToken: string;
  smsSenderId: string;
  otpTemplate: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  fromEmail: string;
  fromName: string;
  externalDocLookupUrl: string;
  externalDocApiKey: string;
  otpExpiryMinutes: number;
  maxAttempts: number;
}

interface VaultDocItem {
  id: string;
  title: string;
  preview: string;
  updatedAt: string;
}

interface LogItem {
  id: string;
  eventType: string;
  status: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export default function EmailOtpPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [whatsappConnected, setWhatsappConnected] = useState(false);
  const [smtpEditable, setSmtpEditable] = useState(false);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [savingCal, setSavingCal] = useState(false);
  const [industrySector, setIndustrySector] = useState('IT, Software & SaaS');
  const [customIndustry, setCustomIndustry] = useState('');
  const [calForm, setCalForm] = useState({
    calendarId: 'primary',
    oauthClientId: '',
    oauthClientSecret: '',
    oauthRefreshToken: '',
    timezone: 'Asia/Kathmandu',
    slotDurationMinutes: 30,
  });

  const [config, setConfig] = useState<EmailOtpConfigState>({
    smsProvider: 'SPARROW',
    smsApiUrl: '',
    smsApiToken: '',
    smsSenderId: 'TheAlert',
    otpTemplate: 'Your verification OTP is {{otp}}. Valid for {{minutes}} minutes.',
    smtpHost: '',
    smtpPort: 587,
    smtpUser: '',
    smtpPass: '',
    fromEmail: '',
    fromName: 'Nexus AI Verification',
    externalDocLookupUrl: '',
    externalDocApiKey: '',
    otpExpiryMinutes: 5,
    maxAttempts: 3,
  });

  const [vaultDocs, setVaultDocs] = useState<VaultDocItem[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);

  // Vault upload state
  const [docTitle, setDocTitle] = useState('');
  const [docPhone, setDocPhone] = useState('');
  const [docFileUrl, setDocFileUrl] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Manual OTP & File Dispatch state
  const [manualPhone, setManualPhone] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualOtpCode, setManualOtpCode] = useState('');
  const [manualDocQuery, setManualDocQuery] = useState('');
  const [manualBusy, setManualBusy] = useState(false);

  const loadState = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/org/email-otp', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        config?: EmailOtpConfigState;
        whatsappConnected?: boolean;
        vaultDocs?: VaultDocItem[];
        logs?: LogItem[];
      };
      if (data.config) setConfig(data.config);
      setWhatsappConnected(Boolean(data.whatsappConnected));
      setVaultDocs(Array.isArray(data.vaultDocs) ? data.vaultDocs : []);
      setLogs(Array.isArray(data.logs) ? data.logs : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [res, calRes] = await Promise.all([
          fetch('/api/org/email-otp', { cache: 'no-store' }),
          fetch('/api/org/calendar/config', { cache: 'no-store' }),
        ]);
        if (calRes.ok && active) {
          const calJson = (await calRes.json()) as {
            isConnected?: boolean;
            industrySector?: string;
            config?: typeof calForm;
          };
          setCalendarConnected(Boolean(calJson.isConnected));
          if (calJson.config) setCalForm(calJson.config);
          if (calJson.industrySector) {
            const isStd =
              SIGNUP_INDUSTRY_OPTIONS.includes(calJson.industrySector) &&
              calJson.industrySector !== 'Others';
            setIndustrySector(isStd ? calJson.industrySector : 'Others');
            if (!isStd) setCustomIndustry(calJson.industrySector);
          }
        }
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          config?: EmailOtpConfigState;
          whatsappConnected?: boolean;
          vaultDocs?: VaultDocItem[];
          logs?: LogItem[];
        };
        if (!active) return;
        if (data.config) setConfig(data.config);
        setWhatsappConnected(Boolean(data.whatsappConnected));
        setVaultDocs(Array.isArray(data.vaultDocs) ? data.vaultDocs : []);
        setLogs(Array.isArray(data.logs) ? data.logs : []);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const res = await fetch('/api/org/email-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      });
      if (res.ok) {
        setToast('SMS API, Email SMTP & OTP settings saved.');
        await loadState();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUploadVaultDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() && !docFile) return;
    setUploadingDoc(true);
    setToast(null);
    try {
      const form = new FormData();
      form.append('title', docTitle.trim());
      form.append('clientPhone', docPhone.trim());
      form.append('fileUrl', docFileUrl.trim());
      if (docFile) form.append('file', docFile);

      const res = await fetch('/api/org/email-otp', { method: 'POST', body: form });
      if (res.ok) {
        setDocTitle('');
        setDocPhone('');
        setDocFileUrl('');
        setDocFile(null);
        setToast('Document saved to OTP Vault.');
        await loadState();
      }
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDeleteVaultDoc = async (docId: string) => {
    await fetch('/api/org/email-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_vault_doc', docId }),
    });
    await loadState();
  };

  const handleManualAction = async (
    action: 'send_otp' | 'verify_and_send' | 'send_docs_only'
  ) => {
    if (!manualPhone.trim() && !manualEmail.trim()) return;
    setManualBusy(true);
    setToast(null);
    try {
      if (action === 'send_otp') {
        const res = await fetch('/api/org/otp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: manualPhone, email: manualEmail }),
        });
        const data = (await res.json()) as { detail?: string };
        setToast(data.detail || 'OTP sent.');
      } else if (action === 'verify_and_send') {
        const res = await fetch('/api/org/otp/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: manualPhone,
            email: manualEmail,
            code: manualOtpCode,
            sendDocuments: true,
            documentQuery: manualDocQuery,
          }),
        });
        const data = (await res.json()) as { reason?: string; dispatched?: { detail?: string } };
        setToast(data.dispatched?.detail || data.reason || 'Verified.');
      } else {
        const res = await fetch('/api/org/email-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'manual_send_docs',
            phone: manualPhone,
            email: manualEmail,
            documentQuery: manualDocQuery,
          }),
        });
        const data = (await res.json()) as { detail?: string };
        setToast(data.detail || 'Document dispatched.');
      }
      await loadState();
    } finally {
      setManualBusy(false);
    }
  };

  const handleSaveCalendarConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCal(true);
    setToast(null);
    try {
      const resolvedSector =
        industrySector === 'Others' ? customIndustry.trim() || 'Others' : industrySector;
      const res = await fetch('/api/org/calendar/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...calForm, industrySector: resolvedSector }),
      });
      const out = (await res.json()) as { isConnected?: boolean; error?: string };
      if (!res.ok) {
        setToast(out.error || 'Failed to save Google Calendar OAuth settings.');
        return;
      }
      setCalendarConnected(Boolean(out.isConnected));
      setToast(
        out.isConnected
          ? 'Google Calendar OAuth & Industry Sector saved and connected!'
          : 'Industry Sector saved. Complete all OAuth fields to activate Google Calendar booking.'
      );
    } finally {
      setSavingCal(false);
    }
  };

  return (
    <ClientModuleGate moduleSlug="email_otp" moduleTitle="Email & OTP Gateway">
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="crystal-glass-box rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-purple-100 text-purple-800">
            <ShieldCheck className="w-3.5 h-3.5" /> Voice &amp; Manual OTP Verification + File Delivery
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] mt-2 flex items-center gap-2.5">
            <MailCheck className="w-7 h-7 text-purple-700" /> Email &amp; OTP Gateway
          </h1>
          <p className="text-sm text-purple-950/75 mt-1">
            Configure SMS API for OTP, SMTP Email, and Document Vault / External Server Connector so AI Voice &amp; Manual Agents verify callers and send files via WhatsApp &amp; Email.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
              whatsappConnected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 inline mr-1" />
            WhatsApp: {whatsappConnected ? 'Connected' : 'Configure in Omnichannel'}
          </span>
          <button
            type="button"
            onClick={() => void loadState()}
            aria-label="Refresh Email and OTP settings"
            className="p-2.5 rounded-xl bg-white border border-purple-200 text-purple-800 hover:bg-purple-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Config Form: SMS API + Email SMTP + External Server */}
      <form onSubmit={(e) => void handleSaveConfig(e)} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-purple-700" /> 1. SMS API Configuration (For OTP)
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sms-provider" className="block text-xs font-bold text-purple-950/75 mb-1">
                SMS Provider
              </label>
              <select
                id="sms-provider"
                value={config.smsProvider}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    smsProvider: e.target.value as EmailOtpConfigState['smsProvider'],
                  })
                }
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              >
                <option value="SPARROW">Sparrow SMS (Nepal)</option>
                <option value="AAKASH">Aakash SMS (Nepal)</option>
                <option value="TWILIO">Twilio SMS</option>
                <option value="CUSTOM_HTTP">Custom HTTP SMS API</option>
              </select>
            </div>
            <div>
              <label htmlFor="sms-sender" className="block text-xs font-bold text-purple-950/75 mb-1">
                Sender ID / Identity
              </label>
              <input
                id="sms-sender"
                type="text"
                value={config.smsSenderId}
                onChange={(e) => setConfig({ ...config, smsSenderId: e.target.value })}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sms-url" className="block text-xs font-bold text-purple-950/75 mb-1">
              SMS Provider Web link
            </label>
            <input
              id="sms-url"
              name="sms-provider-web-link"
              type="url"
              autoComplete="off"
              placeholder="SMS Provider Web link"
              value={config.smsApiUrl}
              onChange={(e) => setConfig({ ...config, smsApiUrl: e.target.value })}
              className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
            />
          </div>

          <div>
            <label htmlFor="sms-token" className="block text-xs font-bold text-purple-950/75 mb-1">
              SMS API Token / Auth Key
            </label>
            <input
              id="sms-token"
              name="sms-api-token"
              type="password"
              autoComplete="new-password"
              value={config.smsApiToken}
              onChange={(e) => setConfig({ ...config, smsApiToken: e.target.value })}
              placeholder="Paste SMS API token"
              className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="otp-expiry" className="block text-xs font-bold text-purple-950/75 mb-1">
                OTP Expiry (Minutes)
              </label>
              <input
                id="otp-expiry"
                type="number"
                min={1}
                max={30}
                value={config.otpExpiryMinutes}
                onChange={(e) => setConfig({ ...config, otpExpiryMinutes: Number(e.target.value) })}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
            <div>
              <label htmlFor="otp-attempts" className="block text-xs font-bold text-purple-950/75 mb-1">
                Max Retry Attempts
              </label>
              <input
                id="otp-attempts"
                type="number"
                min={1}
                max={10}
                value={config.maxAttempts}
                onChange={(e) => setConfig({ ...config, maxAttempts: Number(e.target.value) })}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="otp-template" className="block text-xs font-bold text-purple-950/75 mb-1">
              OTP SMS Template (use {'{{otp}}'} and {'{{minutes}}'})
            </label>
            <input
              id="otp-template"
              type="text"
              value={config.otpTemplate}
              onChange={(e) => setConfig({ ...config, otpTemplate: e.target.value })}
              className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
            />
          </div>
        </div>

        <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
            <Mail className="w-4 h-4 text-purple-700" /> 2. Email (SMTP) &amp; External Data Server Connector
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="smtp-host" className="block text-xs font-bold text-purple-950/75 mb-1">
                SMTP Host
              </label>
              <input
                id="smtp-host"
                type="text"
                placeholder="smtp.gmail.com"
                value={config.smtpHost}
                onChange={(e) => setConfig({ ...config, smtpHost: e.target.value })}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
            <div>
              <label htmlFor="smtp-port" className="block text-xs font-bold text-purple-950/75 mb-1">
                SMTP Port
              </label>
              <input
                id="smtp-port"
                type="number"
                value={config.smtpPort}
                onChange={(e) => setConfig({ ...config, smtpPort: Number(e.target.value) })}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="smtp-user" className="block text-xs font-bold text-purple-950/75 mb-1">
                SMTP Username / Email
              </label>
              <input
                id="smtp-user"
                name="smtp-config-email"
                type="text"
                autoComplete="off"
                readOnly={!smtpEditable}
                onFocus={() => setSmtpEditable(true)}
                placeholder="your email"
                value={config.smtpUser}
                onChange={(e) => setConfig({ ...config, smtpUser: e.target.value })}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
            <div>
              <label htmlFor="smtp-pass" className="block text-xs font-bold text-purple-950/75 mb-1">
                SMTP App Password
              </label>
              <input
                id="smtp-pass"
                name="smtp-config-password"
                type="password"
                autoComplete="new-password"
                readOnly={!smtpEditable}
                onFocus={() => setSmtpEditable(true)}
                placeholder="your password"
                value={config.smtpPass}
                onChange={(e) => setConfig({ ...config, smtpPass: e.target.value })}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-purple-100 space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-purple-800 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5" /> External Hospital / Finance / College Server API (Optional)
            </h3>
            <div>
              <label htmlFor="ext-url" className="block text-xs font-bold text-purple-950/75 mb-1">
                Document Lookup Webhook URL (receives POST {'{ phone, query }'})
              </label>
              <input
                id="ext-url"
                type="url"
                placeholder="https://hospital-erp.example.com/api/nexus-docs"
                value={config.externalDocLookupUrl}
                onChange={(e) => setConfig({ ...config, externalDocLookupUrl: e.target.value })}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
            <div>
              <label htmlFor="ext-key" className="block text-xs font-bold text-purple-950/75 mb-1">
                External Server Bearer Token
              </label>
              <input
                id="ext-key"
                name="external-server-token"
                type="password"
                autoComplete="new-password"
                value={config.externalDocApiKey}
                onChange={(e) => setConfig({ ...config, externalDocApiKey: e.target.value })}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black hover:opacity-95 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save SMS, Email & Server Settings'}
          </button>
        </div>
      </form>

      {/* Google Calendar OAuth & Industry Sector Connector */}
      <form
        onSubmit={(e) => void handleSaveCalendarConfig(e)}
        className="crystal-glass-box rounded-3xl p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-black text-[#1e1b4b]">
            1-Click Google Connect (Gmail &amp; Calendar) &amp; Industry Sector
          </h2>
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-black border ${
              calendarConnected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {calendarConnected ? 'Google Calendar: Connected' : 'Google Calendar: Not Connected'}
          </span>
        </div>
        <div className="rounded-2xl bg-white/80 border border-purple-200/70 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-black text-[#1e1b4b]">
              One-Click Official Google Authorization (24/7 Server Sync)
            </div>
            <p className="text-[11px] text-purple-950/70">
              Sign in with your Google account once to authorize Gmail OTP/Document sending and Google Calendar AI bookings.
            </p>
          </div>
          <GoogleOneClickConnectButton
            returnTo="/capabilities/email-otp"
            connected={calendarConnected}
            connectedEmail={config.fromEmail || null}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="org-sector" className="block text-xs font-bold text-purple-950/75 mb-1">
              Organization Industry Sector
            </label>
            <select
              id="org-sector"
              value={industrySector}
              onChange={(e) => setIndustrySector(e.target.value)}
              className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
            >
              {SIGNUP_INDUSTRY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          {industrySector === 'Others' && (
            <div>
              <label htmlFor="org-custom-sector" className="block text-xs font-bold text-purple-950/75 mb-1">
                Custom Sector Name
              </label>
              <input
                id="org-custom-sector"
                type="text"
                value={customIndustry}
                onChange={(e) => setCustomIndustry(e.target.value)}
                placeholder="Enter custom industry"
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
          )}
          <div>
            <label htmlFor="gcal-id" className="block text-xs font-bold text-purple-950/75 mb-1">
              Google Calendar ID
            </label>
            <input
              id="gcal-id"
              type="text"
              value={calForm.calendarId}
              onChange={(e) => setCalForm({ ...calForm, calendarId: e.target.value })}
              placeholder="primary or calendar@group.calendar.google.com"
              className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
            />
          </div>
          <div>
            <label htmlFor="gcal-slot" className="block text-xs font-bold text-purple-950/75 mb-1">
              Slot Duration (Minutes)
            </label>
            <input
              id="gcal-slot"
              type="number"
              min={15}
              max={120}
              value={calForm.slotDurationMinutes}
              onChange={(e) =>
                setCalForm({ ...calForm, slotDurationMinutes: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="gcal-cid" className="block text-xs font-bold text-purple-950/75 mb-1">
              Google OAuth Client ID
            </label>
            <input
              id="gcal-cid"
              type="text"
              autoComplete="off"
              value={calForm.oauthClientId}
              onChange={(e) => setCalForm({ ...calForm, oauthClientId: e.target.value })}
              placeholder="xxxxx.apps.googleusercontent.com"
              className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
            />
          </div>
          <div>
            <label htmlFor="gcal-csec" className="block text-xs font-bold text-purple-950/75 mb-1">
              Google OAuth Client Secret
            </label>
            <input
              id="gcal-csec"
              type="password"
              autoComplete="new-password"
              value={calForm.oauthClientSecret}
              onChange={(e) => setCalForm({ ...calForm, oauthClientSecret: e.target.value })}
              placeholder="Client Secret"
              className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
            />
          </div>
          <div>
            <label htmlFor="gcal-rtok" className="block text-xs font-bold text-purple-950/75 mb-1">
              Google OAuth Refresh Token
            </label>
            <input
              id="gcal-rtok"
              type="password"
              autoComplete="new-password"
              value={calForm.oauthRefreshToken}
              onChange={(e) => setCalForm({ ...calForm, oauthRefreshToken: e.target.value })}
              placeholder="1//0g..."
              className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingCal}
          className="px-5 py-2.5 rounded-xl bg-purple-800 text-white text-xs font-black hover:bg-purple-900 disabled:opacity-60"
        >
          {savingCal ? 'Saving Calendar...' : 'Save Google Calendar OAuth & Sector'}
        </button>
      </form>

      {/* Document Vault + Manual OTP / File Dispatch */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Document Vault */}
        <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
            <FileUp className="w-4 h-4 text-purple-700" /> 3. Client Document Vault (Lab Reports / Statements / Certificates)
          </h2>
          <form onSubmit={(e) => void handleUploadVaultDoc(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="vault-title" className="block text-xs font-bold text-purple-950/75 mb-1">
                  Document Title *
                </label>
                <input
                  id="vault-title"
                  required
                  type="text"
                  placeholder="e.g. Blood Test Report / Fee Receipt"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
                />
              </div>
              <div>
                <label htmlFor="vault-phone" className="block text-xs font-bold text-purple-950/75 mb-1">
                  Client Mobile Number *
                </label>
                <input
                  id="vault-phone"
                  required
                  type="text"
                  placeholder="98XXXXXXXX"
                  value={docPhone}
                  onChange={(e) => setDocPhone(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="vault-url" className="block text-xs font-bold text-purple-950/75 mb-1">
                  PDF / File URL (Optional for WhatsApp PDF)
                </label>
                <input
                  id="vault-url"
                  type="url"
                  placeholder="https://.../report.pdf"
                  value={docFileUrl}
                  onChange={(e) => setDocFileUrl(e.target.value)}
                  className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
                />
              </div>
              <div>
                <label htmlFor="vault-file" className="block text-xs font-bold text-purple-950/75 mb-1">
                  Or Upload File (PDF / DOCX / TXT)
                </label>
                <input
                  id="vault-file"
                  type="file"
                  accept=".pdf,.docx,.txt,.csv"
                  onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-700"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={uploadingDoc}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
            >
              {uploadingDoc ? 'Uploading...' : 'Add Document to OTP Vault'}
            </button>
          </form>

          <div className="space-y-2 max-h-52 overflow-y-auto pt-2 border-t border-purple-100">
            {vaultDocs.length === 0 ? (
              <p className="text-xs text-slate-500">No vault documents added yet.</p>
            ) : (
              vaultDocs.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/85 border border-purple-100 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#1e1b4b] truncate">{d.title}</div>
                    <div className="text-[11px] text-slate-500 truncate">{d.preview}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteVaultDoc(d.id)}
                    aria-label={`Delete ${d.title}`}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Manual OTP & File Dispatch */}
        <div className="crystal-glass-box rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-black text-[#1e1b4b] flex items-center gap-2">
            <Send className="w-4 h-4 text-purple-700" /> 4. Manual OTP &amp; WhatsApp/Email File Dispatch
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="manual-phone" className="block text-xs font-bold text-purple-950/75 mb-1">
                Client Phone (SMS &amp; WhatsApp)
              </label>
              <input
                id="manual-phone"
                type="text"
                placeholder="98XXXXXXXX"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
            <div>
              <label htmlFor="manual-email" className="block text-xs font-bold text-purple-950/75 mb-1">
                Client Email
              </label>
              <input
                id="manual-email"
                type="email"
                placeholder="client@example.com"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="manual-otp" className="block text-xs font-bold text-purple-950/75 mb-1">
                OTP Code (For Verification)
              </label>
              <input
                id="manual-otp"
                type="text"
                placeholder="6-digit OTP"
                value={manualOtpCode}
                onChange={(e) => setManualOtpCode(e.target.value)}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
            <div>
              <label htmlFor="manual-query" className="block text-xs font-bold text-purple-950/75 mb-1">
                Document Name / Query (Optional)
              </label>
              <input
                id="manual-query"
                type="text"
                placeholder="e.g. Lab Report"
                value={manualDocQuery}
                onChange={(e) => setManualDocQuery(e.target.value)}
                className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-[#1e1b4b]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={manualBusy}
              onClick={() => void handleManualAction('send_otp')}
              className="px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold disabled:opacity-60"
            >
              1. Send OTP (SMS/Email)
            </button>
            <button
              type="button"
              disabled={manualBusy}
              onClick={() => void handleManualAction('verify_and_send')}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-60"
            >
              2. Verify OTP &amp; Send File
            </button>
            <button
              type="button"
              disabled={manualBusy}
              onClick={() => void handleManualAction('send_docs_only')}
              className="px-3.5 py-2 rounded-xl bg-white border border-purple-200 text-purple-900 hover:bg-purple-50 text-xs font-bold disabled:opacity-60"
            >
              Direct Send File (WhatsApp/Email)
            </button>
          </div>

          {/* Audit Logs */}
          <div className="pt-2 border-t border-purple-100 space-y-1.5 max-h-52 overflow-y-auto">
            <h3 className="text-xs font-bold uppercase text-purple-900/70">Recent OTP &amp; File Delivery Logs</h3>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500">No OTP or file dispatches logged yet.</p>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white/85 border border-purple-100 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-[#1e1b4b]">{log.eventType}</span>
                    <span className="text-slate-500 ml-2">
                      {String(log.payload?.phone || log.payload?.email || '')}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      log.status === 'VERIFIED' || log.status === 'DELIVERED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : log.status === 'PENDING'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {log.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
    </ClientModuleGate>
  );
}
