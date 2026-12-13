export type DemoSectorKey = 'hospital';

export type DemoActionStage =
  | 'Follow-Up'
  | 'Urgent Assigned'
  | 'Cold Call Ready'
  | 'OTP Verified'
  | 'Resolved';

export type DemoPriority = 'CRITICAL' | 'IMPORTANT' | 'STANDARD';

export interface DemoOrganizationProfile {
  sectorKey: DemoSectorKey;
  sectorLabel: string;
  recipientLabel: string;
  recipientPlural: string;
  organizationName: string;
  accountEmail: string;
  voiceBalanceMinutes: number;
  messageBalanceCount: number;
  ratePerMinuteNpr: number;
}

export interface DemoSipTrunkStatus {
  status: 'ONLINE';
  extension: string;
  serverHost: string;
  port: number;
  protocol: 'UDP' | 'TCP';
  latencyMs: number;
  rtpRange: string;
  engine: string;
  lastRegisteredAt: string;
}

export interface DemoPatientRecord {
  id: string;
  mrn: string;
  name: string;
  age: number;
  gender: 'Male' | 'Female';
  bloodGroup: string;
  phone: string;
  email: string;
  department: string;
  doctor: string;
  visitType: 'OPD' | 'Lab Report' | 'Follow-Up' | 'Emergency' | 'IPD';
  stage: DemoActionStage;
  source: 'Phone Inbound' | 'Website AI' | 'AI Cold Call' | 'WhatsApp' | 'Manual';
  otpVerified: boolean;
  lastVisit: string;
  nextAppointment: string | null;
  clinicalSummary: string;
}

export interface DemoCallLog {
  id: string;
  callerName: string;
  callerPhone: string;
  direction: 'INBOUND' | 'OUTBOUND';
  department: string;
  durationSec: number;
  status: 'COMPLETED' | 'MISSED' | 'TRANSFERRED';
  engine: string;
  summary: string;
  startedAt: string;
}

export interface DemoReportTask {
  id: string;
  title: string;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  department: string;
  priority: DemoPriority;
  queueType: 'URGENT_DOC' | 'CALLBACK';
  channel: 'CALL' | 'EMAIL' | 'MESSAGE';
  requiresOtp: boolean;
  status: 'PENDING_APPROVAL' | 'SCHEDULED' | 'DISPATCHED';
  scheduledAt: string | null;
  createdAt: string;
}

export interface DemoReminder {
  id: string;
  title: string;
  patientName: string;
  patientPhone: string;
  dueDate: string;
  status: 'PENDING' | 'COMPLETED';
}

export interface DemoTicket {
  id: string;
  title: string;
  patientName: string;
  department: string;
  priority: DemoPriority;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  createdAt: string;
}

export interface DemoTransaction {
  id: string;
  date: string;
  description: string;
  minutesDelta: number;
  amountNpr: number;
  type: 'TOP_UP' | 'CALL_USAGE' | 'SMS_OTP';
}

export interface DemoCalendarBooking {
  id: string;
  title: string;
  patientName: string;
  patientPhone: string;
  doctor: string;
  department: string;
  startIso: string;
  status: 'CONFIRMED' | 'RESCHEDULED';
  source: 'AI_VOICE' | 'CRM_MANUAL';
}
