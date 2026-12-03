import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TelephonyClient } from '@/app/(admin-dashboard)/admin/telephony/TelephonyClient';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

describe('Admin > Telephony with a realtime-engine trunk', () => {
  it('shows the trunk under the Nexus label and never the internal engine or vendor name', () => {
    const html = renderToStaticMarkup(
      <TelephonyClient
        organizations={[{ id: 'org1', name: 'Acme Clinic' }]}
        initialTrunks={[
          {
            id: 't1',
            organizationId: 'org1',
            organization: { name: 'Acme Clinic' },
            providerLabel: 'Main Trunk',
            botProvider: 'RAPIDX',
            host: '10.0.0.5',
            port: 5060,
          },
        ]}
      />
    );
    expect(html).toContain('Main Trunk');
    expect(html).toContain('Nexus Realtime Voice');
    const visibleText = html.replace(/<[^>]+>/g, ' ');
    expect(visibleText).not.toMatch(/rapid\s*x|gemini/i);
  });
});
