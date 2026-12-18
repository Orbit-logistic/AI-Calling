import { z } from 'zod';

export const INDUSTRY_TYPES = [
  'government_services',
  'e_governance_utilities',
  'hotels_hospitality',
  'healthcare_hospitals',
  'schools_colleges',
  'automobile_service',
  'manufacturing_enterprise',
  'financial_cooperatives',
  'insurance_remittance',
  'it_software_saas',
  'telecom_isp',
  'real_estate_construction',
  'private_corporate',
  'legal_audit_consulting',
  'retail_ecommerce',
  'logistics_transport',
  'manpower_foreign_employment',
  'ngo_ingo_development',
  'media_events_entertainment',
  'others',
] as const;

export type IndustryType = (typeof INDUSTRY_TYPES)[number];

export interface IndustryConfig {
  label: string;
  recipientLabel: string;
  defaultDepartments: string[];
  stages: string[];
  kpis: { key: string; label: string }[];
  metadataSchema: z.ZodObject<Record<string, z.ZodTypeAny>>;
}

export const INDUSTRY_CONFIG: Record<IndustryType, IndustryConfig> = {
  government_services: {
    label: 'Government Services',
    recipientLabel: 'Citizen',
    defaultDepartments: ['राजस्व शाखा', 'दर्ता/सिफारिस', 'गुनासो/सूचना', 'प्राविधिक/पूर्वाधार'],
    stages: ['Received', 'Follow-up', 'Urgent Assigned', 'Resolved'],
    kpis: [
      { key: 'total', label: 'Total Citizens' },
      { key: 'followup', label: 'Follow-up Needed' },
      { key: 'urgent', label: 'Urgent Assigned' },
      { key: 'docs', label: 'OTP & Docs Sent' },
    ],
    metadataSchema: z.object({ ward: z.string().optional(), serviceType: z.string().optional() }),
  },
  e_governance_utilities: {
    label: 'E-Governance & Public Utilities (Water/Electricity)',
    recipientLabel: 'Consumer',
    defaultDepartments: ['Billing & Meter', 'Outage/Field Ops', 'New Connection', 'Grievance Desk'],
    stages: ['Reported', 'Assigned', 'In Field', 'Restored'],
    kpis: [
      { key: 'tickets', label: 'Open Faults' },
      { key: 'urgent', label: 'Outage Alerts' },
      { key: 'followup', label: 'Pending Restoration' },
      { key: 'docs', label: 'Bills Sent' },
    ],
    metadataSchema: z.object({ meterId: z.string().optional(), ward: z.string().optional() }),
  },
  hotels_hospitality: {
    label: 'Hotels & Hospitality',
    recipientLabel: 'Guest',
    defaultDepartments: ['Front Desk', 'Reservations', 'Housekeeping', 'Banquet/Events'],
    stages: ['Inquiry', 'Reserved', 'Checked-In', 'Settled'],
    kpis: [
      { key: 'bookings', label: 'Bookings' },
      { key: 'urgent', label: 'VIP / Urgent' },
      { key: 'followup', label: 'Pending Check-in' },
      { key: 'docs', label: 'Itineraries Sent' },
    ],
    metadataSchema: z.object({ roomNo: z.string().optional(), checkInDate: z.string().optional() }),
  },
  healthcare_hospitals: {
    label: 'Healthcare & Hospitals',
    recipientLabel: 'Patient',
    defaultDepartments: ['OPD/Appointments', 'Emergency Triage', 'Lab/Reports', 'Billing'],
    stages: ['Booked', 'Triaged', 'In Consultation', 'Completed'],
    kpis: [
      { key: 'appointments', label: 'OPD Appointments' },
      { key: 'urgent', label: 'Urgent Triage' },
      { key: 'lab', label: 'Lab Pending' },
      { key: 'followup', label: 'Discharge Follow-up' },
    ],
    metadataSchema: z.object({ uhid: z.string().optional(), doctor: z.string().optional() }),
  },
  schools_colleges: {
    label: 'Schools & Colleges',
    recipientLabel: 'Student',
    defaultDepartments: ['Admissions', 'Accounts/Fee', 'Examination/Certificates', 'Transport'],
    stages: ['Inquiry', 'Interview/Form', 'Fee Verified', 'Admitted'],
    kpis: [
      { key: 'inquiries', label: 'Admission Inquiries' },
      { key: 'urgent', label: 'Urgent Fee/Exam' },
      { key: 'followup', label: 'Parent Follow-ups' },
      { key: 'docs', label: 'Transcripts Sent' },
    ],
    metadataSchema: z.object({ grade: z.string().optional(), rollNo: z.string().optional() }),
  },
  automobile_service: {
    label: 'Automobile & Service',
    recipientLabel: 'Vehicle Owner',
    defaultDepartments: ['Service Bay', 'Sales/Test Drive', 'Insurance/Claims', 'Spare Parts'],
    stages: ['Booked', 'In Service', 'Parts Ready', 'Delivered'],
    kpis: [
      { key: 'jobs', label: 'Active Job Cards' },
      { key: 'urgent', label: 'Roadside Urgent' },
      { key: 'followup', label: 'Test Drive Queue' },
      { key: 'docs', label: 'Estimates Sent' },
    ],
    metadataSchema: z.object({ vehicleNo: z.string().optional(), jobCardId: z.string().optional() }),
  },
  manufacturing_enterprise: {
    label: 'Manufacturing & Enterprise',
    recipientLabel: 'Buyer / Dealer',
    defaultDepartments: ['Orders/PO', 'Dispatch/Logistics', 'QA/Warranty', 'Accounts'],
    stages: ['PO Received', 'Production', 'Dispatched', 'Settled'],
    kpis: [
      { key: 'dispatches', label: 'Dispatches' },
      { key: 'urgent', label: 'Warranty Escalations' },
      { key: 'followup', label: 'Dealer Follow-ups' },
      { key: 'docs', label: 'Invoices Sent' },
    ],
    metadataSchema: z.object({ poNumber: z.string().optional(), batchNo: z.string().optional() }),
  },
  financial_cooperatives: {
    label: 'Financial & Cooperatives',
    recipientLabel: 'Account Holder',
    defaultDepartments: ['Loan/Credit', 'Recovery/EMI', 'Member Services', 'KYC & Accounts'],
    stages: ['Lead', 'KYC Verified', 'Approved', 'Disbursed'],
    kpis: [
      { key: 'emi', label: 'EMI Follow-ups' },
      { key: 'urgent', label: 'Urgent Recovery' },
      { key: 'followup', label: 'Loan Applications' },
      { key: 'docs', label: 'Statements Sent' },
    ],
    metadataSchema: z.object({ memberId: z.string().optional(), loanRef: z.string().optional() }),
  },
  insurance_remittance: {
    label: 'Insurance & Remittance',
    recipientLabel: 'Policyholder',
    defaultDepartments: ['Claims Desk', 'Renewals', 'Remittance Support', 'KYC Compliance'],
    stages: ['Intimated', 'Verified', 'Approved', 'Settled'],
    kpis: [
      { key: 'claims', label: 'Open Claims' },
      { key: 'urgent', label: 'Urgent Settlement' },
      { key: 'followup', label: 'Policy Renewals' },
      { key: 'docs', label: 'Policies Sent' },
    ],
    metadataSchema: z.object({ policyNo: z.string().optional(), claimId: z.string().optional() }),
  },
  it_software_saas: {
    label: 'IT, Software & SaaS',
    recipientLabel: 'Client',
    defaultDepartments: ['Support L1/L2', 'Sales/Demos', 'Billing & Renewals', 'DevOps/Escalations'],
    stages: ['Lead', 'Trial/Onboarding', 'Active SLA', 'Resolved'],
    kpis: [
      { key: 'sla', label: 'SLA Tickets' },
      { key: 'urgent', label: 'P1 Incidents' },
      { key: 'followup', label: 'Demo Follow-ups' },
      { key: 'docs', label: 'Proposals Sent' },
    ],
    metadataSchema: z.object({ plan: z.string().optional(), ticketRef: z.string().optional() }),
  },
  telecom_isp: {
    label: 'Telecom & Internet Service Providers (ISP)',
    recipientLabel: 'Subscriber',
    defaultDepartments: ['NOC/Field Fiber', 'Billing & Recharge', 'New Installation', 'Retention'],
    stages: ['Ticket', 'Diagnosed', 'Field Assigned', 'Resolved'],
    kpis: [
      { key: 'los', label: 'LOS/Down Tickets' },
      { key: 'urgent', label: 'Area Outages' },
      { key: 'followup', label: 'Pending Installs' },
      { key: 'docs', label: 'Invoices Sent' },
    ],
    metadataSchema: z.object({ subscriberId: z.string().optional(), routerMac: z.string().optional() }),
  },
  real_estate_construction: {
    label: 'Real Estate & Construction',
    recipientLabel: 'Prospect',
    defaultDepartments: ['Sales/Site Visits', 'Site Engineering', 'Legal/Handover', 'Accounts'],
    stages: ['Lead', 'Site Visit', 'Booked', 'Handover'],
    kpis: [
      { key: 'visits', label: 'Site Visits' },
      { key: 'urgent', label: 'VIP Inquiries' },
      { key: 'followup', label: 'Payment Milestones' },
      { key: 'docs', label: 'Brochures Sent' },
    ],
    metadataSchema: z.object({ unitCode: z.string().optional(), projectName: z.string().optional() }),
  },
  private_corporate: {
    label: 'Private Corporate',
    recipientLabel: 'Visitor / Client',
    defaultDepartments: ['Reception', 'BD/Sales', 'Procurement/Vendor', 'Admin/HR'],
    stages: ['Inquiry', 'Quoted', 'In Review', 'Closed'],
    kpis: [
      { key: 'rfq', label: 'Open RFQs' },
      { key: 'urgent', label: 'Urgent Escalations' },
      { key: 'followup', label: 'Callbacks Due' },
      { key: 'docs', label: 'Docs Dispatched' },
    ],
    metadataSchema: z.object({ contractRef: z.string().optional(), visitorOrg: z.string().optional() }),
  },
  legal_audit_consulting: {
    label: 'Legal, Audit & Consulting Firms',
    recipientLabel: 'Client',
    defaultDepartments: ['Tax & Audit', 'Legal/Litigation', 'Compliance/ROC', 'Billing'],
    stages: ['Intake', 'Review', 'Filed', 'Closed'],
    kpis: [
      { key: 'deadlines', label: 'Upcoming Filings' },
      { key: 'urgent', label: 'Urgent Hearings' },
      { key: 'followup', label: 'Document Awaited' },
      { key: 'docs', label: 'Reports Sent' },
    ],
    metadataSchema: z.object({ caseRef: z.string().optional(), panVat: z.string().optional() }),
  },
  retail_ecommerce: {
    label: 'Retail & E-Commerce',
    recipientLabel: 'Customer',
    defaultDepartments: ['Sales/Orders', 'Dispatch/Courier', 'Returns/Refund', 'Reception/Support'],
    stages: ['Placed', 'Packed', 'Dispatched', 'Delivered'],
    kpis: [
      { key: 'orders', label: 'Orders Today' },
      { key: 'dispatch', label: 'Pending Dispatch' },
      { key: 'returns', label: 'Return Requests' },
      { key: 'cod', label: 'COD Follow-up' },
    ],
    metadataSchema: z.object({ orderId: z.string().optional(), awb: z.string().optional() }),
  },
  logistics_transport: {
    label: 'Logistics & Transport',
    recipientLabel: 'Consignee',
    defaultDepartments: ['Fleet Dispatch', 'Tracking & Support', 'Claims/Damage', 'COD Settlement'],
    stages: ['Booked', 'In Transit', 'Out for Delivery', 'Delivered'],
    kpis: [
      { key: 'shipments', label: 'In Transit' },
      { key: 'urgent', label: 'Delayed Parcels' },
      { key: 'followup', label: 'COD Pending' },
      { key: 'docs', label: 'POD Sent' },
    ],
    metadataSchema: z.object({ awb: z.string().optional(), route: z.string().optional() }),
  },
  manpower_foreign_employment: {
    label: 'Manpower & Foreign Employment',
    recipientLabel: 'Candidate',
    defaultDepartments: ['Recruitment', 'Medical/Visa', 'Documentation/Passport', 'Accounts'],
    stages: ['Applied', 'Interview', 'Visa Processing', 'Deployed'],
    kpis: [
      { key: 'candidates', label: 'Active Candidates' },
      { key: 'urgent', label: 'Flight/Visa Urgent' },
      { key: 'followup', label: 'Medical Follow-up' },
      { key: 'docs', label: 'Offer Letters Sent' },
    ],
    metadataSchema: z.object({ passportNo: z.string().optional(), country: z.string().optional() }),
  },
  ngo_ingo_development: {
    label: 'NGOs, INGOs & Development Agencies',
    recipientLabel: 'Beneficiary',
    defaultDepartments: ['Program/Field', 'GRM/Compliance', 'Grants & Finance', 'Admin'],
    stages: ['Logged', 'Verified', 'Field Review', 'Closed'],
    kpis: [
      { key: 'grm', label: 'GRM Tickets' },
      { key: 'urgent', label: 'Safeguarding Urgent' },
      { key: 'followup', label: 'Field Follow-ups' },
      { key: 'docs', label: 'Briefs Sent' },
    ],
    metadataSchema: z.object({ projectCode: z.string().optional(), district: z.string().optional() }),
  },
  media_events_entertainment: {
    label: 'Media, Events & Entertainment',
    recipientLabel: 'Audience / Sponsor',
    defaultDepartments: ['Ticketing/Passes', 'Ad Sales/Sponsorship', 'Production', 'Support'],
    stages: ['Inquiry', 'Hold', 'Confirmed', 'Completed'],
    kpis: [
      { key: 'events', label: 'Upcoming Events' },
      { key: 'urgent', label: 'VIP Requests' },
      { key: 'followup', label: 'Sponsor Follow-ups' },
      { key: 'docs', label: 'Passes Sent' },
    ],
    metadataSchema: z.object({ eventName: z.string().optional(), passTier: z.string().optional() }),
  },
  others: {
    label: 'Others',
    recipientLabel: 'Client',
    defaultDepartments: ['General Desk', 'Sales', 'Support', 'Accounts'],
    stages: ['New', 'In Progress', 'Urgent Assigned', 'Closed'],
    kpis: [
      { key: 'tasks', label: 'Open Tasks' },
      { key: 'urgent', label: 'Urgent' },
      { key: 'followup', label: 'Follow-ups' },
      { key: 'docs', label: 'Docs Sent' },
    ],
    metadataSchema: z.object({}).passthrough(),
  },
};

