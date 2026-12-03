'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Phone,
  PhoneOutgoing,
  Users,
  BarChart3,
  CreditCard,
  MessageSquare,
  Database,
  LogOut,
  UserCircle,
  Workflow,
  Zap,
  Lock,
  UserPlus,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import { UserProfileModal } from '@/components/profile/UserProfileModal';

const MAIN_MODULES = [
  { id: 'dashboard', icon: BarChart3, label: 'Dashboard', href: '/capabilities/dashboard' },
  { id: 'pipeline', icon: Workflow, label: 'AI Pipeline Builder', href: '/capabilities/pipeline' },
  { id: 'cold-calling', icon: PhoneOutgoing, label: 'AI Cold Calling', href: '/capabilities/ai-cold-calling' },
  {
    id: 'crm',
    icon: Users,
    label: 'Customer CRM',
    subItems: [
      { label: 'Activity', href: '/capabilities/customer-crm?view=activity' },
      { label: 'Reminder', href: '/capabilities/customer-crm?view=reminder' },
      { label: 'Stay in Touch', href: '/capabilities/customer-crm?view=stay-in-touch' },
      { label: 'Tickets', href: '/capabilities/customer-crm?view=tickets' },
      { label: 'Transactions', href: '/capabilities/customer-crm?view=transactions' },
    ],
  },
  {
    id: 'telephony',
    icon: Phone,
    label: 'Telephony',
    subItems: [
      { label: 'AI PBX System', href: '/capabilities/ai-pbx' },
      { label: 'AI Receptionist', href: '/capabilities/ai-receptionist' },
      { label: 'Extensions', href: '/capabilities/extensions' },
      { label: 'Visual Voicemail', href: '/capabilities/voicemail' },
      { label: 'Transfers & Routing', href: '/capabilities/transfers' },
      { label: '3-Way Calling', href: '/capabilities/three-way-calling' },
    ],
  },
  {
    id: 'campaigns',
    icon: Zap,
    label: 'Campaigns',
    subItems: [
      { label: 'Voice Broadcasting', href: '/capabilities/voice-broadcasting' },
      { label: 'Smart Dialer', href: '/capabilities/smart-dialer' },
      { label: 'Campaign Manager', href: '/capabilities/campaigns' },
    ],
  },
  {
    id: 'omnichannel',
    icon: MessageSquare,
    label: 'Omnichannel',
    subItems: [
      { label: 'Website AI Chatbot', href: '/capabilities/website-chatbot' },
      { label: 'Social Commerce', href: '/social-commerce/integrations' },
      { label: 'Unified Inbox', href: '/social-commerce/inbox' },
      { label: 'Orders', href: '/social-commerce/orders' },
    ],
  },
  { id: 'knowledge', icon: Database, label: 'Knowledge Base', href: '/capabilities/knowledge-base' },
  { id: 'team', icon: UserPlus, label: 'Colleagues', href: '/team', adminOnly: true },
  { id: 'billing', icon: CreditCard, label: 'Billing', href: '/billing' },
];

const MODULE_ENTITLEMENT_BY_ID: Record<string, string[]> = {
  pipeline: ['call_flow'],
  'cold-calling': ['ai_cold_calling'],
  crm: ['customer_crm'],
  telephony: ['ai_pbx', 'ai_receptionist', 'office_extensions'],
  campaigns: ['ai_pbx', 'ai_cold_calling'],
  omnichannel: ['website_chatbot', 'omnichannel'],
};

const SUB_ENTITLEMENT_BY_PATH: Record<string, string> = {
  '/capabilities/pipeline': 'call_flow',
  '/capabilities/ai-cold-calling': 'ai_cold_calling',
  '/capabilities/customer-crm': 'customer_crm',
  '/capabilities/ai-pbx': 'ai_pbx',
  '/capabilities/ai-receptionist': 'ai_receptionist',
  '/capabilities/extensions': 'office_extensions',
  '/capabilities/voicemail': 'office_extensions',
  '/capabilities/transfers': 'ai_receptionist',
  '/capabilities/three-way-calling': 'office_extensions',
  '/capabilities/voice-broadcasting': 'ai_pbx',
  '/capabilities/smart-dialer': 'ai_cold_calling',
  '/capabilities/campaigns': 'ai_cold_calling',
  '/capabilities/website-chatbot': 'website_chatbot',
  '/social-commerce/integrations': 'omnichannel',
  '/social-commerce/inbox': 'omnichannel',
  '/social-commerce/orders': 'omnichannel',
};

