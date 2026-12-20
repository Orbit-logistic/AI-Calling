import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AdminDigitalCostMeter,
  AdminOrgConsumptionAccordion,
  UsageMeterProvider,
} from '@/components/admin/AdminDigitalCostMeter';
import OrgTaskAiClient from '@/app/(admin-dashboard)/admin/organizations/[id]/OrgTaskAiClient';
import CreateOrgModal from '@/app/(admin-dashboard)/admin/organizations/CreateOrgModal';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
}));

describe('/admin bottom Organization-Wise Consumption dropdown & meter split', () => {
  it('hides the inline Organization-Wise Consumption table when showOrgTable={false}', () => {
    const html = renderToStaticMarkup(
      <UsageMeterProvider>
        <AdminDigitalCostMeter showOrgTable={false} />
      </UsageMeterProvider>
    );
    expect(html).toContain('Live API Cost &amp; Minute Digital Meter');
    expect(html).not.toContain('Organization-Wise Consumption');
  });

  it('keeps the inline Organization-Wise Consumption table by default for /admin/analytics/usage', () => {
    const html = renderToStaticMarkup(<AdminDigitalCostMeter />);
    expect(html).toContain('Organization-Wise Consumption (Today NST)');
  });

  it('renders the bottom Organization-Wise Consumption panel as collapsed by default with Open & Scroll button', () => {
    const html = renderToStaticMarkup(
      <UsageMeterProvider>
        <AdminOrgConsumptionAccordion />
      </UsageMeterProvider>
    );
    expect(html).toContain('Organization-Wise Consumption (Today NST)');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('Open &amp; Scroll');
    expect(html).not.toContain('id="org-consumption-panel"');
  });
});

describe('Organization Task AI UI visibility', () => {
  it('renders Task AI Setup (Non-Voice) on the organization detail page with Voice Untouched badge', () => {
    const html = renderToStaticMarkup(
      <OrgTaskAiClient
        organizationId="org-1"
        organizationName="Everest Academy"
        initialTaskNode={{
          id: 'task-1',
          nodeType: 'TASK_AI',
          nodeName: 'FreeAI Task AI',
          baseUrl: 'https://www.freeai.com/api/v1',
          modelId: 'auto/chat:free',
          headersJson: { 'x-nexus-protocol': 'OPENAI_COMPATIBLE' },
          hasApiKey: true,
        }}
        globalTaskAiNodes={[
          {
            id: 'g-1',
            providerName: 'FreeAI Task AI',
            baseUrl: 'https://www.freeai.com/api/v1',
            modelId: 'auto/chat:free',
            isDefault: true,
          },
        ]}
        voiceSummary={{
          realtimeNodeName: 'Nexus engine',
          cascadeNodesCount: 0,
        }}
      />
    );

    expect(html).toContain('Task AI Setup (Non-Voice Tasks)');
    expect(html).toContain('Voice / Nexus engine Untouched');
    expect(html).toContain('FreeAI Task AI');
    expect(html).toContain('Save Task AI for Organization');
    expect(html).toContain('Test Task AI Connection');
  });

  it('keeps custom Task AI nodeName and modelId in custom mode even when baseUrl matches a preset', () => {
    const html = renderToStaticMarkup(
      <OrgTaskAiClient
        organizationId="org-2"
        organizationName="Acme College"
        initialTaskNode={{
          id: 'task-custom-1',
          nodeType: 'TASK_AI',
          nodeName: 'Acme Custom GPT',
          baseUrl: 'https://api.openai.com/v1',
          modelId: 'gpt-4.1-mini',
          headersJson: { 'x-nexus-protocol': 'OPENAI_COMPATIBLE' },
          hasApiKey: true,
        }}
        globalTaskAiNodes={[]}
        voiceSummary={{
          realtimeNodeName: null,
          cascadeNodesCount: 0,
        }}
      />
    );

    expect(html).toContain('value="Acme Custom GPT"');
    expect(html).toContain('value="gpt-4.1-mini"');
    expect(html).toContain('https://api.openai.com/v1');
  });

  it('renders CreateOrgModal trigger cleanly', () => {
    const html = renderToStaticMarkup(
      <CreateOrgModal
        taskAiGlobalNodes={[
          {
            id: 'g-1',
            providerName: 'FreeAI Task AI',
            baseUrl: 'https://www.freeai.com/api/v1',
            modelId: 'auto/chat:free',
            isDefault: true,
          },
        ]}
      />
    );
    expect(html).toContain('Add Organization');
  });
});
