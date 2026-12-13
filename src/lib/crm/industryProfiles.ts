export interface IndustryProfile {
  key: string;
  label: string;
  recipientLabel: string;
  recipientPlural: string;
  bookingNoun: string;
  defaultSubjects: string[];
  aiPersonaHint: string;
}

export const INDUSTRY_PROFILES: IndustryProfile[] = [
  {
    key: 'Hotels & Hospitality',
    label: 'Hotels & Hospitality',
    recipientLabel: 'Guest',
    recipientPlural: 'Guests',
    bookingNoun: 'Room / Table / Event Reservation',
    defaultSubjects: ['Room Reservation', 'Table Booking', 'Banquet Inquiry', 'Check-In Follow-Up'],
    aiPersonaHint: 'You represent a hospitality & hotel property assisting Guests with room, table, and event reservations.',
  },
  {
    key: 'Healthcare & Hospitals',
    label: 'Healthcare & Hospitals',
    recipientLabel: 'Patient',
    recipientPlural: 'Patients',
    bookingNoun: 'Doctor OPD / Lab / Scan Appointment',
    defaultSubjects: ['OPD Consultation', 'Lab Report Dispatch', 'Diagnostic Scan Booking', 'Post-Visit Follow-Up'],
    aiPersonaHint: 'You represent a hospital/clinic assisting Patients with OPD appointments and OTP-verified lab reports.',
  },
  {
    key: 'Schools & Colleges',
    label: 'Schools & Colleges',
    recipientLabel: 'Student',
    recipientPlural: 'Students',
    bookingNoun: 'Admission Counseling / Campus Visit',
    defaultSubjects: ['Admission Counseling', 'Campus Visit', 'Transcript / Marksheet', 'Fee Receipt Inquiry'],
    aiPersonaHint: 'You represent an academic institution assisting Students & parents with counseling visits and OTP-verified records.',
  },
  {
    key: 'Automobile & Service',
    label: 'Automobile & Service',
    recipientLabel: 'Vehicle Owner',
    recipientPlural: 'Vehicle Owners',
    bookingNoun: 'Test Drive / Service Bay Slot',
    defaultSubjects: ['Periodic Servicing Slot', 'Test Drive Booking', 'Vehicle Ready Alert', 'Insurance Renewal'],
    aiPersonaHint: 'You represent an automobile dealership/service center booking test drives and vehicle servicing slots.',
  },
  {
    key: 'Manufacturing & Enterprise',
    label: 'Manufacturing & Enterprise',
    recipientLabel: 'Buyer / Dealer',
    recipientPlural: 'Buyers & Dealers',
    bookingNoun: 'Factory Visit / Bulk Order Slot',
    defaultSubjects: ['Factory Inspection Visit', 'Bulk Order Quotation', 'Dispatch Schedule', 'Dealer Onboarding'],
    aiPersonaHint: 'You represent a manufacturing enterprise coordinating factory visits, dealer meetings, and bulk order dispatches.',
  },
  {
    key: 'Government Services',
    label: 'Government Services',
    recipientLabel: 'Citizen',
    recipientPlural: 'Citizens',
    bookingNoun: 'Desk Appointment / Verification Slot',
    defaultSubjects: ['Citizen Desk Appointment', 'Document Verification', 'Certificate / Tax Receipt', 'Public Notice Follow-Up'],
    aiPersonaHint: 'You represent a public Government Services office assisting Citizens with desk appointments and OTP-verified documents.',
  },
  {
    key: 'Financial & Cooperatives',
    label: 'Financial & Cooperatives',
    recipientLabel: 'Account Holder',
    recipientPlural: 'Account Holders',
    bookingNoun: 'Loan / KYC / Advisor Meeting',
    defaultSubjects: ['Loan Consultation', 'KYC Verification Slot', 'Account Statement (OTP)', 'EMI Follow-Up'],
    aiPersonaHint: 'You represent a financial institution/cooperative scheduling advisor meetings and OTP-protected statements.',
  },
  {
    key: 'IT, Software & SaaS',
    label: 'IT, Software & SaaS',
    recipientLabel: 'Client',
    recipientPlural: 'Clients',
    bookingNoun: 'Product Demo / Onboarding Call',
    defaultSubjects: ['Product Demo', 'Technical Onboarding', 'SLA Support Escalation', 'License Renewal'],
    aiPersonaHint: 'You represent an IT & SaaS company scheduling product demos, onboarding calls, and technical support.',
  },
  {
    key: 'Real Estate & Construction',
    label: 'Real Estate & Construction',
    recipientLabel: 'Prospect',
    recipientPlural: 'Prospects',
    bookingNoun: 'Site Visit / Handover Slot',
    defaultSubjects: ['Property Site Visit', 'Handover Inspection', 'Installment Schedule', 'Floorplan Brochure'],
    aiPersonaHint: 'You represent a real estate/construction firm scheduling property site visits and buyer consultations.',
  },
  {
    key: 'Private Corporate',
    label: 'Private Corporate',
    recipientLabel: 'Visitor / Client',
    recipientPlural: 'Visitors & Clients',
    bookingNoun: 'Executive / HR / Vendor Meeting',
    defaultSubjects: ['Executive Meeting', 'HR Interview Slot', 'Vendor Briefing', 'Contract Follow-Up'],
    aiPersonaHint: 'You represent a corporate office coordinating visitor appointments, HR interviews, and client briefings.',
  },
  {
    key: 'Retail & E-Commerce',
    label: 'Retail & E-Commerce',
    recipientLabel: 'Customer',
    recipientPlural: 'Customers',
    bookingNoun: 'Order / Store Pickup / Return Slot',
    defaultSubjects: ['Order Confirmation', 'Store Pickup Slot', 'Return / Exchange Pickup', 'Invoice Dispatch (OTP)'],
    aiPersonaHint: 'You represent a retail/e-commerce brand handling order pickups, returns, and customer follow-ups.',
  },
  {
    key: 'Logistics & Transport',
    label: 'Logistics & Transport',
    recipientLabel: 'Consignee',
    recipientPlural: 'Consignees',
    bookingNoun: 'Cargo Pickup / Fleet Dispatch',
    defaultSubjects: ['Cargo Pickup Slot', 'Fleet Dispatch Window', 'Waybill / POD (OTP)', 'Delivery Reschedule'],
    aiPersonaHint: 'You represent a logistics & transport provider scheduling cargo pickups and OTP-verified delivery proofs.',
  },
];

