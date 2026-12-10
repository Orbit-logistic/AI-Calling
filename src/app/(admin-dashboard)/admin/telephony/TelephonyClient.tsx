'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/Button';
import {
  Plus, Server, Phone, Lock, X, Eye, EyeOff, Info, Activity,
  Building2, Trash2, Cpu, CheckCircle2, AlertTriangle, Upload, KeyRound, Pencil, Power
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
import type { CredentialsSummary } from '@/lib/telephony/credentials-summary';
import {
  DEFAULT_RTP_RANGE,
  RTP_PORT_PRESETS,
  normalizeRtpRange,
} from '@/lib/telephony/gateway-config';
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
  category: string; // 'LLM' | 'STT' | 'TTS' | 'REALTIME'
  providerName: string;
  baseUrl: string;
  modelId: string;
  voiceId?: string | null;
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
  rtpPortRange?: string | null;
  maxConcurrentCalls?: number;
  host: string;
  port: number;
  username?: string | null;
  didsJson?: unknown;
  hasCredentials?: boolean;
  credentialsSummary?: CredentialsSummary | null;
  hasPassword?: boolean;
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

function getDidList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value !== 'string' || !value.trim()) return [];

  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item).trim()).filter(Boolean);
    }
  } catch {
    // Fallback to comma-separated string
  }

  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function getDidNumbers(value: unknown): string {
  return getDidList(value).join(', ');
}

