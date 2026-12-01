'use client';

import React from 'react';
import { VisitorNavbar } from '@/components/public/VisitorNavbar';
import { OfficialTrialFormContent } from '@/components/public/OfficialTrialModal';
import { NexusCopyrightFooter } from '@/components/layout/NexusCopyrightFooter';

export default function FreeTrialPage() {
  return (
    <div className="min-h-screen text-[#1e1b4b] font-sans selection:bg-purple-500/25 flex flex-col">
      <VisitorNavbar />

      <main className="flex-1 pt-28 pb-16 px-4 sm:px-6 lg:px-8 max-w-4xl w-full mx-auto">
        <div className="glass-frosted-card rounded-[2rem] border border-white/85 shadow-[0_28px_60px_-15px_rgba(76,29,149,0.28)] overflow-hidden">
          <OfficialTrialFormContent embedded mode="FREE_TRIAL" />
        </div>
      </main>

      <NexusCopyrightFooter variant="public" />
    </div>
  );
}
