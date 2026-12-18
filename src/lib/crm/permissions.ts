import type { IndustryType } from './industryConfig';

export interface PermissionOption {
  key: string;
  label: string;
  desc: string;
  category: 'scope' | 'report' | 'action';
}

export const CRM_PERMISSIONS: PermissionOption[] = [
  // Scope
  {
    key: 'scope.all_departments',
    label: 'View All Departments',
    desc: 'If unchecked, staff only see records routed to their assigned department.',
    category: 'scope',
  },

  // Granular CRM Reports / Work Queues
  {
    key: 'crm.reception_queue',
    label: 'Reception & Call Queue',
    desc: 'View inbound call summaries, reception inquiries & callback schedules.',
    category: 'report',
  },
  {
    key: 'crm.opd_appointments',
    label: 'OPD / Appointments & Bookings',
    desc: 'View appointment schedules, room/visit bookings & calendar slots.',
    category: 'report',
  },
  {
    key: 'crm.lab_reports',
    label: 'Lab / Certificates & Reports',
    desc: 'Manage lab reports, academic transcripts, or certificate dispatch records.',
    category: 'report',
  },
  {
    key: 'crm.sales_leads',
    label: 'Sales Inquiries & Cold Calling Leads',
    desc: 'Access sales pipeline, prospect follow-ups & outbound campaign leads.',
    category: 'report',
  },
  {
    key: 'crm.dispatch_orders',
    label: 'Orders, Dispatch & Courier',
    desc: 'View order statuses, dispatch queues, AWB & delivery follow-ups.',
    category: 'report',
  },
  {
    key: 'crm.billing_transactions',
    label: 'Billing, Fee & Revenue Reports',
    desc: 'View invoices, fee/tax payments, COD settlements & transactions.',
    category: 'report',
  },
  {
    key: 'crm.complaints_urgent',
    label: 'Urgent Complaints & SLA Tickets',
    desc: 'View urgent priority notices, SLA escalations & grievance tickets.',
    category: 'report',
  },
  {
    key: 'crm.otp_docs',
    label: 'OTP & Document Delivery',
    desc: 'Send OTP-verified PDFs/reports via Email & WhatsApp.',
    category: 'report',
  },

  // Action Controls
  {
    key: 'action.forward_dept',
    label: 'Forward to Department',
    desc: 'Reassign/forward routed CRM cases to another department.',
    category: 'action',
  },
  {
    key: 'action.resolve_close',
    label: 'Resolve / Update Task Stage',
    desc: 'Change status, mark cases resolved, or update SLA stages.',
    category: 'action',
  },
  {
    key: 'action.export_reports',
    label: 'Export CRM Reports',
    desc: 'Download filtered CRM tables as CSV/Excel.',
    category: 'action',
  },
  {
    key: 'action.view_phone_pii',
    label: 'View Full Phone & Email (PII)',
    desc: 'If unchecked, phone/email digits are partially masked for privacy.',
    category: 'action',
  },
];

export const VALID_PERMISSION_KEYS = new Set<string>(CRM_PERMISSIONS.map((p) => p.key));

export interface AuthUserLike {
  role?: string | null;
  department?: string | null;
  restrictModules?: boolean | null;
  allowedPermissions?: string[] | null;
}

export function isFullOrgSupervisorOrAdmin(user: AuthUserLike | null | undefined): boolean {
  const role = String(user?.role || '').toUpperCase();
  return role === 'SUPER_ADMIN' || role === 'ORGANIZATION_ADMIN' || role === 'SUPERVISOR';
}

/**
 * Returns true if the user must ONLY see records assigned to their own department.
 */
export function isUserDepartmentScoped(user: AuthUserLike | null | undefined): boolean {
  if (!user) return true;
  if (isFullOrgSupervisorOrAdmin(user)) return false;
  const perms = Array.isArray(user.allowedPermissions) ? user.allowedPermissions : [];
  if (perms.includes('scope.all_departments')) return false;
  return true;
}

