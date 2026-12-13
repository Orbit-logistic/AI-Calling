import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSuperAdmin, withAuth } from '@/lib/authorization';
import { encryptSecret } from '@/lib/encryption';
import { getPresetByKey } from '@/lib/ai/presets';
import { resolveSipNodeSelections } from '@/lib/telephony/sip-node-selection';
import { summarizeCredentialsPlaintext } from '@/lib/telephony/credentials-summary';
import { normalizeRtpRange } from '@/lib/telephony/gateway-config';
import { checkTrunkConnectivity, notifySipGatewayRegister } from '@/lib/telephony/sip-probe';

async function resolveOrCreateNodeId(
  rawNodeId: string | null | undefined,
  encryptedCreds: string | null
): Promise<string | null> {
  if (!rawNodeId) return null;
  if (!rawNodeId.startsWith('preset:')) return rawNodeId;

  const preset = getPresetByKey(rawNodeId.replace('preset:', ''));
  if (!preset) return null;

  const existing = await prisma.aIEngineConfig.findFirst({
    where: {
      category: preset.category,
      OR: [{ providerName: preset.name }, { baseUrl: preset.endpoint }],
    },
    orderBy: { createdAt: 'desc' },
  });
  if (existing) return existing.id;

  const isGoogle =
    preset.endpoint.includes('googleapis.com') ||
    preset.name.toLowerCase().includes('google') ||
    preset.name.toLowerCase().includes('dialogflow');

  const created = await prisma.aIEngineConfig.create({
    data: {
      providerName: preset.name,
      category: preset.category,
      providerType: 'CUSTOM_OPENSOURCE',
      baseUrl: preset.endpoint,
      authType: isGoogle && encryptedCreds ? 'API_KEY_HEADER' : 'BEARER_TOKEN',
      apiKey: isGoogle && encryptedCreds ? encryptedCreds : '',
      modelId: preset.modelId,
      status: 'ACTIVE',
    },
  });
  return created.id;
}

async function syncSelectedNodes(
  organizationId: string,
  nodeIds: Array<string | null>,
  encryptedCreds: string | null
) {
  const selectedNodeIds = nodeIds.filter((id): id is string => Boolean(id));
  if (selectedNodeIds.length === 0) return;

  const globalNodes = await prisma.aIEngineConfig.findMany({
    where: { id: { in: selectedNodeIds } },
  });

  if (globalNodes.length === 0) return;

  const categoriesToReplace = globalNodes.map((node) => node.category);
  await prisma.organizationAiNode.deleteMany({
    where: {
      organizationId,
      nodeType: { in: categoriesToReplace },
    },
  });

  await prisma.organizationAiNode.createMany({
    data: globalNodes.map((node) => {
      const isGoogle = node.category !== 'REALTIME' && (
        `${node.providerName} ${node.baseUrl}`.toLowerCase().includes('google') ||
        `${node.providerName} ${node.baseUrl}`.toLowerCase().includes('gemini') ||
        `${node.providerName} ${node.baseUrl}`.toLowerCase().includes('dialogflow')
      );
      return {
        organizationId,
        nodeType: node.category,
        nodeName: node.providerName,
        baseUrl: node.baseUrl,
        encryptedAuthToken: (isGoogle && encryptedCreds) ? encryptedCreds : (node.apiKey || encryptedCreds || null),
        modelId: node.modelId,
      };
    }),
  });
}

