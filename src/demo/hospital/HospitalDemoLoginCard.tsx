'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Bot, Eye, EyeOff, Lock, Mail, Radio } from 'lucide-react';

export function HospitalDemoLoginCard() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/demo/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const out = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(out.error || 'Invalid demo credentials.');
        return;
      }
      router.refresh();
    } catch {
      setError('Unable to sign in right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-100 via-indigo-50 to-fuchsia-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white/95 backdrop-blur-md border border-purple-200 p-7 shadow-xl space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-purple-700 text-white flex items-center justify-center shadow-md">
            <Bot className="w-6 h-6" />
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-black">
            <Radio className="w-3.5 h-3.5" /> Healthcare &amp; Hospitals Demo Portal
          </span>
          <h1 className="text-2xl font-black text-[#1e1b4b]">
            Apex Multispecialty Hospital
          </h1>
          <p className="text-xs text-slate-600">
            Sign in with your Hospital Demo credentials to access 45 demo patients, live SIP trunk simulation, and Patient 360&deg; CRM.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="demo-email" className="block text-xs font-bold text-slate-700 mb-1.5">
              Demo Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="demo-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rahuldemo@nexus.com"
                className="w-full rounded-xl border border-purple-200 bg-white pl-10 pr-4 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="demo-password" className="block text-xs font-bold text-slate-700 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="demo-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter demo password"
                className="w-full rounded-xl border border-purple-200 bg-white pl-10 pr-11 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-black inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {loading ? 'Opening Hospital Demo...' : 'Enter Hospital Demo'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
