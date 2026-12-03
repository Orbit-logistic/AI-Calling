import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TelephonyClient } from '@/app/(admin-dashboard)/admin/telephony/TelephonyClient';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

describe('Admin > Telephony with a realtime-engine trunk', () => {
  it('shows the trunk as RapidX engine and never the model vendor', () => {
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
    expect(html).toContain('RapidX engine');
    const visibleText = html.replace(/<[^>]+>/g, ' ');
    expect(visibleText).not.toMatch(/gemini|google/i);
  });
});
