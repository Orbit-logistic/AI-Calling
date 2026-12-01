import { Role } from '@prisma/client';
import { getCurrentUser } from '@/lib/authorization';

export async function resolveVoiceProfileAccess(requestedOrganizationId?: string) {
  const user = await getCurrentUser();
  if (!user || (user.role !== Role.SUPER_ADMIN && user.role !== Role.ORGANIZATION_ADMIN)) {
    return { error: 'Voice profile access is restricted to organization admins.', status: 403 } as const;
  }

  if (user.role === Role.SUPER_ADMIN) {
    if (!requestedOrganizationId) {
      return { error: 'Organization is required.', status: 400 } as const;
    }
    return { user, organizationId: requestedOrganizationId } as const;
  }

  if (!user.organizationId) {
    return { error: 'Your user account is not assigned to an organization.', status: 403 } as const;
  }
  if (requestedOrganizationId && requestedOrganizationId !== user.organizationId) {
    return { error: 'You can only access your own organization voice profile.', status: 403 } as const;
  }
  return { user, organizationId: user.organizationId } as const;
}
