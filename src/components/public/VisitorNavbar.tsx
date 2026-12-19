'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Bot,
  ChevronDown,
  Headphones,
  Layers,
  Menu,
  MessageSquare,
  PhoneCall,
  PhoneOutgoing,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import {
  PRODUCT_MENU_GROUPS,
  RESOURCE_MENU_ITEMS,
  SOLUTION_TABS,
} from '@/lib/public/catalog';
import { OfficialTrialDialog } from './OfficialTrialModal';
import { SignInDialog } from './SignInDialog';
import { VisitorConciergeWidget } from './VisitorConciergeWidget';

type MenuKey = 'products' | 'solutions' | 'resources' | null;

const GROUP_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'business-phone': PhoneCall,
  'voice-agents': Bot,
  'cold-calling': PhoneOutgoing,
  omnichannel: MessageSquare,
  'crm-360': Users,
  'call-flow': Workflow,
};

export function VisitorNavbar({
  externalModalOpen,
  externalModalMode,
  onClearExternalModal,
  initialSignInError,
}: {
  externalModalOpen?: boolean;
  externalModalMode?: 'FREE_TRIAL' | 'DEMO';
  onClearExternalModal?: () => void;
  initialSignInError?: string | null;
}) {
  const navRef = useRef<HTMLElement>(null);
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [activeProductGroupId, setActiveProductGroupId] = useState<string>(
    PRODUCT_MENU_GROUPS[0].id
  );
  const [activeSolutionTabId, setActiveSolutionTabId] = useState<
    'by-need' | 'by-use-case' | 'industry'
  >('by-need');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [trialModalOpen, setTrialModalOpen] = useState(false);
  const [trialMode, setTrialMode] = useState<'FREE_TRIAL' | 'DEMO'>('FREE_TRIAL');
  const [signInOpen, setSignInOpen] = useState(Boolean(initialSignInError));

  const effectiveModalOpen = externalModalOpen || trialModalOpen;
  const effectiveModalMode = externalModalOpen ? externalModalMode || 'FREE_TRIAL' : trialMode;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  const activeProductGroup =
    PRODUCT_MENU_GROUPS.find((g) => g.id === activeProductGroupId) || PRODUCT_MENU_GROUPS[0];
  const activeSolutionTab =
    SOLUTION_TABS.find((t) => t.id === activeSolutionTabId) || SOLUTION_TABS[0];

  const openTrialDialog = (mode: 'FREE_TRIAL' | 'DEMO') => {
    setOpenMenu(null);
    setMobileOpen(false);
    setTrialMode(mode);
    setTrialModalOpen(true);
  };

  const closeTrialDialog = () => {
    setTrialModalOpen(false);
    onClearExternalModal?.();
  };

  return (
    <>
      <nav ref={navRef} className="fixed top-0 left-0 right-0 z-50 glass-frosted-topbar">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <Link
            href="/"
            onClick={() => setOpenMenu(null)}
            className="flex items-center gap-2.5 shrink-0"
          >
            <img
              src="/images/nexus-logo.jpg"
              alt="Nexus AI Call"
              className="h-10 w-10 rounded-full object-cover shadow-[0_6px_16px_-4px_rgba(109,40,217,0.5)] ring-1 ring-purple-300/60"
            />
            <span className="font-black text-xl tracking-tight text-[#1e1b4b]">Nexus</span>
          </Link>

          {/* Desktop Primary Mega-Menu Triggers */}
          <div className="hidden lg:flex items-center gap-1 text-sm font-bold text-[#1e1b4b]">
            <button
              type="button"
              aria-expanded={openMenu === 'products'}
              onClick={() => setOpenMenu(openMenu === 'products' ? null : 'products')}
              className={`relative px-3.5 py-2 rounded-xl inline-flex items-center gap-1 transition-colors ${
                openMenu === 'products'
                  ? 'bg-purple-700/12 text-purple-800'
                  : 'hover:bg-white/60 text-[#1e1b4b]'
              }`}
            >
              <span className="absolute -top-1.5 left-3 px-1.5 py-0.2 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[9px] font-black uppercase tracking-wider shadow-sm">
                NEW
              </span>
              <span>Products</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openMenu === 'products' ? 'rotate-180 text-purple-700' : ''
                }`}
              />
            </button>

            <button
              type="button"
              aria-expanded={openMenu === 'solutions'}
              onClick={() => setOpenMenu(openMenu === 'solutions' ? null : 'solutions')}
              className={`px-3.5 py-2 rounded-xl inline-flex items-center gap-1 transition-colors ${
                openMenu === 'solutions'
                  ? 'bg-purple-700/12 text-purple-800'
                  : 'hover:bg-white/60 text-[#1e1b4b]'
              }`}
            >
              <span>Solutions</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openMenu === 'solutions' ? 'rotate-180 text-purple-700' : ''
                }`}
              />
            </button>

            <button
              type="button"
              aria-expanded={openMenu === 'resources'}
              onClick={() => setOpenMenu(openMenu === 'resources' ? null : 'resources')}
              className={`px-3.5 py-2 rounded-xl inline-flex items-center gap-1 transition-colors ${
                openMenu === 'resources'
                  ? 'bg-purple-700/12 text-purple-800'
                  : 'hover:bg-white/60 text-[#1e1b4b]'
              }`}
            >
              <span>Resources</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openMenu === 'resources' ? 'rotate-180 text-purple-700' : ''
                }`}
              />
            </button>

            <Link
              href="/integrations"
              onClick={() => setOpenMenu(null)}
              className="px-3.5 py-2 rounded-xl hover:bg-white/60 text-[#1e1b4b] transition-colors"
            >
              Integrations
            </Link>

            <Link
              href="/pricing"
              onClick={() => setOpenMenu(null)}
              className="px-3.5 py-2 rounded-xl hover:bg-white/60 text-[#1e1b4b] transition-colors"
            >
              Pricing
            </Link>
          </div>

          {/* Right Compact Actions: Sign In + Book a Demo + Start Free Trial */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setSignInOpen(true);
              }}
              className="px-3.5 py-2 rounded-full text-xs font-extrabold text-purple-950/80 hover:text-purple-900 hover:bg-white/70 border border-purple-300/40 transition-colors"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => openTrialDialog('DEMO')}
              className="px-4 py-2 rounded-full bg-white/75 hover:bg-white border border-purple-300/60 text-xs font-extrabold text-[#1e1b4b] transition-colors shadow-sm"
            >
              Book a Demo
            </button>
            <button
              type="button"
              onClick={() => openTrialDialog('FREE_TRIAL')}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 text-white text-xs font-black shadow-[0_6px_18px_-4px_rgba(109,40,217,0.5)] transition-transform hover:scale-[1.02]"
            >
              Start Free Trial
            </button>
          </div>

          {/* Mobile Hamburger + Compact Login */}
          <div className="flex lg:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => setSignInOpen(true)}
              className="px-3 py-1.5 rounded-full text-xs font-bold bg-white/75 border border-purple-300/50 text-[#1e1b4b]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle Navigation"
              className="p-2 rounded-xl bg-white/75 border border-purple-300/50 text-[#1e1b4b]"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Interactive Frosted Mega-Menu Overlay */}
        {openMenu && (
          <div className="hidden lg:block max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-4 pt-1">
            <div className="glass-frosted-card rounded-3xl overflow-hidden border border-white/85 shadow-[0_28px_60px_-15px_rgba(46,16,101,0.3)]">
              {openMenu === 'products' && (
                <div className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-black uppercase tracking-widest text-purple-950/75">
                      Products
                    </span>
                    <span className="text-[11px] font-bold text-purple-900/65">
                      Click any product or capability to explore full details
                    </span>
                  </div>

                  <div className="grid grid-cols-12 gap-6">
                    {/* Left Product Categories */}
                    <div className="col-span-4 space-y-1.5">
                      {PRODUCT_MENU_GROUPS.map((group) => {
                        const Icon = GROUP_ICONS[group.id] || Layers;
                        const isActive = group.id === activeProductGroup.id;
                        return (
                          <button
                            key={group.id}
                            type="button"
                            onMouseEnter={() => setActiveProductGroupId(group.id)}
                            onClick={() => setActiveProductGroupId(group.id)}
                            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-left transition-all ${
                              isActive
                                ? 'bg-purple-700/12 border border-purple-500/25 shadow-sm'
                                : 'hover:bg-white/60 border border-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-700 to-violet-700 text-white flex items-center justify-center shrink-0 shadow-sm">
                                <Icon className="w-4 h-4" />
                              </span>
                              <span className="text-xs sm:text-sm font-bold text-[#1e1b4b]">
                                {group.label}
                              </span>
                              {group.badge && (
                                <span className="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 text-white text-[9px] font-black uppercase">
                                  {group.badge}
                                </span>
                              )}
                            </div>
                            <ArrowRight
                              className={`w-4 h-4 ${
                                isActive ? 'text-purple-700' : 'text-purple-900/35'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>

                    {/* Right Active Product Feature Grid */}
                    <div className="col-span-8 rounded-2xl bg-white/60 border border-white/85 p-5">
                      <Link
                        href={`/products/${activeProductGroup.slug}`}
                        onClick={() => setOpenMenu(null)}
                        className="flex items-center justify-between p-4 rounded-2xl bg-white/85 border border-purple-200/70 hover:border-purple-400 transition-colors mb-4 group"
                      >
                        <div>
                          <h3 className="text-base font-black text-[#1e1b4b] group-hover:text-purple-700 transition-colors">
                            {activeProductGroup.label}
                          </h3>
                          <p className="text-xs font-medium text-purple-950/70 mt-0.5">
                            {activeProductGroup.summary}
                          </p>
                        </div>
                        <ArrowRight className="w-5 h-5 text-purple-700 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                      </Link>

                      <div className="grid grid-cols-2 gap-3">
                        {activeProductGroup.items.map((item) => (
                          <Link
                            key={item.title}
                            href={`/products/${item.slug}`}
                            onClick={() => setOpenMenu(null)}
                            className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-white/80 transition-colors group"
                          >
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-700 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                              <Sparkles className="w-3.5 h-3.5" />
                            </span>
                            <div>
                              <div className="text-xs font-extrabold text-[#1e1b4b] group-hover:text-purple-700">
                                {item.title}
                              </div>
                              <div className="text-[11px] font-medium text-purple-950/65 leading-snug">
                                {item.desc}
                              </div>
                            </div>
                          </Link>
                        ))}
                        <Link
                          href={`/products/${activeProductGroup.slug}`}
                          onClick={() => setOpenMenu(null)}
                          className="flex items-center gap-2 p-2.5 rounded-xl text-xs font-black text-purple-800 hover:underline"
                        >
                          All Features &amp; Details »
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {openMenu === 'solutions' && (
                <div className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-black uppercase tracking-widest text-purple-950/75">
                      Solutions
                    </span>
                    <span className="text-[11px] font-bold text-purple-900/65">
                      Tailored voice &amp; CRM workflows by need, use case, and industry
                    </span>
                  </div>

                  <div className="grid grid-cols-12 gap-6">
                    {/* Left Solution Tabs: By Need, By Use Case, Industry */}
                    <div className="col-span-4 space-y-1.5">
                      {SOLUTION_TABS.map((tab) => {
                        const isActive = tab.id === activeSolutionTab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onMouseEnter={() => setActiveSolutionTabId(tab.id)}
                            onClick={() => setActiveSolutionTabId(tab.id)}
                            className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-bold text-left transition-all ${
                              isActive
                                ? 'bg-purple-700/12 border border-purple-500/25 text-purple-900 shadow-sm'
                                : 'hover:bg-white/60 text-[#1e1b4b]'
                            }`}
                          >
                            <span>{tab.label}</span>
                            <ArrowRight
                              className={`w-4 h-4 ${
                                isActive ? 'text-purple-700' : 'text-purple-900/35'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>

                    {/* Right Tab Items */}
                    <div className="col-span-8 rounded-2xl bg-white/60 border border-white/85 p-5 grid grid-cols-2 gap-3">
                      {activeSolutionTab.items.map((item) => (
                        <Link
                          key={item.title}
                          href={`/products/${item.slug}`}
                          onClick={() => setOpenMenu(null)}
                          className="flex items-start gap-3 p-3 rounded-2xl hover:bg-white/85 border border-transparent hover:border-purple-200/70 transition-all group"
                        >
                          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-700 to-violet-700 text-white flex items-center justify-center shrink-0">
                            <Headphones className="w-4 h-4" />
                          </span>
                          <div>
                            <div className="text-xs font-extrabold text-[#1e1b4b] group-hover:text-purple-700">
                              {item.title}
                            </div>
                            <div className="text-[11px] font-medium text-purple-950/65 leading-snug">
                              {item.desc}
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {openMenu === 'resources' && (
                <div className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-black uppercase tracking-widest text-purple-950/75">
                      Resources &amp; Playbooks
                    </span>
                    <span className="text-[11px] font-bold text-purple-900/65">
                      Interactive guides for operational teams — zero technical jargon
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    {RESOURCE_MENU_ITEMS.map((item) => (
                      <Link
                        key={item.title}
                        href={`/products/${item.slug}`}
                        onClick={() => setOpenMenu(null)}
                        className="flex items-start gap-3.5 p-4 rounded-2xl bg-white/65 hover:bg-white/90 border border-white/85 transition-all group"
                      >
                        <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-700 to-violet-700 text-white flex items-center justify-center shrink-0">
                          <BookOpen className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-sm font-black text-[#1e1b4b] group-hover:text-purple-700">
                            {item.title}
                          </div>
                          <div className="text-xs font-medium text-purple-950/65 mt-0.5">
                            {item.desc}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Bottom CTA Strip Inside Every Mega-Menu */}
              <div className="bg-gradient-to-r from-[#2e1065] via-[#3b1578] to-[#1e1b4b] px-6 py-3.5 flex items-center justify-between text-white">
                <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
                  <ShieldCheck className="w-4 h-4 text-purple-300 shrink-0" />
                  <span>
                    <strong className="font-black">Let&apos;s talk!</strong> Empower your
                    organization with Nexus Voice AI &amp; Customer 360° tools.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openTrialDialog('DEMO')}
                  className="px-4 py-1.5 rounded-full bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-xs font-black text-white shadow-md shrink-0"
                >
                  Book a Demo
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Menu Drawer */}
        {mobileOpen && (
          <div className="lg:hidden glass-frosted-card mx-3 mb-3 rounded-2xl p-4 space-y-3 border border-white/80 max-h-[80vh] overflow-y-auto">
            <div className="space-y-1">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-purple-950/60 px-2">
                Products
              </div>
              {PRODUCT_MENU_GROUPS.map((g) => (
                <Link
                  key={g.id}
                  href={`/products/${g.slug}`}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/60 text-xs font-bold text-[#1e1b4b]"
                >
                  <span>{g.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-purple-700" />
                </Link>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-purple-900/10">
              <Link
                href="/integrations"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 rounded-xl bg-white/70 text-xs font-bold text-center text-[#1e1b4b]"
              >
                Integrations
              </Link>
              <Link
                href="/pricing"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 rounded-xl bg-white/70 text-xs font-bold text-center text-[#1e1b4b]"
              >
                Pricing
              </Link>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => openTrialDialog('FREE_TRIAL')}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-black"
              >
                Start Free Trial (Official B2B)
              </button>
              <button
                type="button"
                onClick={() => openTrialDialog('DEMO')}
                className="w-full py-2.5 rounded-xl bg-white/80 border border-purple-300/60 text-xs font-bold text-[#1e1b4b]"
              >
                Book a Demo
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* Accessible Native <dialog> Modal for Start Free Trial & Book a Demo */}
      <OfficialTrialDialog
        open={effectiveModalOpen}
        mode={effectiveModalMode}
        onClose={closeTrialDialog}
        onOpenSignIn={() => setSignInOpen(true)}
      />

      {/* Accessible Native <dialog> Modal for Existing-User Sign In */}
      <SignInDialog
        open={signInOpen}
        initialError={initialSignInError}
        onClose={() => setSignInOpen(false)}
        onOpenTrial={() => openTrialDialog('FREE_TRIAL')}
      />

      {/* Floating Bottom-Right AI Voice & Chat Concierge (Google Cloud AI Connected) */}
      <VisitorConciergeWidget />
    </>
  );
}
