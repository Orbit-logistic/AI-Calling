'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/Button';
import {
  Plus, Server, Phone, Lock, X, Eye, EyeOff, Info, Activity,
  Building2, Trash2, Cpu, CheckCircle2, AlertTriangle, Upload, KeyRound
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  AI_ENGINE_PRESETS,
  AiEnginePreset,
  AssignedOrgNodeSummary,
  getPresetByKey,
  inferBotProviderFromAssignedNodes,
  resolveSelectValueForAssignedNode,
} from '@/lib/ai/presets';
import { getSelectableGlobalNodes } from '@/lib/telephony/sip-node-selection';
import {
  REALTIME_BOT_PROVIDER,
  REALTIME_ENGINE_LABEL,
  getBotProviderLabel,
  isRealtimeBotProvider,
} from '@/lib/ai/voice-engine';

interface Organization {
  id: string;
  name: string;
}

interface GlobalNode {
  id: string;
  category: string; // 'LLM' | 'STT' | 'TTS'
  providerName: string;
  baseUrl: string;
  modelId: string;
  isDefault: boolean;
  status: string;
}

interface OrgAiNode {
  id: string;
  organizationId: string;
  nodeType: string;
  nodeName: string;
  baseUrl: string;
  modelId?: string | null;
}

interface SipTrunk {
  id: string;
  organizationId: string;
  organization?: { name: string } | null;
  providerLabel: string;
  botProvider?: string | null;
  aiEngineNodeId?: string | null;
  sttNodeId?: string | null;
  ttsNodeId?: string | null;
  inboundExtension?: string | null;
  audioCodec?: string | null;
  status?: string;
  peerMonitoring?: boolean;
  connectionMode?: string | null;
  techPrefix?: string | null;
  host: string;
  port: number;
  username?: string | null;
  didsJson?: unknown;
  hasCredentials?: boolean;
}

function isGoogleNode(node: GlobalNode): boolean {
  const txt = `${node.providerName} ${node.baseUrl}`.toLowerCase();
  return (
    txt.includes('googleapis.com') ||
    txt.includes('google') ||
    txt.includes('gemini') ||
    txt.includes('dialogflow')
  );
}

function inferBotProviderFromText(txt: string): string | null {
  const lower = txt.toLowerCase();
  if (lower.includes('dialogflow')) return 'DIALOGFLOW';
  if (
    lower.includes('googleapis.com') ||
    lower.includes('google') ||
    lower.includes('gemini')
  ) {
    return 'GOOGLE_CLOUD';
  }
  if (lower.includes('openai')) return 'OPENAI';
  if (lower.includes('elevenlabs')) return 'ELEVENLABS';
  if (lower.includes('retell')) return 'RETELL';
  return null;
}

function inferBotProviderFromNode(node: GlobalNode): string | null {
  return inferBotProviderFromText(`${node.providerName} ${node.baseUrl}`);
}

function matchesProvider(node: GlobalNode, provider: string): boolean {
  const txt = `${node.providerName} ${node.baseUrl}`.toLowerCase();
  if (provider === 'DIALOGFLOW') {
    return txt.includes('dialogflow') || isGoogleNode(node);
  }
  if (provider === 'GOOGLE_CLOUD') {
    return isGoogleNode(node);
  }
  if (provider === 'OPENAI') return txt.includes('openai');
  if (provider === 'ELEVENLABS') return txt.includes('elevenlabs');
  if (provider === 'RETELL') return txt.includes('retell');
  return false;
}

function getDefaultPresetForProvider(category: 'STT' | 'TTS' | 'LLM', provider: string): string {
  const map: Record<string, Partial<Record<'STT' | 'TTS' | 'LLM', string>>> = {
    GOOGLE_CLOUD: { STT: 'preset:google_stt', TTS: 'preset:google_tts', LLM: 'preset:gemini_llm' },
    DIALOGFLOW: { STT: 'preset:google_stt', TTS: 'preset:google_tts', LLM: 'preset:dialogflow_bot' },
    OPENAI: { STT: 'preset:openai_stt', TTS: 'preset:openai_tts', LLM: 'preset:openai_llm' },
    ELEVENLABS: { TTS: 'preset:elevenlabs_tts' },
  };
  return map[provider]?.[category] || '';
}

interface GatewayInfo {
  sipIp: string;
  sipPort: number;
  rtpRange: string;
}

