import { getCurrentUser } from '@/lib/authorization';
import FeatureGatekeeper from '@/components/FeatureGatekeeper';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isModuleUnlocked, isUserModuleAllowed, NexusModuleSlug } from '@/lib/billing/entitlements';
import { InDashboardPackageUpgrade } from '@/components/billing/InDashboardPackageUpgrade';

import ExtensionsConfig from './components/ExtensionsConfig';
import VoicemailConfig from './components/VoicemailConfig';
import ThreeWayCallingConfig from './components/ThreeWayCallingConfig';
import TransfersConfig from './components/TransfersConfig';
import CampaignsConfig from './components/CampaignsConfig';
import SmartDialerConfig from './components/SmartDialerConfig';
import VoiceBroadcastingConfig from './components/VoiceBroadcastingConfig';
import ClickToCallConfig from './components/ClickToCallConfig';
import CustomerCRM from './components/CustomerCRM';
import CallNotes from './components/CallNotes';
import CallTagging from './components/CallTagging';
import PersonalizedMessages from './components/PersonalizedMessages';
import CallManagement from './components/CallManagement';
import WhatsAppAI from './components/WhatsAppAI';
import AnalyticsInsights from './components/AnalyticsInsights';
import WorkspaceDashboard from './components/WorkspaceDashboard';

const CAPABILITIES = {
  dashboard: { title: 'Workspace Dashboard', component: WorkspaceDashboard, fullBleed: true },
  extensions: { title: 'Office Internal Extensions', component: ExtensionsConfig, fullBleed: true },
  voicemail: { title: 'Visual Voicemail & AI Transcripts', component: VoicemailConfig, fullBleed: false },
  'three-way-calling': { title: '3-Way Calling & Supervisor Intercept', component: ThreeWayCallingConfig, fullBleed: true },
  transfers: { title: 'Call Transfers & Routing', component: TransfersConfig, fullBleed: true },
  campaigns: { title: 'Outbound Campaigns Manager', component: CampaignsConfig, fullBleed: true },
  'smart-dialer': { title: 'Smart Dialer Concurrency', component: SmartDialerConfig, fullBleed: true },
  'voice-broadcasting': { title: 'Voice Broadcasting Tasks', component: VoiceBroadcastingConfig, fullBleed: true },
  'click-to-call': { title: 'Click-to-Call Web Embed', component: ClickToCallConfig, fullBleed: false },
  'customer-crm': { title: 'Customer 360° CRM', component: CustomerCRM, fullBleed: true },
  'call-notes': { title: 'AI Call Notes & Summaries', component: CallNotes, fullBleed: false },
  'call-tagging': { title: 'Sentiment Tagging', component: CallTagging, fullBleed: false },
  'personalized-messages': { title: 'Dynamic Personalized Messages', component: PersonalizedMessages, fullBleed: false },
  'call-management': { title: 'Inbound/Outbound Call Management', component: CallManagement, fullBleed: false },
  'whatsapp-ai': { title: 'WhatsApp AI Agent', component: WhatsAppAI, fullBleed: false },
  analytics: { title: 'Analytics & Insights', component: AnalyticsInsights, fullBleed: false },
};

const SLUG_TO_ENTITLEMENT: Partial<Record<string, NexusModuleSlug>> = {
  extensions: 'office_extensions',
  voicemail: 'office_extensions',
  'three-way-calling': 'office_extensions',
  transfers: 'ai_receptionist',
  campaigns: 'ai_cold_calling',
  'smart-dialer': 'ai_cold_calling',
  'voice-broadcasting': 'ai_pbx',
  'click-to-call': 'website_chatbot',
  'customer-crm': 'customer_crm',
  'call-notes': 'customer_crm',
  'whatsapp-ai': 'omnichannel',
};

export default async function CapabilityPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await getCurrentUser();
  if (!user?.organizationId) return <div>Unauthorized</div>;

  const { slug } = await params;
  const config = CAPABILITIES[slug as keyof typeof CAPABILITIES];

  if (!config) {
    notFound();
  }

  const requiredModule = SLUG_TO_ENTITLEMENT[slug];
  if (requiredModule) {
    const unlocked = await isModuleUnlocked(user.organizationId, requiredModule);
    if (!unlocked) {
      return <InDashboardPackageUpgrade moduleSlug={requiredModule} moduleTitle={config.title} />;
    }
    if (!isUserModuleAllowed(user, requiredModule)) {
      return (
        <div className="max-w-xl mx-auto py-12">
          <div className="crystal-glass-box rounded-3xl p-8 text-center space-y-4">
            <h1 className="text-2xl font-black text-[#1e1b4b]">Access Restricted</h1>
            <p className="text-sm font-medium text-purple-950/75">
              Your Organization Admin has not assigned <strong>{config.title}</strong> to your account.
            </p>
            <Link
              href="/capabilities/dashboard"
              className="inline-block px-5 py-2.5 rounded-xl bg-purple-700 text-white text-xs font-black"
            >
              Back to Workspace Dashboard
            </Link>
          </div>
        </div>
      );
    }
  }

  const Component = config.component;

  if (config.fullBleed) {
    return (
      <FeatureGatekeeper organizationId={user.organizationId}>
        <Component />
      </FeatureGatekeeper>
    );
  }

  return (
    <FeatureGatekeeper organizationId={user.organizationId}>
      <div className="space-y-6 pb-8">
        <div>
          <h1 className="text-3xl font-black text-[#1e1b4b] tracking-tight">{config.title}</h1>
          <p className="text-purple-950/65 mt-1 text-sm font-medium">
            Manage settings and real-time voice operations for this capability.
          </p>
        </div>

        <div className="glass-frosted-card rounded-3xl p-8">
          <Component />
        </div>
      </div>
    </FeatureGatekeeper>
  );
}
