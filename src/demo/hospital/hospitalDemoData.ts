import type {
  DemoActionStage,
  DemoCalendarBooking,
  DemoCallLog,
  DemoOrganizationProfile,
  DemoPatientRecord,
  DemoReminder,
  DemoReportTask,
  DemoSipTrunkStatus,
  DemoTicket,
  DemoTransaction,
} from '../types';

export const HOSPITAL_DEMO_ORG: DemoOrganizationProfile = {
  sectorKey: 'hospital',
  sectorLabel: 'Healthcare & Hospitals',
  recipientLabel: 'Patient',
  recipientPlural: 'Patients',
  organizationName: 'Apex Multispecialty Hospital',
  accountEmail: 'rahuldemo@nexus.com',
  voiceBalanceMinutes: 12450,
  messageBalanceCount: 4850,
  ratePerMinuteNpr: 6,
};

export const HOSPITAL_DEMO_SIP_STATUS: DemoSipTrunkStatus = {
  status: 'ONLINE',
  extension: '175',
  serverHost: '163.47.151.149',
  port: 45060,
  protocol: 'UDP',
  latencyMs: 14,
  rtpRange: '10000-20000',
  engine: 'Nexus Cascade Voice AI v4',
  lastRegisteredAt: '2026-12-14T00:45:00+05:45',
};

