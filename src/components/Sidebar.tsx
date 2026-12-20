'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Phone,
  Users,
  BarChart3,
  Settings2,
  CreditCard,
  Cpu,
  Building2,
  BookOpen,
  MessageSquare,
  Plus,
  Activity,
  Bot,
  Radio,
  Network,
  Contact,
  FileText,
  Layers,
  Hash,
  Mic,
  LogOut,
  UserCircle,
  Package,
} from 'lucide-react';

import { createClient } from '@/utils/supabase/client';
import { UserProfileModal } from '@/components/profile/UserProfileModal';

export const Sidebar = ({ role }: { role?: string }) => {
  const pathname = usePathname();
  const router = useRouter();
  const isSuperAdmin = role === 'SUPER_ADMIN';

  const standardSections = [
    {
      title: 'CALL MANAGE',
      items: [
        { href: '/capabilities/call-management', label: 'Inbound/Outbound', icon: Phone },
        { href: '/capabilities/extensions', label: 'SIP & Extensions', icon: Network },
      ],
    },
    {
      title: 'WHATSAPP CALL',
      items: [{ href: '/capabilities/whatsapp-ai', label: 'WhatsApp AI', icon: MessageSquare }],
    },
    {
      title: 'SOCIAL AI',
      items: [{ href: '/omnichannel', label: 'Social & Commerce', icon: Layers }],
    },
    {
      title: 'CAMPAIGNS',
      items: [
        { href: '/capabilities/voice-broadcasting', label: 'Voice Broadcasting', icon: Radio },
        { href: '/capabilities/campaigns', label: 'Campaign Manager', icon: Phone },
      ],
    },
    {
      title: 'CRM & ANALYTICS',
      items: [
        { href: '/capabilities/customer-crm', label: 'Customer CRM', icon: Contact },
        { href: '/capabilities/call-notes', label: 'Call Notes', icon: FileText },
        { href: '/capabilities/call-tagging', label: 'Call Tagging', icon: Hash },
        { href: '/capabilities/analytics', label: 'Analytics & Insights', icon: BarChart3 },
      ],
    },
    {
      title: 'ADVANCED SETTINGS',
      items: [
        { href: '/capabilities/personalized-messages', label: 'Dynamic TTS', icon: Mic },
        { href: '/capabilities/click-to-call', label: 'Click to Call', icon: Plus },
        { href: '/capabilities/transfers', label: 'Transfers & Routing', icon: Network },
        { href: '/capabilities/ivr-builder', label: 'Multi-Level IVR', icon: Hash },
        { href: '/capabilities/voicemail', label: 'Visual Voicemail', icon: Mic },
        { href: '/billing', label: 'Billing & Usage', icon: CreditCard },
      ],
    },
  ];

  const superAdminSections = [
    {
      title: 'SYSTEM CONFIG',
      items: [
        { href: '/admin', label: 'Dashboard', icon: Activity },
        { href: '/admin/telephony', label: 'Telephony & SIP', icon: Settings2 },
        { href: '/admin/ai-engines', label: 'AI Engines', icon: Cpu },
        { href: '/admin/organizations', label: 'Organizations', icon: Building2 },
        { href: '/admin/omnichannel', label: 'Omnichannel Integrations', icon: Layers },
        { href: '/admin/billing', label: 'Billing & Config', icon: CreditCard },
        { href: '/admin/packages', label: 'Packages', icon: Package },
        { href: '/admin/new-users', label: 'New Users (Approvals)', icon: Users },
      ],
    },
    {
      title: 'GLOBAL MANAGEMENT',
      items: [
        { href: '/admin/ai-agent', label: 'AI Agent & Enquiries', icon: Bot },
        { href: '/admin/knowledge-base', label: 'Global Knowledge Base', icon: BookOpen },
        { href: '/admin/services-master', label: 'Services Master Center', icon: MessageSquare },
        { href: '/admin/monitoring', label: '360° Monitoring', icon: Activity },
        { href: '/admin/call-logs', label: 'Call Logs', icon: Phone },
        { href: '/admin/call-summary', label: 'Call Summary', icon: FileText },
        { href: '/admin/analytics/usage', label: 'Usage Analytics', icon: BarChart3 },
        { href: '/admin/audit-logs', label: 'System Logs', icon: Activity },
      ],
    },
  ];

  const sections = isSuperAdmin ? superAdminSections : standardSections;

  const [isOpenMobile, setIsOpenMobile] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setIsOpenMobile(false);
  }

  return (
    <>
      {/* Mobile Header with Hamburger */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 glass-sidebar-purple z-50 flex items-center px-4 text-white">
        <button onClick={() => setIsOpenMobile(!isOpenMobile)} className="text-white p-2" aria-label="Toggle Menu">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <Link
          href={isSuperAdmin ? '/admin' : '/capabilities/dashboard'}
          onClick={() => setIsOpenMobile(false)}
          className="font-bold text-xl ml-4 text-white tracking-tight hover:opacity-90"
        >
          Nexus {isSuperAdmin ? 'Super' : ''}
        </Link>
      </div>

      {/* Mobile Overlay */}
      {isOpenMobile && (
        <div
          className="md:hidden fixed inset-0 bg-purple-950/40 backdrop-blur-sm z-40"
          onClick={() => setIsOpenMobile(false)}
        />
      )}

      {/* Profile Modal */}
      {isProfileOpen && (
        <UserProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
      )}

      {/* Translucent Deep Purple Frosted Glass Sidebar */}
      <div
        className={`fixed md:relative top-0 left-0 h-screen w-64 glass-sidebar-purple text-white flex flex-col z-50 transition-transform duration-300 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        } pt-16 md:pt-0`}
      >
        <div className="hidden md:block p-6 border-b border-white/15">
          <Link href={isSuperAdmin ? '/admin' : '/capabilities/dashboard'} prefetch={false}>
            <div className="flex items-center gap-3">
              <div className="bg-white/20 border border-white/35 backdrop-blur-md p-2 rounded-xl shadow-[0_6px_20px_rgba(255,255,255,0.16)]">
                <Bot className="h-6 w-6 text-white" />
              </div>
              <span className="font-extrabold text-xl tracking-tight text-white">
                Nexus {isSuperAdmin ? 'Super' : ''}
              </span>
            </div>
          </Link>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden py-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <div className="px-4 space-y-8">
            {sections.map((section, idx) => (
              <div key={idx}>
                <h3 className="px-3 text-[11px] font-bold text-purple-200/75 uppercase tracking-widest mb-3">
                  {section.title}
                </h3>
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname?.startsWith(item.href);

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={false}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group ${
                          isActive
                            ? 'bg-white/20 text-white font-semibold border border-white/30 shadow-[0_6px_18px_rgba(15,10,40,0.24)]'
                            : 'text-purple-100/80 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Icon
                          className={`h-5 w-5 ${
                            isActive ? 'text-white' : 'text-purple-200/75 group-hover:text-white'
                          }`}
                        />
                        <span className="text-sm">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Profile & Logout Footer */}
        <div className="p-4 border-t border-white/15 mt-auto shrink-0">
          <div className="space-y-1">
            <button
              onClick={() => setIsProfileOpen(true)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 text-purple-100/85 hover:text-white hover:bg-white/12"
            >
              <UserCircle className="h-5 w-5 text-purple-200/80" />
              <span className="text-sm">My Profile</span>
            </button>
            <button
              onClick={async () => {
                const supabase = createClient();
                await supabase.auth.signOut();
                router.push('/login');
                router.refresh();
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 text-rose-200 hover:text-white hover:bg-rose-500/30"
            >
              <LogOut className="h-5 w-5 text-rose-300" />
              <span className="text-sm">Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