function DualSidebarInner({ role }: { role?: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const searchStr = searchParams.toString();
  const fullPath = searchStr ? `${pathname}?${searchStr}` : pathname;

  const isOrgAdmin = role === 'ORGANIZATION_ADMIN' || role === 'SUPER_ADMIN' || role === 'ORG_ADMIN';
  const visibleModules = MAIN_MODULES.filter((m) => !('adminOnly' in m && m.adminOnly) || isOrgAdmin);

  const matchedModule =
    visibleModules.find(
      (m) =>
        pathname.startsWith(m.href || 'INVALID') ||
        m.subItems?.some((sub) => pathname.startsWith(sub.href.split('?')[0]))
    ) || visibleModules[0];

  const [manualModuleId, setManualModuleId] = useState<string | null>(null);
  const [prevPathname, setPrevPathname] = useState(fullPath);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isOpenMobile, setIsOpenMobile] = useState(false);
  const [unlockedModules, setUnlockedModules] = useState<string[] | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/org/billing/plan-request', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          entitlements?: { strictLock?: boolean; unlockedModules?: string[] };
          userAccess?: { role?: string; restrictModules?: boolean; allowedModules?: string[] };
        };
        if (!active) return;

        const orgStrict = Boolean(data.entitlements?.strictLock);
        const orgUnlocked = data.entitlements?.unlockedModules ?? [];
        const userRestricted =
          Boolean(data.userAccess?.restrictModules) &&
          data.userAccess?.role !== 'ORGANIZATION_ADMIN' &&
          data.userAccess?.role !== 'SUPER_ADMIN';
        const userAllowed = data.userAccess?.allowedModules ?? [];

        if (orgStrict && userRestricted) {
          setUnlockedModules(orgUnlocked.filter((slug) => userAllowed.includes(slug)));
        } else if (orgStrict) {
          setUnlockedModules(orgUnlocked);
        } else if (userRestricted) {
          setUnlockedModules(userAllowed);
        } else {
          setUnlockedModules(null);
        }
      } catch {
        // Keep unlockedModules null on transient error
      }
    })();
    return () => {
      active = false;
    };
  }, [pathname]);

  if (prevPathname !== fullPath) {
    setPrevPathname(fullPath);
    setManualModuleId(null);
    setIsOpenMobile(false);
  }

  const activeModule =
    (manualModuleId ? visibleModules.find((m) => m.id === manualModuleId) : null) || matchedModule;

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const handleModuleClick = (module: (typeof MAIN_MODULES)[number]) => {
    setManualModuleId(module.id);
    if (!module.subItems && module.href) {
      router.push(module.href);
      setIsOpenMobile(false);
    }
  };

  return (
    <>
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 glass-sidebar-purple z-50 flex items-center px-4 text-white">
        <button onClick={() => setIsOpenMobile(!isOpenMobile)} className="text-white p-2" aria-label="Toggle Menu">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <Link
          href="/capabilities/dashboard"
          onClick={() => setIsOpenMobile(false)}
          className="font-bold text-xl ml-4 text-white tracking-tight hover:opacity-90 transition-opacity"
        >
          Nexus
        </Link>
      </div>

      {isOpenMobile && (
        <div
          className="md:hidden fixed inset-0 bg-purple-950/40 backdrop-blur-sm z-40"
          onClick={() => setIsOpenMobile(false)}
        />
      )}

      <div
        className={`fixed md:relative top-0 left-0 h-screen glass-sidebar-purple text-white font-sans shrink-0 z-50 flex transition-transform duration-300 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        } pt-16 md:pt-0`}
      >
        {/* Primary Icon Rail */}
        <div className="w-16 flex flex-col items-center py-4 bg-transparent border-r border-white/15 z-20">
          <Link
            href="/capabilities/dashboard"
            prefetch={false}
            aria-label="Open Main Dashboard"
            title="Main Dashboard"
            onClick={() => setManualModuleId('dashboard')}
            className="hidden md:flex w-10 h-10 bg-white/20 hover:bg-white/30 border border-white/35 backdrop-blur-md rounded-xl items-center justify-center text-white font-black text-lg mb-8 shadow-[0_6px_20px_rgba(255,255,255,0.18)] transition-all hover:scale-105 cursor-pointer"
          >
            Nx
          </Link>

          <div className="flex-1 w-full flex flex-col items-center gap-2 mt-4 md:mt-0">
            {visibleModules.map((module) => {
              const Icon = module.icon;
              const isActive = activeModule.id === module.id;
              const reqEntitlements = MODULE_ENTITLEMENT_BY_ID[module.id];
              const isModuleLocked =
                unlockedModules !== null &&
                Array.isArray(reqEntitlements) &&
                !reqEntitlements.some((slug) => unlockedModules.includes(slug));

              return (
                <button
                  key={module.id}
                  onClick={() => handleModuleClick(module)}
                  aria-label={module.label}
                  className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all duration-200 relative group ${
                    isActive
                      ? 'bg-white/22 text-white border border-white/35 shadow-[0_4px_14px_rgba(15,10,40,0.28)]'
                      : 'text-purple-100/75 hover:text-white hover:bg-white/12'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {isModuleLocked ? (
                    <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-300 text-[#1e1b4b] flex items-center justify-center shadow-sm">
                      <Lock className="w-2.5 h-2.5" />
                    </span>
                  ) : module.id === 'cold-calling' ? (
                    <span className="absolute -top-1 -right-1 px-1 py-0.2 rounded-full bg-amber-300 text-[#1e1b4b] text-[8px] font-black leading-tight shadow-sm">
                      AI
                    </span>
                  ) : null}
                  {isActive && (
                    <motion.div
                      layoutId="activeRail"
                      className="absolute left-0 w-1 h-6 bg-white rounded-r-full shadow-[0_0_8px_rgba(255,255,255,0.85)]"
                    />
                  )}

                  <div className="absolute left-14 px-2.5 py-1 bg-[#2e1065]/95 border border-white/20 text-white text-xs font-medium rounded-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-50 shadow-lg">
                    {module.label} {isModuleLocked ? ' (Upgrade)' : ''}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="w-full flex flex-col items-center gap-2 mt-auto">
            <button
              onClick={() => setIsProfileOpen(true)}
              aria-label="User Profile"
              className="w-10 h-10 flex items-center justify-center rounded-xl text-purple-100/80 hover:text-white hover:bg-white/15 transition-colors"
            >
              <UserCircle className="w-5 h-5" />
            </button>
            <button
              onClick={handleSignOut}
              aria-label="Sign Out"
              className="w-10 h-10 flex items-center justify-center rounded-xl text-rose-200 hover:text-white hover:bg-rose-500/30 transition-colors"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Secondary Dynamic Menu */}
        <AnimatePresence mode="wait">
          {activeModule.subItems && activeModule.subItems.length > 0 && (
            <motion.div
              key={activeModule.id}
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 196, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col z-10 relative overflow-hidden overflow-y-auto bg-white/5 border-l border-white/10"
            >
              <div className="p-6 shrink-0 w-48">
                <h2 className="text-xs font-extrabold text-purple-100/90 tracking-widest uppercase">
                  {activeModule.label}
                </h2>
              </div>

              <div className="flex-1 px-4 space-y-1.5 w-48">
                {activeModule.subItems.map((item: { href: string; label: string }) => {
                  const [itemPath, itemQuery] = item.href.split('?');
                  const itemView = itemQuery ? new URLSearchParams(itemQuery).get('view') : null;
                  const currentView = searchParams.get('view');

                  const isActive = itemView
                    ? pathname === itemPath &&
                      (currentView === itemView || (!currentView && activeModule.subItems?.[0]?.href === item.href))
                    : pathname === itemPath;

                  const subModuleSlug = SUB_ENTITLEMENT_BY_PATH[itemPath];
                  const isSubLocked =
                    unlockedModules !== null &&
                    Boolean(subModuleSlug) &&
                    !unlockedModules.includes(subModuleSlug);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={false}
                      onClick={() => setIsOpenMobile(false)}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-white/20 text-white border border-white/25 shadow-sm'
                          : 'text-purple-100/75 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      {isSubLocked && (
                        <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {isProfileOpen && (
        <UserProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
      )}
    </>
  );
}

export const DualSidebar = ({ role }: { role?: string }) => {
  return (
    <Suspense fallback={<div className="w-16 glass-sidebar-purple h-screen shrink-0" />}>
      <DualSidebarInner role={role} />
    </Suspense>
  );
};
