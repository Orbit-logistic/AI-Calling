import {
  AssignedOrgNodeSummary,
  SavedGlobalNodeSummary,
  resolveSelectValueForAssignedNode,
} from '@/lib/ai/presets';

export interface SelectableGlobalNode extends SavedGlobalNodeSummary {
  status: string;
}

export interface SipNodeSelections {
  llm: string;
  stt: string;
  tts: string;
}

export function getSelectableGlobalNodes<T extends SelectableGlobalNode>(
  category: 'LLM' | 'STT' | 'TTS' | 'REALTIME',
  globalNodes: T[],
  assignedNodes: AssignedOrgNodeSummary[]
): T[] {
  const assignedNodeIds = new Set(
    assignedNodes
      .filter((node) => node.nodeType === category)
      .map((node) => resolveSelectValueForAssignedNode(node, globalNodes))
      .filter((nodeId) => nodeId && !nodeId.startsWith('preset:'))
  );

  return globalNodes.filter(
    (node) =>
      node.category === category &&
      (node.status === 'ACTIVE' || assignedNodeIds.has(node.id))
  );
}

export function resolveSipNodeSelections(
  requested: Partial<SipNodeSelections>,
  assignedNodes: AssignedOrgNodeSummary[],
  globalNodes: SavedGlobalNodeSummary[]
): SipNodeSelections {
  const resolve = (requestedValue: string | null | undefined, nodeType: string) => {
    if (typeof requestedValue === 'string' && requestedValue.trim()) return requestedValue.trim();
    return resolveSelectValueForAssignedNode(
      assignedNodes.find((node) => node.nodeType === nodeType),
      globalNodes
    );
  };

  return {
    llm: resolve(requested.llm, 'LLM'),
    stt: resolve(requested.stt, 'STT'),
    tts: resolve(requested.tts, 'TTS'),
  };
}
