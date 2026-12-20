import { prisma } from '@/lib/db';
import { encryptSecret } from '@/lib/encryption';
import { getPresetByKey, type TaskAiProtocol } from '@/lib/ai/presets';
import { invalidateEngineConfigCache } from '@/lib/ai/resolveEngine';
import { inferTaskAiProtocol } from '@/lib/ai/task-ai';
import { isTaskAiCategory, TASK_AI_CATEGORY } from '@/lib/ai/voice-engine';

export type TaskAiAssignmentMode = 'global_default' | 'global_node' | 'preset' | 'custom';

export interface TaskAiAssignmentInput {
  mode: TaskAiAssignmentMode;
  globalNodeId?: string;
  presetKey?: string;
  nodeName?: string;
  baseUrl?: string;
  modelId?: string;
  apiKey?: string;
  keepExistingKey?: boolean;
  protocol?: TaskAiProtocol;
}

export class TaskAiAssignmentError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'TaskAiAssignmentError';
    this.status = status;
  }
}

export function validateTaskAiAssignmentInput(input: TaskAiAssignmentInput): void {
  if (!input || !input.mode) {
    throw new TaskAiAssignmentError('Choose a Task AI setup mode.');
  }
  if (input.mode === 'global_default') return;

  if (input.mode === 'global_node') {
    if (!input.globalNodeId || !input.globalNodeId.trim()) {
      throw new TaskAiAssignmentError('Select a Global Task AI node.');
    }
    return;
  }

  if (input.mode === 'preset') {
    const preset = input.presetKey ? getPresetByKey(input.presetKey) : undefined;
    if (!preset || !isTaskAiCategory(preset.category)) {
      throw new TaskAiAssignmentError('Select a valid Task AI preset.');
    }
    return;
  }

  if (input.mode === 'custom') {
    const baseUrl = String(input.baseUrl || '').trim();
    if (!baseUrl) {
      throw new TaskAiAssignmentError('Enter a Base URL for the custom Task AI endpoint.');
    }
    let parsed: URL;
    try {
      parsed = new URL(baseUrl);
    } catch {
      throw new TaskAiAssignmentError('Enter a valid Base URL (http:// or https://).');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new TaskAiAssignmentError('Base URL must use HTTP or HTTPS.');
    }
    return;
  }

  throw new TaskAiAssignmentError('Unsupported Task AI assignment mode.');
}

/**
 * Saves or clears ONLY the organization's TASK_AI node.
 * Strictly isolated from REALTIME (Nexus engine / Gemini Live), LLM, STT, and TTS nodes.
 */
