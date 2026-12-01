'use client';

import React, { useState } from 'react';
import { Phone, X, Delete, PhoneCall, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface DialerPanelProps {
  isOpen: boolean;
  onClose: () => void;
  defaultScript?: string;
  onCallStarted?: () => void;
}

export function DialerPanel({ isOpen, onClose, defaultScript, onCallStarted }: DialerPanelProps) {
  const [number, setNumber] = useState('');
  const [calling, setCalling] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleDial = (digit: string) => {
    setStatusMsg(null);
    setNumber((prev) => prev + digit);
  };

  const handleDelete = () => {
    setStatusMsg(null);
    setNumber((prev) => prev.slice(0, -1));
  };

  const handleStartCall = async () => {
    if (!number.trim()) {
      setStatusMsg({ ok: false, text: 'Enter a valid 10-digit mobile number first.' });
      return;
    }
    setCalling(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/telephony/outbound', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobileNumber: number.trim(),
          script: defaultScript || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ ok: false, text: data?.error || 'Could not initiate call.' });
      } else {
        setStatusMsg({
          ok: true,
          text: `Call initiated to ${data.formattedMobile || number}. Check Call Results for outcome.`,
        });
        onCallStarted?.();
      }
    } catch {
      setStatusMsg({ ok: false, text: 'Network error while initiating call.' });
    } finally {
      setCalling(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ x: 300, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 300, opacity: 0 }}
          className="absolute right-80 top-4 bottom-4 w-80 bg-slate-900/95 backdrop-blur-2xl border border-white/10 rounded-3xl shadow-2xl z-50 flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="p-4 border-b border-white/10 flex justify-between items-center bg-slate-950/50">
            <h3 className="text-white font-semibold flex items-center gap-2">
              <Phone className="w-4 h-4 text-indigo-400" /> Voice Call Tester
            </h3>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Number Display */}
          <div className="p-5 pb-2 text-center">
            <input
              type="tel"
              value={number}
              onChange={(e) => {
                setStatusMsg(null);
                setNumber(e.target.value);
              }}
              placeholder="98XXXXXXXX"
              className="w-full text-center bg-transparent text-2xl font-light text-white tracking-widest outline-none placeholder:text-slate-600"
            />
            <div className="text-xs text-slate-400 mt-1">
              Uses your provisioned voice line &amp; active call flow script
            </div>
            {statusMsg && (
              <div
                className={`mt-3 p-2.5 rounded-xl text-xs flex items-start gap-2 text-left ${
                  statusMsg.ok
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                }`}
              >
                {statusMsg.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{statusMsg.text}</span>
              </div>
            )}
          </div>

          {/* Keypad */}
          <div className="flex-1 p-5">
            <div className="grid grid-cols-3 gap-3 h-full">
              {[
                { digit: '1', letters: '' },
                { digit: '2', letters: 'ABC' },
                { digit: '3', letters: 'DEF' },
                { digit: '4', letters: 'GHI' },
                { digit: '5', letters: 'JKL' },
                { digit: '6', letters: 'MNO' },
                { digit: '7', letters: 'PQRS' },
                { digit: '8', letters: 'TUV' },
                { digit: '9', letters: 'WXYZ' },
                { digit: '*', letters: '' },
                { digit: '0', letters: '+' },
                { digit: '#', letters: '' },
              ].map((btn) => (
                <button
                  key={btn.digit}
                  type="button"
                  onClick={() => handleDial(btn.digit)}
                  className="flex flex-col items-center justify-center rounded-full w-14 h-14 mx-auto bg-slate-800/60 hover:bg-slate-700 active:bg-indigo-500/20 active:scale-95 transition-all"
                >
                  <span className="text-xl font-medium text-white">{btn.digit}</span>
                  {btn.letters && (
                    <span className="text-[9px] text-slate-400 font-medium tracking-widest uppercase">
                      {btn.letters}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="p-5 pt-0 flex justify-center gap-6 items-center">
            <div className="w-12" />
            <button
              type="button"
              onClick={handleStartCall}
              disabled={calling}
              className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 shadow-lg shadow-emerald-500/20 flex items-center justify-center text-white transition-transform active:scale-90"
              title="Place Live Test Call"
            >
              <PhoneCall className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
