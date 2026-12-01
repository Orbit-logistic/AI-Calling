'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { VisitorLandingContent } from '@/components/public/VisitorLandingContent';

function LoginPageContent() {
  const searchParams = useSearchParams();
  const urlError = searchParams.get('error');
  return <VisitorLandingContent initialSignInError={urlError} />;
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-sm text-purple-900">Loading Nexus...</div>}>
      <LoginPageContent />
    </Suspense>
  );
}