async function getSelectedNodeIds(organizationId: string, data: {
  botProvider?: string | null;
  aiEngineNodeId?: string;
  sttNodeId?: string;
  ttsNodeId?: string;
}) {
  const [assignedNodes, globalNodes] = await Promise.all([
    prisma.organizationAiNode.findMany({
      where: { organizationId },
      select: { nodeType: true, nodeName: true, baseUrl: true, modelId: true },
    }),
    prisma.aIEngineConfig.findMany({
      where: { category: { in: ['LLM', 'STT', 'TTS', 'REALTIME'] } },
      select: { id: true, category: true, providerName: true, baseUrl: true, modelId: true },
    }),
  ]);
  const selectedNodes = resolveSipNodeSelections(
    {
      llm: data.aiEngineNodeId,
      stt: data.sttNodeId,
      tts: data.ttsNodeId,
    },
    assignedNodes,
    globalNodes
  );
  const requestedByType = {
    LLM: data.aiEngineNodeId,
    STT: data.sttNodeId,
    TTS: data.ttsNodeId,
  };
  const selectedByType = {
    LLM: selectedNodes.llm,
    STT: selectedNodes.stt,
    TTS: selectedNodes.tts,
  };
  const isRealtime = String(data.botProvider || '').toUpperCase() === 'RAPIDX';
  const unresolvedAssignments = isRealtime
    ? []
    : (['LLM', 'STT', 'TTS'] as const).filter(
        (nodeType) =>
          !(typeof requestedByType[nodeType] === 'string' && requestedByType[nodeType]?.trim()) &&
          assignedNodes.some((node) => node.nodeType === nodeType) &&
          !selectedByType[nodeType]
      );

  return {
    nodeIds: [selectedNodes.llm, selectedNodes.stt, selectedNodes.tts] as const,
    unresolvedAssignments,
  };
}

