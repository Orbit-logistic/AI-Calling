'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Voicemail,
  Play,
  Pause,
  Trash2,
  User,
  PhoneIncoming,
  MessageSquareText,
  Search,
  Download,
  FileText,
  Volume2,
  VolumeX,
  FastForward,
  Sparkles,
  RefreshCw,
} from 'lucide-react';

interface VoicemailItem {
  id: string;
  from: string;
  to: string;
  direction: string;
  name: string;
  status: string;
  duration: string;
  durationSeconds: number;
  time: string;
  recordingUrl: string | null;
  transcript: string;
  summary: string;
  read: boolean;
  sentiment: string;
  urgency: string;
}

export default function VoicemailPage() {
  const [voicemails, setVoicemails] = useState<VoicemailItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVm, setSelectedVm] = useState<VoicemailItem | null>(null);
  const [filterMode, setFilterMode] = useState<'ALL' | 'VOICEMAIL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.5 | 2>(1);
  const [currentTime, setCurrentTime] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadVoicemails = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/org/voicemail', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { voicemails?: VoicemailItem[] };
      const list = Array.isArray(data.voicemails) ? data.voicemails : [];
      setVoicemails(list);
      setSelectedVm((prev) => (prev ? list.find((v) => v.id === prev.id) || list[0] || null : list[0] || null));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/org/voicemail', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { voicemails?: VoicemailItem[] } | null) => {
        if (!active || !data) return;
        const list = Array.isArray(data.voicemails) ? data.voicemails : [];
        setVoicemails(list);
        setSelectedVm(list[0] || null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const filteredVms = voicemails.filter((vm) => {
    if (filterMode === 'VOICEMAIL' && vm.status !== 'VOICEMAIL') return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      vm.from.toLowerCase().includes(q) ||
      vm.name.toLowerCase().includes(q) ||
      vm.transcript.toLowerCase().includes(q)
    );
  });

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !selectedVm?.recordingUrl) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.playbackRate = playbackSpeed;
      void audio.play();
      setIsPlaying(true);
    }
  };

  const toggleMute = () => {
    if (audioRef.current) {
      audioRef.current.muted = !isMuted;
    }
    setIsMuted((m) => !m);
  };

  const cycleSpeed = () => {
    const next: 1 | 1.5 | 2 = playbackSpeed === 1 ? 1.5 : playbackSpeed === 1.5 ? 2 : 1;
    setPlaybackSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const handleDownloadAudio = () => {
    if (!selectedVm?.recordingUrl) {
      alert('No audio recording file was saved for this call.');
      return;
    }
    const a = document.createElement('a');
    a.href = selectedVm.recordingUrl;
    a.download = `call-${selectedVm.from}-${selectedVm.id}.wav`;
    a.click();
  };

  const handleExportTranscript = () => {
    if (!selectedVm) return;
    const content = [
      `Caller: ${selectedVm.name} (${selectedVm.from})`,
      `Date: ${selectedVm.time}`,
      `Duration: ${selectedVm.duration}`,
      `Status: ${selectedVm.status}`,
      '',
      'Summary:',
      selectedVm.summary,
      '',
      'Transcript:',
      selectedVm.transcript,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transcript-${selectedVm.from}-${selectedVm.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async () => {
    if (!selectedVm) return;
    if (!confirm('Are you sure you want to delete this call recording?')) return;
    const res = await fetch(`/api/org/voicemail?id=${encodeURIComponent(selectedVm.id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setVoicemails((vms) => vms.filter((v) => v.id !== selectedVm.id));
      setSelectedVm(null);
    }
  };

  const formatSecs = (s: number) => {
    const t = Math.max(0, Math.floor(s));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };

  return (
    <div className="h-full flex flex-col gap-6 overflow-y-auto pb-10 text-slate-700 dark:text-slate-300">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4 bg-white dark:bg-slate-900/50 border border-gray-200 dark:border-white/10 rounded-2xl p-6 relative overflow-hidden shadow-sm dark:shadow-none">
        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10">
          <h1 className="text-3xl font-black text-slate-900 dark:text-white mb-2 flex items-center gap-2">
            <Voicemail className="w-8 h-8 text-indigo-500 dark:text-indigo-400" /> Visual Voicemail &amp; Recordings
          </h1>
          <p className="text-slate-500 dark:text-slate-400">
            Listen to recorded calls, voicemails, and read AI-generated transcripts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadVoicemails()}
          className="relative z-10 inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Recordings
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1">
        {/* Inbox List */}
        <div className="lg:col-span-1 bg-white dark:bg-slate-900/50 border border-gray-200 dark:border-white/10 rounded-2xl overflow-hidden flex flex-col shadow-sm dark:shadow-none">
          <div className="p-4 border-b border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-slate-900/80 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm uppercase tracking-wider">
                Inbox ({filteredVms.length})
              </h3>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilterMode('ALL')}
                  className={`text-xs font-bold px-2.5 py-1 rounded ${
                    filterMode === 'ALL'
                      ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  All Calls
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('VOICEMAIL')}
                  className={`text-xs font-bold px-2.5 py-1 rounded ${
                    filterMode === 'VOICEMAIL'
                      ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Voicemail Only
                </button>
              </div>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                placeholder="Search number, name, or transcript..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white dark:bg-slate-950 border border-gray-300 dark:border-white/10 rounded-lg pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-white focus:border-indigo-500 outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-gray-200 dark:divide-white/5 max-h-[540px]">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-400">Loading recorded calls...</div>
            ) : filteredVms.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No recorded calls or voicemails found yet.
              </div>
            ) : (
              filteredVms.map((vm) => (
                <button
                  type="button"
                  key={vm.id}
                  onClick={() => {
                    if (audioRef.current) {
                      audioRef.current.pause();
                      audioRef.current.currentTime = 0;
                    }
                    setIsPlaying(false);
                    setCurrentTime(0);
                    setSelectedVm(vm);
                  }}
                  className={`w-full text-left p-4 hover:bg-gray-50 dark:hover:bg-white/[0.02] transition-colors flex flex-col gap-1.5 ${
                    selectedVm?.id === vm.id
                      ? 'bg-indigo-50 dark:bg-indigo-500/10 border-l-2 border-indigo-500'
                      : ''
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-bold text-slate-900 dark:text-white truncate">{vm.name}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">{vm.time}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1">
                      <PhoneIncoming className="w-3 h-3" /> {vm.from}
                    </span>
                    <span className="font-mono font-semibold">{vm.duration}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    {vm.status === 'VOICEMAIL' && (
                      <span className="text-[10px] text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded font-bold uppercase">
                        Voicemail
                      </span>
                    )}
                    {vm.recordingUrl ? (
                      <span className="text-[10px] text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded font-bold">
                        Audio Recorded
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded font-semibold">
                        Transcript Only
                      </span>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Message Detail & Player */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900/50 border border-gray-200 dark:border-white/10 rounded-2xl p-6 flex flex-col shadow-sm dark:shadow-none">
          {selectedVm ? (
            <div className="flex-1 flex flex-col gap-6">
              {selectedVm.recordingUrl && (
                <audio
                  ref={audioRef}
                  src={selectedVm.recordingUrl}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onEnded={() => setIsPlaying(false)}
                />
              )}

              {/* Detail Header */}
              <div className="flex flex-wrap justify-between items-start gap-3 pb-6 border-b border-gray-200 dark:border-white/10">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-indigo-50 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                    <User className="w-7 h-7" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{selectedVm.name}</h2>
                    <p className="text-slate-500 dark:text-slate-400 text-sm">
                      {selectedVm.from} &bull; {selectedVm.time}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadAudio}
                    title="Download Audio"
                    className="p-2.5 bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleExportTranscript}
                    title="Export Transcript"
                    className="p-2.5 bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    <FileText className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    title="Delete"
                    className="p-2.5 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 rounded-xl text-red-500 dark:text-red-400 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Audio Player */}
              <div className="bg-gray-50 dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-2xl p-6 flex items-center gap-6">
                <button
                  type="button"
                  disabled={!selectedVm.recordingUrl}
                  onClick={togglePlay}
                  className="w-14 h-14 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(79,70,229,0.4)] transition-transform active:scale-95"
                >
                  {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-1" />}
                </button>
                <div className="flex-1 flex flex-col gap-2">
                  <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 font-mono">
                    <span>{formatSecs(currentTime)}</span>
                    <span>{selectedVm.duration}</span>
                  </div>
                  {selectedVm.recordingUrl ? (
                    <div className="h-10 flex items-center gap-1">
                      {Array.from({ length: 42 }).map((_, i) => {
                        const progress =
                          selectedVm.durationSeconds > 0
                            ? currentTime / selectedVm.durationSeconds
                            : 0;
                        const active = i / 42 <= progress;
                        return (
                          <div
                            key={i}
                            className={`flex-1 rounded-full transition-colors ${
                              active ? 'bg-indigo-500' : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                            style={{ height: `${25 + ((i * 19) % 70)}%` }}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400 italic py-2">
                      Audio recording file unavailable for this call — transcript &amp; summary shown below.
                    </div>
                  )}
                  <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 mt-1">
                    <button
                      type="button"
                      onClick={toggleMute}
                      className="flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      {isMuted ? 'Muted' : 'Volume'}
                    </button>
                    <button
                      type="button"
                      onClick={cycleSpeed}
                      className="flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                    >
                      <FastForward className="w-3.5 h-3.5" /> {playbackSpeed}x Speed
                    </button>
                  </div>
                </div>
              </div>

              {/* AI Smart Summary */}
              <div className="bg-indigo-50 dark:bg-indigo-500/5 border border-indigo-200 dark:border-indigo-500/20 rounded-xl p-4 flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider mb-1">
                    AI Smart Summary
                  </h4>
                  <p className="text-sm text-slate-700 dark:text-slate-200">{selectedVm.summary}</p>
                </div>
              </div>

              {/* Transcript */}
              <div className="flex-1 flex flex-col gap-2">
                <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <MessageSquareText className="w-4 h-4" /> Full AI Transcript
                </h4>
                <div className="bg-gray-50 dark:bg-slate-950/60 border border-gray-200 dark:border-white/5 rounded-xl p-5 text-slate-700 dark:text-slate-300 leading-relaxed text-sm whitespace-pre-wrap max-h-64 overflow-y-auto">
                  {selectedVm.transcript}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
              <Voicemail className="w-16 h-16 opacity-20 mb-4" />
              <p className="text-lg font-medium text-slate-600 dark:text-slate-400">
                Select a call or voicemail to listen
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
