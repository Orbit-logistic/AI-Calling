'use client';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { PhoneCall, PhoneOutgoing, MessageSquare, Plus, X, Zap } from 'lucide-react';

export const HeaderCreditBar = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [rechargeAmount, setRechargeAmount] = useState('1000');
  const [isRecharging, setIsRecharging] = useState(false);
  const [balance, setBalance] = useState({
    remainingMinutes: 0,
    walletBalanceNpr: 0,
    commerceMinutes: 0,
  });

  const handleRecharge = async () => {
    if (!rechargeAmount || isNaN(Number(rechargeAmount)) || Number(rechargeAmount) <= 0) {
      alert('Please enter a valid amount');
      return;
    }

    setIsRecharging(true);
    try {
      const res = await fetch('/api/org/payments/recharge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: Number(rechargeAmount) }),
      });
      const data = await res.json();
      if (res.ok) {
        alert('Demo Payment Successful! Credits added.');
        setIsModalOpen(false);
        window.location.reload();
      } else {
        alert('Error: ' + data.error);
      }
    } catch {
      alert('Network error.');
    }
    setIsRecharging(false);
  };

  useEffect(() => {
    Promise.all([
      fetch('/api/org/billing/summary').then((res) => res.json()),
      fetch('/api/org/omnichannel/status').then((res) => res.json()),
    ])
      .then(([billingData, statusData]) => {
        setBalance({
          walletBalanceNpr: 0,
          remainingMinutes: billingData.remainingMinutes || 0,
          commerceMinutes: statusData.commerceMinutes || 0,
        });
      })
      .catch((err) => console.error('Error fetching balance:', err));
  }, []);

  useEffect(() => {
    (window as unknown as { openRechargeModal?: () => void }).openRechargeModal = () =>
      setIsModalOpen(true);
    return () => {
      delete (window as unknown as { openRechargeModal?: () => void }).openRechargeModal;
    };
  }, []);

  return (
    <>
      <div className="h-16 w-full glass-frosted-topbar flex items-center justify-between px-6 shrink-0 relative z-40 transition-colors">
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-900/10 dark:bg-white/10 border border-purple-700/15 dark:border-white/15 text-[11px] font-bold uppercase tracking-wider text-purple-950 dark:text-purple-200">
            Voice Hub
          </span>
          <h2 className="text-[#1e1b4b] dark:text-white font-bold text-base sm:text-lg hidden sm:block">
            Analytics &amp; Operations
          </h2>
          <Link
            href="/capabilities/ai-cold-calling"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-purple-700 to-violet-700 text-white text-xs font-extrabold shadow-sm hover:scale-[1.02] transition-transform"
          >
            <PhoneOutgoing className="w-3.5 h-3.5" />
            <span>AI Cold Calling</span>
          </Link>
        </div>

        {/* Frosted Balance & Action Controls */}
        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-4 bg-white/70 dark:bg-slate-900/60 border border-white/80 dark:border-white/15 rounded-2xl px-4 py-1.5 h-10 shadow-sm">
            <div className="flex items-center gap-2 border-r border-purple-900/10 dark:border-white/10 pr-4">
              <PhoneCall className="w-4 h-4 text-purple-700 dark:text-purple-300" />
              <div className="flex flex-col">
                <span className="text-[10px] text-purple-950/65 dark:text-slate-400 font-bold uppercase leading-tight">
                  Voice Min
                </span>
                <span className="text-sm font-black text-[#1e1b4b] dark:text-white leading-tight">
                  {balance.remainingMinutes.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-sky-600 dark:text-sky-300" />
              <div className="flex flex-col">
                <span className="text-[10px] text-purple-950/65 dark:text-slate-400 font-bold uppercase leading-tight">
                  Texts / WhatsApp
                </span>
                <span className="text-sm font-black text-[#1e1b4b] dark:text-white leading-tight">
                  ~{balance.commerceMinutes.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          <button
            id="topup-btn"
            onClick={() => setIsModalOpen(true)}
            className="bg-gradient-to-r from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 text-white h-10 px-4 rounded-2xl flex items-center gap-1.5 font-bold text-xs shadow-[0_8px_20px_-6px_rgba(109,40,217,0.55)] transition-all"
          >
            <Plus className="w-3.5 h-3.5" /> Top Up
          </button>
        </div>
      </div>

      {/* Top Up Modal Overlay */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-purple-950/35 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="glass-frosted-card rounded-3xl w-full max-w-md overflow-hidden"
            >
              <div className="p-6 border-b border-purple-900/10 dark:border-white/10 flex justify-between items-center bg-white/35 dark:bg-slate-800/30">
                <h3 className="text-lg font-bold text-[#1e1b4b] dark:text-white flex items-center gap-2">
                  <Zap className="w-5 h-5 text-purple-700 dark:text-purple-400" /> Quick Recharge
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="text-purple-900/60 hover:text-purple-950 dark:text-slate-400 dark:hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6">
                <div className="grid grid-cols-2 gap-3 mb-6">
                  {['1000', '5000', '10000', '25000'].map((amt) => (
                    <button
                      key={amt}
                      onClick={() => setRechargeAmount(amt)}
                      className={`py-3 rounded-xl border font-bold text-sm transition-all ${
                        rechargeAmount === amt
                          ? 'bg-purple-600/15 border-purple-600 text-purple-900 dark:text-purple-200'
                          : 'bg-white/60 dark:bg-slate-950/60 border-white/80 dark:border-white/10 text-[#1e1b4b] dark:text-slate-300 hover:border-purple-400'
                      }`}
                    >
                      Rs. {amt}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-purple-900/60">
                    Rs.
                  </span>
                  <input
                    type="number"
                    placeholder="Custom Amount"
                    value={rechargeAmount}
                    onChange={(e) => setRechargeAmount(e.target.value)}
                    className="w-full bg-white/75 dark:bg-slate-950/70 border border-white/80 dark:border-white/15 rounded-xl pl-12 pr-4 py-3 text-[#1e1b4b] dark:text-white font-bold focus:outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-500/20 transition-all"
                  />
                </div>

                <button
                  onClick={handleRecharge}
                  disabled={isRecharging}
                  className="mt-6 w-full py-3 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 text-white font-bold text-sm shadow-lg transition-all"
                >
                  {isRecharging ? 'Processing...' : 'Add Credits Now'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