const PATIENT_SEED: Array<{
  name: string;
  age: number;
  gender: 'Male' | 'Female';
  bloodGroup: string;
  department: string;
  doctor: string;
  visitType: DemoPatientRecord['visitType'];
  stage: DemoActionStage;
  source: DemoPatientRecord['source'];
  summary: string;
}> = [
  { name: 'Aarav Sharma', age: 42, gender: 'Male', bloodGroup: 'O+', department: 'Cardiology', doctor: 'Dr. Suman Karki', visitType: 'Follow-Up', stage: 'Urgent Assigned', source: 'Phone Inbound', summary: 'Post-ECG lipid profile review & hypertension medication check.' },
  { name: 'Sita Adhikari', age: 29, gender: 'Female', bloodGroup: 'A+', department: 'Gynecology', doctor: 'Dr. Prativa Thapa', visitType: 'OPD', stage: 'Follow-Up', source: 'Website AI', summary: 'Prenatal trimester checkup & ultrasound appointment confirmed.' },
  { name: 'Bikash Gurung', age: 55, gender: 'Male', bloodGroup: 'B+', department: 'Orthopedics', doctor: 'Dr. Rajan Shrestha', visitType: 'Lab Report', stage: 'OTP Verified', source: 'Phone Inbound', summary: 'MRI knee scan report dispatched after Mobile OTP verification.' },
  { name: 'Sunita Tamang', age: 34, gender: 'Female', bloodGroup: 'AB+', department: 'General Medicine', doctor: 'Dr. Nabin Poudel', visitType: 'Lab Report', stage: 'Follow-Up', source: 'WhatsApp', summary: 'CBC & Thyroid panel ready; requested WhatsApp PDF delivery.' },
  { name: 'Ramesh Basnet', age: 63, gender: 'Male', bloodGroup: 'O-', department: 'Cardiology', doctor: 'Dr. Suman Karki', visitType: 'Emergency', stage: 'Urgent Assigned', source: 'Phone Inbound', summary: 'Chest discomfort triage; priority cardiologist callback assigned.' },
  { name: 'Anita Magar', age: 8, gender: 'Female', bloodGroup: 'A+', department: 'Pediatrics', doctor: 'Dr. Meera Joshi', visitType: 'OPD', stage: 'Resolved', source: 'Website AI', summary: 'Pediatric immunization booster completed.' },
  { name: 'Prakash KC', age: 48, gender: 'Male', bloodGroup: 'B-', department: 'Neurology', doctor: 'Dr. Dipak Bhattarai', visitType: 'Follow-Up', stage: 'Cold Call Ready', source: 'AI Cold Call', summary: 'Migraine therapy 14-day follow-up queued for AI Cold Call.' },
  { name: 'Kamala Rai', age: 51, gender: 'Female', bloodGroup: 'O+', department: 'Diagnostics', doctor: 'Dr. Anjali Rana', visitType: 'Lab Report', stage: 'OTP Verified', source: 'Phone Inbound', summary: 'HbA1c diabetes report verified & emailed to patient.' },
  { name: 'Suresh Maharjan', age: 39, gender: 'Male', bloodGroup: 'A-', department: 'Orthopedics', doctor: 'Dr. Rajan Shrestha', visitType: 'OPD', stage: 'Follow-Up', source: 'Manual', summary: 'Lower back physiotherapy slot requested for Friday morning.' },
  { name: 'Pooja Limbu', age: 26, gender: 'Female', bloodGroup: 'B+', department: 'Dermatology', doctor: 'Dr. Kriti Shah', visitType: 'OPD', stage: 'Resolved', source: 'Website AI', summary: 'Allergy patch test consultation completed.' },
  { name: 'Dipendra Tharu', age: 44, gender: 'Male', bloodGroup: 'O+', department: 'General Medicine', doctor: 'Dr. Nabin Poudel', visitType: 'Lab Report', stage: 'Urgent Assigned', source: 'Phone Inbound', summary: 'Abnormal liver enzyme panel flagged for immediate doctor call.' },
  { name: 'Nirmala Regmi', age: 67, gender: 'Female', bloodGroup: 'A+', department: 'Cardiology', doctor: 'Dr. Suman Karki', visitType: 'IPD', stage: 'Follow-Up', source: 'Phone Inbound', summary: 'Discharge summary & cardiac rehab schedule requested.' },
  { name: 'Kiran Khadka', age: 31, gender: 'Male', bloodGroup: 'AB-', department: 'ENT', doctor: 'Dr. Bibek Neupane', visitType: 'OPD', stage: 'Cold Call Ready', source: 'AI Cold Call', summary: 'Sinus endoscopy follow-up reminder queued.' },
  { name: 'Sabina Acharya', age: 36, gender: 'Female', bloodGroup: 'O+', department: 'Gynecology', doctor: 'Dr. Prativa Thapa', visitType: 'Lab Report', stage: 'OTP Verified', source: 'WhatsApp', summary: 'Hormone profile PDF delivered via verified email & WhatsApp.' },
  { name: 'Manoj Bhandari', age: 58, gender: 'Male', bloodGroup: 'B+', department: 'Urology', doctor: 'Dr. Hari Prasad', visitType: 'Follow-Up', stage: 'Follow-Up', source: 'Phone Inbound', summary: 'Renal ultrasound review scheduled.' },
  { name: 'Gita Oli', age: 45, gender: 'Female', bloodGroup: 'A+', department: 'Diagnostics', doctor: 'Dr. Anjali Rana', visitType: 'Lab Report', stage: 'Cold Call Ready', source: 'AI Cold Call', summary: 'Annual executive health checkup report ready for dispatch.' },
  { name: 'Binod Lama', age: 52, gender: 'Male', bloodGroup: 'O+', department: 'Pulmonology', doctor: 'Dr. Keshav Ghimire', visitType: 'OPD', stage: 'Urgent Assigned', source: 'Phone Inbound', summary: 'Asthma spirometry test & inhaler dosage adjustment.' },
  { name: 'Roshani Bista', age: 23, gender: 'Female', bloodGroup: 'B+', department: 'General Medicine', doctor: 'Dr. Nabin Poudel', visitType: 'OPD', stage: 'Resolved', source: 'Website AI', summary: 'Viral fever consultation & prescription issued.' },
  { name: 'Harish Chaudhary', age: 61, gender: 'Male', bloodGroup: 'A+', department: 'Cardiology', doctor: 'Dr. Suman Karki', visitType: 'Follow-Up', stage: 'Follow-Up', source: 'Phone Inbound', summary: 'Echocardiogram follow-up booked via Google Calendar.' },
  { name: 'Mina Shrestha', age: 33, gender: 'Female', bloodGroup: 'O-', department: 'Pediatrics', doctor: 'Dr. Meera Joshi', visitType: 'Follow-Up', stage: 'Cold Call Ready', source: 'AI Cold Call', summary: 'Childhood nutrition & growth chart review.' },
  { name: 'Sanjay Dhakal', age: 47, gender: 'Male', bloodGroup: 'AB+', department: 'Orthopedics', doctor: 'Dr. Rajan Shrestha', visitType: 'Emergency', stage: 'Urgent Assigned', source: 'Phone Inbound', summary: 'Post-fracture cast discomfort; urgent ortho review needed.' },
  { name: 'Laxmi Gautam', age: 54, gender: 'Female', bloodGroup: 'B+', department: 'Endocrinology', doctor: 'Dr. Rita Tiwari', visitType: 'Lab Report', stage: 'OTP Verified', source: 'Phone Inbound', summary: 'Fasting insulin & HbA1c report sent after OTP verification.' },
  { name: 'Nawaraj Pant', age: 37, gender: 'Male', bloodGroup: 'O+', department: 'Neurology', doctor: 'Dr. Dipak Bhattarai', visitType: 'OPD', stage: 'Follow-Up', source: 'Website AI', summary: 'EEG diagnostic slot confirmed for Monday 10:30 AM.' },
  { name: 'Deepa Koirala', age: 40, gender: 'Female', bloodGroup: 'A+', department: 'Oncology', doctor: 'Dr. Sanjay Mishra', visitType: 'Lab Report', stage: 'Urgent Assigned', source: 'Phone Inbound', summary: 'Biopsy histopathology report requires confidential OTP release.' },
  { name: 'Bishnu Pokhrel', age: 66, gender: 'Male', bloodGroup: 'B-', department: 'Cardiology', doctor: 'Dr. Suman Karki', visitType: 'IPD', stage: 'Follow-Up', source: 'Manual', summary: 'Post-angioplasty 30-day review scheduled.' },
  { name: 'Sharmila Devkota', age: 28, gender: 'Female', bloodGroup: 'O+', department: 'Dental', doctor: 'Dr. Ashma Subedi', visitType: 'OPD', stage: 'Resolved', source: 'Website AI', summary: 'Root canal procedure completed.' },
  { name: 'Rajendra Kunwar', age: 49, gender: 'Male', bloodGroup: 'A+', department: 'General Medicine', doctor: 'Dr. Nabin Poudel', visitType: 'Follow-Up', stage: 'Cold Call Ready', source: 'AI Cold Call', summary: 'Blood pressure monitoring log follow-up.' },
  { name: 'Alisha Tuladhar', age: 19, gender: 'Female', bloodGroup: 'B+', department: 'Dermatology', doctor: 'Dr. Kriti Shah', visitType: 'OPD', stage: 'Resolved', source: 'WhatsApp', summary: 'Acne treatment 4-week progress check.' },
  { name: 'Tek Bahadur Pun', age: 59, gender: 'Male', bloodGroup: 'O+', department: 'Pulmonology', doctor: 'Dr. Keshav Ghimire', visitType: 'Lab Report', stage: 'OTP Verified', source: 'Phone Inbound', summary: 'Chest X-ray & sputum report dispatched via WhatsApp.' },
  { name: 'Kriti Parajuli', age: 30, gender: 'Female', bloodGroup: 'AB+', department: 'Gynecology', doctor: 'Dr. Prativa Thapa', visitType: 'Follow-Up', stage: 'Follow-Up', source: 'Phone Inbound', summary: 'Gestational diabetes screening appointment.' },
  { name: 'Mohan Rijal', age: 43, gender: 'Male', bloodGroup: 'A-', department: 'ENT', doctor: 'Dr. Bibek Neupane', visitType: 'OPD', stage: 'Cold Call Ready', source: 'AI Cold Call', summary: 'Audiometry hearing test reminder queued.' },
  { name: 'Radha Baral', age: 62, gender: 'Female', bloodGroup: 'O+', department: 'Orthopedics', doctor: 'Dr. Rajan Shrestha', visitType: 'Follow-Up', stage: 'Follow-Up', source: 'Phone Inbound', summary: 'Osteoporosis DEXA scan follow-up.' },
  { name: 'Bijay Silwal', age: 35, gender: 'Male', bloodGroup: 'B+', department: 'Diagnostics', doctor: 'Dr. Anjali Rana', visitType: 'Lab Report', stage: 'OTP Verified', source: 'Website AI', summary: 'Vitamin D & B12 panel downloaded via OTP link.' },
  { name: 'Sushma Bajracharya', age: 41, gender: 'Female', bloodGroup: 'A+', department: 'Endocrinology', doctor: 'Dr. Rita Tiwari', visitType: 'Follow-Up', stage: 'Follow-Up', source: 'Phone Inbound', summary: 'Thyroid dosage titration review.' },
  { name: 'Yuvraj Khatri', age: 27, gender: 'Male', bloodGroup: 'O+', department: 'Emergency', stage: 'Resolved', doctor: 'Dr. Nabin Poudel', visitType: 'Emergency', source: 'Phone Inbound', summary: 'Minor laceration suturing & tetanus booster completed.' },
  { name: 'Pabitra Sapkota', age: 50, gender: 'Female', bloodGroup: 'B+', department: 'Cardiology', doctor: 'Dr. Suman Karki', visitType: 'Lab Report', stage: 'Urgent Assigned', source: 'Phone Inbound', summary: 'Troponin-I & ECG report flagged for immediate review.' },
  { name: 'Gobinda Neupane', age: 68, gender: 'Male', bloodGroup: 'A+', department: 'Urology', doctor: 'Dr. Hari Prasad', visitType: 'Follow-Up', stage: 'Cold Call Ready', source: 'AI Cold Call', summary: 'PSA screening 6-month reminder.' },
  { name: 'Asmita Dhungana', age: 24, gender: 'Female', bloodGroup: 'O-', department: 'Ophthalmology', doctor: 'Dr. Prabha Singh', visitType: 'OPD', stage: 'Resolved', source: 'Website AI', summary: 'LASIK pre-evaluation screening completed.' },
  { name: 'Dinesh Kafle', age: 46, gender: 'Male', bloodGroup: 'AB+', department: 'General Medicine', doctor: 'Dr. Nabin Poudel', visitType: 'Lab Report', stage: 'Follow-Up', source: 'WhatsApp', summary: 'Renal function test & uric acid panel.' },
  { name: 'Tara Guragain', age: 57, gender: 'Female', bloodGroup: 'B-', department: 'Neurology', doctor: 'Dr. Dipak Bhattarai', visitType: 'Follow-Up', stage: 'Follow-Up', source: 'Phone Inbound', summary: 'Vertigo physiotherapy & vestibular rehab review.' },
  { name: 'Sudip Wagle', age: 32, gender: 'Male', bloodGroup: 'O+', department: 'Dental', doctor: 'Dr. Ashma Subedi', visitType: 'OPD', stage: 'Cold Call Ready', source: 'AI Cold Call', summary: 'Annual dental scaling & X-ray reminder.' },
  { name: 'Kalpana Aryal', age: 38, gender: 'Female', bloodGroup: 'A+', department: 'Gynecology', doctor: 'Dr. Prativa Thapa', visitType: 'OPD', stage: 'Resolved', source: 'Phone Inbound', summary: 'Routine wellness & Pap smear screening completed.' },
  { name: 'Hemant Bohara', age: 53, gender: 'Male', bloodGroup: 'B+', department: 'Pulmonology', doctor: 'Dr. Keshav Ghimire', visitType: 'Follow-Up', stage: 'Follow-Up', source: 'Phone Inbound', summary: 'Sleep apnea CPAP compliance check.' },
  { name: 'Nisha Lamichhane', age: 29, gender: 'Female', bloodGroup: 'O+', department: 'Pediatrics', doctor: 'Dr. Meera Joshi', visitType: 'OPD', stage: 'Follow-Up', source: 'Website AI', summary: 'Infant vaccination schedule consultation.' },
  { name: 'Prem Narayan Yadav', age: 64, gender: 'Male', bloodGroup: 'A+', department: 'Cardiology', doctor: 'Dr. Suman Karki', visitType: 'IPD', stage: 'Urgent Assigned', source: 'Phone Inbound', summary: 'ICU step-down family briefing & billing summary requested.' },
];