export const SIGNUP_INDUSTRY_OPTIONS: string[] = [
  ...INDUSTRY_PROFILES.map((p) => p.label),
  'Others',
];

export const ALL_RECIPIENT_CATEGORIES: string[] = Array.from(
  new Set([...INDUSTRY_PROFILES.map((p) => p.recipientLabel), 'Other'])
);

export function resolveIndustryProfile(rawIndustry?: string | null): IndustryProfile {
  const clean = String(rawIndustry || '').trim();
  const exact = INDUSTRY_PROFILES.find(
    (p) => p.label.toLowerCase() === clean.toLowerCase() || p.key.toLowerCase() === clean.toLowerCase()
  );
  if (exact) return exact;
  const label = clean || 'General Enterprise';
  return {
    key: label,
    label,
    recipientLabel: 'Client',
    recipientPlural: 'Clients',
    bookingNoun: 'Appointment / Visit Booking',
    defaultSubjects: ['Scheduled Appointment', 'Follow-Up Call', 'Document Dispatch', 'General Inquiry'],
    aiPersonaHint: `You represent ${label}, assisting Clients with scheduled bookings, follow-ups, and verified documents.`,
  };
}

export function inferIndustryFromOrgName(
  orgName?: string | null,
  rawIndustry?: string | null
): IndustryProfile {
  const explicit = String(rawIndustry || '').trim();
  if (explicit && explicit.toLowerCase() !== 'general enterprise') {
    return resolveIndustryProfile(explicit);
  }
  const name = String(orgName || '').toLowerCase();
  if (/municipality|nagarpalika|gaupalika|ward|government|ministry|office/.test(name)) {
    return resolveIndustryProfile('Government Services');
  }
  if (/hospital|clinic|medical|health|care|diagnostic|pharma/.test(name)) {
    return resolveIndustryProfile('Healthcare & Hospitals');
  }
  if (/hotel|resort|hospitality|inn|lodge|travel/.test(name)) {
    return resolveIndustryProfile('Hotels & Hospitality');
  }
  if (/school|college|academy|university|campus|institute|edtech/.test(name)) {
    return resolveIndustryProfile('Schools & Colleges');
  }
  if (/auto|motor|garage|workshop|vehicle|car/.test(name)) {
    return resolveIndustryProfile('Automobile & Service');
  }
  if (/bank|finance|cooperative|sahakari|credit|capital|insurance/.test(name)) {
    return resolveIndustryProfile('Financial & Cooperatives');
  }
  if (/real estate|housing|property|construction|builders/.test(name)) {
    return resolveIndustryProfile('Real Estate & Construction');
  }
  if (/logistics|transport|cargo|courier|freight|delivery/.test(name)) {
    return resolveIndustryProfile('Logistics & Transport');
  }
  if (/retail|mart|store|shop|ecommerce|bazaar/.test(name)) {
    return resolveIndustryProfile('Retail & E-Commerce');
  }
  if (/manufacturing|industries|factory|enterprise|mill/.test(name)) {
    return resolveIndustryProfile('Manufacturing & Enterprise');
  }
  if (/tech|software|saas|digital|systems|it /.test(name)) {
    return resolveIndustryProfile('IT, Software & SaaS');
  }
  return resolveIndustryProfile(explicit);
}