export function hasGranularPermission(
  user: AuthUserLike | null | undefined,
  permissionKey: string
): boolean {
  if (!user) return false;
  const role = String(user.role || '').toUpperCase();
  if (role === 'SUPER_ADMIN' || role === 'ORGANIZATION_ADMIN') return true;
  const perms = Array.isArray(user.allowedPermissions) ? user.allowedPermissions : [];
  if (role === 'SUPERVISOR') {
    // Supervisors have full operational access unless granular permissions were explicitly configured
    return perms.length === 0 ? true : perms.includes(permissionKey);
  }
  // AGENT / VIEWER: if no granular list was assigned yet on legacy accounts and not restricted, allow standard read
  if (perms.length === 0) {
    return permissionKey.startsWith('crm.');
  }
  return perms.includes(permissionKey);
}

export function maskContactPii(
  value: string | null | undefined,
  user: AuthUserLike | null | undefined
): string | null {
  if (!value) return value ?? null;
  if (hasGranularPermission(user, 'action.view_phone_pii')) return value;
  const str = String(value).trim();
  if (str.includes('@')) {
    const [local, domain] = str.split('@');
    if (!domain) return '***';
    return `${local.slice(0, 2)}***@${domain}`;
  }
  if (str.length <= 4) return '****';
  return `${str.slice(0, 3)}****${str.slice(-2)}`;
}

/**
 * Auto-suggests minimal, realistic granular CRM permissions when Admin selects a role/department/jobTitle.
 */
export function suggestPermissionsForRoleDept(params: {
  role?: string;
  department?: string;
  jobTitle?: string;
  industryType?: IndustryType;
}): string[] {
  const role = String(params.role || 'AGENT').toUpperCase();
  if (role === 'ORGANIZATION_ADMIN') return CRM_PERMISSIONS.map((p) => p.key);
  if (role === 'SUPERVISOR') {
    return [
      'scope.all_departments',
      'crm.reception_queue',
      'crm.complaints_urgent',
      'action.forward_dept',
      'action.resolve_close',
      'action.view_phone_pii',
    ];
  }

  const text = `${params.department || ''} ${params.jobTitle || ''}`.toLowerCase();
  const baseActions =
    role === 'VIEWER'
      ? []
      : ['action.resolve_close', 'action.forward_dept', 'action.view_phone_pii'];

  if (/opd|appoint|doctor|triage|emergency|reserv/.test(text)) {
    return ['crm.opd_appointments', 'crm.complaints_urgent', ...baseActions];
  }
  if (/lab|report|exam|certif|transcript|docs|दर्ता|सिफारिस/.test(text)) {
    return ['crm.lab_reports', 'crm.otp_docs', ...baseActions];
  }
  if (/dispatch|courier|deliver|fleet|ship|supply/.test(text)) {
    return ['crm.dispatch_orders', 'crm.reception_queue', ...baseActions];
  }
  if (/sales|bd|lead|marketing|growth|sponsor/.test(text)) {
    return ['crm.sales_leads', 'crm.reception_queue', ...baseActions];
  }
  if (/bill|account|fee|tax|राजस्व|finance|recovery|emi|cod|claim/.test(text)) {
    return ['crm.billing_transactions', 'crm.otp_docs', ...baseActions];
  }
  if (/grievance|गुनासो|noc|outage|fault|complaint/.test(text)) {
    return ['crm.complaints_urgent', 'crm.reception_queue', ...baseActions];
  }
  if (/reception|front desk|host|support/.test(text)) {
    return ['crm.reception_queue', 'crm.opd_appointments', ...baseActions];
  }

  // Sector fallback defaults
  if (params.industryType === 'healthcare_hospitals') {
    return ['crm.opd_appointments', 'crm.reception_queue', ...baseActions];
  }
  if (params.industryType === 'retail_ecommerce' || params.industryType === 'logistics_transport') {
    return ['crm.dispatch_orders', 'crm.sales_leads', ...baseActions];
  }
  return ['crm.reception_queue', 'crm.complaints_urgent', ...baseActions];
}