async function createSipTrunk(request: Request) {
  await requireSuperAdmin();
  try {
    const data = await request.json();

    if (!data.organizationId) {
      return NextResponse.json({ error: 'Organization is required' }, { status: 400 });
    }

    const rawCreds = typeof data.googleCredentialsJson === 'string' ? data.googleCredentialsJson.trim() : '';
    if (rawCreds.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawCreds);
        if (!parsed.client_email || !parsed.private_key) {
          return NextResponse.json(
            { error: 'Google Service Account JSON must include client_email and private_key' },
            { status: 400 }
          );
        }
      } catch {
        return NextResponse.json({ error: 'Invalid Google Credentials JSON format' }, { status: 400 });
      }
    }

    const encryptedCreds = rawCreds ? encryptSecret(rawCreds) : null;

    const isIpTrunk =
      data.connectionMode === 'IP_TO_IP_TRUNK_MODE' || data.connectionMode === 'IP_TO_IP_TRUNK';
    const connectionMode = isIpTrunk ? 'IP_TO_IP_TRUNK_MODE' : 'SIP_REGISTER_MODE';
    if (connectionMode === 'SIP_REGISTER_MODE' && !data.username) {
      return NextResponse.json({ error: 'Auth username is required for SIP Register Mode' }, { status: 400 });
    }

    const { nodeIds, unresolvedAssignments } = await getSelectedNodeIds(data.organizationId, data);
    if (unresolvedAssignments.length > 0) {
      return NextResponse.json(
        {
          error: `Could not match the organization's assigned ${unresolvedAssignments.join(', ')} node(s) to the Global Node Catalog. Reassign the AI pipeline and try again.`,
        },
        { status: 409 }
      );
    }

    const [resolvedLlmNodeId, resolvedSttNodeId, resolvedTtsNodeId] = await Promise.all([
      resolveOrCreateNodeId(nodeIds[0], encryptedCreds),
      resolveOrCreateNodeId(nodeIds[1], encryptedCreds),
      resolveOrCreateNodeId(nodeIds[2], encryptedCreds),
    ]);

    const trunk = await prisma.organizationSipTrunk.create({
      data: {
        organizationId: data.organizationId,
        providerLabel: data.providerLabel,
        botProvider: data.botProvider || null,
        aiEngineNodeId: resolvedLlmNodeId,
        sttNodeId: resolvedSttNodeId,
        ttsNodeId: resolvedTtsNodeId,
        inboundExtension: data.inboundExtension || null,
        audioCodec: data.audioCodec || 'PCMU',
        maxConcurrentCalls: parseInt(data.maxConcurrentCalls, 10) || 10,
        techPrefix: data.techPrefix ? String(data.techPrefix).trim() : '45454',
        rtpPortRange: normalizeRtpRange(data.rtpPortRange),
        status: data.status || 'ACTIVE',
        peerMonitoring: Boolean(data.peerMonitoring),
        connectionMode,
        encryptedCredentialsJson: encryptedCreds,
        host: data.host,
        port: parseInt(data.port, 10) || 5060,
        username: connectionMode === 'SIP_REGISTER_MODE' ? String(data.username || '').trim() : null,
        encryptedPassword:
          connectionMode === 'SIP_REGISTER_MODE' && String(data.password || '').trim()
            ? encryptSecret(String(data.password).trim())
            : null,
        didsJson: JSON.stringify(
          String(data.didNumbers || '')
            .split(',')
            .map((n: string) => n.trim())
            .filter(Boolean)
        ),
      },
    });

    // Sync selected Global AI Nodes (STT / TTS / LLM) to this Organization's AI pipeline
    await syncSelectedNodes(
      data.organizationId,
      [resolvedLlmNodeId, resolvedSttNodeId, resolvedTtsNodeId],
      encryptedCreds
    );
    if (String(data.botProvider || '').toUpperCase() === 'RAPIDX' && (!resolvedSttNodeId || !resolvedTtsNodeId)) {
      const staleTypes: string[] = [];
      if (!resolvedSttNodeId) staleTypes.push('STT');
      if (!resolvedTtsNodeId) staleTypes.push('TTS');
      await prisma.organizationAiNode.deleteMany({
        where: { organizationId: data.organizationId, nodeType: { in: staleTypes } },
      });
    }
    await notifySipGatewayRegister();

    return NextResponse.json({
      success: true,
      trunk: {
        id: trunk.id,
        organizationId: trunk.organizationId,
        providerLabel: trunk.providerLabel,
        botProvider: trunk.botProvider,
        aiEngineNodeId: trunk.aiEngineNodeId,
        sttNodeId: trunk.sttNodeId,
        ttsNodeId: trunk.ttsNodeId,
        inboundExtension: trunk.inboundExtension,
        audioCodec: trunk.audioCodec,
        maxConcurrentCalls: trunk.maxConcurrentCalls,
        techPrefix: trunk.techPrefix,
        rtpPortRange: trunk.rtpPortRange,
        status: trunk.status,
        peerMonitoring: trunk.peerMonitoring,
        connectionMode: trunk.connectionMode,
        host: trunk.host,
        port: trunk.port,
        username: trunk.username,
        didsJson: trunk.didsJson,
        hasCredentials: Boolean(trunk.encryptedCredentialsJson),
        ...(rawCreds ? { credentialsSummary: summarizeCredentialsPlaintext(rawCreds) } : {}),
        hasPassword: Boolean(trunk.encryptedPassword),
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error saving SIP Trunk';
    console.error('Error saving SIP Trunk:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function updateSipTrunk(request: Request) {
  await requireSuperAdmin();
  try {
    const data = await request.json();
    if (!data.id) {
      return NextResponse.json({ error: 'SIP Trunk ID is required' }, { status: 400 });
    }
    if (!data.organizationId) {
      return NextResponse.json({ error: 'Organization is required' }, { status: 400 });
    }

    const existing = await prisma.organizationSipTrunk.findUnique({
      where: { id: String(data.id) },
    });
    if (!existing) {
      return NextResponse.json({ error: 'SIP Trunk not found' }, { status: 404 });
    }

    const rawCreds = typeof data.googleCredentialsJson === 'string' ? data.googleCredentialsJson.trim() : '';
    if (rawCreds.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawCreds);
        if (!parsed.client_email || !parsed.private_key) {
          return NextResponse.json(
            { error: 'Google Service Account JSON must include client_email and private_key' },
            { status: 400 }
          );
        }
      } catch {
        return NextResponse.json({ error: 'Invalid Google Credentials JSON format' }, { status: 400 });
      }
    }

    const encryptedCreds = rawCreds ? encryptSecret(rawCreds) : existing.encryptedCredentialsJson;
    const isIpTrunk =
      data.connectionMode === 'IP_TO_IP_TRUNK_MODE' || data.connectionMode === 'IP_TO_IP_TRUNK';
    const connectionMode = isIpTrunk ? 'IP_TO_IP_TRUNK_MODE' : 'SIP_REGISTER_MODE';
    if (connectionMode === 'SIP_REGISTER_MODE' && !data.username) {
      return NextResponse.json({ error: 'Auth username is required for SIP Register Mode' }, { status: 400 });
    }
    if (connectionMode === 'SIP_REGISTER_MODE' && !data.password && !existing.encryptedPassword) {
      return NextResponse.json({ error: 'Auth password is required for SIP Register Mode' }, { status: 400 });
    }

    const { nodeIds, unresolvedAssignments } = await getSelectedNodeIds(data.organizationId, data);
    if (unresolvedAssignments.length > 0) {
      return NextResponse.json(
        {
          error: `Could not match the organization's assigned ${unresolvedAssignments.join(', ')} node(s) to the Global Node Catalog. Reassign the AI pipeline and try again.`,
        },
        { status: 409 }
      );
    }

    const [resolvedLlmNodeId, resolvedSttNodeId, resolvedTtsNodeId] = await Promise.all([
      resolveOrCreateNodeId(nodeIds[0], encryptedCreds),
      resolveOrCreateNodeId(nodeIds[1], encryptedCreds),
      resolveOrCreateNodeId(nodeIds[2], encryptedCreds),
    ]);

    const trunk = await prisma.organizationSipTrunk.update({
      where: { id: existing.id },
      data: {
        organizationId: data.organizationId,
        providerLabel: data.providerLabel,
        botProvider: data.botProvider || null,
        aiEngineNodeId: resolvedLlmNodeId,
        sttNodeId: resolvedSttNodeId,
        ttsNodeId: resolvedTtsNodeId,
        inboundExtension: data.inboundExtension || null,
        audioCodec: data.audioCodec || 'PCMU',
        maxConcurrentCalls: parseInt(data.maxConcurrentCalls, 10) || 10,
        techPrefix: data.techPrefix ? String(data.techPrefix).trim() : '45454',
        rtpPortRange: normalizeRtpRange(data.rtpPortRange ?? existing.rtpPortRange),
        status: data.status || existing.status,
        peerMonitoring: Boolean(data.peerMonitoring),
        connectionMode,
        encryptedCredentialsJson: encryptedCreds,
        host: data.host,
        port: parseInt(data.port, 10) || 5060,
        username: connectionMode === 'SIP_REGISTER_MODE' ? String(data.username || '').trim() : null,
        encryptedPassword:
          connectionMode === 'SIP_REGISTER_MODE'
            ? String(data.password || '').trim()
              ? encryptSecret(String(data.password).trim())
              : existing.encryptedPassword
            : null,
        didsJson: JSON.stringify(
          String(data.didNumbers || '')
            .split(',')
            .map((number: string) => number.trim())
            .filter(Boolean)
        ),
      },
    });

    await syncSelectedNodes(
      data.organizationId,
      [resolvedLlmNodeId, resolvedSttNodeId, resolvedTtsNodeId],
      encryptedCreds
    );
    if (String(data.botProvider || '').toUpperCase() === 'RAPIDX' && (!resolvedSttNodeId || !resolvedTtsNodeId)) {
      const staleTypes: string[] = [];
      if (!resolvedSttNodeId) staleTypes.push('STT');
      if (!resolvedTtsNodeId) staleTypes.push('TTS');
      await prisma.organizationAiNode.deleteMany({
        where: { organizationId: data.organizationId, nodeType: { in: staleTypes } },
      });
    }
    await notifySipGatewayRegister();

    return NextResponse.json({
      success: true,
      trunk: {
        id: trunk.id,
        organizationId: trunk.organizationId,
        providerLabel: trunk.providerLabel,
        botProvider: trunk.botProvider,
        aiEngineNodeId: trunk.aiEngineNodeId,
        sttNodeId: trunk.sttNodeId,
        ttsNodeId: trunk.ttsNodeId,
        inboundExtension: trunk.inboundExtension,
        audioCodec: trunk.audioCodec,
        maxConcurrentCalls: trunk.maxConcurrentCalls,
        techPrefix: trunk.techPrefix,
        rtpPortRange: trunk.rtpPortRange,
        status: trunk.status,
        peerMonitoring: trunk.peerMonitoring,
        connectionMode: trunk.connectionMode,
        host: trunk.host,
        port: trunk.port,
        username: trunk.username,
        didsJson: trunk.didsJson,
        hasCredentials: Boolean(trunk.encryptedCredentialsJson),
        ...(rawCreds ? { credentialsSummary: summarizeCredentialsPlaintext(rawCreds) } : {}),
        hasPassword: Boolean(trunk.encryptedPassword),
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error updating SIP Trunk';
    console.error('Error updating SIP Trunk:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function deleteSipTrunk(request: Request) {
  await requireSuperAdmin();
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'SIP Trunk ID is required' }, { status: 400 });
    }

    let data: unknown;
    try {
      data = await request.json();
    } catch {
      return NextResponse.json({ error: 'Valid JSON confirmation is required' }, { status: 400 });
    }
    if (
      !data ||
      typeof data !== 'object' ||
      !('organizationName' in data) ||
      typeof data.organizationName !== 'string' ||
      !data.organizationName
    ) {
      return NextResponse.json({ error: 'Organization name confirmation is required' }, { status: 400 });
    }

    const existing = await prisma.organizationSipTrunk.findUnique({
      where: { id },
      include: { organization: { select: { name: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: 'SIP Trunk not found' }, { status: 404 });
    }
    if (data.organizationName !== existing.organization.name) {
      return NextResponse.json({ error: 'Organization name confirmation does not match' }, { status: 400 });
    }

    const reason =
      'reason' in data && typeof data.reason === 'string' ? data.reason.trim() : '';

    await prisma.organizationSipTrunk.delete({
      where: { id },
    });

    if (reason) {
      console.info('[SIP Trunk Deleted]', {
        id,
        organizationName: existing.organization.name,
        reason,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete SIP Trunk';
    console.error('Error deleting SIP Trunk:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function toggleSipTrunkConnection(request: Request) {
  await requireSuperAdmin();
  try {
    const body = (await request.json()) as { id?: string; connect?: boolean };
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!id) {
      return NextResponse.json({ error: 'SIP Trunk ID is required' }, { status: 400 });
    }

    const existing = await prisma.organizationSipTrunk.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'SIP Trunk not found' }, { status: 404 });
    }

    const nextStatus = body.connect === false ? 'INACTIVE' : 'ACTIVE';
    const trunk = await prisma.organizationSipTrunk.update({
      where: { id },
      data: { status: nextStatus },
    });

    await notifySipGatewayRegister();

    const connectivity =
      nextStatus === 'ACTIVE'
        ? await checkTrunkConnectivity(trunk.host, trunk.port)
        : {
            success: false,
            gatewayOnline: true,
            sipReachable: false,
            message: 'Trunk disconnected by administrator.',
          };

    return NextResponse.json({
      success: true,
      trunk: {
        id: trunk.id,
        status: trunk.status,
      },
      connectivity,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to toggle SIP Trunk connection';
    console.error('Error toggling SIP Trunk connection:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export const POST = withAuth(createSipTrunk);
export const PUT = withAuth(updateSipTrunk);
export const PATCH = withAuth(toggleSipTrunkConnection);
export const DELETE = withAuth(deleteSipTrunk);
