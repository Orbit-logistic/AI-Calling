'use client';

import { useState } from 'react';
import { Button } from '@/components/Button';
import { Mail, Bot, ArrowRight } from 'lucide-react';
import Link from 'next/link';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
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
      setSent(true);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not send the reset email.');
    } finally {
      setLoading(false);
    }
  };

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
            Enter your email to receive a reset link
          </p>

          {sent ? (
            <div className="text-center space-y-4">
              <div className="bg-purple-700/12 text-purple-950 p-4 rounded-2xl border border-purple-400/35 text-sm font-medium">
                Password reset link sent from nexusaicall@gmail.com. Please check your email inbox.
              </div>
              <Link href="/login" className="text-purple-800 font-bold hover:underline inline-block mt-2">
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
                {loading ? 'Sending...' : 'Send Reset Link'} <ArrowRight className="h-5 w-5" />
              </Button>

              <div className="text-center mt-4">
                <Link href="/login" className="text-sm font-bold text-purple-800 hover:underline">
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