export const HOSPITAL_DEMO_PATIENTS: DemoPatientRecord[] = PATIENT_SEED.map((p, idx) => {
  const num = idx + 1;
  const phoneSuffix = String(8100000 + idx * 137).padStart(7, '0');
  const slug = p.name.toLowerCase().replace(/[^a-z]+/g, '.');
  return {
    id: `pat-${num}`,
    mrn: `APX-${202600 + num}`,
    name: p.name,
    age: p.age,
    gender: p.gender,
    bloodGroup: p.bloodGroup,
    phone: `+977 984${phoneSuffix}`,
    email: `${slug}@patientmail.demo`,
    department: p.department,
    doctor: p.doctor,
    visitType: p.visitType,
    stage: p.stage,
    source: p.source,
    otpVerified: p.stage === 'OTP Verified' || p.stage === 'Resolved',
    lastVisit: `2026-12-${String(Math.max(1, 14 - (idx % 12))).padStart(2, '0')}`,
    nextAppointment: idx % 3 === 0 ? `2026-12-${String(15 + (idx % 10)).padStart(2, '0')} 10:30 AM` : null,
    clinicalSummary: p.summary,
  };
});

export const HOSPITAL_DEMO_CALL_LOGS: DemoCallLog[] = [
  {
    id: 'call-1',
    callerName: 'Aarav Sharma',
    callerPhone: '+977 9848100000',
    direction: 'INBOUND',
    department: 'Cardiology',
    durationSec: 184,
    status: 'COMPLETED',
    engine: 'Nexus Cascade Voice AI',
    summary: 'Patient inquired about ECG & lipid report; AI triggered OTP verification and booked Dr. Suman Karki follow-up.',
    startedAt: '2026-12-14T00:32:00+05:45',
  },
  {
    id: 'call-2',
    callerName: 'Ramesh Basnet',
    callerPhone: '+977 9848100548',
    direction: 'INBOUND',
    department: 'Emergency / Cardiology',
    durationSec: 96,
    status: 'TRANSFERRED',
    engine: 'Nexus Cascade Voice AI',
    summary: 'Reported mild chest discomfort; AI immediately escalated to Emergency Triage Ext 102.',
    startedAt: '2026-12-14T00:18:00+05:45',
  },
  {
    id: 'call-3',
    callerName: 'Deepa Koirala',
    callerPhone: '+977 9848103151',
    direction: 'INBOUND',
    department: 'Oncology',
    durationSec: 142,
    status: 'COMPLETED',
    engine: 'Nexus Cascade Voice AI',
    summary: 'Requested histopathology report; queued for Admin approval & Mobile OTP dispatch.',
    startedAt: '2026-12-13T22:45:00+05:45',
  },
  {
    id: 'call-4',
    callerName: 'Prakash KC',
    callerPhone: '+977 9848100822',
    direction: 'OUTBOUND',
    department: 'Neurology',
    durationSec: 112,
    status: 'COMPLETED',
    engine: 'AI Cold Calling Queue',
    summary: 'Automated 14-day migraine follow-up reminder; patient confirmed Tuesday 11:00 AM slot.',
    startedAt: '2026-12-13T17:10:00+05:45',
  },
  {
    id: 'call-5',
    callerName: 'Pabitra Sapkota',
    callerPhone: '+977 9848104795',
    direction: 'INBOUND',
    department: 'Cardiology',
    durationSec: 45,
    status: 'MISSED',
    engine: 'Nexus Cascade Voice AI',
    summary: 'Dropped call during peak OPD hours; auto-added to Urgent Callback Queue.',
    startedAt: '2026-12-13T15:20:00+05:45',
  },
];

