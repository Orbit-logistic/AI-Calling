'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  ReactFlow,
  Controls,
  Background,
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  Node,
  Edge,
  ReactFlowProvider,
  useReactFlow,
  Connection,
  NodeChange,
  EdgeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Save, RotateCcw, Phone, CheckCircle2, AlertCircle } from 'lucide-react';
import { ClientModuleGate } from '@/components/layout/ClientModuleGate';

import { CustomNode } from '@/components/pipeline/CustomNode';
import { SidebarLeft } from '@/components/pipeline/SidebarLeft';
import {
  SidebarRight,
  KnowledgeItem,
  VoiceServiceSummary,
  CallResultsSummary,
} from '@/components/pipeline/SidebarRight';
import { DialerPanel } from '@/components/pipeline/DialerPanel';
import { ResourceModals, AgentScriptItem } from '@/components/pipeline/ResourceModals';

const nodeTypes = {
  custom: CustomNode,
};

function buildDefaultCallFlow(orgName: string, assignedNumbers: string[]): { nodes: Node[]; edges: Edge[] } {
  const numberLabel =
    assignedNumbers.length > 0 ? assignedNumbers.join(', ') : 'Assigned Voice Line';
  return {
    nodes: [
      {
        id: '1',
        type: 'custom',
        position: { x: 280, y: 40 },
        data: {
          label: 'Inbound Voice Call',
          roleType: 'inbound_trigger',
          icon: 'inbound',
          color: 'blue',
          type: 'trigger',
          layout: 'vertical',
          sublabel: numberLabel,
        },
      },
      {
        id: '2',
        type: 'custom',
        position: { x: 265, y: 210 },
        data: {
          label: 'AI Voice Agent',
          roleType: 'ai_agent',
          icon: 'ai',
          color: 'purple',
          layout: 'horizontal',
          hasToggle: true,
          toggleLabel: 'Knowledge Base RAG',
          toggleEnabled: true,
          language: 'ne-NP',
          greeting: `नमस्ते, म ${orgName} को एआई सहायक हुँ। म तपाईंलाई कसरी सहयोग गर्न सक्छु?`,
          systemPrompt:
            'Greet callers warmly, answer inquiries accurately using the organization knowledge base, and offer transfer to human staff when requested.',
          sublabel: 'Greets caller & answers inquiries',
        },
        selected: true,
      },
      {
        id: '3',
        type: 'custom',
        position: { x: 265, y: 380 },
        data: {
          label: 'Condition (If/Else)',
          roleType: 'condition',
          icon: 'logic',
          layout: 'horizontal',
          conditionRule: 'Caller requests human support',
          sublabel: 'Needs staff handoff?',
        },
      },
      {
        id: '4',
        type: 'custom',
        position: { x: 70, y: 540 },
        data: {
          label: 'Transfer to Staff',
          roleType: 'transfer',
          icon: 'prospect',
          color: 'orange',
          type: 'end',
          layout: 'horizontal',
          targetExtension: '100',
          sublabel: 'Forward to Extension 100',
        },
      },
      {
        id: '5',
        type: 'custom',
        position: { x: 450, y: 540 },
        data: {
          label: 'Save Call Outcome',
          roleType: 'crm_log',
          icon: 'action',
          type: 'end',
          layout: 'horizontal',
          outcomeTag: 'Resolved by AI',
          sublabel: 'Log call summary & transcript',
        },
      },
    ],
    edges: [
      {
        id: 'e1-2',
        source: '1',
        target: '2',
        type: 'smoothstep',
        style: { stroke: 'rgba(255,255,255,0.35)', strokeWidth: 2 },
      },
      {
        id: 'e2-3',
        source: '2',
        target: '3',
        type: 'smoothstep',
        style: { stroke: 'rgba(255,255,255,0.35)', strokeWidth: 2 },
      },
      {
        id: 'e3-4',
        source: '3',
        sourceHandle: 'true',
        target: '4',
        type: 'smoothstep',
        style: { stroke: '#34d399', strokeWidth: 2 },
      },
      {
        id: 'e3-5',
        source: '3',
        sourceHandle: 'false',
        target: '5',
        type: 'smoothstep',
        style: { stroke: '#fbbf24', strokeWidth: 2 },
      },
    ],
  };
}

