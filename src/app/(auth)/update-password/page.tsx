'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/Button';
import { Lock, Bot, ArrowRight, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';

export default function UpdatePasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fatalError, setFatalError] = useState('');
  const router = useRouter();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.substring(1));
    const err = searchParams.get('error_description') || hashParams.get('error_description');
    if (!err) return;
    const frameId = requestAnimationFrame(() => {
      setFatalError('This reset link is invalid or has expired. Please request a new one.');
    });
    return () => cancelAnimationFrame(frameId);
  }, []);

  const [supabase] = useState(() => {
    try {
      return createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder',
        { auth: { flowType: 'implicit' } }
      );
    } catch {
      return null;
    }
  });

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setErrorMsg('');

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match!');
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      setErrorMsg('Error updating password: ' + error.message);
    } else {
      alert('Password updated successfully! Please login with your new password.');
      await supabase.auth.signOut();
      router.push('/login');
    }
    setLoading(false);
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

          <h1 className="text-3xl font-black text-center text-[#1e1b4b] tracking-tight">
            Set New Password
          </h1>
          <p className="text-purple-950/65 text-center text-sm font-medium mt-2 mb-8">
            Please enter your new password below
          </p>

          {(errorMsg || fatalError) && (
            <div className="bg-gradient-to-r from-orange-500/15 to-rose-500/15 text-rose-800 p-4 rounded-2xl text-sm mb-6 border border-rose-400/35 font-medium space-y-2">
              <p>{fatalError || errorMsg}</p>
              <Link href="/forgot-password" className="inline-block font-bold text-purple-800 hover:underline">
                Request a new OTP on Forgot Password →
              </Link>
            </div>
          )}

          {!fatalError && (
            <form onSubmit={handleUpdate} className="space-y-5">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">
                  New Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <Lock className="h-4 w-4 text-purple-700/60" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    className="w-full pl-10 pr-12 py-3 bg-white/80 border border-white/90 rounded-xl text-[#1e1b4b] focus:ring-2 focus:ring-purple-500/35 outline-none"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-purple-800/60 hover:text-purple-950"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">
                  Confirm Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <Lock className="h-4 w-4 text-purple-700/60" />
                  </div>
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    className="w-full pl-10 pr-12 py-3 bg-white/80 border border-white/90 rounded-xl text-[#1e1b4b] focus:ring-2 focus:ring-purple-500/35 outline-none"
                    placeholder="••••••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-purple-800/60 hover:text-purple-950"
                  >
                    {showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-12 mt-4 font-bold rounded-xl flex items-center justify-center gap-2"
              >
                {loading ? 'Updating...' : 'Update Password'} <ArrowRight className="h-5 w-5" />
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