export const HOSPITAL_DEMO_REPORTS: DemoReportTask[] = [
  {
    id: 'rep-1',
    title: 'Urgent Troponin-I & ECG Lab Dispatch',
    patientName: 'Pabitra Sapkota',
    patientPhone: '+977 9848104795',
    patientEmail: 'pabitra.sapkota@patientmail.demo',
    department: 'Cardiology',
    priority: 'CRITICAL',
    queueType: 'URGENT_DOC',
    channel: 'CALL',
    requiresOtp: true,
    status: 'PENDING_APPROVAL',
    scheduledAt: null,
    createdAt: '2026-12-14T00:15:00+05:45',
  },
  {
    id: 'rep-2',
    title: 'Confidential Biopsy Histopathology Report',
    patientName: 'Deepa Koirala',
    patientPhone: '+977 9848103151',
    patientEmail: 'deepa.koirala@patientmail.demo',
    department: 'Oncology',
    priority: 'CRITICAL',
    queueType: 'URGENT_DOC',
    channel: 'EMAIL',
    requiresOtp: true,
    status: 'PENDING_APPROVAL',
    scheduledAt: null,
    createdAt: '2026-12-13T23:40:00+05:45',
  },
  {
    id: 'rep-3',
    title: 'Abnormal Liver Enzyme Panel Doctor Callback',
    patientName: 'Dipendra Tharu',
    patientPhone: '+977 9848101370',
    patientEmail: 'dipendra.tharu@patientmail.demo',
    department: 'General Medicine',
    priority: 'IMPORTANT',
    queueType: 'CALLBACK',
    channel: 'CALL',
    requiresOtp: true,
    status: 'SCHEDULED',
    scheduledAt: '2026-12-14T09:30:00+05:45',
    createdAt: '2026-12-13T19:00:00+05:45',
  },
  {
    id: 'rep-4',
    title: 'MRI Knee Scan PDF (OTP Verified)',
    patientName: 'Bikash Gurung',
    patientPhone: '+977 9848100274',
    patientEmail: 'bikash.gurung@patientmail.demo',
    department: 'Orthopedics',
    priority: 'STANDARD',
    queueType: 'URGENT_DOC',
    channel: 'MESSAGE',
    requiresOtp: true,
    status: 'DISPATCHED',
    scheduledAt: null,
    createdAt: '2026-12-13T14:00:00+05:45',
  },
];

