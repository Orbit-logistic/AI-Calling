'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Phone,
  X,
  Delete,
  PhoneCall,
  User,
  GripHorizontal,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  Pause,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

type CallState = 'idle' | 'calling' | 'connected' | 'ended';

export function GlobalFloatingDialer() {
  const [isOpen, setIsOpen] = useState(false);
  const [number, setNumber] = useState('');
  const [callState, setCallState] = useState<CallState>('idle');
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const dialerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dialerRef.current && !dialerRef.current.contains(event.target as Node) && callState === 'idle') {
        setIsOpen(false);
      }
    };
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, callState]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let interval: ReturnType<typeof setInterval> | undefined;

    if (callState === 'calling') {
      timer = setTimeout(() => setCallState('connected'), 3000);
    } else if (callState === 'connected') {
      interval = setInterval(() => setCallDuration((prev) => prev + 1), 1000);
    } else if (callState === 'ended') {
      timer = setTimeout(() => {
        setCallState('idle');
        setNumber('');
        setCallDuration(0);
        setIsMuted(false);
      }, 2000);
    }

    return () => {
      if (timer) clearTimeout(timer);
      if (interval) clearInterval(interval);
    };
  }, [callState]);

  const handleDial = (digit: string) => {
    if (callState === 'idle') setNumber((prev) => prev + digit);
  };

  const handleDelete = () => {
    if (callState === 'idle') setNumber((prev) => prev.slice(0, -1));
  };

  const handleCallAction = () => {
    if (callState === 'idle') {
      if (number.length > 0) setCallState('calling');
    } else {
      setCallState('ended');
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <>
      {!isOpen && (
        <motion.button
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          onClick={() => setIsOpen(true)}
          aria-label="Open Quick Dialer"
          className="fixed bottom-8 right-8 z-[100] w-14 h-14 bg-gradient-to-br from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 text-white rounded-full flex items-center justify-center shadow-[0_12px_30px_rgba(109,40,217,0.45)] border border-white/30 transition-all group"
        >
          <Phone className="w-6 h-6 group-hover:scale-110 transition-transform" />
          {callState !== 'idle' && (
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-rose-500 rounded-full animate-ping" />
          )}
        </motion.button>
      )}

      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={dialerRef}
            initial={{ y: 50, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 50, opacity: 0, scale: 0.9 }}
            className="fixed bottom-8 right-8 w-80 glass-frosted-card rounded-3xl shadow-2xl z-[100] flex flex-col overflow-hidden"
          >
            <div className="p-4 border-b border-purple-900/10 flex justify-between items-center bg-white/40 cursor-grab active:cursor-grabbing">
              <h3 className="text-[#1e1b4b] font-bold flex items-center gap-2 text-sm">
                <Phone className="w-4 h-4 text-purple-700" /> Quick Dialer
              </h3>
              <div className="flex items-center gap-2">
                <GripHorizontal className="w-4 h-4 text-purple-900/40" />
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 text-purple-900/60 hover:text-purple-950 rounded-lg hover:bg-white/60 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 pb-2 text-center h-24 flex flex-col justify-center">
              <div className="h-9 flex items-center justify-center">
                <span className="text-2xl font-bold text-[#1e1b4b] tracking-widest">
                  {number || 'Enter number'}
                </span>
              </div>
              <div className="text-xs mt-2 font-bold h-5">
                {callState === 'idle' && <span className="text-purple-950/60">Ready to call</span>}
                {callState === 'calling' && <span className="text-amber-600 animate-pulse">Ringing...</span>}
                {callState === 'connected' && (
                  <span className="text-purple-700">{formatDuration(callDuration)}</span>
                )}
                {callState === 'ended' && <span className="text-rose-600">Call Ended</span>}
              </div>
            </div>

            <div className="flex-1 p-5">
              <AnimatePresence mode="wait">
                {callState === 'idle' ? (
                  <motion.div
                    key="keypad"
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    className="grid grid-cols-3 gap-3 h-full"
                  >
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
                        onClick={() => handleDial(btn.digit)}
                        className="flex flex-col items-center justify-center rounded-full w-14 h-14 mx-auto bg-white/70 hover:bg-white border border-white/90 active:scale-95 transition-all shadow-sm"
                      >
                        <span className="text-xl font-bold text-[#1e1b4b]">{btn.digit}</span>
                        {btn.letters && (
                          <span className="text-[9px] text-purple-900/55 font-bold tracking-widest uppercase">
                            {btn.letters}
                          </span>
                        )}
                      </button>
                    ))}
                  </motion.div>
                ) : (
                  <motion.div
                    key="incall"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="flex flex-col items-center justify-center h-full gap-5"
                  >
                    <div className="relative flex justify-center items-center w-24 h-24 mt-2">
                      <div
                        className={`w-20 h-20 rounded-full flex items-center justify-center shadow-lg z-10 ${
                          callState === 'connected'
                            ? 'bg-gradient-to-br from-purple-700 to-violet-600 text-white'
                            : callState === 'calling'
                              ? 'bg-gradient-to-br from-orange-500 to-rose-500 text-white'
                              : 'bg-white/70 text-purple-900/50'
                        }`}
                      >
                        <User className="w-10 h-10" />
                      </div>
                    </div>

                    <div className="flex justify-center gap-5">
                      <button
                        onClick={() => setIsMuted(!isMuted)}
                        disabled={callState !== 'connected'}
                        className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                          isMuted
                            ? 'bg-rose-500/15 text-rose-700'
                            : 'bg-white/75 text-[#1e1b4b] hover:bg-white'
                        } disabled:opacity-50`}
                      >
                        {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                      </button>
                      <button
                        disabled={callState !== 'connected'}
                        className="w-11 h-11 rounded-full flex items-center justify-center bg-white/75 text-[#1e1b4b] hover:bg-white disabled:opacity-50"
                      >
                        <Pause className="w-5 h-5" />
                      </button>
                      <button
                        disabled={callState !== 'connected'}
                        className="w-11 h-11 rounded-full flex items-center justify-center bg-white/75 text-[#1e1b4b] hover:bg-white disabled:opacity-50"
                      >
                        <Volume2 className="w-5 h-5" />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="p-5 pt-0 flex justify-center gap-6 items-center">
              {callState === 'idle' ? (
                <>
                  <div className="w-12" />
                  <button
                    onClick={handleCallAction}
                    disabled={!number}
                    className="w-14 h-14 rounded-full bg-gradient-to-r from-purple-700 to-violet-700 hover:from-purple-600 hover:to-violet-600 shadow-lg flex items-center justify-center text-white transition-transform active:scale-90 disabled:opacity-50"
                  >
                    <PhoneCall className="w-6 h-6" />
                  </button>
                  <button
                    onClick={handleDelete}
                    className="w-12 h-12 rounded-full bg-white/75 flex items-center justify-center text-purple-900/70 hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                  >
                    <Delete className="w-5 h-5" />
                  </button>
                </>
              ) : (
                <button
                  onClick={handleCallAction}
                  className="w-14 h-14 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-400 hover:to-rose-400 shadow-lg flex items-center justify-center text-white transition-transform active:scale-90"
                >
                  <PhoneOff className="w-6 h-6" />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
