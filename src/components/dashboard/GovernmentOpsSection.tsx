'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, FileCheck2, MapPin, Megaphone, Send } from 'lucide-react';
import { Button } from '@/components/Button';

interface GovTaskItem {
  id: string;
  title: string;
  stage: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignedDept: string;
  slaDueAt?: string | null;
  isSlaBreached?: boolean;
  isSlaDueSoon?: boolean;
  metadataJson?: Record<string, unknown> | null;
}

export function GovernmentOpsSection({ tasks }: { tasks: GovTaskItem[] }) {
  const [noticePhone, setNoticePhone] = useState('');
  const [noticeScript, setNoticeScript] = useState(
    'नमस्ते, नगरपालिकाबाट महत्त्वपूर्ण सूचना: कृपया आफ्नो दर्ता/सिफारिस प्रक्रियाको लागि कार्यालय समयमा सम्पर्क गर्नुहोला।'
  );
  const [sendingNotice, setSendingNotice] = useState(false);
  const [noticeFeedback, setNoticeFeedback] = useState('');

  const wardStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tasks) {
      const meta = (t.metadataJson || {}) as { ward?: string };
      const wardLabel = String(meta.ward || '').trim() || 'Central / Unspecified';
      counts.set(wardLabel, (counts.get(wardLabel) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [tasks]);

  const sifarisStats = useMemo(() => {
    let received = 0;
    let followup = 0;
    let urgent = 0;
    let resolved = 0;
    for (const t of tasks) {
      if (/resolved|completed|closed/i.test(t.stage)) resolved += 1;
      else if (t.priority === 'urgent' || /urgent/i.test(t.stage)) urgent += 1;
      else if (/follow/i.test(t.stage)) followup += 1;
      else received += 1;
    }
    return { received, followup, urgent, resolved };
  }, [tasks]);

  const urgentEscalations = useMemo(
    () => tasks.filter((t) => t.isSlaBreached || t.isSlaDueSoon || t.priority === 'urgent').slice(0, 4),
    [tasks]
  );

  const handleSendVoiceNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticePhone.trim() || !noticeScript.trim()) return;
    setSendingNotice(true);
    setNoticeFeedback('');
    try {
      const res = await fetch('/api/telephony/outbound', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobileNumber: noticePhone.trim(),
          script: noticeScript.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNoticeFeedback(json.error || 'Could not queue voice notice.');
      } else {
        setNoticeFeedback(`Voice Notice queued to ${json.formattedMobile || noticePhone}.`);
        setNoticePhone('');
      }
    } catch {
      setNoticeFeedback('Network error triggering voice notice.');
    } finally {
      setSendingNotice(false);
    }
  };

  return (
    <section
      aria-label="Government Services Municipality Operations"
      className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5"
    >
      {/* 1. Ward-wise Analytics */}
      <div className="glass-frosted-card rounded-3xl p-5 space-y-3 border border-purple-300/35">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-[#1e1b4b] flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-purple-700" /> Ward-wise Analytics
          </h3>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-900">
            Gov Mode
          </span>
        </div>
        {wardStats.length === 0 ? (
          <p className="text-xs text-purple-950/60">No ward records routed yet.</p>
        ) : (
          <div className="space-y-2">
            {wardStats.map(([ward, count]) => (
              <div key={ward} className="space-y-1 text-xs">
                <div className="flex justify-between font-bold text-[#1e1b4b]">
                  <span className="truncate">{ward}</span>
                  <span>{count}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-purple-950/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-purple-700"
                    style={{ width: `${Math.min(100, Math.round((count / Math.max(1, tasks.length)) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Sifaris / Darta-Chalani Status */}
      <div className="glass-frosted-card rounded-3xl p-5 space-y-3 border border-purple-300/35">
        <h3 className="text-sm font-black text-[#1e1b4b] flex items-center gap-1.5">
          <FileCheck2 className="w-4 h-4 text-indigo-700" /> Sifaris / Darta-Chalani Status
        </h3>
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-2xl bg-white/75 p-3 border border-white">
            <div className="text-[10px] font-bold text-purple-900/70 uppercase">Received</div>
            <div className="text-xl font-black text-[#1e1b4b]">{sifarisStats.received}</div>
          </div>
          <div className="rounded-2xl bg-white/75 p-3 border border-white">
            <div className="text-[10px] font-bold text-purple-900/70 uppercase">Follow-up</div>
            <div className="text-xl font-black text-indigo-700">{sifarisStats.followup}</div>
          </div>
          <div className="rounded-2xl bg-white/75 p-3 border border-white">
            <div className="text-[10px] font-bold text-rose-700 uppercase">Urgent</div>
            <div className="text-xl font-black text-rose-700">{sifarisStats.urgent}</div>
          </div>
          <div className="rounded-2xl bg-white/75 p-3 border border-white">
            <div className="text-[10px] font-bold text-emerald-700 uppercase">Resolved</div>
            <div className="text-xl font-black text-emerald-700">{sifarisStats.resolved}</div>
          </div>
        </div>
      </div>

      {/* 3. SLA / Urgent Escalation Timer */}
      <div className="glass-frosted-card rounded-3xl p-5 space-y-3 border border-rose-200/70">
        <h3 className="text-sm font-black text-[#1e1b4b] flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-rose-600" /> SLA / Urgent Escalation Timer
        </h3>
        {urgentEscalations.length === 0 ? (
          <p className="text-xs text-emerald-800 font-semibold">All municipal cases within SLA limits.</p>
        ) : (
          <div className="space-y-2">
            {urgentEscalations.map((item) => (
              <div key={item.id} className="rounded-xl bg-rose-50/90 border border-rose-200 px-3 py-2 text-xs">
                <div className="font-bold text-rose-950 truncate flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0 text-rose-600" />
                  {item.title}
                </div>
                <div className="text-[11px] text-rose-800 mt-0.5">
                  {item.assignedDept} • {item.isSlaBreached ? 'SLA Overdue' : '4h Urgent SLA'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Send Voice Notice */}
      <div className="glass-frosted-card rounded-3xl p-5 space-y-3 border border-purple-300/35">
        <h3 className="text-sm font-black text-[#1e1b4b] flex items-center gap-1.5">
          <Megaphone className="w-4 h-4 text-purple-700" /> Send Voice Notice
        </h3>
        <form onSubmit={handleSendVoiceNotice} className="space-y-2">
          <label htmlFor="gov-voice-notice-phone" className="sr-only">
            Citizen Mobile Number
          </label>
          <input
            id="gov-voice-notice-phone"
            type="tel"
            required
            value={noticePhone}
            onChange={(e) => setNoticePhone(e.target.value)}
            placeholder="Citizen mobile (e.g. 9841XXXXXX)"
            className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs text-[#1e1b4b]"
          />
          <label htmlFor="gov-voice-notice-text" className="sr-only">
            Voice Notice Script
          </label>
          <textarea
            id="gov-voice-notice-text"
            rows={2}
            required
            value={noticeScript}
            onChange={(e) => setNoticeScript(e.target.value)}
            className="w-full rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-[11px] text-[#1e1b4b]"
          />
          <Button type="submit" disabled={sendingNotice} className="w-full text-xs">
            <Send className="w-3.5 h-3.5 mr-1.5" />
            {sendingNotice ? 'Calling...' : 'Send Voice Notice'}
          </Button>
          {noticeFeedback && (
            <p role="status" aria-live="polite" className="text-[11px] font-bold text-purple-900">
              {noticeFeedback}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
