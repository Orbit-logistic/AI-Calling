'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellRing,
  BrainCircuit,
  CheckCircle2,
  Database,
  FileText,
  FileUp,
  Globe,
  Megaphone,
  Paperclip,
  PlayCircle,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import VoiceCharacterSettings from '@/components/VoiceCharacterSettings';
import { OfficeScheduleAndCalendar } from '@/components/knowledge/OfficeScheduleAndCalendar';
import { normalizeVoiceProfile, type VoiceProfile } from '@/lib/ai/voice-profile';
import {
  type CalendarEventItem,
  type DaySchedule,
  DEFAULT_OFFICE_HOURS,
} from '@/lib/knowledge/nepaliCalendar';

interface UrgentNoticeState {
  id: string;
  title: string;
  noticeText: string;
  attachmentName: string | null;
  attachmentExcerpt: string | null;
  updatedAt: string;
}

interface KnowledgeDocItem {
  id: string;
  name: string;
  displayName: string;
  type: 'URGENT_NOTICE' | 'FILE' | 'WEB' | 'QA';
  chunks: number;
  status: 'Indexed';
  preview: string;
  updatedAt: string;
}

interface PlaygroundTurn {
  id: string;
  question: string;
  answer: string;
  source?: string;
}

export default function KnowledgeBasePage() {
  const [activeTab, setActiveTab] = useState<'files' | 'web' | 'qa'>('files');

  // Urgent Notice Board State
  const [noticeTitle, setNoticeTitle] = useState('Today Urgent Notice / Announcement');
  const [noticeText, setNoticeText] = useState('');
  const [noticeFile, setNoticeFile] = useState<File | null>(null);
  const [existingAttachmentName, setExistingAttachmentName] = useState<string | null>(null);
  const [clearAttachment, setClearAttachment] = useState(false);
  const [noticeUpdatedAt, setNoticeUpdatedAt] = useState<string | null>(null);
  const [savingNotice, setSavingNotice] = useState(false);
  const noticeFileInputRef = useRef<HTMLInputElement | null>(null);

  // Regular Knowledge Base Tabs State
  const [kbFile, setKbFile] = useState<File | null>(null);
  const [uploadingKbFile, setUploadingKbFile] = useState(false);
  const kbFileInputRef = useRef<HTMLInputElement | null>(null);

  const [webUrl, setWebUrl] = useState('');
  const [crawlingWeb, setCrawlingWeb] = useState(false);

  const [qaQuestion, setQaQuestion] = useState('');
  const [qaAnswer, setQaAnswer] = useState('');
  const [savingQa, setSavingQa] = useState(false);

  // Indexed Docs + Status
  const [documents, setDocuments] = useState<KnowledgeDocItem[]>([]);
  const [officeHours, setOfficeHours] = useState<DaySchedule[]>(DEFAULT_OFFICE_HOURS);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [loadedSchedule, setLoadedSchedule] = useState(false);
  const [voiceProfile, setVoiceProfile] = useState<VoiceProfile | null>(null);
  const [canEditVoiceProfile, setCanEditVoiceProfile] = useState(false);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Live RAG / AI Bot Playground
  const [testQuery, setTestQuery] = useState('');
  const [queryingBot, setQueryingBot] = useState(false);
  const [turns, setTurns] = useState<PlaygroundTurn[]>([]);

  const applyPayload = useCallback(
    (payload: {
      urgentNotice?: UrgentNoticeState | null;
      officeHours?: DaySchedule[];
      calendarEvents?: CalendarEventItem[];
      documents?: KnowledgeDocItem[];
      voiceProfile?: unknown;
      canEditVoiceProfile?: boolean;
    }) => {
      if (payload.urgentNotice) {
        setNoticeTitle(payload.urgentNotice.title || 'Urgent Notice');
        setNoticeText(payload.urgentNotice.noticeText || '');
        setExistingAttachmentName(payload.urgentNotice.attachmentName || null);
        setClearAttachment(false);
        setNoticeUpdatedAt(payload.urgentNotice.updatedAt || null);
      } else {
        setExistingAttachmentName(null);
        setNoticeUpdatedAt(null);
      }
      if (Array.isArray(payload.officeHours) && payload.officeHours.length === 7) {
        setOfficeHours(payload.officeHours);
      }
      if (Array.isArray(payload.calendarEvents)) {
        setCalendarEvents(payload.calendarEvents);
      }
      setLoadedSchedule(true);
      if (Array.isArray(payload.documents)) {
        setDocuments(payload.documents);
      }
      if (payload.voiceProfile !== undefined) {
        setVoiceProfile(payload.voiceProfile ? normalizeVoiceProfile(payload.voiceProfile) : null);
      }
      if (payload.canEditVoiceProfile !== undefined) {
        setCanEditVoiceProfile(payload.canEditVoiceProfile);
      }
    },
    []
  );

  const refreshKnowledgeBase = useCallback(async () => {
    try {
      const res = await fetch('/api/org/knowledge-base', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        urgentNotice?: UrgentNoticeState | null;
        documents?: KnowledgeDocItem[];
        voiceProfile?: unknown;
        canEditVoiceProfile?: boolean;
      };
      applyPayload(data);
    } finally {
      setLoadingDocs(false);
    }
  }, [applyPayload]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/org/knowledge-base', { cache: 'no-store' });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          urgentNotice?: UrgentNoticeState | null;
          documents?: KnowledgeDocItem[];
          voiceProfile?: unknown;
          canEditVoiceProfile?: boolean;
        };
        if (active) applyPayload(data);
      } finally {
        if (active) setLoadingDocs(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [applyPayload]);

  const handleSaveUrgentNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeText.trim() && !noticeFile && !existingAttachmentName) {
      setToast('कृपया अर्जेन्ट नोटिस टाइप गर्नुहोस् वा फाइल छान्नुहोस्।');
      return;
    }

    setSavingNotice(true);
    setToast(null);
    try {
      const formData = new FormData();
      formData.append('kind', 'URGENT_NOTICE');
      formData.append('title', noticeTitle.trim() || 'Daily Urgent Notice');
      formData.append('noticeText', noticeText);
      formData.append('clearAttachment', String(clearAttachment));
      if (noticeFile) {
        formData.append('file', noticeFile);
      }

      const res = await fetch('/api/org/knowledge-base', {
        method: 'POST',
        body: formData,
      });
      const out = (await res.json()) as {
        success?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setToast(out.error || 'Failed to save Urgent Notice.');
        return;
      }

      setNoticeFile(null);
      if (noticeFileInputRef.current) noticeFileInputRef.current.value = '';
      setToast('Urgent Notice saved and synced with Knowledge Base & AI Bot!');
      await refreshKnowledgeBase();
    } finally {
      setSavingNotice(false);
    }
  };

  const handleUploadRegularFile = async () => {
    if (!kbFile) {
      kbFileInputRef.current?.click();
      return;
    }
    setUploadingKbFile(true);
    setToast(null);
    try {
      const formData = new FormData();
      formData.append('kind', 'FILE');
      formData.append('file', kbFile);
      const res = await fetch('/api/org/knowledge-base', {
        method: 'POST',
        body: formData,
      });
      const out = (await res.json()) as { error?: string };
      if (!res.ok) {
        setToast(out.error || 'File upload failed.');
        return;
      }
      setKbFile(null);
      if (kbFileInputRef.current) kbFileInputRef.current.value = '';
      setToast('Document indexed into Knowledge Base & attached to AI Bot.');
      await refreshKnowledgeBase();
    } finally {
      setUploadingKbFile(false);
    }
  };

  const handleSaveWebUrl = async () => {
    if (!webUrl.trim()) return;
    setCrawlingWeb(true);
    setToast(null);
    try {
      const res = await fetch('/api/org/knowledge-base', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'WEB', url: webUrl.trim() }),
      });
      if (res.ok) {
        setWebUrl('');
        setToast('Website link indexed into Knowledge Base.');
        await refreshKnowledgeBase();
      }
    } finally {
      setCrawlingWeb(false);
    }
  };

  const handleSaveQa = async () => {
    if (!qaQuestion.trim() || !qaAnswer.trim()) return;
    setSavingQa(true);
    setToast(null);
    try {
      const res = await fetch('/api/org/knowledge-base', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'QA', question: qaQuestion.trim(), answer: qaAnswer.trim() }),
      });
      if (res.ok) {
        setQaQuestion('');
        setQaAnswer('');
        setToast('Q&A pair saved to Knowledge Base.');
        await refreshKnowledgeBase();
      }
    } finally {
      setSavingQa(false);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    const res = await fetch(`/api/org/knowledge-base?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setToast('Document removed from Knowledge Base.');
      await refreshKnowledgeBase();
    }
  };

  const handleTest = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? testQuery).trim();
    if (!q || queryingBot) return;
    if (!overrideQuery) setTestQuery('');
    setQueryingBot(true);
    const pendingId = String(Date.now());
    setTurns((prev) => [...prev, { id: pendingId, question: q, answer: 'Reading Urgent Notice & Knowledge Base...' }]);

    try {
      const res = await fetch('/api/org/knowledge-base/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = (await res.json()) as { answer?: string; error?: string; source?: string };
      setTurns((prev) =>
        prev.map((t) =>
          t.id === pendingId
            ? {
                ...t,
                answer: data.answer || data.error || 'Could not retrieve an answer.',
                source: data.source,
              }
            : t
        )
      );
    } finally {
      setQueryingBot(false);
    }
  };

  return (
    <div className="h-full flex flex-col xl:flex-row gap-6 pb-8 text-[#1e1b4b]">
      {/* Left side: Urgent Notice Board + Knowledge Base Management */}
      <div className="flex-1 space-y-6 min-w-0">
        {/* Page Header */}
        <div className="crystal-glass-box rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-700/12 border border-purple-500/25 text-xs font-extrabold uppercase tracking-wider text-purple-900 mb-2">
              <Database className="w-3.5 h-3.5" />
              Knowledge Base RAG &amp; Live Bot Memory
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#1e1b4b] tracking-tight">
              Knowledge Base &amp; Urgent Notice Board
            </h1>
            <p className="text-xs sm:text-sm font-medium text-purple-950/75 mt-1">
              Everything updated here — including today&apos;s Urgent Notice and uploaded files — is read live by your Voice AI &amp; Chat Bot.
            </p>
          </div>
          <div className="rounded-2xl bg-white/80 border border-purple-200 px-4 py-2.5 text-right shrink-0">
            <div className="text-[11px] font-black uppercase text-purple-800">Active KB Sources</div>
            <div className="text-2xl font-black text-[#1e1b4b]">{documents.length}</div>
          </div>
        </div>

        {toast && (
          <div className="crystal-glass-box rounded-2xl px-4 py-3 text-xs font-extrabold text-purple-900 flex items-center gap-2 border border-purple-500/30">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        <VoiceCharacterSettings
          key={JSON.stringify(voiceProfile)}
          initialProfile={voiceProfile}
          readOnly={!canEditVoiceProfile}
        />

        {/* TOP PROMINENT URGENT NOTICE BOARD BOX (Nexus Regular Purple Crystal Design) */}
        <form
          onSubmit={handleSaveUrgentNotice}
          className="crystal-glass-box rounded-3xl p-6 border-2 border-purple-500/35 shadow-[0_20px_50px_-14px_rgba(109,40,217,0.32)] relative overflow-hidden space-y-4"
        >
          <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-purple-500/15 blur-3xl pointer-events-none" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-purple-900/10 pb-4 relative z-10">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-purple-700 to-violet-600 text-white flex items-center justify-center shadow-md shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black text-[#1e1b4b]">
                    Urgent Notice Board
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-black uppercase">
                    <BellRing className="w-3 h-3" /> Synced to AI Bot
                  </span>
                </div>
                <p className="text-xs font-semibold text-purple-950/70 mt-0.5">
                  Write daily notices of any length or attach a notice file — your AI Bot immediately answers client questions from this board.
                </p>
              </div>
            </div>

            {noticeUpdatedAt && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="text-[11px] font-bold text-amber-900 bg-amber-100/90 border border-amber-300 rounded-xl px-2.5 py-1">
                  Auto-deletes after 24h
                </span>
                <div className="text-[11px] font-bold text-purple-800 bg-white/80 border border-purple-200 rounded-xl px-3 py-1.5">
                  Last Synced: {new Date(noticeUpdatedAt).toLocaleString()}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 relative z-10">
            <div>
              <label className="block text-xs font-black text-[#1e1b4b] mb-1">
                Notice Heading / Subject
              </label>
              <input
                type="text"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder="e.g., आजको विशेष सूचना — सेवा समय तथा दर्ता सम्बन्धी जानकारी"
                className="w-full rounded-xl bg-white/90 border border-purple-200 px-3.5 py-2.5 text-sm font-bold text-[#1e1b4b] focus:border-purple-600 outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-black text-[#1e1b4b]">
                  Urgent Notice Details (Unlimited Text • Nepali / English)
                </label>
                <span className="text-[11px] font-bold text-purple-800">
                  {noticeText.length.toLocaleString()} characters
                </span>
              </div>
              <textarea
                value={noticeText}
                onChange={(e) => setNoticeText(e.target.value)}
                rows={5}
                placeholder="यहाँ आजको अर्जेन्ट नोटिस वा महत्त्वपूर्ण सूचना जति पनि लेख्नुहोस् (जस्तै: आज कार्यालय बिहान १० बजेदेखि ३ बजेसम्म मात्र खुल्नेछ, वडा सिफारिस अनलाइनबाट लिन सकिन्छ...)"
                className="w-full rounded-2xl bg-white/90 border border-purple-200 px-4 py-3 text-sm font-medium text-[#1e1b4b] focus:border-purple-600 outline-none resize-y min-h-[120px]"
              />
            </div>

            {/* File Attachment Row inside Urgent Notice Board */}
            <div className="rounded-2xl bg-white/80 border border-purple-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Paperclip className="w-4 h-4 text-purple-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-black text-[#1e1b4b] truncate">
                    {noticeFile
                      ? `Ready to attach: ${noticeFile.name}`
                      : existingAttachmentName && !clearAttachment
                        ? `Attached File: ${existingAttachmentName}`
                        : 'Attach Notice Document (Optional — PDF, DOCX, TXT, CSV)'}
                  </div>
                  <div className="text-[11px] font-medium text-purple-950/65">
                    File content is automatically extracted and attached inside Knowledge Base for the AI Bot.
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={noticeFileInputRef}
                  type="file"
                  accept=".txt,.md,.csv,.json,.pdf,.doc,.docx"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setNoticeFile(f);
                    if (f) setClearAttachment(false);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => noticeFileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-white border border-purple-300 text-purple-900 hover:bg-purple-50 text-xs font-black inline-flex items-center gap-1.5"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  {noticeFile || existingAttachmentName ? 'Change File' : 'Upload Notice File'}
                </button>
                {(noticeFile || (existingAttachmentName && !clearAttachment)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setNoticeFile(null);
                      setClearAttachment(true);
                      if (noticeFileInputRef.current) noticeFileInputRef.current.value = '';
                    }}
                    className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100"
                    title="Remove attachment"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 relative z-10">
            <span className="text-[11px] font-bold text-purple-900 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-purple-700" />
              Included automatically in RAG Playground, AI Receptionist &amp; Website Bot
            </span>
            <button
              type="submit"
              disabled={savingNotice}
              className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 hover:opacity-95 text-white text-xs font-black inline-flex items-center gap-2 shadow-lg transition-all disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              {savingNotice ? 'Syncing Notice...' : 'Save & Sync Urgent Notice to AI Bot'}
            </button>
          </div>
        </form>

        {/* Regular Upload / Ingestion Box */}
        <div className="crystal-glass-box rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap gap-4 border-b border-purple-900/10 pb-3.5">
            <button
              type="button"
              onClick={() => setActiveTab('files')}
              className={`font-black text-xs sm:text-sm flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
                activeTab === 'files'
                  ? 'bg-purple-700 text-white shadow-sm'
                  : 'text-purple-900/75 hover:bg-white/70'
              }`}
            >
              <UploadCloud className="w-4 h-4" /> File Upload
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('web')}
              className={`font-black text-xs sm:text-sm flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
                activeTab === 'web'
                  ? 'bg-purple-700 text-white shadow-sm'
                  : 'text-purple-900/75 hover:bg-white/70'
              }`}
            >
              <Globe className="w-4 h-4" /> Web Scraper
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('qa')}
              className={`font-black text-xs sm:text-sm flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
                activeTab === 'qa'
                  ? 'bg-purple-700 text-white shadow-sm'
                  : 'text-purple-900/75 hover:bg-white/70'
              }`}
            >
              <FileText className="w-4 h-4" /> Manual Q&amp;A
            </button>
          </div>

          {activeTab === 'files' && (
            <div className="space-y-3">
              <input
                ref={kbFileInputRef}
                type="file"
                accept=".txt,.md,.csv,.json,.pdf,.doc,.docx"
                onChange={(e) => setKbFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <div
                onClick={() => kbFileInputRef.current?.click()}
                className="border-2 border-dashed border-purple-300 rounded-2xl p-8 flex flex-col items-center justify-center text-center bg-white/65 hover:bg-white/90 transition-colors cursor-pointer"
              >
                <UploadCloud className="w-10 h-10 text-purple-700 mb-3" />
                <h3 className="text-sm font-black text-[#1e1b4b] mb-1">
                  {kbFile ? `Selected: ${kbFile.name}` : 'Click to select knowledge document'}
                </h3>
                <p className="text-xs font-medium text-purple-950/65">
                  PDF, DOCX, TXT, CSV, MD (Indexed directly into AI Bot Knowledge Base)
                </p>
              </div>
              {kbFile && (
                <button
                  type="button"
                  disabled={uploadingKbFile}
                  onClick={handleUploadRegularFile}
                  className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black shadow-md"
                >
                  {uploadingKbFile ? 'Uploading & Indexing...' : `Upload & Index "${kbFile.name}"`}
                </button>
              )}
            </div>
          )}

          {activeTab === 'web' && (
            <div className="space-y-3">
              <label className="block text-xs font-black text-[#1e1b4b]">Crawl Website URL</label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={webUrl}
                  onChange={(e) => setWebUrl(e.target.value)}
                  className="flex-1 bg-white/90 border border-purple-200 rounded-xl p-3 text-sm font-semibold text-[#1e1b4b] focus:border-purple-600 outline-none"
                  placeholder="https://example.com/faqs"
                />
                <button
                  type="button"
                  disabled={crawlingWeb}
                  onClick={handleSaveWebUrl}
                  className="bg-gradient-to-r from-purple-700 to-violet-700 text-white px-6 py-3 rounded-xl text-xs font-black hover:opacity-95 transition-opacity shadow-sm"
                >
                  {crawlingWeb ? 'Indexing...' : 'Index Website'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'qa' && (
            <div className="space-y-3">
              <input
                type="text"
                value={qaQuestion}
                onChange={(e) => setQaQuestion(e.target.value)}
                className="w-full bg-white/90 border border-purple-200 rounded-xl p-3 text-sm font-semibold text-[#1e1b4b] focus:border-purple-600 outline-none"
                placeholder="Question (e.g., What are your office hours?)"
              />
              <textarea
                value={qaAnswer}
                onChange={(e) => setQaAnswer(e.target.value)}
                className="w-full bg-white/90 border border-purple-200 rounded-xl p-3 text-sm font-semibold text-[#1e1b4b] focus:border-purple-600 outline-none resize-none h-28"
                placeholder="Answer..."
              />
              <button
                type="button"
                disabled={savingQa}
                onClick={handleSaveQa}
                className="bg-gradient-to-r from-purple-700 to-violet-700 text-white px-6 py-2.5 rounded-2xl text-xs font-black hover:opacity-95 transition-opacity w-full shadow-sm"
              >
                {savingQa ? 'Saving...' : 'Save to Knowledge Base'}
              </button>
            </div>
          )}
        </div>

        {/* Documents Table */}
        <div className="crystal-glass-box rounded-3xl p-6">
          <h3 className="text-base font-black text-[#1e1b4b] mb-4">
            Vector Index &amp; Attached Urgent Notices
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[11px] uppercase text-purple-950/60 border-b border-purple-900/10">
                <tr>
                  <th className="pb-3 font-black">Document / Notice</th>
                  <th className="pb-3 font-black">Type</th>
                  <th className="pb-3 font-black text-right">Chunks</th>
                  <th className="pb-3 font-black text-right">Status</th>
                  <th className="pb-3 font-black text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-900/10">
                {loadingDocs ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs font-bold text-purple-900/60">
                      Loading Knowledge Base...
                    </td>
                  </tr>
                ) : documents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs font-bold text-purple-900/60">
                      No Knowledge Base documents yet. Save an Urgent Notice or upload a file above to attach it to the AI Bot.
                    </td>
                  </tr>
                ) : (
                  documents.map((doc) => (
                    <tr key={doc.id}>
                      <td className="py-3.5 font-bold text-[#1e1b4b] max-w-xs truncate">
                        {doc.displayName}
                      </td>
                      <td className="py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                            doc.type === 'URGENT_NOTICE'
                              ? 'bg-purple-700 text-white'
                              : 'bg-white border border-purple-200 text-purple-900'
                          }`}
                        >
                          {doc.type.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 text-right font-mono text-xs font-bold">{doc.chunks}</td>
                      <td className="py-3.5 text-right">
                        <span className="px-2.5 py-1 text-[11px] font-black rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                          {doc.status}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteDoc(doc.id)}
                          className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-100/80 transition-colors"
                          title="Delete entry"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right side: Office Hours, AD/BS Calendar, & Compact AI Bot Playground (~30% height) */}
      <div className="w-full xl:w-96 flex flex-col gap-5 shrink-0">
        {loadedSchedule && (
          <OfficeScheduleAndCalendar
            initialHours={officeHours}
            initialEvents={calendarEvents}
            onSynced={(msg) => {
              setToast(msg);
              void refreshKnowledgeBase();
            }}
          />
        )}

        <div className="w-full crystal-glass-box rounded-3xl flex flex-col relative overflow-hidden h-[290px] shrink-0">
          <div className="px-4 py-3 border-b border-purple-900/10 bg-white/55 relative z-10">
            <h2 className="text-sm font-black text-[#1e1b4b] flex items-center gap-2">
              <BrainCircuit className="w-4 h-4 text-purple-700" /> AI Bot &amp; RAG Playground
            </h2>
            <div className="flex flex-wrap gap-1.5 mt-2">
              <button
                type="button"
                onClick={() => void handleTest('आजको अर्जेन्ट नोटिस के छ?')}
                className="px-2 py-0.5 rounded-full bg-white/90 border border-purple-200 text-[10px] font-black text-purple-900 hover:bg-purple-50"
              >
                आजको नोटिस?
              </button>
              <button
                type="button"
                onClick={() => void handleTest('कार्यालय खुल्ने र बन्द हुने समय के हो?')}
                className="px-2 py-0.5 rounded-full bg-white/90 border border-purple-200 text-[10px] font-black text-purple-900 hover:bg-purple-50"
              >
                Office Hours?
              </button>
            </div>
          </div>

          <div className="flex-1 p-3.5 flex flex-col gap-2.5 overflow-y-auto relative z-10">
            {turns.length === 0 ? (
              <div className="m-auto text-center text-[11px] font-semibold text-purple-950/60 px-3">
                Test how your AI Bot reads Urgent Notice, Office Hours, Calendar &amp; KB documents.
              </div>
            ) : (
              turns.map((turn) => (
                <div key={turn.id} className="space-y-1.5">
                  <div className="bg-white/95 border border-purple-200 p-2.5 rounded-xl rounded-tr-sm text-[#1e1b4b] text-[11px] font-bold ml-6 shadow-sm">
                    {turn.question}
                  </div>
                  <div className="bg-gradient-to-br from-purple-700/12 to-violet-600/15 border border-purple-400/35 p-2.5 rounded-xl rounded-tl-sm text-[#1e1b4b] text-[11px] font-semibold mr-4 shadow-sm whitespace-pre-wrap">
                    {turn.answer}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-3 bg-white/75 border-t border-purple-900/10 relative z-10">
            <div className="relative">
              <input
                type="text"
                placeholder="Ask AI Bot..."
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleTest()}
                className="w-full bg-white border border-purple-200 rounded-xl pl-3 pr-10 py-2 text-xs font-bold text-[#1e1b4b] focus:border-purple-600 outline-none shadow-sm"
              />
              <button
                type="button"
                disabled={queryingBot}
                onClick={() => void handleTest()}
                className="absolute right-1.5 top-1.5 p-1 bg-gradient-to-r from-purple-700 to-violet-700 hover:opacity-95 text-white rounded-lg transition-opacity shadow-sm disabled:opacity-60"
              >
                <PlayCircle className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
