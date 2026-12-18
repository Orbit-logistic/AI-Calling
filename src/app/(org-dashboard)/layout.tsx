export const dynamic = 'force-dynamic';
import { getCurrentUser } from "@/lib/authorization";
import { redirect } from "next/navigation";
import { ReactNode } from "react";
import { DualSidebar } from "@/components/layout/DualSidebar";
import { HeaderCreditBar } from "@/components/layout/HeaderCreditBar";
import { GlobalFloatingDialer } from "@/components/global/GlobalFloatingDialer";
import { NexusCopyrightFooter } from "@/components/layout/NexusCopyrightFooter";

export default async function OrgDashboardLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (!user.organizationId) {
    if (user.role === "SUPER_ADMIN") {
      redirect("/admin/analytics/usage");
    }
    redirect("/dashboard-router");
  }

  return (
    <div className="flex h-screen text-[#1e1b4b] dark:text-white overflow-hidden relative">
      {/* Ethereal Light Purple & Soft Blue Frosted Backdrop with Subtle Light Leaks */}
      <div className="fixed inset-0 z-0 org-ethereal-bg transition-colors duration-500">
        <div
          className="absolute -top-24 left-[10%] w-[42rem] h-[42rem] bg-purple-400/25 dark:bg-violet-600/25 rounded-full blur-[120px] pointer-events-none"
        />
        <div
          className="absolute top-[15%] -right-24 w-[38rem] h-[38rem] bg-sky-300/35 dark:bg-sky-500/15 rounded-full blur-[130px] pointer-events-none"
        />
        <div
          className="absolute -bottom-32 left-[35%] w-[40rem] h-[36rem] bg-indigo-300/30 dark:bg-indigo-600/20 rounded-full blur-[130px] pointer-events-none"
        />
        <div
          className="absolute bottom-[12%] right-[12%] w-72 h-72 bg-rose-300/20 dark:bg-rose-500/10 rounded-full blur-[100px] pointer-events-none"
        />
      </div>

      <div className="relative z-10 flex w-full h-full">
        <DualSidebar role={user.role} />

        <div className="flex-1 flex flex-col relative overflow-hidden">
          <HeaderCreditBar
            initialUser={{
              name: user.name,
              email: user.email,
              avatarUrl: user.avatarUrl,
              role: user.role,
              jobTitle: user.jobTitle,
              department: user.department,
            }}
          />

          {/* Main Content Area (no z-index stacking trap so page modals/drawers sit cleanly above HeaderCreditBar) */}
          <main className="glass-theme-shell flex-1 min-w-0 overflow-y-auto p-4 md:p-6 lg:p-8 flex flex-col justify-between">
            <div className="max-w-7xl mx-auto w-full flex-1">
              {children}
            </div>
            <div className="max-w-7xl mx-auto w-full">
              <NexusCopyrightFooter variant="dashboard" />
            </div>
          </main>

          <GlobalFloatingDialer />
        </div>
      </div>
    </div>
  );
}