export const HOSPITAL_DEMO_REMINDERS: DemoReminder[] = [
  { id: 'rem-1', title: 'Confirm Dr. Suman Karki Cardiology Follow-Up', patientName: 'Aarav Sharma', patientPhone: '+977 9848100000', dueDate: '2026-12-14T10:00:00+05:45', status: 'PENDING' },
  { id: 'rem-2', title: 'Send Fasting Instructions Before Blood Draw', patientName: 'Kamala Rai', patientPhone: '+977 9848100959', dueDate: '2026-12-14T08:00:00+05:45', status: 'PENDING' },
  { id: 'rem-3', title: 'Post-Cast Pain Check Call', patientName: 'Sanjay Dhakal', patientPhone: '+977 9848102740', dueDate: '2026-12-14T11:30:00+05:45', status: 'PENDING' },
  { id: 'rem-4', title: 'Pediatric Vaccination Reminder', patientName: 'Nisha Lamichhane', patientPhone: '+977 9848105891', dueDate: '2026-12-15T09:00:00+05:45', status: 'COMPLETED' },
];

export const HOSPITAL_DEMO_TICKETS: DemoTicket[] = [
  { id: 'tkt-1', title: 'Emergency Triage Transfer Verification', patientName: 'Ramesh Basnet', department: 'Cardiology', priority: 'CRITICAL', status: 'IN_PROGRESS', createdAt: '2026-12-14T00:20:00+05:45' },
  { id: 'tkt-2', title: 'ICU Step-Down Billing Summary Request', patientName: 'Prem Narayan Yadav', department: 'Cardiology', priority: 'IMPORTANT', status: 'OPEN', createdAt: '2026-12-13T21:10:00+05:45' },
  { id: 'tkt-3', title: 'Discharge Summary PDF Resend', patientName: 'Nirmala Regmi', department: 'Cardiology', priority: 'STANDARD', status: 'RESOLVED', createdAt: '2026-12-13T16:40:00+05:45' },
];