export function TelephonyClient({
  initialTrunks,
  organizations,
  globalNodes = [],
  orgAiNodes = [],
  gatewayInfo = { sipIp: '127.0.0.1', sipPort: 5060, rtpRange: '10000-20000' },
}: {
  initialTrunks: SipTrunk[];
  organizations: Organization[];
  globalNodes?: GlobalNode[];
  orgAiNodes?: OrgAiNode[];
  gatewayInfo?: GatewayInfo;
}) {
  const [trunks, setTrunks] = useState<SipTrunk[]>(initialTrunks);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{
    success?: boolean;
    gatewayOnline?: boolean;
    resolvedIp?: string | null;
    message?: string;
  } | null>(null);
  const router = useRouter();

  const [formData, setFormData] = useState({
    organizationId: '',
    botProvider: '',
    aiEngineNodeId: '',
    sttNodeId: '',
    ttsNodeId: '',
    providerLabel: '',
    host: '',
    port: '5060',
    outboundProxy: '',
    transport: 'UDP',
    username: '',
    password: '',
    didNumbers: '',
    maxConcurrentCalls: '10',
    inboundExtension: '',
    audioCodec: 'PCMU',
    status: 'ACTIVE',
    peerMonitoring: false,
    connectionMode: 'SIP_REGISTER_MODE',
    techPrefix: '45454',
    googleCredentialsJson: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [orgSyncNote, setOrgSyncNote] = useState<string | null>(null);
  const [currentOrgAssignedNodes, setCurrentOrgAssignedNodes] = useState<AssignedOrgNodeSummary[]>([]);
  const [credentialsMeta, setCredentialsMeta] = useState<{
    fileName?: string;
    email?: string;
    projectId?: string;
    error?: string;
  } | null>(null);

  const selectableNodes = (category: 'STT' | 'TTS' | 'LLM') =>
    getSelectableGlobalNodes(category, globalNodes, currentOrgAssignedNodes);
  const sttNodes = selectableNodes('STT');
  const ttsNodes = selectableNodes('TTS');
  const llmNodes = selectableNodes('LLM');

  const parseCredentialsPreview = (raw: string, fileName?: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setCredentialsMeta(null);
      return;
    }
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as { client_email?: string; project_id?: string; private_key?: string };
        if (!parsed.client_email || !parsed.private_key) {
          setCredentialsMeta({
            fileName,
            error: 'JSON loaded, but missing client_email or private_key.',
          });
        } else {
          setCredentialsMeta({
            fileName,
            email: parsed.client_email,
            projectId: parsed.project_id,
          });
        }
      } catch {
        setCredentialsMeta({ fileName, error: 'Invalid JSON syntax.' });
      }
    } else {
      setCredentialsMeta({ fileName, email: 'API Key / Token provided' });
    }
  };

  const handleJsonKeyUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setFormData((prev) => ({ ...prev, googleCredentialsJson: text }));
      parseCredentialsPreview(text, file.name);
    } catch {
      setCredentialsMeta({ error: 'Failed to read uploaded JSON file.' });
    }
  };

  const applyAssignedPipelineForOrg = (orgId: string, assigned: AssignedOrgNodeSummary[]) => {
    setCurrentOrgAssignedNodes(assigned);
    const sttVal = resolveSelectValueForAssignedNode(
      assigned.find((a) => a.nodeType === 'STT'),
      globalNodes
    );
    const ttsVal = resolveSelectValueForAssignedNode(
      assigned.find((a) => a.nodeType === 'TTS'),
      globalNodes
    );
    const llmVal = resolveSelectValueForAssignedNode(
      assigned.find((a) => a.nodeType === 'LLM'),
      globalNodes
    );
    const inferredProvider = inferBotProviderFromAssignedNodes(assigned);

    setFormData((prev) => {
      if (prev.organizationId !== orgId) return prev;
      return {
        ...prev,
        sttNodeId: sttVal,
        ttsNodeId: ttsVal,
        aiEngineNodeId: llmVal,
        botProvider: inferredProvider,
      };
    });

    if (assigned.length > 0) {
      const orgName = organizations.find((o) => o.id === orgId)?.name || 'this client';
      setOrgSyncNote(
        `Auto-filled ${assigned.map((a) => `${a.nodeType}: ${a.nodeName}`).join(' • ')} from ${orgName} Client Assignments.`
      );
    } else {
      setOrgSyncNote(null);
    }
  };

  const handleOrgChange = async (orgId: string) => {
    if (!orgId) {
      setOrgSyncNote(null);
      setCurrentOrgAssignedNodes([]);
      setFormData((prev) => ({
        ...prev,
        organizationId: '',
        sttNodeId: '',
        ttsNodeId: '',
        aiEngineNodeId: '',
        botProvider: '',
      }));
      return;
    }

    // 1. Immediate pre-fill from server-rendered prop
    const initialAssigned = orgAiNodes.filter((n) => n.organizationId === orgId);
    setCurrentOrgAssignedNodes(initialAssigned);
    setFormData((prev) => ({
      ...prev,
      organizationId: orgId,
      sttNodeId: resolveSelectValueForAssignedNode(
        initialAssigned.find((a) => a.nodeType === 'STT'),
        globalNodes
      ),
      ttsNodeId: resolveSelectValueForAssignedNode(
        initialAssigned.find((a) => a.nodeType === 'TTS'),
        globalNodes
      ),
      aiEngineNodeId: resolveSelectValueForAssignedNode(
        initialAssigned.find((a) => a.nodeType === 'LLM'),
        globalNodes
      ),
      botProvider: inferBotProviderFromAssignedNodes(initialAssigned),
    }));

    if (initialAssigned.length > 0) {
      const orgName = organizations.find((o) => o.id === orgId)?.name || 'this client';
      setOrgSyncNote(
        `Auto-filled ${initialAssigned.map((a) => `${a.nodeType}: ${a.nodeName}`).join(' • ')} from ${orgName} Client Assignments.`
      );
    } else {
      setOrgSyncNote(null);
    }

    // 2. Live fetch latest Client Assignments in case they were just updated in AI Engines
    try {
      const res = await fetch(`/api/admin/organizations/${orgId}/ai-nodes`);
      if (res.ok) {
        const liveAssigned = (await res.json()) as AssignedOrgNodeSummary[];
        applyAssignedPipelineForOrg(orgId, liveAssigned);
      }
    } catch {
      // keep initial pre-fill
    }
  };

  const handleBotProviderChange = (provider: string) => {
    const pickMatching = (category: 'STT' | 'TTS' | 'LLM', nodes: GlobalNode[], currentId: string) => {
      const current = nodes.find((n) => n.id === currentId);
      if (current && matchesProvider(current, provider)) return currentId;
      const matched = nodes.find((n) => matchesProvider(n, provider));
      if (matched) return matched.id;
      return getDefaultPresetForProvider(category, provider) || currentId;
    };

    setFormData((prev) => ({
      ...prev,
      botProvider: provider,
      sttNodeId:
        resolveSelectValueForAssignedNode(
          currentOrgAssignedNodes.find((node) => node.nodeType === 'STT'),
          globalNodes
        ) || pickMatching('STT', sttNodes, prev.sttNodeId),
      ttsNodeId:
        resolveSelectValueForAssignedNode(
          currentOrgAssignedNodes.find((node) => node.nodeType === 'TTS'),
          globalNodes
        ) || pickMatching('TTS', ttsNodes, prev.ttsNodeId),
      aiEngineNodeId:
        resolveSelectValueForAssignedNode(
          currentOrgAssignedNodes.find((node) => node.nodeType === 'LLM'),
          globalNodes
        ) || pickMatching('LLM', llmNodes, prev.aiEngineNodeId),
    }));
  };

  const handleNodeSelect = (field: 'sttNodeId' | 'ttsNodeId' | 'aiEngineNodeId', nodeId: string) => {
    let inferred: string | null = null;
    if (nodeId.startsWith('preset:')) {
      const preset = getPresetByKey(nodeId.replace('preset:', ''));
      if (preset) inferred = inferBotProviderFromText(`${preset.name} ${preset.endpoint}`);
    } else {
      const selected = globalNodes.find((n) => n.id === nodeId);
      if (selected) inferred = inferBotProviderFromNode(selected);
    }

    setFormData((prev) => {
      let nextBotProvider = prev.botProvider;
      // Picking fallback nodes must not switch a trunk off the realtime engine.
      if (inferred && !isRealtimeBotProvider(prev.botProvider)) {
        if (!(prev.botProvider === 'DIALOGFLOW' && inferred === 'GOOGLE_CLOUD')) {
          nextBotProvider = inferred;
        }
      }
      return {
        ...prev,
        [field]: nodeId,
        botProvider: nextBotProvider,
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.organizationId) {
      alert('Please select an organization');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/admin/providers/telephony', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      if (res.ok) {
        const result = await res.json();
        const orgObj = organizations.find((o) => o.id === formData.organizationId);
        if (result.trunk) {
          setTrunks((prev) => [{ ...result.trunk, organization: orgObj || null }, ...prev]);
        }
        setIsModalOpen(false);
        router.refresh();
      } else {
        const err = await res.json().catch(() => ({ error: 'Failed to save SIP Trunk' }));
        alert('Error: ' + err.error);
      }
    } catch (err) {
      console.error(err);
      alert('Error saving SIP Trunk');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this SIP Trunk?')) return;
    try {
      const res = await fetch(`/api/admin/providers/telephony?id=${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setTrunks((prev) => prev.filter((t) => t.id !== id));
        router.refresh();
      }
    } catch {
      alert('Failed to delete');
    }
  };

  const handleTestConnectivity = async () => {
    setTestingConn(true);
    setConnResult(null);
    try {
      const res = await fetch('/api/admin/telephony/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: formData.host, port: formData.port }),
      });
      const data = await res.json();
      setConnResult(data);
    } catch {
      setConnResult({ success: false, message: 'Network error while testing SIP connectivity.' });
    } finally {
      setTestingConn(false);
    }
  };

  const getNodeName = (id?: string | null) =>
    id ? globalNodes.find((n) => n.id === id)?.providerName : null;

  const unusedPresets = (category: 'STT' | 'TTS' | 'LLM', saved: GlobalNode[]): AiEnginePreset[] =>
    AI_ENGINE_PRESETS.filter(
      (p) =>
        p.category === category &&
        !saved.some((n) => n.providerName === p.name || n.baseUrl === p.endpoint)
    );

  const sttPresets = unusedPresets('STT', sttNodes);
  const ttsPresets = unusedPresets('TTS', ttsNodes);
  const llmPresets = unusedPresets('LLM', llmNodes);

  const isGoogleMode =
    formData.botProvider === 'GOOGLE_CLOUD' || formData.botProvider === 'DIALOGFLOW';
  const hasGoogleStt =
    sttNodes.some((n) => isGoogleNode(n)) || formData.sttNodeId === 'preset:google_stt';
  const hasGoogleTts =
    ttsNodes.some((n) => isGoogleNode(n)) || formData.ttsNodeId === 'preset:google_tts';

  return (
    <div className="h-full flex flex-col gap-6 text-slate-700 dark:text-slate-300">
      <div className="flex justify-between items-center mb-2">
        <div>
          <h1 className="text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Phone className="w-8 h-8 text-indigo-600 dark:text-indigo-400" /> Organization SIP Trunks
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Map SIP trunks to specific organizations and connect them directly with your Global AI Nodes.
          </p>
        </div>
        <Button
          onClick={() => setIsModalOpen(true)}
          className="bg-indigo-600 hover:bg-indigo-500 text-white gap-2 font-bold rounded-xl px-5 shadow-[0_0_15px_rgba(79,70,229,0.3)]"
        >
          <Plus className="w-4 h-4" /> Add SIP Trunk
        </Button>
      </div>

      <div className="bg-white dark:bg-slate-900/50 border border-gray-200 dark:border-white/10 rounded-2xl overflow-hidden flex flex-col flex-1 shadow-sm">
        <table className="w-full text-left text-sm text-slate-700 dark:text-slate-300">
          <thead className="bg-gray-50 dark:bg-slate-950/50 border-b border-gray-200 dark:border-white/10 uppercase text-[10px] font-bold text-slate-500 tracking-wider">
            <tr>
              <th className="p-5">Organization</th>
              <th className="p-5">Trunk Name</th>
              <th className="p-5">Bot &amp; AI Nodes</th>
              <th className="p-5">Host / Ext</th>
              <th className="p-5">DIDs</th>
              <th className="p-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-white/5">
            {trunks.map((trunk) => {
              const sttLabel = getNodeName(trunk.sttNodeId);
              const ttsLabel = getNodeName(trunk.ttsNodeId);
              const llmLabel = getNodeName(trunk.aiEngineNodeId);

              return (
                <tr key={trunk.id} className="hover:bg-gray-50 dark:hover:bg-slate-800/30 transition-colors">
                  <td className="p-5 font-bold text-indigo-600 dark:text-indigo-300">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4" />
                      {trunk.organization?.name || 'Unknown'}
                    </div>
                  </td>
                  <td className="p-5 font-bold text-slate-900 dark:text-white">{trunk.providerLabel}</td>
                  <td className="p-5">
                    <div className="flex flex-col gap-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 dark:text-purple-400">
                        <Cpu className="w-3.5 h-3.5" />
                        {getBotProviderLabel(trunk.botProvider)}
                      </span>
                      {(sttLabel || ttsLabel || llmLabel) && (
                        <div className="flex flex-wrap gap-1">
                          {sttLabel && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              STT: {sttLabel}
                            </span>
                          )}
                          {ttsLabel && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                              TTS: {ttsLabel}
                            </span>
                          )}
                          {llmLabel && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                              LLM: {llmLabel}
                            </span>
                          )}
                          {trunk.hasCredentials && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                              Credentials Linked
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="p-5 font-mono text-emerald-600 dark:text-emerald-400">
                    <div>
                      {trunk.host}:{trunk.port}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {trunk.connectionMode === 'IP_TO_IP_TRUNK_MODE' || trunk.connectionMode === 'IP_TO_IP_TRUNK'
                        ? 'IP-to-IP Trunk Mode'
                        : 'SIP Register Mode'}
                      {trunk.inboundExtension ? ` • Ext: ${trunk.inboundExtension} (${trunk.audioCodec || 'PCMU'})` : ''}
                    </div>
                  </td>
                  <td className="p-5 font-mono">
                    {trunk.didsJson
                      ? (() => {
                          try {
                            return Array.isArray(trunk.didsJson)
                              ? trunk.didsJson.join(', ')
                              : typeof trunk.didsJson === 'string'
                                ? trunk.didsJson.startsWith('[')
                                  ? JSON.parse(trunk.didsJson).join(', ')
                                  : trunk.didsJson
                                : '';
                          } catch {
                            return String(trunk.didsJson);
                          }
                        })()
                      : ''}
                  </td>
                  <td className="p-5 text-right">
                    <button
                      onClick={() => handleDelete(trunk.id)}
                      className="text-red-500 hover:text-red-400 p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {trunks.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-500">
                  <Server className="w-12 h-12 text-slate-400 dark:text-slate-700 mx-auto mb-3" />
                  No SIP Trunks configured.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-gray-900/50 dark:bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            autoComplete="off"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-6xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="p-6 border-b border-slate-200 dark:border-white/10 flex justify-between items-center bg-gray-50 dark:bg-slate-900/90 z-10 shrink-0">
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Phone className="w-6 h-6 text-indigo-600 dark:text-indigo-400" /> Add SIP Trunk
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 flex flex-col lg:flex-row gap-6">
              {/* Left Column: Form */}
              <div className="flex-1 space-y-6">
                {/* Ownership Assignment */}
                <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-white/10 rounded-xl p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="bg-indigo-100 dark:bg-indigo-500/20 p-2 rounded-lg">
                      <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white text-lg">Ownership Assignment</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Assign this trunk to a client or organization.
                      </p>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                      Client (Organization) *
                    </label>
                    <select
                      required
                      value={formData.organizationId}
                      onChange={(e) => handleOrgChange(e.target.value)}
                      className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="">Select Client</option>
                      {organizations.map((org) => (
                        <option key={org.id} value={org.id}>
                          {org.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Bot Configuration */}
                <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-white/10 rounded-xl p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="bg-purple-500/20 p-2 rounded-lg">
                      <Activity className="w-5 h-5 text-purple-500 dark:text-purple-400" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white text-lg">Bot Configuration</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Connect this SIP trunk with Google Cloud, Dialogflow, or Global AI Nodes.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                        BOT Provider *
                      </label>
                      <select
                        required
                        value={formData.botProvider}
                        onChange={(e) => handleBotProviderChange(e.target.value)}
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="">Select BOT Provider</option>
                        <option value={REALTIME_BOT_PROVIDER}>{REALTIME_ENGINE_LABEL} (realtime, best quality)</option>
                        <option value="GOOGLE_CLOUD">Google Cloud (TTS / STT / Gemini)</option>
                        <option value="DIALOGFLOW">Google Dialogflow (CX / ES)</option>
                        <option value="OPENAI">OpenAI Voice Engine</option>
                        <option value="ELEVENLABS">ELEVENLABS</option>
                        <option value="RETELL">RETELL</option>
                        <option value="CUSTOM">Custom AI Engine</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                        Trunk Name *
                      </label>
                      <input
                        required
                        placeholder="e.g., Production Trunk"
                        value={formData.providerLabel}
                        onChange={(e) => setFormData({ ...formData, providerLabel: e.target.value })}
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  {isRealtimeBotProvider(formData.botProvider) && (
                    <div
                      data-testid="realtime-engine-note"
                      className="mb-4 flex items-start gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300"
                    >
                      <Info className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>
                        {REALTIME_ENGINE_LABEL} answers calls with one live speech-to-speech session: faster replies, more
                        natural voice and interruptions. Add its key and voice once in AI Engines (Create Global Node,
                        type {REALTIME_ENGINE_LABEL}). Your other providers stay available, and the STT, TTS and LLM
                        nodes below are used as the automatic fallback.
                      </span>
                    </div>
                  )}

                  {/* Global AI Nodes Linking */}
                  <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-slate-950/60 border border-indigo-200 dark:border-indigo-500/20 mb-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                        <Cpu className="w-4 h-4" /> Connected Global AI Nodes (from AI Engines)
                      </span>
                      <Link
                        href="/admin/ai-engines"
                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        Manage Nodes &rarr;
                      </Link>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                          STT Node (Speech-to-Text)
                        </label>
                        <select
                          value={formData.sttNodeId}
                          onChange={(e) => handleNodeSelect('sttNodeId', e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                        >
                          <option value="">-- Select STT Node --</option>
                          {sttNodes.length > 0 && (
                            <optgroup label="Saved Global Nodes">
                              {sttNodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.providerName}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {sttPresets.length > 0 && (
                            <optgroup label="Available Presets (Auto-Create)">
                              {sttPresets.map((p) => (
                                <option key={p.key} value={`preset:${p.key}`}>
                                  {p.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                          TTS Node (Text-to-Speech)
                        </label>
                        <select
                          value={formData.ttsNodeId}
                          onChange={(e) => handleNodeSelect('ttsNodeId', e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                        >
                          <option value="">-- Select TTS Node --</option>
                          {ttsNodes.length > 0 && (
                            <optgroup label="Saved Global Nodes">
                              {ttsNodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.providerName}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {ttsPresets.length > 0 && (
                            <optgroup label="Available Presets (Auto-Create)">
                              {ttsPresets.map((p) => (
                                <option key={p.key} value={`preset:${p.key}`}>
                                  {p.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                          LLM / Bot Node
                        </label>
                        <select
                          value={formData.aiEngineNodeId}
                          onChange={(e) => handleNodeSelect('aiEngineNodeId', e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                        >
                          <option value="">-- Select LLM / Bot Node --</option>
                          {llmNodes.length > 0 && (
                            <optgroup label="Saved Global Nodes">
                              {llmNodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.providerName}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {llmPresets.length > 0 && (
                            <optgroup label="Available Presets (Auto-Create)">
                              {llmPresets.map((p) => (
                                <option key={p.key} value={`preset:${p.key}`}>
                                  {p.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                    </div>

                    {isGoogleMode && (!hasGoogleStt || !hasGoogleTts) && (
                      <div className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          Google Cloud {!hasGoogleStt ? 'STT' : ''}
                          {!hasGoogleStt && !hasGoogleTts ? ' and ' : ''}
                          {!hasGoogleTts ? 'TTS' : ''} node not created yet in AI Engines.{' '}
                          <Link href="/admin/ai-engines" className="underline font-bold">
                            Create Google Cloud Node
                          </Link>{' '}
                          to auto-link it here.
                        </span>
                      </div>
                    )}

                    {(formData.sttNodeId || formData.ttsNodeId || formData.aiEngineNodeId) && (
                      <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          {orgSyncNote ||
                            "Saving this trunk will automatically bind the selected AI Nodes to this organization's live voice pipeline."}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Google Credentials JSON / Service Account Key / API Credentials */}
                  <div className="p-4 rounded-xl bg-gray-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 mb-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <KeyRound className="w-4 h-4 text-amber-500" />
                          API Credentials / Google Credentials JSON (Service Account Key)
                        </label>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Encrypted and synced to this organization&apos;s Google Cloud STT, TTS, Dialogflow, &amp; Gemini endpoints.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer transition-colors">
                        <Upload className="w-3.5 h-3.5" />
                        Upload JSON Key
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={handleJsonKeyUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <textarea
                      rows={3}
                      value={formData.googleCredentialsJson}
                      onChange={(e) => {
                        setFormData({ ...formData, googleCredentialsJson: e.target.value });
                        parseCredentialsPreview(e.target.value);
                      }}
                      placeholder='Paste Google Service Account JSON ({"type":"service_account","project_id":"...","private_key":"...","client_email":"..."}) or API Key'
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />

                    {credentialsMeta && (
                      <div
                        className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 ${
                          credentialsMeta.error
                            ? 'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400'
                            : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {credentialsMeta.error ? (
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {credentialsMeta.error
                            ? credentialsMeta.error
                            : `${credentialsMeta.fileName ? `[${credentialsMeta.fileName}] ` : ''}${credentialsMeta.email}${
                                credentialsMeta.projectId ? ` (Project: ${credentialsMeta.projectId})` : ''
                              }`}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                        Inbound Extension / DNIS
                      </label>
                      <input
                        placeholder="e.g. 2"
                        value={formData.inboundExtension}
                        onChange={(e) => setFormData({ ...formData, inboundExtension: e.target.value })}
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      />
                      <p className="text-[10px] text-slate-500 mt-1">PABX sends this extension</p>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                        Audio Codec *
                      </label>
                      <select
                        required
                        value={formData.audioCodec}
                        onChange={(e) => setFormData({ ...formData, audioCodec: e.target.value })}
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="PCMU">PCMU / G.711u</option>
                        <option value="PCMA">PCMA / G.711a</option>
                        <option value="OPUS">Opus</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                        Status *
                      </label>
                      <select
                        value={formData.status}
                        onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="ACTIVE">Active</option>
                        <option value="INACTIVE">Inactive</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                        Peer Monitoring
                      </label>
                      <div className="flex items-center gap-3 mt-2">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formData.peerMonitoring}
                            onChange={(e) => setFormData({ ...formData, peerMonitoring: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-500"></div>
                        </label>
                        <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                          {formData.peerMonitoring ? 'Enabled' : 'Disabled'}
                          <span className="text-xs text-slate-500 block">Sends periodic OPTIONS pings.</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Technical Configuration */}
                <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-white/10 rounded-xl p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white text-lg">Connection Details</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Choose how this client&apos;s IP PABX connects to the Voice AI gateway.
                      </p>
                    </div>
                    <div className="inline-flex rounded-xl bg-gray-100 dark:bg-slate-950 p-1 border border-slate-200 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, connectionMode: 'SIP_REGISTER_MODE' })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          formData.connectionMode === 'SIP_REGISTER_MODE'
                            ? 'bg-indigo-600 text-white shadow'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        SIP Register Mode
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData({ ...formData, connectionMode: 'IP_TO_IP_TRUNK_MODE', username: '', password: '' })
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          formData.connectionMode === 'IP_TO_IP_TRUNK_MODE'
                            ? 'bg-indigo-600 text-white shadow'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        IP-to-IP Trunk Mode
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-4 mb-4">
                    <div className="col-span-3">
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                        {formData.connectionMode === 'IP_TO_IP_TRUNK_MODE' ? 'Trusted IP-PBX Host IP *' : 'SIP Host / IP *'}
                      </label>
                      <input
                        required
                        placeholder={formData.connectionMode === 'IP_TO_IP_TRUNK_MODE' ? '192.168.1.50 or pbx.client.com' : '10.x.x.x or sip.provider.com'}
                        value={formData.host}
                        onChange={(e) => setFormData({ ...formData, host: e.target.value })}
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                        Port *
                      </label>
                      <input
                        required
                        type="number"
                        value={formData.port}
                        onChange={(e) => setFormData({ ...formData, port: e.target.value })}
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  {formData.connectionMode === 'SIP_REGISTER_MODE' ? (
                    <div className="grid grid-cols-2 gap-4 mb-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                          Auth Username *
                        </label>
                        <input
                          required
                          name="sip-auth-username"
                          autoComplete="off"
                          placeholder="demo@nexusaicall.com"
                          value={formData.username}
                          onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                          className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                          Auth Password *
                        </label>
                        <div className="relative">
                          <input
                            required
                            type={showPassword ? 'text' : 'password'}
                            name="sip-auth-password"
                            autoComplete="new-password"
                            value={formData.password}
                            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                            className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl pl-4 pr-10 py-3 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-3.5 text-slate-500 hover:text-slate-700 dark:text-slate-300"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3.5 text-xs text-emerald-700 dark:text-emerald-300">
                      <strong>IP-to-IP Trunk Mode Active:</strong> Does NOT send SIP REGISTER. Listens on port <strong>5060</strong> and accepts incoming SIP INVITE calls directly from the trusted IP-PBX Host IP above without authentication.
                    </div>
                  )}
                </div>

                {/* Call Routing Configuration */}
                <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-white/10 rounded-xl p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="bg-emerald-500/20 p-2 rounded-lg">
                      <Phone className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white text-lg">Call Routing Configuration</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Pick the DIDs that will route calls through this trunk.
                      </p>
                    </div>
                  </div>
                  <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl text-amber-600 dark:text-amber-400 text-sm mb-4">
                    <Info className="w-5 h-5 inline mr-2" /> Select a client above to properly route DIDs.
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                        DID Numbers *
                      </label>
                      <input
                        required
                        placeholder="+97715000000"
                        value={formData.didNumbers}
                        onChange={(e) => setFormData({ ...formData, didNumbers: e.target.value })}
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2 uppercase tracking-wider">
                        Channel Limit *
                      </label>
                      <input
                        required
                        type="number"
                        value={formData.maxConcurrentCalls}
                        onChange={(e) => setFormData({ ...formData, maxConcurrentCalls: e.target.value })}
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-slate-900 dark:text-white font-mono focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Whitelist & Tech Prefix */}
              <div className="w-full lg:w-96 space-y-6">
                {/* Whitelist Configuration */}
                <div className="bg-indigo-600 rounded-xl overflow-hidden shadow-lg border border-indigo-500">
                  <div className="p-4 bg-indigo-700/50 flex items-center gap-3 border-b border-indigo-500/50">
                    <Lock className="w-5 h-5 text-white" />
                    <div>
                      <h3 className="font-bold text-white">Whitelist Configuration</h3>
                      <p className="text-indigo-200 text-xs">Real IP, Ports &amp; Firewall Whitelist</p>
                    </div>
                  </div>
                  <div className="p-4 bg-white dark:bg-slate-900 space-y-4">
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">
                        Our SIP Gateway Endpoints (Allow on PABX)
                      </label>
                      <div className="bg-gray-50 dark:bg-slate-950 rounded-lg p-3 text-xs text-slate-700 dark:text-slate-300 font-mono border border-slate-200 dark:border-white/5 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-900 dark:text-white">{gatewayInfo.sipIp}</span>
                          <span className="text-slate-500">SIP Signaling (UDP/TCP)</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-900 dark:text-white">UDP {gatewayInfo.rtpRange}</span>
                          <span className="text-slate-500">RTP Voice Media</span>
                        </div>
                        {formData.host && (
                          <div className="flex justify-between items-center border-t border-slate-200 dark:border-white/10 pt-2">
                            <span className="text-emerald-600 dark:text-emerald-400">{formData.host}</span>
                            <span className="text-slate-500">Trusted PABX Host</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">SIP Port</label>
                        <div className="bg-gray-50 dark:bg-slate-950 rounded-lg p-2.5 text-sm text-slate-900 dark:text-white font-mono border border-slate-200 dark:border-white/5">
                          {gatewayInfo.sipPort} (UDP)
                        </div>
                      </div>
                      <div>
                        <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">RTP Ports</label>
                        <div className="bg-gray-50 dark:bg-slate-950 rounded-lg p-2.5 text-sm text-slate-900 dark:text-white font-mono border border-slate-200 dark:border-white/5">
                          {gatewayInfo.rtpRange}
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">Target URI (Put in PABX)</label>
                      <div className="bg-gray-50 dark:bg-slate-950 rounded-lg p-3 text-sm text-slate-900 dark:text-white font-mono border border-slate-200 dark:border-white/5 break-all">
                        {gatewayInfo.sipIp}:{gatewayInfo.sipPort}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleTestConnectivity}
                      disabled={testingConn}
                      className="w-full py-2.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors disabled:opacity-50"
                    >
                      {testingConn ? 'Testing DNS & SIP Port 5060...' : 'Run Live Connectivity & Whitelist Check'}
                    </button>
                    {connResult && (
                      <div
                        className={`text-xs p-2.5 rounded-lg border ${
                          connResult.success
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        <div className="font-bold mb-0.5">
                          {connResult.gatewayOnline ? 'SIP Gateway: Online (UDP 5060)' : 'SIP Gateway: Offline'}
                          {connResult.resolvedIp ? ` • DNS: ${connResult.resolvedIp}` : ''}
                        </div>
                        <div>{connResult.message}</div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Tech Prefix */}
                <div className="bg-blue-600 rounded-xl overflow-hidden shadow-lg border border-blue-500">
                  <div className="p-4 bg-blue-700/50 flex items-center gap-3 border-b border-blue-500/50">
                    <Server className="w-5 h-5 text-white" />
                    <h3 className="font-bold text-white">Tech Prefix</h3>
                  </div>
                  <div className="p-4 bg-white dark:bg-slate-900 space-y-3">
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">
                        Prefix Code (Nepal +977)
                      </label>
                      <input
                        value={formData.techPrefix}
                        onChange={(e) => setFormData({ ...formData, techPrefix: e.target.value })}
                        placeholder="45454"
                        className="w-full bg-gray-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-2xl font-bold text-blue-500 dark:text-blue-400 font-mono focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">
                        Example SIP Dial String (Nepal 977)
                      </label>
                      <div className="bg-gray-50 dark:bg-slate-950 rounded-lg p-3 text-sm text-slate-900 dark:text-white font-mono border border-slate-200 dark:border-white/5 break-all">
                        SIP/{formData.techPrefix || '45454'}977&lt;mobile_number&gt;@trunk
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 shrink-0 flex justify-end gap-3">
              <Button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="bg-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-300 dark:border-slate-700 px-6 py-2"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={loading}
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-8 py-2 rounded-xl shadow-[0_0_15px_rgba(37,99,235,0.4)]"
              >
                {loading ? 'Creating...' : 'Create SIP Trunk'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