function getEmptyFormData() {
  return {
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
    rtpPortRange: DEFAULT_RTP_RANGE,
    googleCredentialsJson: '',
  };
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
  const [editingTrunk, setEditingTrunk] = useState<SipTrunk | null>(null);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [liveStatusById, setLiveStatusById] = useState<
    Record<string, { gatewayOnline: boolean; sipReachable: boolean; message: string }>
  >({});
  const [trunkPendingDelete, setTrunkPendingDelete] = useState<SipTrunk | null>(null);
  const [deleteConfirmationName, setDeleteConfirmationName] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{
    success?: boolean;
    gatewayOnline?: boolean;
    resolvedIp?: string | null;
    message?: string;
  } | null>(null);
  const router = useRouter();

  const [formData, setFormData] = useState(getEmptyFormData);

  const [showPassword, setShowPassword] = useState(false);
  const [replacingCredentials, setReplacingCredentials] = useState(false);
  const [orgSyncNote, setOrgSyncNote] = useState<string | null>(null);
  const [currentOrgAssignedNodes, setCurrentOrgAssignedNodes] = useState<AssignedOrgNodeSummary[]>([]);
  const [credentialsMeta, setCredentialsMeta] = useState<{
    fileName?: string;
    email?: string;
    projectId?: string;
    error?: string;
  } | null>(null);

  const selectableNodes = (category: 'STT' | 'TTS' | 'LLM' | 'REALTIME') =>
    getSelectableGlobalNodes(category, globalNodes, currentOrgAssignedNodes);
  const sttNodes = selectableNodes('STT');
  const ttsNodes = selectableNodes('TTS');
  const llmNodes = selectableNodes('LLM');
  const realtimeNodes = selectableNodes('REALTIME');

  useEffect(() => {
    let active = true;
    const probeActiveTrunks = async () => {
      const activeTrunks = initialTrunks.filter((t) => t.status === 'ACTIVE' && t.host);
      await Promise.all(
        activeTrunks.map(async (trunk) => {
          try {
            const res = await fetch('/api/admin/telephony/test-connection', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ host: trunk.host, port: trunk.port }),
            });
            if (!res.ok) return;
            const data = (await res.json()) as {
              gatewayOnline?: boolean;
              sipProbe?: { reachable?: boolean };
              message?: string;
            };
            if (!active) return;
            setLiveStatusById((prev) => ({
              ...prev,
              [trunk.id]: {
                gatewayOnline: Boolean(data.gatewayOnline),
                sipReachable: Boolean(data.sipProbe?.reachable),
                message: data.message || '',
              },
            }));
          } catch {
            // Ignore transient check failure
          }
        })
      );
    };
    void probeActiveTrunks();
    return () => {
      active = false;
    };
  }, [initialTrunks]);

  const handleToggleConnection = async (trunk: SipTrunk, shouldConnect: boolean) => {
    setTogglingId(trunk.id);
    try {
      const res = await fetch('/api/admin/providers/telephony', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: trunk.id, connect: shouldConnect }),
      });
      const data = (await res.json()) as {
        trunk?: { id: string; status: string };
        connectivity?: { gatewayOnline?: boolean; sipReachable?: boolean; message?: string };
        error?: string;
      };
      if (!res.ok) {
        alert(data.error || 'Failed to update IP-PABX connection state');
        return;
      }
      if (data.trunk) {
        setTrunks((prev) =>
          prev.map((item) =>
            item.id === trunk.id ? { ...item, status: data.trunk!.status } : item
          )
        );
      }
      if (data.connectivity) {
        setLiveStatusById((prev) => ({
          ...prev,
          [trunk.id]: {
            gatewayOnline: Boolean(data.connectivity?.gatewayOnline),
            sipReachable: Boolean(data.connectivity?.sipReachable),
            message: data.connectivity?.message || '',
          },
        }));
      }
      router.refresh();
    } catch {
      alert('Network error while toggling SIP trunk connection.');
    } finally {
      setTogglingId(null);
    }
  };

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
      setReplacingCredentials(true);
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

    setFormData((prev) => {
      const assignedRealtimeId = resolveSelectValueForAssignedNode(
        currentOrgAssignedNodes.find((node) => node.nodeType === 'REALTIME'),
        globalNodes
      );
      const defaultRealtimeId =
        assignedRealtimeId ||
        realtimeNodes.find((n) => n.isDefault)?.id ||
        realtimeNodes[0]?.id ||
        '';

      return {
        ...prev,
        botProvider: provider,
        sttNodeId:
          resolveSelectValueForAssignedNode(
            currentOrgAssignedNodes.find((node) => node.nodeType === 'STT'),
            globalNodes
          ) || (isRealtimeBotProvider(provider) ? prev.sttNodeId : pickMatching('STT', sttNodes, prev.sttNodeId)),
        ttsNodeId:
          resolveSelectValueForAssignedNode(
            currentOrgAssignedNodes.find((node) => node.nodeType === 'TTS'),
            globalNodes
          ) || (isRealtimeBotProvider(provider) ? prev.ttsNodeId : pickMatching('TTS', ttsNodes, prev.ttsNodeId)),
        aiEngineNodeId: isRealtimeBotProvider(provider)
          ? (realtimeNodes.some((n) => n.id === prev.aiEngineNodeId) ? prev.aiEngineNodeId : defaultRealtimeId)
          : resolveSelectValueForAssignedNode(
              currentOrgAssignedNodes.find((node) => node.nodeType === 'LLM'),
              globalNodes
            ) || pickMatching('LLM', llmNodes, prev.aiEngineNodeId),
      };
    });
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
        method: editingTrunk ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, id: editingTrunk?.id }),
      });
      if (res.ok) {
        const result = await res.json();
        const orgObj = organizations.find((o) => o.id === formData.organizationId);
        if (result.trunk) {
          const savedTrunk: SipTrunk = {
            ...result.trunk,
            credentialsSummary:
              result.trunk.credentialsSummary ??
              (editingTrunk && !formData.googleCredentialsJson.trim()
                ? editingTrunk.credentialsSummary
                : null),
            organization: orgObj || null,
          };
          setTrunks((prev) =>
            editingTrunk
              ? prev.map((trunk) => (trunk.id === editingTrunk.id ? savedTrunk : trunk))
              : [savedTrunk, ...prev]
          );
        }
        setIsModalOpen(false);
        setEditingTrunk(null);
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

  const openDeleteConfirmation = (trunk: SipTrunk) => {
    setDeleteConfirmationName('');
    setDeleteReason('');
    setTrunkPendingDelete(trunk);
  };

  const closeDeleteConfirmation = () => {
    if (deletingId) return;
    setTrunkPendingDelete(null);
    setDeleteConfirmationName('');
    setDeleteReason('');
  };

  const handleDelete = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !trunkPendingDelete ||
      deleteConfirmationName !== trunkPendingDelete.organization?.name ||
      !deleteReason.trim()
    ) return;

    setDeletingId(trunkPendingDelete.id);
    try {
      const res = await fetch(`/api/admin/providers/telephony?id=${trunkPendingDelete.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName: deleteConfirmationName,
          reason: deleteReason.trim(),
        }),
      });
      if (res.ok) {
        setTrunks((prev) => prev.filter((t) => t.id !== trunkPendingDelete.id));
        setTrunkPendingDelete(null);
        setDeleteConfirmationName('');
        setDeleteReason('');
        router.refresh();
      } else {
        const err = await res.json().catch(() => ({ error: 'Failed to delete SIP Trunk' }));
        alert('Error: ' + err.error);
      }
    } catch (error) {
      console.error('Error deleting SIP Trunk:', error);
      alert('Failed to delete SIP Trunk. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const openCreateModal = () => {
    setEditingTrunk(null);
    setFormData(getEmptyFormData());
    setShowPassword(false);
    setReplacingCredentials(false);
    setCurrentOrgAssignedNodes([]);
    setCredentialsMeta(null);
    setOrgSyncNote(null);
    setConnResult(null);
    setIsModalOpen(true);
  };

  const openEditModal = (trunk: SipTrunk) => {
    setEditingTrunk(trunk);
    setShowPassword(false);
    setReplacingCredentials(false);
    const assigned = orgAiNodes.filter((node) => node.organizationId === trunk.organizationId);
    setCurrentOrgAssignedNodes(assigned);

    const fallbackStt =
      trunk.sttNodeId ||
      resolveSelectValueForAssignedNode(
        assigned.find((a) => a.nodeType === 'STT'),
        globalNodes
      );
    const fallbackTts =
      trunk.ttsNodeId ||
      resolveSelectValueForAssignedNode(
        assigned.find((a) => a.nodeType === 'TTS'),
        globalNodes
      );
    const fallbackLlm =
      trunk.aiEngineNodeId ||
      resolveSelectValueForAssignedNode(
        assigned.find((a) => a.nodeType === 'LLM'),
        globalNodes
      );

    setFormData({
      ...getEmptyFormData(),
      organizationId: trunk.organizationId,
      botProvider: trunk.botProvider || 'CUSTOM',
      aiEngineNodeId: fallbackLlm,
      sttNodeId: fallbackStt,
      ttsNodeId: fallbackTts,
      providerLabel: trunk.providerLabel,
      host: trunk.host,
      port: String(trunk.port),
      username: trunk.username || '',
      didNumbers: getDidNumbers(trunk.didsJson),
      maxConcurrentCalls: String(trunk.maxConcurrentCalls || 10),
      inboundExtension: trunk.inboundExtension || '',
      audioCodec: trunk.audioCodec || 'PCMU',
      status: trunk.status || 'ACTIVE',
      peerMonitoring: Boolean(trunk.peerMonitoring),
      connectionMode:
        trunk.connectionMode === 'IP_TO_IP_TRUNK' || trunk.connectionMode === 'IP_TO_IP_TRUNK_MODE'
          ? 'IP_TO_IP_TRUNK_MODE'
          : 'SIP_REGISTER_MODE',
      techPrefix: trunk.techPrefix || '45454',
      rtpPortRange: normalizeRtpRange(trunk.rtpPortRange || gatewayInfo.rtpRange),
    });
    setCredentialsMeta(null);
    setOrgSyncNote(null);
    setConnResult(null);
    setIsModalOpen(true);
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
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-5 mb-2">
        <div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-indigo-100 dark:bg-indigo-500/15 p-3">
              <Phone className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                Organization SIP Trunks
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Manage organization connections, routing, and AI configuration.
              </p>
            </div>
          </div>
          <p className="mt-4 ml-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
            {trunks.length} {trunks.length === 1 ? 'trunk' : 'trunks'} configured
          </p>
        </div>
        <Button
          onClick={openCreateModal}
          className="bg-indigo-600 hover:bg-indigo-500 text-white gap-2 font-bold rounded-xl px-5 py-3 shadow-[0_0_15px_rgba(79,70,229,0.3)] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> Add SIP Trunk
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-5">
        {trunks.map((trunk) => {
          const sttLabel = getNodeName(trunk.sttNodeId);
          const ttsLabel = getNodeName(trunk.ttsNodeId);
          const llmLabel = getNodeName(trunk.aiEngineNodeId);
          const isNexusRealtime = isRealtimeBotProvider(trunk.botProvider);
          const activeRealtimeNode = isNexusRealtime
            ? globalNodes.find((n) => n.id === trunk.aiEngineNodeId && n.category === 'REALTIME') ||
              globalNodes.find((n) => n.category === 'REALTIME' && n.isDefault && n.status === 'ACTIVE') ||
              globalNodes.find((n) => n.category === 'REALTIME' && n.status === 'ACTIVE') ||
              null
            : null;
          const isIpTrunk =
            trunk.connectionMode === 'IP_TO_IP_TRUNK_MODE' || trunk.connectionMode === 'IP_TO_IP_TRUNK';
          const didList = getDidList(trunk.didsJson);

          return (
            <div
              key={trunk.id}
              data-testid={`sip-trunk-card-${trunk.id}`}
              className="rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md dark:border-white/10 dark:bg-slate-900/75 overflow-hidden"
            >
              {/* Card Header */}
              <div className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50/80 px-6 py-4 dark:border-white/10 dark:bg-slate-950/50 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        {trunk.organization?.name || 'Unknown organization'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          trunk.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 border border-slate-200 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            trunk.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {trunk.status === 'ACTIVE' ? 'Active' : trunk.status || 'Unknown'}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300">
                        {isIpTrunk ? 'IP-to-IP Trunk' : 'SIP Register'}
                      </span>
                    </div>
                    <h2 className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white break-words">
                      {trunk.providerLabel}
                    </h2>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {(() => {
                    const live = liveStatusById[trunk.id];
                    const isTrunkActive = trunk.status === 'ACTIVE';
                    const isLiveConnected =
                      isTrunkActive && (!live || (live.gatewayOnline && live.sipReachable));
                    const isBusy = togglingId === trunk.id;

                    return (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleConnection(trunk, !isLiveConnected)}
                        aria-label={
                          isLiveConnected
                            ? `Disconnect ${trunk.providerLabel}`
                            : `Connect ${trunk.providerLabel}`
                        }
                        title={
                          live?.message ||
                          (isLiveConnected
                            ? 'Connected to IP-PABX — click to disconnect'
                            : 'Not connected — click to connect to IP-PABX')
                        }
                        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold text-white transition-all disabled:opacity-60 ${
                          isLiveConnected
                            ? 'bg-gradient-to-b from-emerald-400 via-emerald-500 to-green-600 border border-emerald-400 shadow-[0_6px_18px_rgba(16,185,129,0.45),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-105'
                            : 'bg-gradient-to-b from-rose-400 via-red-500 to-red-600 border border-red-400 shadow-[0_6px_18px_rgba(239,68,68,0.45),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isLiveConnected
                              ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.95)] animate-pulse'
                              : 'bg-white/90'
                          }`}
                        />
                        <Power className="h-3.5 w-3.5" />
                        <span>
                          {isBusy
                            ? isLiveConnected
                              ? 'Disconnecting...'
                              : 'Connecting...'
                            : isLiveConnected
                            ? 'Connected · Disconnect'
                            : isTrunkActive
                            ? 'Not Connected · Connect'
                            : 'Disconnected · Connect'}
                        </span>
                      </button>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={() => openEditModal(trunk)}
                    aria-label={`Edit ${trunk.providerLabel}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs font-bold text-indigo-700 shadow-xs transition hover:border-indigo-300 hover:bg-indigo-50 dark:border-indigo-500/30 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => openDeleteConfirmation(trunk)}
                    disabled={deletingId === trunk.id}
                    aria-label={`Delete ${trunk.providerLabel}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-bold text-red-600 shadow-xs transition hover:border-red-300 hover:bg-red-50 disabled:opacity-50 dark:border-red-500/30 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>

              {liveStatusById[trunk.id]?.message &&
                trunk.status === 'ACTIVE' &&
                !(liveStatusById[trunk.id].gatewayOnline && liveStatusById[trunk.id].sipReachable) && (
                  <div className="border-b border-rose-200 bg-rose-50/90 px-6 py-2.5 text-xs font-medium text-rose-700 flex items-center gap-2 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{liveStatusById[trunk.id].message}</span>
                  </div>
                )}

              {/* Card Body: 3 Clear Info Boxes */}
              <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 lg:grid-cols-3">
                {/* Box 1: Connection & Auth */}
                <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-slate-950/40">
                  <div>
                    <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Server className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      Connection &amp; Auth
                    </div>
                    <div className="space-y-2.5 text-xs">
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-slate-900/70">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          SIP Host / Port
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300 break-all">
                          {trunk.host}:{trunk.port}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-slate-900/70">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Auth User
                          </div>
                          <div className="mt-0.5 font-mono font-semibold text-slate-800 dark:text-slate-200 break-all">
                            {isIpTrunk ? 'IP Auth' : trunk.username || 'Not set'}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-slate-900/70">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {isIpTrunk ? 'Auth Mode' : 'SIP Password'}
                          </div>
                          <div className="mt-0.5 font-semibold text-slate-800 dark:text-slate-200">
                            {isIpTrunk
                              ? 'Trusted IP'
                              : trunk.hasPassword
                              ? 'Saved (Encrypted)'
                              : 'Not set'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-white/10 dark:bg-slate-900/70">
                    <span className="font-semibold text-slate-500 dark:text-slate-400">Peer Monitoring</span>
                    <span
                      className={`font-bold ${
                        trunk.peerMonitoring
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {trunk.peerMonitoring ? 'Enabled (OPTIONS)' : 'Disabled'}
                    </span>
                  </div>
                </div>

                {/* Box 2: Routing, Media & DIDs */}
                <div className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-slate-950/40">
                  <div>
                    <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Phone className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      Routing, Media &amp; DIDs
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-slate-900/70">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Inbound Ext
                        </div>
                        <div className="mt-0.5 font-mono font-bold text-slate-800 dark:text-slate-100">
                          {trunk.inboundExtension || 'Not set'}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-slate-900/70">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Audio Codec
                        </div>
                        <div className="mt-0.5 font-mono font-bold text-slate-800 dark:text-slate-100">
                          {trunk.audioCodec || 'PCMU'}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-slate-900/70">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Channel Limit
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                          {trunk.maxConcurrentCalls || 10} calls
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-slate-900/70">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Tech Prefix
                        </div>
                        <div className="mt-0.5 font-mono font-bold text-blue-600 dark:text-blue-400">
                          {trunk.techPrefix || '45454'}
                        </div>
                      </div>
                      <div className="col-span-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-slate-900/70 flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          RTP Ports
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                          UDP {trunk.rtpPortRange || gatewayInfo.rtpRange || DEFAULT_RTP_RANGE}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-slate-900/70">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      DID Numbers
                    </div>
                    {didList.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {didList.map((did, idx) => (
                          <span
                            key={`${did}-${idx}`}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 break-all dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"
                          >
                            {did}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">No DIDs assigned</span>
                    )}
                  </div>
                </div>

                {/* Box 3: AI Engine & Pipeline */}
                <div className="flex flex-col justify-between rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-4 md:col-span-2 lg:col-span-1 dark:border-indigo-500/20 dark:bg-indigo-500/[0.06]">
                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                        <Cpu className="h-4 w-4 shrink-0" />
                        AI Pipeline
                      </div>
                      <span className="rounded-md border border-purple-200 bg-white px-2.5 py-0.5 text-xs font-bold text-purple-700 dark:border-purple-500/30 dark:bg-slate-900 dark:text-purple-300">
                        {getBotProviderLabel(trunk.botProvider)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {(isNexusRealtime
                        ? [
                            {
                              label: 'ENGINE',
                              name: `${activeRealtimeNode?.providerName || 'Nexus engine'}${
                                activeRealtimeNode?.voiceId ? ` (Voice: ${activeRealtimeNode.voiceId})` : ''
                              }`,
                              color: 'border-emerald-200 dark:border-emerald-500/20',
                              labelColor: 'text-emerald-700 dark:text-emerald-300',
                            },
                            {
                              label: 'PIPELINE',
                              name: 'All-in-One (STT + LLM + TTS)',
                              color: 'border-indigo-200 dark:border-indigo-500/20',
                              labelColor: 'text-indigo-700 dark:text-indigo-300',
                            },
                            {
                              label: 'MODE',
                              name:
                                sttLabel || ttsLabel
                                  ? `Realtime S2S (Fallback: ${[sttLabel, ttsLabel].filter(Boolean).join(' / ')})`
                                  : 'Realtime Speech-to-Speech (Locked)',
                              color: 'border-purple-200 dark:border-purple-500/20',
                              labelColor: 'text-purple-700 dark:text-purple-300',
                            },
                          ]
                        : [
                            {
                              label: 'STT',
                              name: sttLabel,
                              color: 'border-emerald-200 dark:border-emerald-500/20',
                              labelColor: 'text-emerald-700 dark:text-emerald-300',
                            },
                            {
                              label: 'TTS',
                              name: ttsLabel,
                              color: 'border-blue-200 dark:border-blue-500/20',
                              labelColor: 'text-blue-700 dark:text-blue-300',
                            },
                            {
                              label: 'LLM',
                              name: llmLabel,
                              color: 'border-purple-200 dark:border-purple-500/20',
                              labelColor: 'text-purple-700 dark:text-purple-300',
                            },
                          ]
                      ).map((node) => (
                        <div
                          key={node.label}
                          className={`flex min-w-0 items-start gap-2 rounded-lg border bg-white/90 px-3 py-2 dark:bg-slate-900/70 ${node.color}`}
                        >
                          <span className={`w-14 shrink-0 pt-0.5 text-[10px] font-bold uppercase tracking-wide ${node.labelColor}`}>
                            {node.label}
                          </span>
                          <span className="min-w-0 break-words text-xs font-medium text-slate-700 dark:text-slate-200">
                            {node.name || 'Not linked'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3">
                    {trunk.hasCredentials ? (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                        <div className="flex items-center justify-center gap-1.5 font-semibold">
                          <Lock className="h-3.5 w-3.5" /> Credentials Linked
                        </div>
                        {trunk.credentialsSummary?.clientEmail && (
                          <div className="mt-1 text-center font-mono text-[10px] text-emerald-700/90 break-all dark:text-emerald-200">
                            {trunk.credentialsSummary.clientEmail}
                            {trunk.credentialsSummary.projectId ? ` (${trunk.credentialsSummary.projectId})` : ''}
                          </div>
                        )}
                        {!trunk.credentialsSummary?.clientEmail && trunk.credentialsSummary?.keyHint && (
                          <div className="mt-1 text-center font-mono text-[10px] text-emerald-700/90 dark:text-emerald-200">
                            Key: {trunk.credentialsSummary.keyHint}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="inline-flex w-full items-center justify-center rounded-lg border border-slate-200 bg-white/70 px-3 py-1.5 text-xs font-medium text-slate-500 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-400">
                        No API Credentials Uploaded
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {trunks.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm dark:border-white/10 dark:bg-slate-900/70">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-500/10">
              <Server className="h-7 w-7 text-indigo-500" />
            </div>
            <p className="font-semibold text-slate-800 dark:text-slate-200">No SIP trunks configured</p>
            <p className="mt-1 text-sm text-slate-500">Add a trunk to connect an organization to your voice gateway.</p>
          </div>
        )}
      </div>

      {trunkPendingDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleDelete}
            className="w-full max-w-md overflow-hidden rounded-xl border border-gray-100 bg-white shadow-2xl dark:border-red-500/20 dark:bg-slate-900"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-trunk-title"
          >
            <div className="flex items-center justify-between border-b border-red-100 bg-red-50 p-5 dark:border-red-500/20 dark:bg-red-500/10">
              <h2 id="delete-trunk-title" className="flex items-center gap-3 text-lg font-bold text-red-700 dark:text-red-300">
                <AlertTriangle className="h-6 w-6" />
                Delete SIP Trunk
              </h2>
              <button
                type="button"
                onClick={closeDeleteConfirmation}
                disabled={Boolean(deletingId)}
                aria-label="Close delete confirmation"
                className="text-red-400 hover:text-red-600 disabled:opacity-50 dark:text-red-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <p className="text-sm text-gray-700 dark:text-slate-300">
                You are about to permanently delete the SIP trunk{' '}
                <strong className="text-black dark:text-white">{trunkPendingDelete.providerLabel}</strong> for{' '}
                <strong className="text-black dark:text-white">
                  {trunkPendingDelete.organization?.name || 'Unknown organization'}
                </strong>
                . This action cannot be undone. All trunk routing, DIDs, and credentials will be removed.
              </p>
              <div className="space-y-2">
                <label htmlFor="delete-trunk-confirmation" className="block text-sm font-medium text-gray-700 dark:text-slate-200">
                  Please type <strong>{trunkPendingDelete.organization?.name || 'the organization name'}</strong> to confirm:
                </label>
                <input
                  id="delete-trunk-confirmation"
                  type="text"
                  autoFocus
                  autoComplete="off"
                  value={deleteConfirmationName}
                  onChange={(event) => setDeleteConfirmationName(event.target.value)}
                  placeholder={trunkPendingDelete.organization?.name || ''}
                  className="w-full rounded border border-gray-300 bg-white p-2 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20 dark:border-white/10 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="delete-trunk-reason" className="block text-sm font-medium text-gray-700 dark:text-slate-200">
                  Reason for deletion:
                </label>
                <textarea
                  id="delete-trunk-reason"
                  value={deleteReason}
                  onChange={(event) => setDeleteReason(event.target.value)}
                  placeholder="e.g. Trunk replaced or closed"
                  rows={2}
                  required
                  className="w-full rounded border border-gray-300 bg-white p-2 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/20 dark:border-white/10 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <Button
                  type="button"
                  onClick={closeDeleteConfirmation}
                  disabled={Boolean(deletingId)}
                  className="bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    Boolean(deletingId) ||
                    !trunkPendingDelete.organization?.name ||
                    deleteConfirmationName !== trunkPendingDelete.organization.name ||
                    !deleteReason.trim()
                  }
                  className="flex items-center bg-red-600 text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {deletingId ? (
                    'Deleting...'
                  ) : (
                    <>
                      <Trash2 className="mr-2 h-4 w-4" /> Delete SIP Trunk
                    </>
                  )}
                </Button>
              </div>
            </div>
          </form>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-gray-900/50 dark:bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            autoComplete="off"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-6xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="p-6 border-b border-slate-200 dark:border-white/10 flex justify-between items-center bg-gray-50 dark:bg-slate-900/90 z-10 shrink-0">
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Phone className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                {editingTrunk ? 'Edit SIP Trunk' : 'Add SIP Trunk'}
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
                      className="mb-4 space-y-3 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300"
                    >
                      <div className="flex items-start gap-2">
                        <Info className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>
                          <strong>{REALTIME_ENGINE_LABEL} (All-in-One Pipeline):</strong> Handles STT + LLM + TTS in
                          one live session — no separate STT/TTS/LLM selection needed. Lock your organization directly to
                          the Nexus Engine node below.
                        </span>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-emerald-900 dark:text-emerald-200 mb-1 uppercase">
                          Select Nexus Engine Node (Locked for this Organization)
                        </label>
                        <select
                          value={realtimeNodes.some((n) => n.id === formData.aiEngineNodeId) ? formData.aiEngineNodeId : ''}
                          onChange={(e) => handleNodeSelect('aiEngineNodeId', e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-500/30 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                        >
                          <option value="">-- Auto-use Default Active Nexus Engine --</option>
                          {realtimeNodes.map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.providerName}
                              {n.voiceId ? ` · Voice: ${n.voiceId}` : ''}
                              {n.modelId ? ` · ${n.modelId}` : ''}
                              {n.isDefault ? ' (Default)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Global AI Nodes Linking */}
                  {isRealtimeBotProvider(formData.botProvider) ? (
                    <details className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-white/10 mb-4">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300 select-none">
                        Optional: Fallback Cascade Nodes (Google / ElevenLabs STT, TTS, LLM)
                      </summary>
                      <div className="mt-3 space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                              STT Node
                            </label>
                            <select
                              value={formData.sttNodeId}
                              onChange={(e) => handleNodeSelect('sttNodeId', e.target.value)}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                            >
                              <option value="">-- None (Nexus Only) --</option>
                              {sttNodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.providerName}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                              TTS Node
                            </label>
                            <select
                              value={formData.ttsNodeId}
                              onChange={(e) => handleNodeSelect('ttsNodeId', e.target.value)}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                            >
                              <option value="">-- None (Nexus Only) --</option>
                              {ttsNodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.providerName}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                              Fallback LLM Node
                            </label>
                            <select
                              value={llmNodes.some((n) => n.id === formData.aiEngineNodeId) ? formData.aiEngineNodeId : ''}
                              onChange={(e) => handleNodeSelect('aiEngineNodeId', e.target.value)}
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                            >
                              <option value="">-- None (Nexus Only) --</option>
                              {llmNodes.map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.providerName}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    </details>
                  ) : (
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
                  )}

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
                      <div className="flex items-center gap-2">
                        {editingTrunk?.hasCredentials && !replacingCredentials && !formData.googleCredentialsJson && (
                          <button
                            type="button"
                            onClick={() => setReplacingCredentials(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            Replace Key
                          </button>
                        )}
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
                    </div>

                    {editingTrunk?.hasCredentials && !replacingCredentials && !formData.googleCredentialsJson ? (
                      <div className="space-y-2.5">
                        <div className="text-xs px-3 py-2.5 rounded-lg border bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-bold">
                              Saved &amp; Encrypted — kept automatically on save
                            </div>
                            {editingTrunk.credentialsSummary?.kind === 'service_account' && (
                              <div className="font-mono text-[11px] break-all">
                                {editingTrunk.credentialsSummary.clientEmail || 'Service Account'}
                                {editingTrunk.credentialsSummary.projectId
                                  ? ` (Project: ${editingTrunk.credentialsSummary.projectId})`
                                  : ''}
                              </div>
                            )}
                            {editingTrunk.credentialsSummary?.kind === 'api_key' && (
                              <div className="font-mono text-[11px]">
                                API Key: {editingTrunk.credentialsSummary.keyHint || '••••'}
                              </div>
                            )}
                          </div>
                        </div>

                        {editingTrunk.credentialsSummary?.kind === 'service_account' && (
                          <pre className="w-full overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2 text-[11px] font-mono text-slate-600 dark:text-slate-300">
{JSON.stringify(
  {
    type: 'service_account',
    project_id: editingTrunk.credentialsSummary.projectId || '(saved)',
    client_email: editingTrunk.credentialsSummary.clientEmail || '(saved)',
    private_key: '•••••••• (encrypted & stored safely on server)',
  },
  null,
  2
)}
                          </pre>
                        )}
                      </div>
                    ) : (
                      <textarea
                        rows={3}
                        value={formData.googleCredentialsJson}
                        onChange={(e) => {
                          setFormData({ ...formData, googleCredentialsJson: e.target.value });
                          parseCredentialsPreview(e.target.value);
                        }}
                        placeholder={
                          editingTrunk
                            ? 'Leave blank to keep saved credentials, or paste a replacement API key / Google Service Account JSON.'
                            : 'Paste Google Service Account JSON ({"type":"service_account","project_id":"...","private_key":"...","client_email":"..."}) or API Key'
                        }
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      />
                    )}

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
                          Auth Password {editingTrunk ? '(optional)' : '*'}
                          {editingTrunk?.hasPassword && (
                            <span className="ml-2 inline-flex items-center rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold normal-case text-emerald-600 dark:text-emerald-300">
                              Saved (Encrypted)
                            </span>
                          )}
                        </label>
                        <div className="relative">
                          <input
                            required={!editingTrunk || !editingTrunk.hasPassword}
                            type={showPassword ? 'text' : 'password'}
                            name="sip-auth-password"
                            autoComplete="new-password"
                            value={formData.password}
                            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                            placeholder={editingTrunk ? 'Leave blank to keep current password' : ''}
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
                <div className="rounded-xl overflow-hidden shadow-lg border border-indigo-500 bg-white dark:bg-slate-900">
                  <div className="p-4 bg-indigo-600 flex items-center gap-3 border-b border-indigo-500/50">
                    <Lock className="w-5 h-5 text-white" />
                    <div>
                      <h3 className="font-bold text-white">Whitelist Configuration</h3>
                      <p className="text-indigo-100 text-xs">Real IP, Ports &amp; Firewall Whitelist</p>
                    </div>
                  </div>
                  <div className="no-glass-scope p-4 bg-white dark:bg-slate-900 space-y-4">
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">
                        Our SIP Gateway Endpoints (Allow on PABX)
                      </label>
                      <div className="bg-slate-50 dark:bg-slate-950 rounded-lg p-3 text-xs text-slate-800 dark:text-slate-200 font-mono border border-slate-200 dark:border-white/10 space-y-2">
                        <div className="flex justify-between items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">{gatewayInfo.sipIp}</span>
                          <span className="text-slate-500 dark:text-slate-400">SIP Signaling (UDP/TCP)</span>
                        </div>
                        <div className="flex justify-between items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">
                            UDP {formData.rtpPortRange || gatewayInfo.rtpRange}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">RTP Voice Media</span>
                        </div>
                        {formData.host && (
                          <div className="flex justify-between items-center gap-2 border-t border-slate-200 dark:border-white/10 pt-2">
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">{formData.host}</span>
                            <span className="text-slate-500 dark:text-slate-400">Trusted PABX Host</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">SIP Port</label>
                        <div className="bg-slate-50 dark:bg-slate-950 rounded-lg p-2.5 text-sm text-slate-900 dark:text-white font-mono border border-slate-200 dark:border-white/10">
                          {gatewayInfo.sipPort} (UDP)
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="rtp-port-range-select"
                          className="text-[10px] uppercase font-bold text-slate-500 mb-1 block"
                        >
                          RTP Ports
                        </label>
                        <select
                          id="rtp-port-range-select"
                          value={
                            RTP_PORT_PRESETS.some((p) => p.value === formData.rtpPortRange)
                              ? formData.rtpPortRange
                              : 'CUSTOM'
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'CUSTOM') {
                              setFormData({ ...formData, rtpPortRange: '' });
                            } else {
                              setFormData({ ...formData, rtpPortRange: val });
                            }
                          }}
                          className="w-full bg-slate-50 dark:bg-slate-950 rounded-lg p-2.5 text-xs font-bold text-slate-900 dark:text-white font-mono border border-slate-200 dark:border-white/10 focus:outline-none focus:border-indigo-500"
                        >
                          {RTP_PORT_PRESETS.map((preset) => (
                            <option key={preset.value} value={preset.value}>
                              {preset.label}
                            </option>
                          ))}
                          <option value="CUSTOM">Custom Range...</option>
                        </select>
                      </div>
                    </div>
                    {!RTP_PORT_PRESETS.some((p) => p.value === formData.rtpPortRange) && (
                      <div>
                        <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">
                          Custom RTP Port Range (start-end)
                        </label>
                        <input
                          value={formData.rtpPortRange}
                          onChange={(e) => setFormData({ ...formData, rtpPortRange: e.target.value })}
                          placeholder="23060-23069"
                          className="w-full bg-slate-50 dark:bg-slate-950 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white font-mono border border-slate-200 dark:border-white/10 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    )}
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">Target URI (Put in PABX)</label>
                      <div className="bg-slate-50 dark:bg-slate-950 rounded-lg p-3 text-sm text-slate-900 dark:text-white font-mono border border-slate-200 dark:border-white/10 break-all">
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
                <div className="rounded-xl overflow-hidden shadow-lg border border-blue-500 bg-white dark:bg-slate-900">
                  <div className="p-4 bg-blue-600 flex items-center gap-3 border-b border-blue-500/50">
                    <Server className="w-5 h-5 text-white" />
                    <h3 className="font-bold text-white">Tech Prefix</h3>
                  </div>
                  <div className="no-glass-scope p-4 bg-white dark:bg-slate-900 space-y-3">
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
                {loading ? (editingTrunk ? 'Saving...' : 'Creating...') : (editingTrunk ? 'Save Changes' : 'Create SIP Trunk')}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