export const HOSPITAL_DEMO_TRANSACTIONS: DemoTransaction[] = [
  { id: 'tx-1', date: '2026-12-14 00:35', description: 'Voice AI Inbound Call (Aarav Sharma • 4 min)', minutesDelta: -4, amountNpr: -24, type: 'CALL_USAGE' },
  { id: 'tx-2', date: '2026-12-13 22:48', description: 'OTP & Lab Report SMS Dispatch (Deepa Koirala)', minutesDelta: 0, amountNpr: -5, type: 'SMS_OTP' },
  { id: 'tx-3', date: '2026-12-13 17:15', description: 'AI Cold Calling Batch (Neurology Follow-Ups • 12 min)', minutesDelta: -12, amountNpr: -72, type: 'CALL_USAGE' },
  { id: 'tx-4', date: '2026-12-10 11:00', description: 'Hospital Enterprise Credit Top-Up (+5,000 min)', minutesDelta: 5000, amountNpr: 30000, type: 'TOP_UP' },
];

export const HOSPITAL_DEMO_CALENDAR_BOOKINGS: DemoCalendarBooking[] = [
  { id: 'cal-1', title: 'Cardiology Consultation — Dr. Suman Karki', patientName: 'Aarav Sharma', patientPhone: '+977 9848100000', doctor: 'Dr. Suman Karki', department: 'Cardiology', startIso: '2026-12-15T10:30:00+05:45', status: 'CONFIRMED', source: 'AI_VOICE' },
  { id: 'cal-2', title: 'Prenatal Ultrasound — Dr. Prativa Thapa', patientName: 'Sita Adhikari', patientPhone: '+977 9848100137', doctor: 'Dr. Prativa Thapa', department: 'Gynecology', startIso: '2026-12-15T11:30:00+05:45', status: 'CONFIRMED', source: 'AI_VOICE' },
  { id: 'cal-3', title: 'EEG Diagnostic Slot — Dr. Dipak Bhattarai', patientName: 'Nawaraj Pant', patientPhone: '+977 9848103014', doctor: 'Dr. Dipak Bhattarai', department: 'Neurology', startIso: '2026-12-16T10:30:00+05:45', status: 'CONFIRMED', source: 'CRM_MANUAL' },
  { id: 'cal-4', title: 'Physiotherapy Evaluation — Dr. Rajan Shrestha', patientName: 'Suresh Maharjan', patientPhone: '+977 9848101096', doctor: 'Dr. Rajan Shrestha', department: 'Orthopedics', startIso: '2026-12-16T14:00:00+05:45', status: 'RESCHEDULED', source: 'CRM_MANUAL' },
];
