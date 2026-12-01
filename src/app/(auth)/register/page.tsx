'use client';

import { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/Button';
import { Bot, ArrowRight, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';

function RegisterForm() {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get('email') || '';

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: initialEmail,
    phone: '',
    companyName: '',
    website: '',
    jobTitle: '',
    country: 'Nepal',
    pbxProfile: 'NEW_SETUP',
  });

  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData),
    });

    if (res.ok) {
      setSubmitted(true);
    } else {
      const data = await res.json();
      alert(data.error || 'Something went wrong. Please try again.');
    }
    setLoading(false);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  if (submitted) {
    return (
      <div className="text-center p-6">
        <div className="w-20 h-20 bg-purple-700/15 border border-purple-400/30 rounded-full flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="h-10 w-10 text-purple-700" />
        </div>
        <h2 className="text-2xl font-black text-[#1e1b4b] mb-3">Registration Request Sent!</h2>
        <p className="text-purple-950/70 mb-8 leading-relaxed text-sm font-medium">
          Thank you for requesting an account. Our Super Admin team will review your application and send an activation link once approved.
        </p>
        <Link href="/">
          <Button className="px-6 py-3">Return to Homepage</Button>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">First Name</label>
          <input
            required
            name="firstName"
            value={formData.firstName}
            onChange={handleChange}
            className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl px-4 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
            placeholder="John"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">Last Name</label>
          <input
            required
            name="lastName"
            value={formData.lastName}
            onChange={handleChange}
            className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl px-4 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
            placeholder="Doe"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">Business Email</label>
          <input
            required
            type="email"
            name="email"
            value={formData.email}
            onChange={handleChange}
            className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl px-4 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
            placeholder="john@company.com"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">Phone Number</label>
          <input
            required
            name="phone"
            value={formData.phone}
            onChange={handleChange}
            className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl px-4 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
            placeholder="+977..."
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">Company Name</label>
        <input
          required
          name="companyName"
          value={formData.companyName}
          onChange={handleChange}
          className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl px-4 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
          placeholder="Acme Corp"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75 flex justify-between">
          <span>
            Website URL <span className="text-rose-600">*</span>
          </span>
          <span className="text-[11px] font-bold text-purple-700 normal-case">Mandatory for approval</span>
        </label>
        <input
          required
          type="url"
          name="website"
          value={formData.website}
          onChange={handleChange}
          className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl px-4 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
          placeholder="https://www.company.com"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">Job Title</label>
          <input
            required
            name="jobTitle"
            value={formData.jobTitle}
            onChange={handleChange}
            className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl px-4 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
            placeholder="CEO / IT Manager"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-purple-950/75">Telephony Setup</label>
          <select
            name="pbxProfile"
            value={formData.pbxProfile}
            onChange={handleChange}
            className="w-full bg-white/80 border border-white/90 text-[#1e1b4b] rounded-xl px-4 py-3 focus:ring-2 focus:ring-purple-500/35 outline-none"
          >
            <option value="NEW_SETUP">New Setup (Managed Voice Line)</option>
            <option value="EXISTING_PBX">Existing IP-PBX</option>
            <option value="CLOUD_API">Cloud Telephony</option>
          </select>
        </div>
      </div>

      <Button
        type="submit"
        disabled={loading}
        className="w-full h-12 mt-4 font-bold rounded-xl flex items-center justify-center gap-2"
      >
        {loading ? 'Submitting...' : 'Request Enterprise Access'} <ArrowRight className="h-5 w-5" />
      </Button>
    </form>
  );
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden py-12">
      <div className="w-full max-w-2xl relative z-10">
        <div className="glass-frosted-card rounded-3xl p-8">
          <div className="flex justify-center mb-6">
            <Link href="/" className="flex items-center gap-3">
              <div className="bg-gradient-to-br from-purple-700 to-violet-700 p-2.5 rounded-2xl shadow-[0_8px_20px_-6px_rgba(109,40,217,0.55)]">
                <Bot className="h-7 w-7 text-white" />
              </div>
              <span className="font-black text-3xl tracking-tight text-[#1e1b4b]">Nexus</span>
            </Link>
          </div>

          <h2 className="text-2xl font-black text-center text-[#1e1b4b] mb-2">Create an Account</h2>
          <p className="text-center text-purple-950/65 mb-8 text-sm max-w-md mx-auto font-medium">
            Join the next-gen AI Voice platform. Our Super Admin team reviews every organization application.
          </p>

          <Suspense fallback={<div className="text-center text-sm text-purple-900/60">Loading form...</div>}>
            <RegisterForm />
          </Suspense>

          <div className="mt-8 pt-6 border-t border-purple-900/10 text-center">
            <p className="text-purple-950/70 text-sm font-medium">
              Already have an account?{' '}
              <Link href="/login" className="font-bold text-purple-800 hover:underline">
                Sign In
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
