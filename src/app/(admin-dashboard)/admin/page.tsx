export const dynamic = 'force-dynamic';
import { requireSuperAdmin } from '@/lib/authorization';
import { prisma } from '@/lib/db';
import { Building2, Activity, Wallet, PhoneCall, Cpu, Network, ShieldCheck } from 'lucide-react';
import { AdminDigitalCostMeter } from '@/components/admin/AdminDigitalCostMeter';

export default async function SuperAdminOverview() {
  await requireSuperAdmin();

  const [orgCount, activeOrgCount, pkgAssignments, billingConfig, aiEngineCount, trunkCount] =
    await Promise.all([
      prisma.organization.count(),
      prisma.organization.count({ where: { isActive: true } }),
      prisma.packageAssignment.findMany(),
      prisma.billingConfig.findFirst(),
      prisma.aIEngineConfig.count({ where: { status: 'ACTIVE' } }),
      prisma.organizationSipTrunk.count({ where: { status: 'ACTIVE' } }),
    ]);

  const totalPurchased = pkgAssignments.reduce((acc, curr) => acc + curr.purchasedMinutes, 0);
  const totalUsed = pkgAssignments.reduce((acc, curr) => acc + curr.usedMinutes, 0);
  const totalRevenue = pkgAssignments.reduce((acc, curr) => acc + curr.packagePrice, 0);

  return (
    <div className="h-full flex flex-col gap-6 pb-10">
      {/* Header */}
      <div className="glass-frosted-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-700/12 border border-purple-700/20 text-[11px] font-bold uppercase tracking-wider text-purple-900 mb-2">
            Super Admin Command
          </span>
          <h1 className="text-3xl font-black text-[#1e1b4b] flex items-center gap-2.5 tracking-tight">
            <Activity className="w-7 h-7 text-purple-700" /> Platform Overview
          </h1>
          <p className="text-sm font-medium text-purple-950/65 mt-1">
            Centralized AI engine, SIP trunk, and tenant capacity monitoring.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-bold">
          <span className="px-3.5 py-2 rounded-2xl bg-white/70 border border-white/90 text-purple-900">
            {aiEngineCount} Active AI Nodes
          </span>
          <span className="px-3.5 py-2 rounded-2xl bg-white/70 border border-white/90 text-purple-900">
            {trunkCount} Active SIP Trunks
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="glass-frosted-card rounded-3xl p-6">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-9 h-9 rounded-2xl bg-purple-700/12 border border-purple-400/25 flex items-center justify-center text-purple-800">
              <Building2 className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-extrabold text-purple-950/65 uppercase tracking-wider">
              Organizations
            </h3>
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">
            {orgCount}{' '}
            <span className="text-sm text-purple-700 font-bold">({activeOrgCount} Active)</span>
          </div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-9 h-9 rounded-2xl bg-purple-700/12 border border-purple-400/25 flex items-center justify-center text-purple-800">
              <Wallet className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-extrabold text-purple-950/65 uppercase tracking-wider">
              Total Revenue
            </h3>
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">
            Rs. {totalRevenue.toLocaleString()}
          </div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-9 h-9 rounded-2xl bg-purple-700/12 border border-purple-400/25 flex items-center justify-center text-purple-800">
              <PhoneCall className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-extrabold text-purple-950/65 uppercase tracking-wider">
              Total Minutes
            </h3>
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">{totalPurchased.toLocaleString()}</div>
          <div className="text-xs font-semibold text-purple-950/65 mt-1">
            {totalUsed.toLocaleString()} min used across network
          </div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-orange-500/15 to-rose-500/20 border border-rose-400/35 flex items-center justify-center text-rose-700">
              <Activity className="w-4 h-4" />
            </span>
            <h3 className="text-xs font-extrabold text-purple-950/65 uppercase tracking-wider">
              Rate Card
            </h3>
          </div>
          <div className="text-3xl font-black text-[#1e1b4b]">
            Rs. {billingConfig?.customerPricePerMinute || 8}
            <span className="text-sm text-purple-950/60 font-semibold">/min</span>
          </div>
        </div>
      </div>

      {/* Live API Cost & Minute Digital Meter */}
      <AdminDigitalCostMeter />

      {/* Global Infrastructure Health */}
      <h2 className="text-xl font-black text-[#1e1b4b] mt-2">Global Infrastructure Health</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="glass-frosted-card rounded-3xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-purple-700/12 border border-purple-400/25 rounded-2xl flex items-center justify-center">
              <Cpu className="w-6 h-6 text-purple-800" />
            </div>
            <div>
              <div className="font-bold text-[#1e1b4b] text-lg">LLM Orchestrator</div>
              <div className="text-xs text-purple-700 font-bold flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-purple-700 animate-pulse" /> Active
              </div>
            </div>
          </div>
          <div className="space-y-2 text-xs font-mono bg-white/60 p-3.5 rounded-2xl border border-white/80 text-purple-950/75">
            <div className="flex justify-between">
              <span>Catalog Nodes:</span>
              <span className="font-bold text-[#1e1b4b]">{aiEngineCount} Active</span>
            </div>
            <div className="flex justify-between">
              <span>Role:</span>
              <span className="font-bold text-[#1e1b4b]">Tenant RAG Reasoning</span>
            </div>
          </div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-violet-700/12 border border-violet-400/25 rounded-2xl flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-violet-800" />
            </div>
            <div>
              <div className="font-bold text-[#1e1b4b] text-lg">Speech Recognition (STT)</div>
              <div className="text-xs text-purple-700 font-bold flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-purple-700 animate-pulse" /> Active
              </div>
            </div>
          </div>
          <div className="space-y-2 text-xs font-mono bg-white/60 p-3.5 rounded-2xl border border-white/80 text-purple-950/75">
            <div className="flex justify-between">
              <span>Audio Pipeline:</span>
              <span className="font-bold text-[#1e1b4b]">8kHz PCMU / PCMA</span>
            </div>
            <div className="flex justify-between">
              <span>Role:</span>
              <span className="font-bold text-[#1e1b4b]">Live Transcription</span>
            </div>
          </div>
        </div>

        <div className="glass-frosted-card rounded-3xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 bg-sky-500/15 border border-sky-400/30 rounded-2xl flex items-center justify-center">
              <Network className="w-6 h-6 text-sky-700" />
            </div>
            <div>
              <div className="font-bold text-[#1e1b4b] text-lg">SIP &amp; Voice Synthesis</div>
              <div className="text-xs text-purple-700 font-bold flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-purple-700 animate-pulse" /> Active
              </div>
            </div>
          </div>
          <div className="space-y-2 text-xs font-mono bg-white/60 p-3.5 rounded-2xl border border-white/80 text-purple-950/75">
            <div className="flex justify-between">
              <span>SIP Gateway Port:</span>
              <span className="font-bold text-[#1e1b4b]">UDP 5060</span>
            </div>
            <div className="flex justify-between">
              <span>Active Trunks:</span>
              <span className="font-bold text-[#1e1b4b]">{trunkCount} Provisioned</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
