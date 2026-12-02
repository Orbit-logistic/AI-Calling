'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import { Button } from '@/components/Button';
import { Lock, CheckCircle } from 'lucide-react';

export default function ActivatePage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const { id } = React.use(params);
  const supabase = createClient();

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch(`/api/auth/activate/details?id=${id}`);
      if (!res.ok) throw new Error('Invalid or expired activation link.');
      const { pending } = await res.json();

      const verifyResponse = await fetch('/api/auth/activate/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pendingId: id, code: activationCode.trim() }),
      });
      if (!verifyResponse.ok) {
        const verificationError = await verifyResponse.json();
        throw new Error(verificationError.error || 'Could not verify the activation code.');
      }

      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: pending.email,
        password,
      });

      if (authError) throw new Error(authError.message);
      if (!authData.user) throw new Error('Failed to create user in Supabase.');

      const finalizeRes = await fetch('/api/auth/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pendingId: id,
          userId: authData.user.id,
          email: pending.email,
          name: `${pending.firstName} ${pending.lastName}`,
        }),
      });

      if (!finalizeRes.ok) {
        const errorData = await finalizeRes.json();
        throw new Error(errorData.error || 'Failed to finalize account.');
      }

      setSuccess(true);
      setTimeout(() => {
        router.push('/login');
      }, 3000);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Activation failed');
    }
    setLoading(false);
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="glass-frosted-card p-8 rounded-3xl text-center max-w-md w-full">
          <CheckCircle className="h-16 w-16 text-purple-700 mx-auto mb-4" />
          <h2 className="text-2xl font-black text-[#1e1b4b] mb-2">Account Activated!</h2>
          <p className="text-purple-950/70 font-medium text-sm">
            You can now log in. Redirecting to login page...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <div className="w-full max-w-md relative z-10">
        <div className="glass-frosted-card rounded-3xl p-8">
          <h2 className="text-2xl font-black text-center text-[#1e1b4b] mb-2">Set Your Password</h2>
          <p className="text-center text-purple-950/65 mb-8 text-sm font-medium">
            Enter the 6-digit code sent to your email, then create a password to activate your workspace.
          </p>

          <form onSubmit={handleActivate} className="space-y-5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">
                Email verification code
              </label>
              <input
                type="text"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={activationCode}
                onChange={(e) => setActivationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl px-4 py-3 text-center text-xl font-bold tracking-[0.5em] focus:ring-2 focus:ring-purple-500/35 outline-none"
                placeholder="000000"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">
                New Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <Lock className="h-4 w-4 text-purple-700/60" />
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl pl-10 pr-4 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <Button type="submit" disabled={loading} className="w-full h-12 mt-4 font-bold rounded-xl">
              {loading ? 'Verifying & Activating...' : 'Verify Code & Activate'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
