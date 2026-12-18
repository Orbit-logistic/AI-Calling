'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  LogOut,
  Mail,
  Moon,
  Phone,
  Sparkles,
  Sun,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import { createClient } from '@/utils/supabase/client';
import { Button } from '@/components/Button';

export interface ProfileSummaryUpdate {
  name?: string;
  avatarUrl?: string;
  jobTitle?: string;
  department?: string;
  role?: string;
}

async function compressAvatarImage(file: File): Promise<File> {
  if (file.size <= 250 * 1024 || typeof document === 'undefined') {
    return file;
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      try {
        const maxDim = 512;
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        const width = Math.max(1, Math.round((img.width || maxDim) * scale));
        const height = Math.max(1, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'avatar';
            resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.85,
        );
      } catch {
        resolve(file);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

function broadcastProfileUpdate(detail: ProfileSummaryUpdate) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ProfileSummaryUpdate>('nexus:profile-updated', { detail }));
  }
}

export function UserProfileModal({
  isOpen,
  onClose,
  onUpdated,
}: {
  isOpen: boolean;
  onClose: () => void;
  onUpdated?: (profile: ProfileSummaryUpdate) => void;
}) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [loading, setLoading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [originalEmail, setOriginalEmail] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    avatarUrl: '',
    jobTitle: '',
    department: '',
  });
  const [userRole, setUserRole] = useState('');
  const [orgName, setOrgName] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const supabase = createClient();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    Promise.all([
      supabase.auth.getUser(),
      fetch('/api/user/profile', { cache: 'no-store' }).then((res) =>
        res.ok ? res.json() : null
      ),
    ])
      .then(([{ data: authData }, dbProfile]) => {
        if (!active) return;
        const sbUser = authData?.user;
        const meta = sbUser?.user_metadata || {};
        const loadedEmail = dbProfile?.email || sbUser?.email || '';
        setOriginalEmail(loadedEmail);
        setFeedback(null);
        setFormData({
          name: dbProfile?.name || meta.name || '',
          email: loadedEmail,
          phone: dbProfile?.phone || meta.phone || '',
          avatarUrl: dbProfile?.avatarUrl || meta.avatarUrl || '',
          jobTitle: dbProfile?.jobTitle || meta.jobTitle || '',
          department: dbProfile?.department || meta.department || '',
        });
        setUserRole(dbProfile?.role || '');
        setOrgName(dbProfile?.organization?.name || 'Unassigned');
      })
      .finally(() => {
        if (active) setFetching(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, supabase.auth]);

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handlePhotoUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingPhoto(true);
    setFeedback(null);
    try {
      const preparedFile = await compressAvatarImage(file);
      const fd = new FormData();
      fd.append('file', preparedFile);
      const res = await fetch('/api/user/profile', {
        method: 'POST',
        body: fd,
      });
      const rawText = await res.text();
      let out: { success?: boolean; avatarUrl?: string; error?: string } = {};
      try {
        out = JSON.parse(rawText);
      } catch {
        out = {
          error:
            res.status === 413
              ? 'Image file is too large. Please try a smaller photo.'
              : `Upload failed (${res.status}). Please try again.`,
        };
      }
      if (!res.ok || !out.avatarUrl) {
        setFeedback({ type: 'err', text: out.error || 'Failed to upload photo.' });
        return;
      }
      setFormData((prev) => ({ ...prev, avatarUrl: out.avatarUrl || prev.avatarUrl }));
      void supabase.auth.updateUser({
        data: { avatarUrl: out.avatarUrl },
      });
      const updateDetail: ProfileSummaryUpdate = { avatarUrl: out.avatarUrl };
      onUpdated?.(updateDetail);
      broadcastProfileUpdate(updateDetail);
      setFeedback({ type: 'ok', text: 'Profile photo uploaded & saved!' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to upload photo.',
      });
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);

    try {
      const dbRes = await fetch('/api/user/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          phone: formData.phone,
          avatarUrl: formData.avatarUrl,
          jobTitle: formData.jobTitle,
          department: formData.department,
        }),
      });
      if (!dbRes.ok) {
        const errData = (await dbRes.json().catch(() => ({}))) as { error?: string };
        setFeedback({ type: 'err', text: errData.error || 'Failed to save profile to database.' });
        return;
      }

      const emailChanged =
        formData.email.trim() &&
        formData.email.trim().toLowerCase() !== originalEmail.trim().toLowerCase();

      const { error: sbErr } = await supabase.auth.updateUser({
        ...(emailChanged ? { email: formData.email.trim() } : {}),
        data: {
          name: formData.name,
          phone: formData.phone,
          avatarUrl: formData.avatarUrl,
          jobTitle: formData.jobTitle,
          department: formData.department,
        },
      });
      if (sbErr && emailChanged) {
        setFeedback({ type: 'err', text: 'Saved locally, but email update failed: ' + sbErr.message });
        return;
      }

      const updateDetail: ProfileSummaryUpdate = {
        name: formData.name,
        avatarUrl: formData.avatarUrl,
        jobTitle: formData.jobTitle,
        department: formData.department,
        role: userRole,
      };
      onUpdated?.(updateDetail);
      broadcastProfileUpdate(updateDetail);
      setFeedback({ type: 'ok', text: 'Profile updated successfully!' });
      setTimeout(() => {
        onClose();
      }, 700);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await supabase.auth.signOut();
      onClose();
      router.push('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Profile and Settings"
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#140e36]/55 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl crystal-glass-box rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-[#1e1b4b]">
        {/* Curved Header */}
        <div className="flex justify-between items-center p-5 sm:p-6 border-b border-purple-900/10 bg-white/55">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-purple-700 to-violet-600 text-white flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-[#1e1b4b]">Profile &amp; Settings</h2>
              <p className="text-[11px] font-semibold text-purple-950/65">
                Manage personal identity, uploaded avatar, and workspace theme
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close profile dialog"
            onClick={onClose}
            className="p-2 rounded-full bg-white/80 border border-purple-200 text-purple-900 hover:bg-purple-50 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {fetching ? (
          <div className="p-12 text-center text-xs font-bold text-purple-900">
            Loading profile data...
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {feedback && (
              <div
                className={`crystal-glass-box rounded-2xl px-4 py-3 text-xs font-extrabold flex items-center gap-2 border ${
                  feedback.type === 'ok'
                    ? 'border-emerald-300 text-emerald-800 bg-emerald-50/90'
                    : 'border-rose-300 text-rose-800 bg-rose-50/90'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{feedback.text}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Top Profile Hero Card */}
              <div className="crystal-glass-box rounded-3xl p-5 flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                <div className="flex flex-col items-center gap-2.5 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => void handlePhotoUpload(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="relative group cursor-pointer rounded-full focus:outline-none"
                    title="Click to upload profile photo"
                  >
                    {formData.avatarUrl ? (
                      <Image
                        src={formData.avatarUrl}
                        alt="Profile Avatar"
                        width={96}
                        height={96}
                        unoptimized
                        className="w-24 h-24 rounded-full object-cover border-4 border-white shadow-md"
                      />
                    ) : (
                      <div className="w-24 h-24 rounded-full bg-purple-100 border-4 border-white shadow-md flex items-center justify-center">
                        <User className="w-9 h-9 text-purple-600" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-[#1e1b4b]/50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Camera className="w-6 h-6 text-white" />
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-white/90 border border-purple-300 hover:bg-purple-50 text-[11px] font-black text-purple-900 inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Upload className="w-3 h-3" />
                    <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
                  </button>
                </div>

                <div className="flex-1 text-center sm:text-left space-y-2.5 min-w-0">
                  <div>
                    <h3 className="text-xl font-black text-[#1e1b4b] truncate">
                      {formData.name || 'No Name Set'}
                    </h3>
                    <p className="text-xs font-semibold text-purple-950/70 truncate">
                      {formData.email}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                    <span className="inline-flex px-3 py-1 bg-purple-700/12 border border-purple-500/25 text-purple-900 text-[10px] font-black rounded-full uppercase tracking-wider">
                      Role: {userRole || 'MEMBER'}
                    </span>
                    <span className="inline-flex px-3 py-1 bg-white/85 border border-purple-200 text-[#1e1b4b] text-[10px] font-black rounded-full uppercase tracking-wider">
                      Org: {orgName}
                    </span>
                  </div>
                </div>

                <div className="crystal-glass-box rounded-2xl p-3 flex flex-col items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-black text-purple-950/65 uppercase">
                    Theme
                  </span>
                  <button
                    type="button"
                    onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                    className="p-2.5 rounded-xl bg-white border border-purple-200 text-purple-900 shadow-sm hover:border-purple-500 transition-colors"
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-4 h-4 text-amber-500" />
                    ) : (
                      <Moon className="w-4 h-4 text-purple-700" />
                    )}
                  </button>
                </div>
              </div>

              {/* Curved Form Card */}
              <div className="crystal-glass-box rounded-3xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-black text-purple-950/70 uppercase tracking-wider">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-700/60" />
                    <input
                      name="name"
                      value={formData.name}
                      onChange={handleChange}
                      placeholder="Enter your full name"
                      className="w-full bg-white/90 border border-purple-200 text-[#1e1b4b] text-xs font-bold rounded-xl pl-9 pr-3 py-2.5 focus:border-purple-600 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-black text-purple-950/70 uppercase tracking-wider">
                    Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-700/60" />
                    <input
                      name="phone"
                      value={formData.phone}
                      onChange={handleChange}
                      placeholder="+977 98..."
                      className="w-full bg-white/90 border border-purple-200 text-[#1e1b4b] text-xs font-bold rounded-xl pl-9 pr-3 py-2.5 focus:border-purple-600 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-black text-purple-950/70 uppercase tracking-wider">
                    Job Title / Designation
                  </label>
                  <div className="relative">
                    <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-700/60" />
                    <input
                      name="jobTitle"
                      placeholder="e.g. Administrator, Manager..."
                      value={formData.jobTitle}
                      onChange={handleChange}
                      className="w-full bg-white/90 border border-purple-200 text-[#1e1b4b] text-xs font-bold rounded-xl pl-9 pr-3 py-2.5 focus:border-purple-600 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-black text-purple-950/70 uppercase tracking-wider">
                    Department / Office
                  </label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-700/60" />
                    <input
                      name="department"
                      placeholder="e.g. Operations, Support..."
                      value={formData.department}
                      onChange={handleChange}
                      className="w-full bg-white/90 border border-purple-200 text-[#1e1b4b] text-xs font-bold rounded-xl pl-9 pr-3 py-2.5 focus:border-purple-600 outline-none"
                    />
                  </div>
                </div>

                <div className="md:col-span-2 space-y-1">
                  <label className="text-[11px] font-black text-purple-950/70 uppercase tracking-wider">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-700/60" />
                    <input
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleChange}
                      className="w-full bg-white/90 border border-purple-200 text-[#1e1b4b] text-xs font-bold rounded-xl pl-9 pr-3 py-2.5 focus:border-purple-600 outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-black text-xs transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
                </button>

                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    onClick={onClose}
                    className="bg-white/85 border border-purple-200 hover:bg-purple-50 text-purple-900 font-black text-xs px-5 rounded-2xl"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={loading || uploadingPhoto}
                    className="bg-gradient-to-r from-purple-700 to-violet-700 hover:opacity-95 text-white font-black text-xs px-6 rounded-2xl shadow-lg"
                  >
                    {loading ? 'Saving...' : 'Save Profile Changes'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