export async function saveOrganizationTaskAiNode(
  organizationId: string,
  input: TaskAiAssignmentInput
) {
  validateTaskAiAssignmentInput(input);

  const existingTaskNode = await prisma.organizationAiNode.findFirst({
    where: { organizationId, nodeType: TASK_AI_CATEGORY },
    select: { id: true, encryptedAuthToken: true },
  });

  if (input.mode === 'global_default') {
    await prisma.organizationAiNode.deleteMany({
      where: { organizationId, nodeType: TASK_AI_CATEGORY },
    });
    invalidateEngineConfigCache(organizationId);
    return null;
  }

  let nodeName = 'Custom Task AI';
  let baseUrl = '';
  let modelId = 'default';
  let encryptedAuthToken: string | null = null;
  let protocol: TaskAiProtocol = 'OPENAI_COMPATIBLE';

  const customApiKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : '';

  if (input.mode === 'global_node') {
    const globalNode = await prisma.aIEngineConfig.findUnique({
      where: { id: String(input.globalNodeId).trim() },
    });
    if (!globalNode || !isTaskAiCategory(globalNode.category)) {
      throw new TaskAiAssignmentError('Selected Global Task AI node was not found.', 404);
    }
    nodeName = globalNode.providerName;
    baseUrl = globalNode.baseUrl;
    modelId = globalNode.modelId || 'default';
    if (customApiKey) {
      encryptedAuthToken = encryptSecret(customApiKey);
    } else if (input.keepExistingKey && existingTaskNode?.encryptedAuthToken) {
      encryptedAuthToken = existingTaskNode.encryptedAuthToken;
    } else {
      encryptedAuthToken = globalNode.apiKey || null;
    }

    let headerProto: string | undefined;
    if (globalNode.customHeadersJson) {
      try {
        const parsed = JSON.parse(globalNode.customHeadersJson) as Record<string, unknown>;
        if (typeof parsed['x-nexus-protocol'] === 'string') {
          headerProto = parsed['x-nexus-protocol'];
        }
      } catch {
        // ignore invalid JSON
      }
    }
    protocol = inferTaskAiProtocol(baseUrl, headerProto);
  } else if (input.mode === 'preset') {
    const preset = getPresetByKey(String(input.presetKey));
    if (!preset || !isTaskAiCategory(preset.category)) {
      throw new TaskAiAssignmentError('Selected Task AI preset is invalid.');
    }

    let globalNode = await prisma.aIEngineConfig.findFirst({
      where: {
        category: TASK_AI_CATEGORY,
        OR: [{ providerName: preset.name }, { baseUrl: preset.endpoint }],
      },
      orderBy: { createdAt: 'desc' },
    });

    const presetProtocol = preset.protocol || 'OPENAI_COMPATIBLE';
    if (!globalNode) {
      const existingCount = await prisma.aIEngineConfig.count({
        where: { category: TASK_AI_CATEGORY },
      });
      globalNode = await prisma.aIEngineConfig.create({
        data: {
          providerName: preset.name,
          category: TASK_AI_CATEGORY,
          providerType: 'CUSTOM_OPENSOURCE',
          baseUrl: preset.endpoint,
          authType: preset.authType || 'BEARER_TOKEN',
          authHeaderName: preset.authHeaderName || null,
          customHeadersJson: JSON.stringify({ 'x-nexus-protocol': presetProtocol }),
          apiKey: '',
          modelId: preset.modelId,
          isDefault: existingCount === 0,
          status: 'ACTIVE',
        },
      });
    }

    nodeName = globalNode.providerName;
    baseUrl = globalNode.baseUrl;
    modelId = (input.modelId || '').trim() || globalNode.modelId || preset.modelId;
    protocol = presetProtocol;

    if (customApiKey) {
      encryptedAuthToken = encryptSecret(customApiKey);
    } else if (input.keepExistingKey && existingTaskNode?.encryptedAuthToken) {
      encryptedAuthToken = existingTaskNode.encryptedAuthToken;
    } else {
      encryptedAuthToken = globalNode.apiKey || null;
    }
  } else if (input.mode === 'custom') {
    baseUrl = String(input.baseUrl || '').trim();
    nodeName = String(input.nodeName || '').trim() || 'Custom Task AI';
    modelId = String(input.modelId || '').trim() || 'default';
    protocol = inferTaskAiProtocol(baseUrl, input.protocol);

    if (customApiKey) {
      encryptedAuthToken = encryptSecret(customApiKey);
    } else if (input.keepExistingKey && existingTaskNode?.encryptedAuthToken) {
      encryptedAuthToken = existingTaskNode.encryptedAuthToken;
    } else {
      encryptedAuthToken = null;
    }
  }

  await prisma.organizationAiNode.deleteMany({
    where: { organizationId, nodeType: TASK_AI_CATEGORY },
  });

  const created = await prisma.organizationAiNode.create({
    data: {
      organizationId,
      nodeType: TASK_AI_CATEGORY,
      nodeName,
      baseUrl,
      modelId,
      encryptedAuthToken,
      headersJson: { 'x-nexus-protocol': protocol },
    },
    select: {
      id: true,
      organizationId: true,
      nodeType: true,
      nodeName: true,
      baseUrl: true,
      modelId: true,
      headersJson: true,
      encryptedAuthToken: true,
    },
  });

  invalidateEngineConfigCache(organizationId);

  return {
    id: created.id,
    organizationId: created.organizationId,
    nodeType: created.nodeType,
    nodeName: created.nodeName,
    baseUrl: created.baseUrl,
    modelId: created.modelId,
    headersJson: created.headersJson,
    hasApiKey: Boolean(created.encryptedAuthToken),
  };
}
