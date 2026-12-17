export const dynamic = 'force-dynamic';

import { loadOrgWidgetContext } from '@/lib/ai/org-widget-service';
import { OrgChatOnlyWidget } from '@/components/public/OrgChatOnlyWidget';

export default async function EmbeddedOrgWidgetPage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  const ctx = await loadOrgWidgetContext(orgId);

  if (!ctx || !ctx.enabled) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-transparent">
        <div className="rounded-2xl bg-slate-900/95 text-white border border-white/15 px-5 py-4 text-xs text-center shadow-xl">
          This AI chat assistant is currently unavailable.
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent">
      <style>{`
        html, body { background: transparent !important; background-image: none !important; }
        body > div[aria-hidden="true"] { display: none !important; }
      `}</style>
      <OrgChatOnlyWidget
        organizationId={ctx.organizationId}
        organizationName={ctx.organizationName}
        initialTitle={ctx.widgetTitle}
        initialWelcome={ctx.welcomeMessage}
      />
    </div>
  );
}
