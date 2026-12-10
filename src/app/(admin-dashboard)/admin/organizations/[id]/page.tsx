export const dynamic = "force-dynamic";
import { headers } from "next/headers";
import { requireSuperAdmin } from "@/lib/authorization";
import { getOrganizationEntitlements, NEXUS_MODULES } from "@/lib/billing/entitlements";
import { prisma } from "@/lib/db";
import AdjustBalanceClient from "./AdjustBalanceClient";
import OrgEntitlementsClient from "./OrgEntitlementsClient";
import OrgWidgetEmbedClient from "./OrgWidgetEmbedClient";
import { Database, Phone, Link2, UserCircle, Users } from "lucide-react";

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

  const [sipMappings, sipTrunks, orgUsers, clientDetails, entitlements, reqHeaders] = await Promise.all([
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
    headers(),
  ]);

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

      <div className="bg-white p-6 rounded shadow border">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Users className="h-5 w-5 text-indigo-600" />
            Organization Users &amp; Team Members ({orgUsers.length})
          </h2>
        </div>
        {orgUsers.length === 0 ? (
          <p className="text-gray-500 text-sm">No users assigned to this organization yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b bg-gray-50 text-xs uppercase text-gray-500">
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Title / Dept</th>
                  <th className="py-2.5 px-3">Access</th>
                  <th className="py-2.5 px-3">Joined</th>
                </tr>
              </thead>
              <tbody>
                {orgUsers.map((u) => (
                  <tr key={u.id} className="border-b last:border-0 hover:bg-gray-50/70">
                    <td className="py-2.5 px-3 font-medium text-gray-900">{u.name || "—"}</td>
                    <td className="py-2.5 px-3 text-gray-700">{u.email}</td>
                    <td className="py-2.5 px-3 text-gray-700">{u.phone || "—"}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                        {u.role}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-gray-600">
                      {[u.jobTitle, u.department].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td className="py-2.5 px-3 text-xs">
                      {u.restrictModules ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
                          Restricted ({u.allowedModules.length} modules)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                          Full Access
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-gray-500">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <OrgWidgetEmbedClient orgId={org.id} orgName={org.name} origin={origin} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="bg-white p-6 rounded shadow border">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2"><Database className="h-5 w-5 text-indigo-600"/> Balance & Credits</h2>
          <p className="text-gray-600">Remaining Minutes:</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{org.organizationBalance?.remainingMinutes || 0} <span className="text-sm font-normal text-gray-500">mins</span></p>
          <div className="mt-6 pt-6 border-t border-gray-100">
            <h3 className="font-semibold text-gray-700 mb-2">Adjust Balance</h3>
            <AdjustBalanceClient orgId={org.id} />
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