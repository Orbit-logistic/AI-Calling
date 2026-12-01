import type { Metadata } from 'next';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';

export const metadata: Metadata = {
  title: 'Voice AI SaaS',
  description: 'AI-powered voice conversation platform',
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
          <main suppressHydrationWarning className="min-h-screen relative z-10">
            {children}
          </main>
        </ThemeProvider>
      </body>
    </html>
  );
}
