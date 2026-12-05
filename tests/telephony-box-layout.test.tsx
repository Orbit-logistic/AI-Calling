import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type os from 'os';
import { TelephonyClient } from '@/app/(admin-dashboard)/admin/telephony/TelephonyClient';
import { summarizeCredentialsPlaintext } from '@/lib/telephony/credentials-summary';
import { normalizeRtpRange, pickPreferredGatewayIp } from '@/lib/telephony/gateway-config';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

describe('Admin > Telephony Box-type SIP trunk cards', () => {
  it('renders complete trunk info in structured boxes with Edit and Delete controls', () => {
    const html = renderToStaticMarkup(
      <TelephonyClient
        organizations={[{ id: 'org1', name: 'Changunarayan Municipality' }]}
        globalNodes={[
          {
            id: 'stt-1',
            category: 'STT',
            providerName: 'Google Cloud Speech-to-Text (STT)',
            baseUrl: 'https://speech.googleapis.com',
            modelId: 'latest_long',
            isDefault: true,
            status: 'ACTIVE',
          },
          {
            id: 'tts-1',
            category: 'TTS',
            providerName: 'Google Cloud TTS',
            baseUrl: 'https://texttospeech.googleapis.com',
            modelId: 'standard',
            isDefault: true,
            status: 'ACTIVE',
          },
          {
            id: 'llm-1',
            category: 'LLM',
            providerName: 'Google Gemini (LLM)',
            baseUrl: 'https://generativelanguage.googleapis.com',
            modelId: 'gemini-2.5-flash',
            isDefault: true,
            status: 'ACTIVE',
          },
        ]}
        initialTrunks={[
          {
            id: 't1',
            organizationId: 'org1',
            organization: { name: 'Changunarayan Municipality' },
            providerLabel: 'changunaryan',
            botProvider: 'GOOGLE_CLOUD',
            sttNodeId: 'stt-1',
            ttsNodeId: 'tts-1',
            aiEngineNodeId: 'llm-1',
            host: '124.41.240.205',
            port: 5060,
            inboundExtension: '175',
            audioCodec: 'PCMU',
            maxConcurrentCalls: 15,
            techPrefix: '45454',
            rtpPortRange: '23060-23069',
            status: 'ACTIVE',
            peerMonitoring: true,
            connectionMode: 'SIP_REGISTER_MODE',
            username: 'sip-user-1',
            didsJson: JSON.stringify(['+97715000001', '+97715000002']),
            hasCredentials: true,
            credentialsSummary: {
              kind: 'service_account',
              clientEmail: 'rahul-nepali@command0524.iam.gserviceaccount.com',
              projectId: 'command0524',
            },
            hasPassword: true,
          },
        ]}
      />
    );

    expect(html).toContain('data-testid="sip-trunk-card-t1"');
    expect(html).toContain('Changunarayan Municipality');
    expect(html).toContain('changunaryan');
    expect(html).toContain('124.41.240.205:5060');
    expect(html).toContain('sip-user-1');
    expect(html).toContain('Saved (Encrypted)');
    expect(html).toContain('Enabled (OPTIONS)');
    expect(html).toContain('175');
    expect(html).toContain('PCMU');
    expect(html).toContain('15 calls');
    expect(html).toContain('45454');
    expect(html).toContain('UDP 23060-23069');
    expect(html).toContain('Connected · Disconnect');
    expect(html).toContain('aria-label="Disconnect changunaryan"');
    expect(html).toContain('+97715000001');
    expect(html).toContain('+97715000002');
    expect(html).toContain('Google Cloud Speech-to-Text (STT)');
    expect(html).toContain('Google Cloud TTS');
    expect(html).toContain('Google Gemini (LLM)');
    expect(html).toContain('Credentials Linked');
    expect(html).toContain('rahul-nepali@command0524.iam.gserviceaccount.com');
    expect(html).toContain('command0524');
    expect(html).toContain('aria-label="Edit changunaryan"');
    expect(html).toContain('aria-label="Delete changunaryan"');
  });

  it('extracts only non-secret credentials metadata without exposing private keys', () => {
    const summary = summarizeCredentialsPlaintext(
      JSON.stringify({
        type: 'service_account',
        project_id: 'command0524',
        private_key: '-----BEGIN PRIVATE KEY-----\nSECRET_KEY_MATERIAL\n-----END PRIVATE KEY-----',
        client_email: 'rahul-nepali@command0524.iam.gserviceaccount.com',
      })
    );

    expect(summary).toEqual({
      kind: 'service_account',
      clientEmail: 'rahul-nepali@command0524.iam.gserviceaccount.com',
      projectId: 'command0524',
    });
    expect(JSON.stringify(summary)).not.toContain('SECRET_KEY_MATERIAL');
  });

  it('normalizes RTP port ranges including 23060-23069 and prefers public IPv4 over 10.42.0.0', () => {
    expect(normalizeRtpRange('23060-23069')).toBe('23060-23069');
    expect(normalizeRtpRange('invalid')).toBe('10000-20000');

    const picked = pickPreferredGatewayIp({
      cni0: [
        { address: '10.42.0.0', netmask: '255.255.255.0', family: 'IPv4', mac: '00:00:00:00:00:00', internal: false, cidr: '10.42.0.0/24' },
      ],
      eth0: [
        { address: '103.118.182.114', netmask: '255.255.255.0', family: 'IPv4', mac: '00:00:00:00:00:01', internal: false, cidr: '103.118.182.114/24' },
      ],
    } as NodeJS.Dict<os.NetworkInterfaceInfo[]>);

    expect(picked).toBe('103.118.182.114');
  });
});
