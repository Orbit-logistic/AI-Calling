export const dynamic = "force-dynamic";
import { headers } from "next/headers";
import { requireSuperAdmin } from "@/lib/authorization";
import { getOrganizationEntitlements, NEXUS_MODULES } from "@/lib/billing/entitlements";
import { prisma } from "@/lib/db";
import AdjustBalanceClient from "./AdjustBalanceClient";
import OrgEntitlementsClient from "./OrgEntitlementsClient";
import OrgTaskAiClient from "./OrgTaskAiClient";
import OrgUsersAccessClient from "./OrgUsersAccessClient";
import OrgWidgetEmbedClient from "./OrgWidgetEmbedClient";
import { REALTIME_CATEGORY, TASK_AI_CATEGORY } from "@/lib/ai/voice-engine";
import { Database, Phone, Link2, UserCircle } from "lucide-react";

export default async function OrgDetailPage(props: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  
  const params = await props.params;
  const { id } = params;

  const org = await prisma.organization.findUnique({
    where: { id },
    include: { 
      organizationBalance: true, 
      packageAssignments: { orderBy: { createdAt: "desc" } },
      knowledgeBases: { orderBy: { createdAt: "desc" } }
    }
  });

  if (!org) return <div>Org not found</div>;

  const [
    sipMappings,
    sipTrunks,
    orgUsers,
    clientDetails,
    entitlements,
    usageSummary,
    addedSummary,
    billingConfig,
    orgAiNodes,
    globalTaskAiNodes,
    reqHeaders,
  ] = await Promise.all([
    prisma.phoneNumberMapping.findMany({
      where: { organizationId: org.id },
    }),
    prisma.organizationSipTrunk.findMany({
      where: { organizationId: org.id },
      select: {
        id: true,
        providerLabel: true,
        botProvider: true,
        host: true,
        port: true,
        inboundExtension: true,
        status: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findMany({
      where: { organizationId: org.id },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        jobTitle: true,
        department: true,
        restrictModules: true,
        allowedModules: true,
        createdAt: true,
      },
    }),
    prisma.pendingRegistration.findFirst({
      where: { companyName: org.name, status: { in: ["COMPLETED", "APPROVED"] } },
      orderBy: { createdAt: "desc" },
    }),
    getOrganizationEntitlements(org.id),
    prisma.usageRecord.aggregate({
      where: { organizationId: org.id },
      _sum: { billableMinutes: true, customerPrice: true },
    }),
    prisma.billingTransaction.aggregate({
      where: { organizationId: org.id, minutes: { gt: 0 } },
      _sum: { minutes: true },
    }),
    prisma.billingConfig.findFirst(),
    prisma.organizationAiNode.findMany({
      where: { organizationId: org.id },
      select: {
        id: true,
        nodeType: true,
        nodeName: true,
        baseUrl: true,
        modelId: true,
        headersJson: true,
        encryptedAuthToken: true,
      },
    }),
    prisma.aIEngineConfig.findMany({
      where: { category: TASK_AI_CATEGORY, status: { not: "INACTIVE" } },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        providerName: true,
        baseUrl: true,
        modelId: true,
        isDefault: true,
        customHeadersJson: true,
      },
    }),
    headers(),
  ]);

  const activePackage = org.packageAssignments.find((p) => p.status === "ACTIVE") || org.packageAssignments[0];
  const ratePerMinute = activePackage?.ratePerMinuteAtPurchase || billingConfig?.customerPricePerMinute || 8;
  const remainingMinutes = org.organizationBalance?.remainingMinutes ?? 0;
  const totalUsedMinutes = usageSummary?._sum?.billableMinutes ?? 0;
  const totalUsedCost = usageSummary?._sum?.customerPrice ?? totalUsedMinutes * ratePerMinute;
  const totalAllocatedMinutes = Math.max(
    addedSummary?._sum?.minutes ?? 0,
    remainingMinutes + totalUsedMinutes
  );
  const serializedUsers = orgUsers.map((u) => ({
    ...u,
    createdAt: u.createdAt.toISOString(),
  }));
  const modulesCatalogForUsers = NEXUS_MODULES.map((m) => ({ slug: m.slug, name: m.label }));

  const taskNodeRaw = orgAiNodes.find((n) => n.nodeType === TASK_AI_CATEGORY) || null;
  const initialTaskNode = taskNodeRaw
    ? {
        id: taskNodeRaw.id,
        nodeType: taskNodeRaw.nodeType,
        nodeName: taskNodeRaw.nodeName,
        baseUrl: taskNodeRaw.baseUrl,
        modelId: taskNodeRaw.modelId,
        headersJson:
          taskNodeRaw.headersJson &&
          typeof taskNodeRaw.headersJson === "object" &&
          !Array.isArray(taskNodeRaw.headersJson)
            ? (taskNodeRaw.headersJson as Record<string, string>)
            : null,
        hasApiKey: Boolean(taskNodeRaw.encryptedAuthToken),
      }
    : null;

  const voiceRealtimeNode = orgAiNodes.find((n) => n.nodeType === REALTIME_CATEGORY) || null;
  const voiceCascadeCount = orgAiNodes.filter((n) =>
    ["LLM", "STT", "TTS"].includes(n.nodeType)
  ).length;

  const proto = reqHeaders.get("x-forwarded-proto") || "https";
  const host = reqHeaders.get("x-forwarded-host") || reqHeaders.get("host");
  const origin = host ? `${proto}://${host}` : process.env.NEXT_PUBLIC_APP_URL || "https://nexusaicall.com";

  return (
    <div className="p-8 space-y-8">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Organization: {org.name}</h1>
        <span className={`px-4 py-2 rounded-full text-sm font-bold ${org.isActive ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
          {org.isActive ? "Active" : "Inactive"}
        </span>
      </div>

      {clientDetails && (
        <div className="bg-white p-6 rounded shadow border">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2"><UserCircle className="h-5 w-5 text-indigo-600"/> Client Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs text-gray-500 font-semibold uppercase">Contact Person</p>
              <p className="font-medium text-gray-900">{clientDetails.firstName} {clientDetails.lastName}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 font-semibold uppercase">Job Title</p>
              <p className="font-medium text-gray-900">{clientDetails.jobTitle}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 font-semibold uppercase">Email</p>
              <p className="font-medium text-gray-900">{clientDetails.email}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 font-semibold uppercase">Phone</p>
              <p className="font-medium text-gray-900">{clientDetails.phone}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 font-semibold uppercase">Website</p>
              <a href={clientDetails.website} target="_blank" rel="noreferrer" className="font-medium text-indigo-600 hover:underline">{clientDetails.website}</a>
            </div>
            <div>
              <p className="text-xs text-gray-500 font-semibold uppercase">Country</p>
              <p className="font-medium text-gray-900">{clientDetails.country}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 font-semibold uppercase">Telephony Setup</p>
              <p className="font-medium text-gray-900">{clientDetails.pbxProfile}</p>
            </div>
          </div>
        </div>
      )}

      <OrgTaskAiClient
        organizationId={org.id}
        organizationName={org.name}
        initialTaskNode={initialTaskNode}
        globalTaskAiNodes={globalTaskAiNodes}
        voiceSummary={{
          realtimeNodeName: voiceRealtimeNode?.nodeName || null,
          cascadeNodesCount: voiceCascadeCount,
        }}
      />

      <OrgUsersAccessClient
        initialUsers={serializedUsers}
        modulesCatalog={modulesCatalogForUsers}
        orgEntitlements={entitlements}
      />

      <OrgWidgetEmbedClient orgId={org.id} orgName={org.name} origin={origin} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="bg-white p-6 rounded shadow border">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold flex items-center gap-2"><Database className="h-5 w-5 text-indigo-600"/> Balance &amp; Credits</h2>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700">
              Rs {ratePerMinute}/min
            </span>
          </div>
          <p className="text-gray-600 text-sm">Remaining Balance:</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">
            {remainingMinutes.toLocaleString()} <span className="text-sm font-normal text-gray-500">mins</span>
            <span className="ml-2 text-sm font-semibold text-indigo-700">
              (Rs {(remainingMinutes * ratePerMinute).toLocaleString()})
            </span>
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs bg-gray-50 p-3 rounded border">
            <div>
              <span className="text-gray-500 block">Total Allocated</span>
              <span className="font-bold text-gray-900">{totalAllocatedMinutes.toLocaleString()} mins</span>
            </div>
            <div>
              <span className="text-gray-500 block">Total Used (Calls/Widget)</span>
              <span className="font-bold text-rose-700">
                {totalUsedMinutes.toLocaleString()} mins (Rs {totalUsedCost.toLocaleString()})
              </span>
            </div>
          </div>
          <div className="mt-5 pt-5 border-t border-gray-100">
            <h3 className="font-semibold text-gray-700 mb-2 text-sm">Adjust Balance &amp; Per-Minute Rate</h3>
            <AdjustBalanceClient orgId={org.id} initialRate={ratePerMinute} />
          </div>
        </div>

        <div className="bg-white p-6 rounded shadow border">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2"><Phone className="h-5 w-5 text-indigo-600"/> SIP / Provider Connections</h2>
          {sipMappings.length === 0 && sipTrunks.length === 0 ? (
            <p className="text-gray-500 text-sm">No phone numbers or SIP trunks mapped to this organization.</p>
          ) : (
            <ul className="space-y-3">
              {sipTrunks.map((trunk) => (
                <li key={trunk.id} className="flex justify-between items-center p-3 bg-indigo-50/60 rounded border border-indigo-100">
                  <div>
                    <span className="font-semibold text-gray-900 block text-sm">{trunk.providerLabel}</span>
                    <span className="text-xs text-gray-600">
                      {trunk.host}:{trunk.port}{trunk.inboundExtension ? ` · Ext ${trunk.inboundExtension}` : ''}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-indigo-700 bg-white px-2 py-1 rounded border border-indigo-200">
                    {trunk.botProvider === 'RAPIDX' ? 'Nexus engine' : trunk.botProvider || trunk.status}
                  </span>
                </li>
              ))}
              {sipMappings.map(sip => (
                <li key={sip.id} className="flex justify-between items-center p-3 bg-gray-50 rounded border">
                  <span className="font-medium text-gray-800">{sip.phoneNumber}</span>
                  <span className="text-xs text-gray-500 bg-gray-200 px-2 py-1 rounded">Mapped</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white p-6 rounded shadow border">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2"><Link2 className="h-5 w-5 text-indigo-600"/> Knowledge Bases</h2>
          {org.knowledgeBases.length === 0 ? (
            <p className="text-gray-500 text-sm">No knowledge bases uploaded by this organization yet.</p>
          ) : (
            <ul className="space-y-3 max-h-64 overflow-y-auto pr-2">
              {org.knowledgeBases.map(kb => (
                <li key={kb.id} className="p-3 bg-blue-50 rounded border border-blue-100">
                  <p className="font-semibold text-blue-900 text-sm truncate">{kb.name}</p>
                  <p className="text-xs text-blue-600 mt-1">Added: {new Date(kb.createdAt).toLocaleDateString()}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <OrgEntitlementsClient
        organizationId={org.id}
        initialEntitlements={entitlements}
        modulesCatalog={NEXUS_MODULES}
      />
    </div>
  );
}