import type { Metadata } from 'next';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildOrganizationSchema, buildWebSiteSchema } from '@/lib/seo/seoConfig';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://nexusaicall.com';

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: 'Nexus AI — 24/7 Voice AI Calling, Smart PBX & Customer 360° CRM',
  description:
    'Enterprise Voice AI SaaS platform for automated inbound reception, AI cold calling, SIP/PABX integration, omnichannel inbox, and Customer 360° CRM.',
  openGraph: {
    type: 'website',
    url: APP_URL,
    siteName: 'Nexus AI',
    title: 'Nexus AI — 24/7 Voice AI Calling & Smart PBX Platform',
    description:
      'Automate inbound & outbound phone calls, office extensions, website voice/chat widgets, and Customer 360° CRM with Nexus Engine.',
    images: [
      {
        url: '/images/nexus-hero-visual.jpg',
        width: 1200,
        height: 630,
        alt: 'Nexus AI Voice Calling & Smart PBX Platform',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Nexus AI — 24/7 Voice AI Calling & Smart PBX Platform',
    description:
      'Automate inbound & outbound phone calls, office extensions, website voice/chat widgets, and Customer 360° CRM with Nexus Engine.',
    images: ['/images/nexus-hero-visual.jpg'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="org-ethereal-bg text-[#1e1b4b] dark:text-slate-100 font-sans antialiased transition-colors duration-300 min-h-screen relative overflow-x-hidden"
      >
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -top-28 left-[8%] w-[38rem] h-[38rem] bg-purple-400/22 rounded-full blur-[120px]" />
          <div className="absolute top-[12%] -right-24 w-[36rem] h-[36rem] bg-sky-300/32 rounded-full blur-[130px]" />
          <div className="absolute -bottom-32 left-[35%] w-[38rem] h-[34rem] bg-indigo-300/26 rounded-full blur-[130px]" />
          <div className="absolute bottom-[10%] right-[10%] w-64 h-64 bg-rose-300/18 rounded-full blur-[95px]" />
        </div>
        <ThemeProvider>
          <JsonLd data={[buildOrganizationSchema(), buildWebSiteSchema()]} />
          <main suppressHydrationWarning className="min-h-screen relative z-10">
            {children}
          </main>
        </ThemeProvider>
      </body>
    </html>
  );
}