export function resolveIndustryTypeFromRaw(
  rawSector?: string | null,
  orgName?: string | null
): IndustryType {
  const raw = String(rawSector || '').trim();
  if ((INDUSTRY_TYPES as readonly string[]).includes(raw)) {
    return raw as IndustryType;
  }
  const s = `${raw} ${orgName || ''}`.toLowerCase();
  if (s.includes('e-governance') || s.includes('water') || s.includes('electricity') || s.includes('utilit')) {
    return 'e_governance_utilities';
  }
  if (s.includes('government') || s.includes('municipality') || s.includes('nagarpalika') || s.includes('ward')) {
    return 'government_services';
  }
  if (s.includes('hospital') || s.includes('health') || s.includes('clinic') || s.includes('medical')) {
    return 'healthcare_hospitals';
  }
  if (s.includes('hotel') || s.includes('hospitality') || s.includes('resort')) {
    return 'hotels_hospitality';
  }
  if (s.includes('school') || s.includes('college') || s.includes('academy') || s.includes('university')) {
    return 'schools_colleges';
  }
  if (s.includes('auto')) return 'automobile_service';
  if (s.includes('manufactur') || s.includes('factory')) return 'manufacturing_enterprise';
  if (s.includes('financial') || s.includes('cooperative') || s.includes('bank')) return 'financial_cooperatives';
  if (s.includes('insurance') || s.includes('remittance')) return 'insurance_remittance';
  if (s.includes('software') || s.includes('saas') || /\bit\b/.test(s)) return 'it_software_saas';
  if (s.includes('telecom') || s.includes('isp') || s.includes('internet')) return 'telecom_isp';
  if (s.includes('real estate') || s.includes('construction')) return 'real_estate_construction';
  if (s.includes('legal') || s.includes('audit') || s.includes('consult')) return 'legal_audit_consulting';
  if (s.includes('retail') || s.includes('e-commerce') || s.includes('ecommerce') || s.includes('shop')) {
    return 'retail_ecommerce';
  }
  if (s.includes('logistics') || s.includes('transport') || s.includes('courier')) return 'logistics_transport';
  if (s.includes('manpower') || s.includes('foreign employment')) return 'manpower_foreign_employment';
  if (s.includes('ngo') || s.includes('ingo') || s.includes('development')) return 'ngo_ingo_development';
  if (s.includes('media') || s.includes('event') || s.includes('entertainment')) return 'media_events_entertainment';
  if (s.includes('private') || s.includes('corporate')) return 'private_corporate';
  return 'others';
}
