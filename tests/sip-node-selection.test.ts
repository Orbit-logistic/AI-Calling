import { describe, expect, it } from 'vitest';
import {
  getSelectableGlobalNodes,
  resolveSipNodeSelections,
} from '../src/lib/telephony/sip-node-selection';

const assignedNodes = [
  { nodeType: 'LLM', nodeName: 'Google Gemini for Changunarayan', baseUrl: 'https://llm.example' },
  { nodeType: 'STT', nodeName: 'Google STT for Changunarayan', baseUrl: 'https://stt.example' },
  { nodeType: 'TTS', nodeName: 'Google TTS for Changunarayan', baseUrl: 'https://tts.example' },
];

const globalNodes = [
  { id: 'llm-id', category: 'LLM', providerName: 'Google Gemini for Changunarayan', baseUrl: 'https://llm.example', modelId: 'gemini' },
  { id: 'stt-id', category: 'STT', providerName: 'Google STT for Changunarayan', baseUrl: 'https://stt.example', modelId: 'stt' },
  { id: 'tts-id', category: 'TTS', providerName: 'Google TTS for Changunarayan', baseUrl: 'https://tts.example', modelId: 'tts' },
];

describe('SIP trunk AI node selection', () => {
  it('uses the organization-assigned pipeline when the form sends no node selections', () => {
    expect(resolveSipNodeSelections({}, assignedNodes, globalNodes)).toEqual({
      llm: 'llm-id',
      stt: 'stt-id',
      tts: 'tts-id',
    });
  });

  it('keeps explicit selections and fills only omitted nodes from the organization pipeline', () => {
    expect(
      resolveSipNodeSelections({ llm: 'explicit-llm', stt: '' }, assignedNodes, globalNodes)
    ).toEqual({
      llm: 'explicit-llm',
      stt: 'stt-id',
      tts: 'tts-id',
    });
  });

  it('resolves same-endpoint nodes by their assigned name first', () => {
    const sameEndpointNodes = [
      ...globalNodes,
      {
        id: 'other-llm',
        category: 'LLM',
        providerName: 'Different Gemini Node',
        baseUrl: 'https://llm.example',
        modelId: 'other',
      },
    ];

    expect(resolveSipNodeSelections({}, assignedNodes, sameEndpointNodes).llm).toBe('llm-id');
  });

  it('keeps an organization-assigned node selectable even if it is no longer active', () => {
    const nodesWithStatus = [
      { ...globalNodes[0], status: 'INACTIVE' },
      { ...globalNodes[1], status: 'ACTIVE' },
      { ...globalNodes[2], status: 'ACTIVE' },
      {
        id: 'unassigned-inactive',
        category: 'LLM',
        providerName: 'Old Unassigned Node',
        baseUrl: 'https://old.example',
        modelId: 'old',
        status: 'INACTIVE',
      },
    ];

    expect(getSelectableGlobalNodes('LLM', nodesWithStatus, assignedNodes).map((node) => node.id)).toEqual([
      'llm-id',
    ]);
  });
});
