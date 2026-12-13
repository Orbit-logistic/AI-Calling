import React from 'react';
import { cookies } from 'next/headers';
import { DEMO_COOKIE_NAME, verifyDemoToken } from '@/demo/demoAuth';
import { HospitalDemoWorkspace } from '@/demo/hospital/HospitalDemoWorkspace';
import { HospitalDemoLoginCard } from '@/demo/hospital/HospitalDemoLoginCard';

export const dynamic = 'force-dynamic';

export default async function HospitalDemoPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(DEMO_COOKIE_NAME)?.value;
  const session = verifyDemoToken(token, 'hospital');

  if (!session) {
    return <HospitalDemoLoginCard />;
  }

  return <HospitalDemoWorkspace />;
}