function PipelineFlow() {
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveBanner, setSaveBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const [orgName, setOrgName] = useState('Organization');
  const [voiceService, setVoiceService] = useState<VoiceServiceSummary>({
    isLineActive: false,
    isAiReady: false,
    isPartiallyProvisioned: false,
    assignedNumbers: [],
    channelCapacity: 0,
  });
  const [results, setResults] = useState<CallResultsSummary>({
    remainingMinutes: 0,
    totalCalls: 0,
    completedCalls: 0,
    missedCalls: 0,
    recentCalls: [],
  });
  const [agents, setAgents] = useState<AgentScriptItem[]>([]);
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeItem[]>([]);

  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isDialerOpen, setIsDialerOpen] = useState(false);
  const [activeResource, setActiveResource] = useState<string | null>(null);

  const { screenToFlowPosition } = useReactFlow();

  const loadPipelineData = useCallback(async (preserveGraph = false) => {
    try {
      const res = await fetch('/api/org/pipeline');
      if (!res.ok) return;
      const data = await res.json();

      setOrgName(data.organizationName || 'Organization');
      if (data.voiceService) setVoiceService(data.voiceService);
      if (data.results) setResults(data.results);
      if (Array.isArray(data.agents)) setAgents(data.agents);
      if (Array.isArray(data.knowledgeBases)) setKnowledgeBases(data.knowledgeBases);

      if (!preserveGraph) {
        if (data.workflow && Array.isArray(data.workflow.nodes) && data.workflow.nodes.length > 0) {
          setNodes(data.workflow.nodes);
          setEdges(Array.isArray(data.workflow.edges) ? data.workflow.edges : []);
        } else {
          const fallback = buildDefaultCallFlow(
            data.organizationName || 'Organization',
            data.voiceService?.assignedNumbers || []
          );
          setNodes(fallback.nodes);
          setEdges(fallback.edges);
          setSelectedNodeId('2');
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPipelineData(false);
  }, [loadPipelineData]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;

  const onNodesChange = useCallback(
    (changes: NodeChange<Node>[]) => setNodes((nds) => applyNodeChanges(changes, nds)),
    []
  );
  const onEdgesChange = useCallback(
    (changes: EdgeChange<Edge>[]) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    []
  );
  const onConnect = useCallback(
    (params: Connection) =>
      setEdges((eds) =>
        addEdge(
          { ...params, type: 'smoothstep', animated: true, style: { stroke: '#6366f1', strokeWidth: 2 } },
          eds
        )
      ),
    []
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const type = event.dataTransfer.getData('application/reactflow');
      const dataStr = event.dataTransfer.getData('application/reactflow-data');
      if (!type || !dataStr) return;

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      const parsedData = JSON.parse(dataStr);
      const newId = `node-${Date.now()}`;
      const newNode: Node = {
        id: newId,
        type,
        position,
        data: parsedData,
      };
      setNodes((nds) => nds.concat(newNode));
      setSelectedNodeId(newId);
    },
    [screenToFlowPosition]
  );

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    setSelectedNodeId(node.id);
    setActiveResource(null);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null);
  }, []);

  const handleUpdateNode = useCallback((nodeId: string, dataPatch: Record<string, unknown>) => {
    setNodes((prev) =>
      prev.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              data: {
                ...(n.data || {}),
                ...dataPatch,
              },
            }
          : n
      )
    );
  }, []);

  const handleDeleteNode = useCallback((nodeId: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== nodeId));
    setEdges((prev) => prev.filter((e) => e.source !== nodeId && e.target !== nodeId));
    setSelectedNodeId((curr) => (curr === nodeId ? null : curr));
  }, []);

  const handleSaveFlow = async () => {
    setSaving(true);
    setSaveBanner(null);
    try {
      const res = await fetch('/api/org/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-flow',
          name: `${orgName} Voice AI Call Flow`,
          nodes,
          edges,
          isActive: true,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setSaveBanner({ ok: false, text: err?.error || 'Failed to save call flow.' });
      } else {
        setSaveBanner({ ok: true, text: 'Call flow saved & synced.' });
        await loadPipelineData(true);
      }
    } catch {
      setSaveBanner({ ok: false, text: 'Network error saving call flow.' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    const def = buildDefaultCallFlow(orgName, voiceService.assignedNumbers);
    setNodes(def.nodes);
    setEdges(def.edges);
    setSelectedNodeId('2');
    setSaveBanner(null);
  };

  const handleSaveAgent = async (payload: {
    id?: string;
    name: string;
    greeting: string;
    systemPrompt: string;
    language: string;
  }) => {
    const res = await fetch('/api/org/pipeline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save-agent', ...payload }),
    });
    if (res.ok) await loadPipelineData(true);
  };

  const handleDeleteAgent = async (id: string) => {
    const res = await fetch(`/api/org/pipeline?kind=agent&id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) await loadPipelineData(true);
  };

  const handleSaveKnowledge = async (payload: { name: string; content: string }) => {
    const res = await fetch('/api/org/pipeline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save-knowledge', ...payload }),
    });
    if (res.ok) {
      setSaveBanner({ ok: true, text: 'Knowledge Base updated for live calls.' });
      await loadPipelineData(true);
    }
  };

  const handleDeleteKnowledge = async (id: string) => {
    const res = await fetch(`/api/org/pipeline?kind=knowledge&id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) await loadPipelineData(true);
  };

  const activeScriptForDialer =
    (selectedNode?.data?.script as string) ||
    (selectedNode?.data?.greeting as string) ||
    (nodes.find((n) => n.data?.roleType === 'ai_agent')?.data?.greeting as string) ||
    agents[0]?.greeting ||
    '';

  if (loading) {
    return (
      <div className="h-full w-full flex items-center justify-center text-white/70 text-sm">
        Loading Voice AI Call Flow...
      </div>
    );
  }

  return (
    <div className="no-glass-scope flex h-full w-full bg-slate-950/35 backdrop-blur-md font-sans overflow-hidden text-white relative rounded-3xl border border-white/30 shadow-2xl">
      <SidebarLeft
        onResourceClick={(id) => setActiveResource(id)}
        counts={{
          agents: agents.length,
          knowledgeBases: knowledgeBases.length,
          totalCalls: results.totalCalls,
          isServiceReady: voiceService.isLineActive && (voiceService.isAiReady || voiceService.isPartiallyProvisioned),
        }}
      />

      <div className="flex-1 h-full relative" ref={reactFlowWrapper}>
        {/* Floating Canvas Header Bar */}
        <div className="absolute top-4 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-2xl bg-slate-900/80 backdrop-blur-xl border border-white/10">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                voiceService.isLineActive ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span className="text-xs font-bold text-white">{orgName} Call Flow</span>
            <span className="text-[11px] text-white/55 hidden sm:inline">
              • {results.completedCalls}/{results.totalCalls} Completed
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            {saveBanner && (
              <div
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
                  saveBanner.ok
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-200 border border-rose-500/30'
                }`}
              >
                {saveBanner.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                {saveBanner.text}
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsDialerOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-xl"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-400" /> Test Call
            </button>

            <button
              type="button"
              onClick={handleResetDefault}
              className="px-3 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-white/80 hover:text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-xl"
              title="Reset to default call flow"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>

            <button
              type="button"
              onClick={handleSaveFlow}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Call Flow'}
            </button>
          </div>
        </div>

        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          onDrop={onDrop}
          onDragOver={onDragOver}
          nodeTypes={nodeTypes}
          colorMode="dark"
          fitView
        >
          <Background color="#ffffff" gap={24} size={2} style={{ opacity: 0.14 }} />
          <Controls className="bg-white/10 border-white/20 fill-white rounded-xl backdrop-blur-md" />
        </ReactFlow>

        <DialerPanel
          isOpen={isDialerOpen}
          onClose={() => setIsDialerOpen(false)}
          defaultScript={activeScriptForDialer}
          onCallStarted={() => loadPipelineData(true)}
        />

        <ResourceModals
          activeResource={activeResource}
          onClose={() => setActiveResource(null)}
          agents={agents}
          knowledgeBases={knowledgeBases}
          voiceService={voiceService}
          results={results}
          onSaveAgent={handleSaveAgent}
          onDeleteAgent={handleDeleteAgent}
          onSaveKnowledge={handleSaveKnowledge}
          onDeleteKnowledge={handleDeleteKnowledge}
        />
      </div>

      <SidebarRight
        selectedNode={selectedNode}
        onUpdateNode={handleUpdateNode}
        onDeleteNode={handleDeleteNode}
        onCallClick={() => setIsDialerOpen(true)}
        activeResource={activeResource}
        knowledgeBases={knowledgeBases}
        voiceService={voiceService}
        results={results}
        onQuickSaveKnowledge={async (name, content) => {
          await handleSaveKnowledge({ name, content });
        }}
      />
    </div>
  );
}

export default function PipelinePage() {
  return (
    <ClientModuleGate moduleSlug="call_flow" moduleTitle="Visual Call Flow Studio">
      <div className="h-[calc(100vh-64px)] md:h-[calc(100vh-4rem)] w-full">
        <ReactFlowProvider>
          <PipelineFlow />
        </ReactFlowProvider>
      </div>
    </ClientModuleGate>
  );
}
