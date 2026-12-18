'use client';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  PhoneCall,
  PhoneOutgoing,
  MessageSquare,
  Plus,
  User,
  X,
  Zap,
} from 'lucide-react';
import { UserProfileModal, type ProfileSummaryUpdate } from '@/components/profile/UserProfileModal';

export interface HeaderUserInfo {
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
  role?: string | null;
  jobTitle?: string | null;
  department?: string | null;
}

function formatRoleLabel(role?: string | null): string {
  if (!role) return 'Member';
  if (role === 'ORGANIZATION_ADMIN' || role === 'ORG_ADMIN') return 'Administrator';
  if (role === 'SUPER_ADMIN') return 'Super Admin';
  return role
    .toLowerCase()
    .split('_')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}

export const HeaderCreditBar = ({ initialUser }: { initialUser?: HeaderUserInfo }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [balance, setBalance] = useState({
    remainingMinutes: 0,
    walletBalanceNpr: 0,
    commerceMinutes: 0,
    ratePerMinute: 8,
  });
  const [profile, setProfile] = useState<HeaderUserInfo>(() => initialUser || {});

  useEffect(() => {
    const safeFetchJson = (url: string) =>
      fetch(url, { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null);

    Promise.all([
      safeFetchJson('/api/org/billing/plan-request'),
      safeFetchJson('/api/org/omnichannel/status'),
      safeFetchJson('/api/user/profile'),
    ])
      .then(([billingData, statusData, profileData]) => {
        setBalance({
          walletBalanceNpr: 0,
          remainingMinutes: Number(billingData?.remainingMinutes) || 0,
          commerceMinutes: Number(statusData?.commerceMinutes ?? billingData?.org?.commerceMinutes) || 0,
          ratePerMinute: Number(billingData?.ratePerMinute) || 8,
        });
        if (profileData && !profileData.error) {
          setProfile((prev) => ({
            ...prev,
            name: profileData.name ?? prev.name,
            email: profileData.email ?? prev.email,
            avatarUrl: profileData.avatarUrl ?? prev.avatarUrl,
            role: profileData.role ?? prev.role,
            jobTitle: profileData.jobTitle ?? prev.jobTitle,
            department: profileData.department ?? prev.department,
          }));
        }
      })
      .catch((err) => console.error('Error fetching balance:', err));
  }, []);

  useEffect(() => {
    const onProfileUpdated = (event: Event) => {
      const detail = (event as CustomEvent<ProfileSummaryUpdate>).detail;
      if (!detail) return;
      setProfile((prev) => ({
        ...prev,
        ...(detail.name !== undefined ? { name: detail.name } : {}),
        ...(detail.avatarUrl !== undefined ? { avatarUrl: detail.avatarUrl } : {}),
        ...(detail.jobTitle !== undefined ? { jobTitle: detail.jobTitle } : {}),
        ...(detail.department !== undefined ? { department: detail.department } : {}),
        ...(detail.role !== undefined ? { role: detail.role } : {}),
      }));
    };
    window.addEventListener('nexus:profile-updated', onProfileUpdated);
    return () => window.removeEventListener('nexus:profile-updated', onProfileUpdated);
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen]);

  useEffect(() => {
    (window as unknown as { openRechargeModal?: () => void }).openRechargeModal = () =>
      setIsModalOpen(true);
    return () => {
      delete (window as unknown as { openRechargeModal?: () => void }).openRechargeModal;
    };
  }, []);

  const displayName =
    profile.name?.trim() || profile.email?.split('@')[0] || 'User Account';
  const categoryPrimary = profile.jobTitle?.trim() || formatRoleLabel(profile.role);
  const categoryLabel =
    profile.department?.trim() &&
    profile.department.trim().toLowerCase() !== categoryPrimary.toLowerCase()
      ? `${categoryPrimary} • ${profile.department.trim()}`
      : categoryPrimary;

  return (
    <>
      <div className="mt-16 md:mt-0 h-16 w-full glass-frosted-topbar flex items-center justify-between px-4 sm:px-6 shrink-0 relative z-40 transition-colors gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="hidden lg:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-900/10 dark:bg-white/10 border border-purple-700/15 dark:border-white/15 text-[11px] font-bold uppercase tracking-wider text-purple-950 dark:text-purple-200 shrink-0">
            Voice Hub
          </span>
          <h2 className="text-[#1e1b4b] dark:text-white font-bold text-base sm:text-lg hidden xl:block truncate">
            Analytics &amp; Operations
          </h2>
          <Link
            href="/capabilities/ai-cold-calling"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-extrabold shadow-sm hover:scale-[1.02] transition-transform shrink-0"
          >
            <PhoneOutgoing className="w-3.5 h-3.5" />
            <span>AI Cold Calling</span>
          </Link>
        </div>

        {/* Credits/Top Up positioned beside (above Call Flow actions), User Profile + Category at top-right corner */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-3.5 bg-white/70 dark:bg-slate-900/60 border border-white/80 dark:border-white/15 rounded-2xl px-3.5 py-1.5 h-10 shadow-sm">
            <div
              title={`Voice Balance: ${balance.remainingMinutes.toLocaleString()} min (Rs ${(balance.remainingMinutes * balance.ratePerMinute).toLocaleString()})`}
              className="flex items-center gap-2 border-r border-purple-900/10 dark:border-white/10 pr-3.5"
            >
              <PhoneCall className="w-4 h-4 text-purple-700 dark:text-purple-300" />
              <div className="flex flex-col">
                <span className="text-[10px] text-purple-950/65 dark:text-slate-400 font-bold uppercase leading-tight">
                  Voice Balance
                </span>
                <span className="text-sm font-black text-[#1e1b4b] dark:text-white leading-tight">
                  {balance.remainingMinutes.toLocaleString()}{' '}
                  <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300">
                    (Rs {(balance.remainingMinutes * balance.ratePerMinute).toLocaleString()})
                  </span>
                </span>
              </div>
            </div>

            <div
              title={`Message Balance: ${balance.commerceMinutes.toLocaleString()} min (Rs ${(balance.commerceMinutes * balance.ratePerMinute).toLocaleString()})`}
              className="flex items-center gap-2"
            >
              <MessageSquare className="w-4 h-4 text-sky-600 dark:text-sky-300" />
              <div className="flex flex-col">
                <span className="text-[10px] text-purple-950/65 dark:text-slate-400 font-bold uppercase leading-tight">
                  Message Balance
                </span>
                <span className="text-sm font-black text-[#1e1b4b] dark:text-white leading-tight">
                  {balance.commerceMinutes.toLocaleString()}{' '}
                  <span className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                    (Rs {(balance.commerceMinutes * balance.ratePerMinute).toLocaleString()})
                  </span>
                </span>
              </div>
            </div>
          </div>

          <button
            id="topup-btn"
            onClick={() => setIsModalOpen(true)}
            aria-haspopup="dialog"
            className="bg-gradient-to-r from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 text-white h-10 px-3.5 sm:px-4 rounded-2xl flex items-center gap-1.5 font-bold text-xs shadow-[0_8px_20px_-6px_rgba(109,40,217,0.55)] transition-all shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Top Up</span>
          </button>

          {/* Top-Right Corner User Profile & Category Pill */}
          <button
            id="header-profile-btn"
            type="button"
            onClick={() => setIsProfileOpen(true)}
            aria-label="Open User Profile and Sign Out"
            title="View Profile Settings & Sign Out"
            className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-2xl bg-white/80 dark:bg-slate-900/70 hover:bg-white dark:hover:bg-slate-800 border border-purple-200/80 dark:border-white/15 shadow-sm transition-all cursor-pointer shrink-0 max-w-[230px]"
          >
            {profile.avatarUrl ? (
              <Image
                src={profile.avatarUrl}
                alt={displayName}
                width={36}
                height={36}
                unoptimized
                className="w-9 h-9 rounded-full object-cover border-2 border-purple-200 dark:border-purple-500/40 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-700 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <User className="w-4 h-4" />
              </div>
            )}

            <div className="hidden sm:flex flex-col items-start text-left min-w-0">
              <span className="text-xs font-extrabold text-[#1e1b4b] dark:text-white leading-tight truncate max-w-[140px]">
                {displayName}
              </span>
              <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 leading-tight truncate max-w-[140px]">
                {categoryLabel}
              </span>
            </div>

            <ChevronDown className="w-3.5 h-3.5 text-purple-900/60 dark:text-slate-300 hidden sm:block shrink-0" />
          </button>
        </div>
      </div>

      {isProfileOpen && (
        <UserProfileModal
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          onUpdated={(updated) =>
            setProfile((prev) => ({
              ...prev,
              ...updated,
            }))
          }
        />
      )}

      {/* Top Up Modal Overlay */}
      <AnimatePresence>
        {isModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-purple-950/35 backdrop-blur-md"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsModalOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="top-up-unavailable-title"
              className="glass-frosted-card rounded-3xl w-full max-w-md overflow-hidden"
            >
              <div className="p-6 border-b border-purple-900/10 dark:border-white/10 flex justify-between items-center bg-white/35 dark:bg-slate-800/30">
                <h3 id="top-up-unavailable-title" className="text-lg font-bold text-[#1e1b4b] dark:text-white flex items-center gap-2">
                  <Zap className="w-5 h-5 text-purple-700 dark:text-purple-400" /> Top Up Not Available
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close"
                  className="text-purple-900/60 hover:text-purple-950 dark:text-slate-400 dark:hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                <p className="text-sm leading-relaxed text-purple-950/75 dark:text-slate-300">
                  Credit top-ups are currently unavailable. No credits will be added. Please contact support for assistance.
                </p>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="w-full py-3 rounded-xl bg-purple-700 hover:bg-purple-600 text-white font-bold text-sm transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
