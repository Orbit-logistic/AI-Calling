'use client';

import { useState } from 'react';
import { Button } from '@/components/Button';
import { Mail, Bot, ArrowRight, KeyRound } from 'lucide-react';
import Link from 'next/link';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [resetId, setResetId] = useState('');
  const [sentEmail, setSentEmail] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage('');
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Could not send the reset email.');
      }
      setResetId(typeof result.resetId === 'string' ? result.resetId : '');
      setSentEmail(typeof result.email === 'string' ? result.email : email.trim());
      setSent(true);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not send the reset email.');
    } finally {
      setLoading(false);
    }
  };

  const resetHref = `/reset-password?email=${encodeURIComponent(sentEmail || email.trim())}${
    resetId ? `&id=${encodeURIComponent(resetId)}` : ''
  }`;

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden p-4">
      <div className="w-full max-w-md relative z-10">
        <div className="glass-frosted-card rounded-3xl p-8">
          <div className="flex justify-center mb-6">
            <Link href="/" className="flex items-center gap-3">
              <div className="bg-gradient-to-br from-purple-700 to-violet-700 p-2.5 rounded-2xl shadow-lg">
                <Bot className="h-7 w-7 text-white" />
              </div>
              <span className="font-black text-3xl tracking-tight text-[#1e1b4b]">Nexus</span>
            </Link>
          </div>

          <h1 className="text-3xl font-black text-center text-[#1e1b4b] tracking-tight">Reset Password</h1>
          <p className="text-purple-950/65 text-center text-sm font-medium mt-2 mb-8">
            Enter your email to receive a 6-digit OTP and reset page link
          </p>

          {sent ? (
            <div className="text-center space-y-5">
              <div className="bg-purple-700/12 text-purple-950 p-4 rounded-2xl border border-purple-400/35 text-sm font-medium">
                A 6-digit OTP and password reset link were sent from <strong>nexusaicall@gmail.com</strong> to{' '}
                <strong>{sentEmail || email}</strong>. Please check your inbox.
              </div>
              <Link
                href={resetHref}
                className="w-full h-12 rounded-xl bg-gradient-to-r from-purple-700 to-violet-700 text-white font-bold flex items-center justify-center gap-2 shadow-lg hover:opacity-95 transition-opacity"
              >
                <KeyRound className="h-4 w-4" />
                <span>Enter OTP &amp; Change Password</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login" className="text-sm text-purple-800 font-bold hover:underline inline-block">
                Return to Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleReset} className="space-y-6">
              {errorMessage && (
                <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-700">
                  {errorMessage}
                </p>
              )}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">
                  Email Address
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <Mail className="h-4 w-4 text-purple-700/60" />
                  </div>
                  <input
                    type="email"
                    required
                    className="w-full pl-10 pr-4 py-3 bg-white/80 border border-white/90 rounded-xl text-[#1e1b4b] focus:ring-2 focus:ring-purple-500/35 outline-none"
                    placeholder="email@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-12 font-bold rounded-xl flex items-center justify-center gap-2"
              >
                {loading ? 'Sending OTP...' : 'Send OTP & Reset Link'} <ArrowRight className="h-5 w-5" />
              </Button>

              <div className="text-center space-y-2 mt-4">
                <Link href="/reset-password" className="block text-xs font-bold text-purple-700 hover:underline">
                  Already have an OTP? Enter it here
                </Link>
                <Link href="/login" className="inline-block text-sm font-bold text-purple-800 hover:underline">
                  Back to Login
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
