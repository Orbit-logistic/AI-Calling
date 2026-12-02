import { describe, expect, it } from 'vitest';
import {
  humanHandoffReply,
  isHumanHandoffRequest,
  isNepaliText,
  NEXUS_CEO_WHATSAPP_URL,
} from '../src/lib/public/concierge';

describe('public concierge language and handoff', () => {
  it('detects Nepali script for replies and speech selection', () => {
    expect(isNepaliText('नमस्ते, Nexus बारे बताउनुहोस्')).toBe(true);
    expect(isNepaliText('Tell me about Nexus')).toBe(false);
  });

  it('routes human-support requests to the configured CEO WhatsApp contact', () => {
    expect(isHumanHandoffRequest('I want to talk to a real person')).toBe(true);
    expect(isHumanHandoffRequest('म मान्छेसँग कुरा गर्न चाहन्छु')).toBe(true);
    expect(isHumanHandoffRequest('I need to contact support')).toBe(true);
    expect(isHumanHandoffRequest('What is a human agent?')).toBe(false);
    expect(isHumanHandoffRequest('What is Customer 360 CRM?')).toBe(false);
    expect(NEXUS_CEO_WHATSAPP_URL).toBe('https://wa.me/9779840077623');
  });

  it('answers handoff requests in the visitor language', () => {
    expect(humanHandoffReply(true)).toContain('WhatsApp');
    expect(humanHandoffReply(false)).toContain('Mr. Rahul Sharma');
  });
});
