export interface FeatureDetailItem {
  slug: string;
  category: 'product' | 'solution' | 'resource';
  groupLabel: string;
  badge?: string;
  title: string;
  shortDesc: string;
  heroTagline: string;
  highlights: string[];
  workflowSteps: Array<{ step: string; title: string; desc: string }>;
  metrics: Array<{ value: string; label: string; tone?: 'purple' | 'rose' | 'sky' }>;
  faqs: Array<{ q: string; a: string }>;
}

export interface ProductMenuGroup {
  id: string;
  slug: string;
  label: string;
  badge?: string;
  summary: string;
  items: Array<{
    title: string;
    slug: string;
    desc: string;
  }>;
}

export interface SolutionTabGroup {
  id: 'by-need' | 'by-use-case' | 'industry';
  label: string;
  items: Array<{
    title: string;
    slug: string;
    desc: string;
  }>;
}

export const PRODUCT_MENU_GROUPS: ProductMenuGroup[] = [
  {
    id: 'business-phone',
    slug: 'business-phone-system',
    label: 'Business Phone System',
    summary: 'Smart office extensions, live AI-to-human handoff, and seamless customer calling.',
    items: [
      { title: 'AI PBX System', slug: 'ai-pbx-system', desc: 'Voice-command office switching replacing legacy keypad IVR trees.' },
      { title: 'Smart Office Extensions', slug: 'smart-office-extensions', desc: 'Desk extensions with live presence and instant AI transfer.' },
      { title: 'AI Cold Calling & Power Dialer', slug: 'ai-cold-calling', desc: 'Autonomous outreach in Nepali & English with batch dialing.' },
      { title: 'Mobile Fallback Forwarding', slug: 'mobile-fallback-forwarding', desc: 'Automatically route unanswered desk calls to staff mobiles.' },
      { title: '3-Way Supervisor Intercept', slug: 'three-way-supervisor', desc: 'Join, whisper, or take over live customer calls effortlessly.' },
      { title: 'Call Monitoring & Analytics', slug: 'call-analytics', desc: 'Real-time call volume, answer rate, and outcome breakdowns.' },
      { title: 'Auto-CRM Sync & Notes', slug: 'customer-360-crm', desc: 'Instant AI summaries, contact timelines, and follow-up tickets.' },
      { title: 'Visual Voicemail & Transcripts', slug: 'visual-voicemail', desc: 'Actionable transcripts for every missed call and voice message.' },
    ],
  },
  {
    id: 'voice-agents',
    slug: 'outcome-based-voice-agents',
    label: 'Outcome-Based Voice Agents',
    badge: 'NEW',
    summary: 'Natural Nepali and English conversational Voice AI trained on your organization knowledge base.',
    items: [
      { title: 'AI Business Receptionist', slug: 'ai-business-receptionist', desc: 'Answers every call on the first ring 24/7, schedules callbacks, and hands urgent cases to staff.' },
      { title: 'Website Voice AI Chatbot', slug: 'website-voice-ai-chatbot', desc: 'Voice & text assistant sitting right on your website to answer visitors and log CRM leads.' },
      { title: 'Visual Call Flow Studio', slug: 'visual-call-flow-studio', desc: 'Design greet, qualify, FAQ lookup, and transfer flows visually.' },
      { title: 'Knowledge Base Q&A', slug: 'knowledge-base-ai', desc: 'Instant spoken answers grounded in your official documents.' },
      { title: 'Hot-Lead Live Transfer', slug: 'smart-office-extensions', desc: 'Hand qualified callers directly to the right department desk.' },
    ],
  },
  {
    id: 'cold-calling',
    slug: 'ai-cold-calling',
    label: 'AI Cold Calling',
    badge: 'NEW',
    summary: 'Import CRM contacts or lead lists, run autonomous outbound campaigns, and sync hot leads automatically.',
    items: [
      { title: 'AI Pitch & Objection Studio', slug: 'ai-cold-calling', desc: 'Customize greeting scripts and dynamic objection handling rules.' },
      { title: 'Batch Concurrency Dialer', slug: 'smart-dialer', desc: 'Place parallel outbound calls while tracking queue progress.' },
      { title: 'DNC & Outcome Classification', slug: 'ai-cold-calling', desc: 'Automatic Hot Lead, Callback, No Answer & Do-Not-Call tagging.' },
      { title: 'Voice Broadcasting Tasks', slug: 'voice-broadcasting', desc: 'Deliver personalized announcements and service reminders at scale.' },
    ],
  },
  {
    id: 'omnichannel',
    slug: 'omnichannel-inbox',
    label: 'Omnichannel Inbox',
    summary: 'Unify WhatsApp, Messenger, Instagram DMs, TikTok & Telegram with your voice desk in one inbox.',
    items: [
      { title: 'Unified Social Commerce Inbox', slug: 'omnichannel-inbox', desc: 'Respond across WhatsApp, Messenger, and Instagram seamlessly.' },
      { title: 'AI Chat-to-Human Handoff', slug: 'omnichannel-inbox', desc: 'Let AI answer FAQs and escalate complex chats to your agents.' },
      { title: 'Social Orders & Lead Capture', slug: 'omnichannel-inbox', desc: 'Turn chat inquiries directly into trackable CRM contacts & orders.' },
      { title: 'Personalized Notifications', slug: 'voice-broadcasting', desc: 'Send automated follow-up alerts after voice interactions.' },
    ],
  },
  {
    id: 'crm-360',
    slug: 'customer-360-crm',
    label: 'Customer 360° CRM',
    summary: 'Full customer context linking voice transcripts, team notes, overdue reminders, tickets, and NPR transactions.',
    items: [
      { title: 'Customer 360° Timeline Drawer', slug: 'customer-360-crm', desc: 'View every call, note, ticket, and transaction per contact.' },
      { title: 'Reminders & Stay In-Touch', slug: 'customer-360-crm', desc: 'Schedule callbacks with automatic overdue alert tracking.' },
      { title: 'Support Tickets & Priority Flags', slug: 'customer-360-crm', desc: 'Track OPEN, IN PROGRESS, and RESOLVED issues effortlessly.' },
      { title: 'NPR Transaction History', slug: 'customer-360-crm', desc: 'Maintain searchable service payment records per customer.' },
    ],
  },
  {
    id: 'call-flow',
    slug: 'visual-call-flow-studio',
    label: 'Visual Call Flow Studio',
    summary: 'Interactive visual builder connecting AI greetings, knowledge lookups, extension routing, and CRM actions.',
    items: [
      { title: 'Drag-and-Drop Call Flows', slug: 'visual-call-flow-studio', desc: 'Orchestrate AI Greet → Qualify → Route journeys visually.' },
      { title: 'Conversational IVR', slug: 'conversational-ivr', desc: 'Replace rigid press-1 trees with natural spoken menus.' },
      { title: 'Call Transfers & Queue Rules', slug: 'smart-office-extensions', desc: 'Route calls by department, working hours, or caller intent.' },
    ],
  },
];

export const SOLUTION_TABS: SolutionTabGroup[] = [
  {
    id: 'by-need',
    label: 'By Need',
    items: [
      { title: 'Virtual Phone System', slug: 'business-phone-system', desc: 'Modernize office extensions and call routing in minutes.' },
      { title: 'Call Center Solution', slug: 'call-analytics', desc: 'Handle high-volume citizen and customer inquiries seamlessly.' },
      { title: 'Predictive / AI Batch Dialer', slug: 'ai-cold-calling', desc: 'Automate outbound follow-ups and lead qualification.' },
      { title: 'Voice Broadcasting', slug: 'voice-broadcasting', desc: 'Send important announcements across thousands of numbers.' },
      { title: 'Omnichannel Support Hub', slug: 'omnichannel-inbox', desc: 'Serve callers and social messaging users in one workspace.' },
    ],
  },
  {
    id: 'by-use-case',
    label: 'By Use Case',
    items: [
      { title: 'Sales & AI Cold Outreach', slug: 'ai-cold-calling', desc: 'Engage leads automatically and live-transfer warm buyers.' },
      { title: 'VoIP CRM Synchronization', slug: 'customer-360-crm', desc: 'Zero manual logging with Auto-CRM call notes and tickets.' },
      { title: 'Citizen & Customer Helpdesk', slug: 'outcome-based-voice-agents', desc: 'Instant answers in Nepali and English, 24 hours a day.' },
      { title: 'Smart Extension Routing', slug: 'smart-office-extensions', desc: 'Combine desk phones, mobile fallback, and AI handoff.' },
    ],
  },
  {
    id: 'industry',
    label: 'Industry',
    items: [
      { title: 'Municipalities & Public Sector', slug: 'industry-municipalities', desc: 'Citizen inquiry desk, service status updates & complaint tickets.' },
      { title: 'Healthcare & Hospitals', slug: 'industry-healthcare', desc: 'Appointment confirmations, department routing & patient follow-up.' },
      { title: 'Financial Services & Banks', slug: 'industry-finance', desc: 'Loan reminders, verified KYC callbacks & support triage.' },
      { title: 'Real Estate & Recruitment', slug: 'industry-real-estate', desc: 'Automated property & candidate screening calls at scale.' },
      { title: 'IT, Operations & Edtech', slug: 'industry-edtech', desc: 'Admissions outreach, student helpdesks & 360° CRM tracking.' },
    ],
  },
];

export const RESOURCE_MENU_ITEMS = [
  { title: 'Customer 360° CRM Guide', slug: 'customer-360-crm', desc: 'Notes, reminders, tickets, NPR transactions & auto call sync.' },
  { title: 'AI Cold Calling Playbook', slug: 'ai-cold-calling', desc: 'Launch pitch scripts, handle objections & transfer hot leads.' },
  { title: 'Office Extensions Handbook', slug: 'smart-office-extensions', desc: 'Desk routing, mobile fallback & live supervisor monitoring.' },
  { title: 'Omnichannel Playbook', slug: 'omnichannel-inbox', desc: 'Unify WhatsApp, Instagram, Messenger & Voice in one hub.' },
];

export const FEATURE_CATALOG: Record<string, FeatureDetailItem> = {
  'ai-pbx-system': {
    slug: 'ai-pbx-system',
    category: 'product',
    groupLabel: 'Products • AI PBX System',
    badge: 'NEW Voice-First PBX',
    title: 'Nexus AI PBX System',
    shortDesc: 'Voice-command business communication replacing rigid Press-1/Press-2 menus with intelligent department routing & CRM sync.',
    heroTagline: 'Transform customer phone experiences with Nexus AI PBX — callers speak naturally instead of navigating slow keypad trees.',
    highlights: [
      'Natural spoken routing ("I want to speak with billing") replacing "Press 1, Press 2" IVR',
      'Instant AI-to-human handoff to online Office Extensions (Ext 101–105) and mobile fallbacks',
      'Direct Customer 360° CRM, AI Receptionist, and AI Cold Calling integration',
      'Cloud & hybrid enterprise readiness that scales channels effortlessly with zero siloed hardware',
    ],
    workflowSteps: [
      { step: '01', title: 'Caller Speaks Naturally', desc: 'Inbound callers state their exact request in Nepali or English on the first ring.' },
      { step: '02', title: 'Voice AI Intent Matching', desc: 'Nexus AI PBX matches the spoken request directly to your configured desk rules.' },
      { step: '03', title: 'Smart Extension Handoff', desc: 'Calls route straight to available staff desks or fall back to AI Business Receptionist.' },
      { step: '04', title: 'Auto-Synced CRM Activity', desc: 'Transcripts, ticket flags, and follow-up tasks populate Customer 360° automatically.' },
    ],
    metrics: [
      { value: 'Zero IVR', label: 'No Rigid Keypad Trees', tone: 'purple' },
      { value: '<1s Match', label: 'Spoken Intent Routing', tone: 'sky' },
      { value: '100%', label: 'CRM & Extension Sync', tone: 'rose' },
    ],
    faqs: [
      { q: 'How is Nexus AI PBX different from Traditional PBX?', a: 'Traditional PBX forces callers through slow keypad menus and manual routing. Nexus AI PBX understands spoken intent and routes straight to the right desk or AI workflow.' },
      { q: 'Does AI PBX connect with CRM and AI Receptionist?', a: 'Yes. Every route, fallback callback, and call outcome connects natively with Office Extensions, AI Business Receptionist, and Customer 360° CRM.' },
    ],
  },
  'business-phone-system': {
    slug: 'business-phone-system',
    category: 'product',
    groupLabel: 'Products • Business Phone System',
    badge: 'Core Platform',
    title: 'Business Phone System',
    shortDesc: 'Smart office extensions, live AI-to-human handoff, and seamless customer calling for every team.',
    heroTagline: 'Unify your AI assistants, office extensions, mobile fallbacks, and real-time analytics inside one glassmorphic command center.',
    highlights: [
      'Instant AI-to-human live handoff to numbered office extensions (e.g., 101 Support Desk)',
      'Automatic mobile fallback forwarding so important calls never go unanswered',
      'Live call monitoring, 3-way supervisor intercept, and automated call summaries',
      'Strict white-labeled tenant isolation focused purely on team outcomes and readiness',
    ],
    workflowSteps: [
      { step: '01', title: 'Caller Greeted Immediately', desc: 'Every inbound call is answered in under a second in fluent Nepali or English.' },
      { step: '02', title: 'Smart Department Qualification', desc: 'Nexus identifies the caller intent using your organization knowledge base.' },
      { step: '03', title: 'Seamless Desk or Mobile Handoff', desc: 'Transfers warm calls to online extensions or falls back to staff mobile if busy.' },
      { step: '04', title: 'Complete CRM Logging', desc: 'Call summary, sentiment, and follow-up tickets sync automatically to Customer 360°.' },
    ],
    metrics: [
      { value: '24/7', label: 'Always-On Desk Coverage', tone: 'purple' },
      { value: '3 Modes', label: 'Desk, Mobile & AI Fallback', tone: 'sky' },
      { value: '100%', label: 'Auto-Logged Interactions', tone: 'rose' },
    ],
    faqs: [
      { q: 'Can staff receive transferred calls when away from their desk?', a: 'Yes. Each office extension supports Mobile Fallback Forwarding and online/offline presence toggles.' },
      { q: 'Does Nexus expose internal telephony or AI settings to regular staff?', a: 'No. Organization teams see only clean operational controls, extensions, scripts, and customer outcomes.' },
    ],
  },
  'ai-cold-calling': {
    slug: 'ai-cold-calling',
    category: 'product',
    groupLabel: 'Products • AI Cold Calling',
    badge: 'NEW Autonomous Outreach',
    title: 'AI Cold Calling',
    shortDesc: 'Automated batch outreach in Nepali & English with smart qualification, Hot-Lead live transfer, and DNC analytics.',
    heroTagline: 'Turn CRM lists and lead spreadsheets into hundreds of natural qualification calls without burning out your sales team.',
    highlights: [
      'Direct CRM Contact import (with automatic duplicate protection) or quick CSV / text upload',
      'AI Pitch Studio supporting personalized {{name}} variables and objection-handling rules',
      'Automatic live transfer to your chosen Office Extension the moment a prospect says yes',
      'Automatic Hot Lead, Callback, No Answer & Do-Not-Call (DNC) classification + full transcripts',
    ],
    workflowSteps: [
      { step: '01', title: 'Build Campaign & Load Leads', desc: 'Pull existing contacts straight from Customer CRM or paste a fresh lead list.' },
      { step: '02', title: 'Customize Pitch & Rules', desc: 'Define your Nepali/English pitch script, objection responses, and live-transfer extension.' },
      { step: '03', title: 'Dial Next Batch Live', desc: 'Launch concurrent outbound calls safely within your organization channel capacity.' },
      { step: '04', title: 'Capture Hot Leads in CRM', desc: 'Qualified leads route straight to staff while summaries and callbacks populate Customer 360°.' },
    ],
    metrics: [
      { value: 'Nepali & EN', label: 'Bilingual Pitch Delivery', tone: 'purple' },
      { value: 'Live Handoff', label: 'Hot-Lead Extension Transfer', tone: 'sky' },
      { value: 'Zero Manual', label: 'DNC & Outcome Tagging', tone: 'rose' },
    ],
    faqs: [
      { q: 'What happens if a prospect asks to stop calling?', a: 'Nexus supports one-click Mark DNC tagging and automatic Do-Not-Call outcome detection so those numbers are excluded.' },
      { q: 'Where can we review what the AI said on an outbound call?', a: 'Click any lead row in the AI Cold Calling table to inspect the complete conversation transcript and AI summary.' },
    ],
  },
  'customer-360-crm': {
    slug: 'customer-360-crm',
    category: 'product',
    groupLabel: 'Products • Customer 360° CRM',
    badge: 'AI Auto-Sync',
    title: 'Customer 360° CRM',
    shortDesc: 'Unified customer timeline combining AI call summaries, team notes, follow-up reminders, Urgent tickets, and NPR transactions.',
    heroTagline: 'Never lose customer context again — every voice conversation and social message flows directly into one 360-degree customer profile.',
    highlights: [
      'Automatic AI call summaries logged directly as Activity Notes with staff attribution',
      'Customer 360° slide-over Timeline displaying calls, transcripts, tickets, notes, and payments together',
      'Reminder & Stay In-Touch scheduling with automatic visual OVERDUE alerts',
      'Support ticket workflow (OPEN, IN PROGRESS, RESOLVED, CLOSED) with Urgent priority indicators & NPR transaction ledgers',
    ],
    workflowSteps: [
      { step: '01', title: 'Automatic Contact Creation', desc: 'Every inbound or outbound caller is created or matched in your Contacts directory.' },
      { step: '02', title: 'Instant Post-Call Sync', desc: 'AI extracts key discussion points and logs a timestamped summary under Notes.' },
      { step: '03', title: 'Issue Detection & Tickets', desc: 'Detected complaints or callback requests automatically open trackable support tickets.' },
      { step: '04', title: 'Action & Transaction Tracking', desc: 'Staff click to call back, schedule reminders, or log verified NPR service transactions.' },
    ],
    metrics: [
      { value: '360°', label: 'Unified Contact Timeline', tone: 'purple' },
      { value: 'Auto-Ticket', label: 'Complaint & Callback Capture', tone: 'rose' },
      { value: 'NPR Ready', label: 'Built-In Payment Ledger', tone: 'sky' },
    ],
    faqs: [
      { q: 'Can staff place calls directly from the CRM?', a: 'Yes. Every contact entry features a one-click Call button right next to their phone number.' },
      { q: 'Do missed callbacks show warnings?', a: 'Yes, past-due Reminders and Stay In-Touch follow-ups highlight automatically with Overdue badges.' },
    ],
  },
  'smart-office-extensions': {
    slug: 'smart-office-extensions',
    category: 'product',
    groupLabel: 'Products • Office Internal Extensions',
    badge: 'Live Routing',
    title: 'Smart Office Extensions',
    shortDesc: 'Assign numbered desk extensions, configure mobile fallback strategies, and enable live AI-to-human call transfers.',
    heroTagline: 'Bridge your automated Voice AI receptionist with every department desk and field representative seamlessly.',
    highlights: [
      'Department-labeled extensions (e.g., 101 Support Desk, 102 Billing) linked to team members',
      'Flexible Ring Strategies: Desk Ring, Mobile Fallback Forwarding, or AI Fallback',
      'One-click ONLINE / OFFLINE availability toggle for staff shifts',
      '3-Way Supervisor Intercept and click-to-dial extension directory',
    ],
    workflowSteps: [
      { step: '01', title: 'Register Office Desks', desc: 'Add extension numbers, department labels, and assigned team members.' },
      { step: '02', title: 'Pick Ring Strategy', desc: 'Choose whether calls ring desk phones, forward to mobile, or fall back to AI.' },
      { step: '03', title: 'Enable AI Live Transfer', desc: 'Allow Voice AI and Cold Calling agents to transfer qualified callers directly.' },
      { step: '04', title: 'Monitor Live Desk Status', desc: 'Supervisors track availability and join live calls whenever guidance is needed.' },
    ],
    metrics: [
      { value: '1-Click', label: 'AI-to-Human Live Handoff', tone: 'purple' },
      { value: '3 Rules', label: 'Flexible Ring Strategies', tone: 'sky' },
      { value: 'Zero Missed', label: 'Smart Mobile & AI Fallback', tone: 'rose' },
    ],
    faqs: [
      { q: 'What happens if an agent is offline?', a: 'With Mobile Fallback or AI Fallback enabled, callers are immediately routed without hitting a dead ring.' },
      { q: 'Can the AI transfer based on what the caller says?', a: 'Yes, callers asking for support, sales, or a specific extension are seamlessly transferred live.' },
    ],
  },
  'visual-call-flow-studio': {
    slug: 'visual-call-flow-studio',
    category: 'product',
    groupLabel: 'Products • Visual Call Flow Studio',
    badge: 'No-Code Builder',
    title: 'Visual Call Flow Studio',
    shortDesc: 'Design end-to-end conversational journeys (AI Greet → Qualify → Knowledge Lookup → Agent Transfer) visually.',
    heroTagline: 'Control exactly how your AI greets citizens and customers, answers FAQs, and escalates urgent cases.',
    highlights: [
      'Visual canvas connecting greeting prompts, knowledge base nodes, and extension transfers',
      'Support for bilingual Nepali & English conversational instructions',
      'Instant publishing to active organization lines with zero downtime',
      'Paired with Knowledge Base documents so answers stay accurate and up to date',
    ],
    workflowSteps: [
      { step: '01', title: 'Choose Greeting & Tone', desc: 'Set an authentic opening welcome tailored to your organization.' },
      { step: '02', title: 'Connect Knowledge Base', desc: 'Link municipal, clinic, or corporate FAQs for instant accurate answers.' },
      { step: '03', title: 'Define Routing Branches', desc: 'Specify when AI resolves an inquiry vs. transferring to human desks.' },
      { step: '04', title: 'Publish Live', desc: 'Activate changes immediately across inbound and outbound voice lines.' },
    ],
    metrics: [
      { value: 'Visual', label: 'Node-Based Flow Canvas', tone: 'purple' },
      { value: 'RAG FAQ', label: 'Grounded Policy Answers', tone: 'sky' },
      { value: 'Instant', label: 'Live Publishing', tone: 'rose' },
    ],
    faqs: [
      { q: 'Do we need coding skills to adjust call scripts?', a: 'No. Organization admins can edit greetings, FAQs, and routing branches visually in minutes.' },
    ],
  },
  'outcome-based-voice-agents': {
    slug: 'outcome-based-voice-agents',
    category: 'product',
    groupLabel: 'Products • Outcome-Based Voice Agents',
    badge: 'NEW Conversational AI',
    title: 'Outcome-Based Voice Agents',
    shortDesc: 'Goal-driven Nepali & English AI voice assistants built to resolve requests, book appointments, and capture structured outcomes.',
    heroTagline: 'Move beyond passive answering machines to proactive AI agents measured by completed outcomes.',
    highlights: [
      'Conversational fluency in natural Nepali and English',
      'Answers complex policy, service requirement, and office timing questions instantly',
      'Structured outcome extraction synced directly to Customer 360° CRM',
      'Respectful escalation to office extensions whenever empathy or approval is needed',
    ],
    workflowSteps: [
      { step: '01', title: 'Define Agent Goal', desc: 'Configure whether the agent qualifies leads, resolves FAQs, or books follow-ups.' },
      { step: '02', title: 'Train with Documents', desc: 'Upload FAQs and procedures to your private organization Knowledge Base.' },
      { step: '03', title: 'Handle Live Conversations', desc: 'Agents listen, clarify, and respond smoothly in real time.' },
      { step: '04', title: 'Deliver Measurable Outcomes', desc: 'Every call resolves into clear metrics: Completed, Callback, Hot Lead, or Transferred.' },
    ],
    metrics: [
      { value: 'Sub-1s', label: 'Conversational Turnaround', tone: 'purple' },
      { value: '24/7', label: 'Simultaneous Call Handling', tone: 'sky' },
      { value: '100%', label: 'Transcript & Outcome Audit', tone: 'rose' },
    ],
    faqs: [
      { q: 'Can one voice agent answer multiple calls simultaneously?', a: 'Yes, concurrent channels allow multiple callers to be served at once with zero busy tone.' },
    ],
  },
  'omnichannel-inbox': {
    slug: 'omnichannel-inbox',
    category: 'product',
    groupLabel: 'Products • Omnichannel Inbox',
    badge: 'Unified Social + Voice',
    title: 'Omnichannel Unified Inbox',
    shortDesc: 'Manage WhatsApp, Facebook Messenger, Instagram DMs, TikTok & voice leads inside one collaborative workspace.',
    heroTagline: 'Let AI answer routine DMs around the clock while human agents seamlessly take over high-value conversations.',
    highlights: [
      'Combined feed for WhatsApp, Messenger, Instagram, and order inquiries',
      'One-click AI Active / Human Takeover switch per conversation',
      'Track social commerce orders and inquiries directly inside your workspace',
      'Paired with Voice calling so every channel stays aligned',
    ],
    workflowSteps: [
      { step: '01', title: 'Connect Social Channels', desc: 'Authorize your official organization messaging pages in one place.' },
      { step: '02', title: 'AI First Response', desc: 'Automated assistant greets customers and answers FAQs instantly.' },
      { step: '03', title: 'Human Takeover Anytime', desc: 'Staff jump into any active thread seamlessly whenever needed.' },
      { step: '04', title: 'Convert to Orders & CRM', desc: 'Capture lead numbers for callbacks or track customer orders directly.' },
    ],
    metrics: [
      { value: '5+ Apps', label: 'Voice, WhatsApp, IG, FB & More', tone: 'purple' },
      { value: 'AI + Team', label: 'Instant Takeover Toggle', tone: 'sky' },
      { value: 'Unified', label: 'Shared Customer Context', tone: 'rose' },
    ],
    faqs: [
      { q: 'Can agents pause the AI on a specific chat thread?', a: 'Yes, toggling Human Takeover pauses automated replies on that conversation immediately.' },
    ],
  },
  'conversational-ivr': {
    slug: 'conversational-ivr',
    category: 'product',
    groupLabel: 'Products • Conversational IVR',
    title: 'Conversational IVR',
    shortDesc: 'Replace frustrating press-1 phone menus with natural spoken routing in Nepali and English.',
    heroTagline: 'Let callers simply say what they need and be routed or helped immediately.',
    highlights: [
      'Intent-driven voice routing instead of multi-level keypad menus',
      'Automatic after-hours routing to AI self-service and ticket logging',
      'Direct warm handoff to department extensions',
    ],
    workflowSteps: [
      { step: '01', title: 'Welcome Prompt', desc: 'Warm, brand-aligned greeting in local language.' },
      { step: '02', title: 'Intent Capture', desc: 'Caller explains their request naturally in one sentence.' },
      { step: '03', title: 'Smart Resolution or Route', desc: 'AI answers immediately or transfers to the exact right desk.' },
    ],
    metrics: [
      { value: '0 Menus', label: 'No Rigid Press-1 Trees', tone: 'purple' },
      { value: '2x Faster', label: 'Caller Routing Speed', tone: 'sky' },
      { value: '24/7', label: 'After-Hours Automation', tone: 'rose' },
    ],
    faqs: [
      { q: 'Does Conversational IVR work alongside existing office desks?', a: 'Yes, it smoothly routes qualified callers straight to your Smart Office Extensions.' },
    ],
  },
  'voice-broadcasting': {
    slug: 'voice-broadcasting',
    category: 'product',
    groupLabel: 'Products • Voice Broadcasting',
    title: 'Voice Broadcasting & Reminders',
    shortDesc: 'Deliver personalized spoken service notices, payment reminders, and civic updates to thousands at once.',
    heroTagline: 'Reach citizens, patients, and customers reliably via natural spoken alerts instead of unread SMS.',
    highlights: [
      'Dynamic personalized voice messages with customer name or document status',
      'Scheduled delivery windows and automated retry handling',
      'Real-time answer-rate and completion analytics',
    ],
    workflowSteps: [
      { step: '01', title: 'Upload Target Audience', desc: 'Select CRM contacts or upload a contact list.' },
      { step: '02', title: 'Craft Personalized Notice', desc: 'Compose dynamic Nepali/English announcements.' },
      { step: '03', title: 'Track Reach Live', desc: 'Monitor delivered, answered, and follow-up counts.' },
    ],
    metrics: [
      { value: 'Parallel', label: 'Multi-Channel Outreach', tone: 'purple' },
      { value: 'Dynamic', label: 'Personalized Caller Variables', tone: 'sky' },
      { value: 'Tracked', label: 'Delivery & Retry Logs', tone: 'rose' },
    ],
    faqs: [
      { q: 'Can recipients ask questions after hearing a broadcast?', a: 'Yes, interactive AI Cold Calling campaigns allow full two-way Q&A and live staff transfer.' },
    ],
  },
  'smart-dialer': {
    slug: 'smart-dialer',
    category: 'product',
    groupLabel: 'Products • Smart Dialer',
    title: 'Smart Dialer Concurrency',
    shortDesc: 'Optimize outbound team velocity with channel-aware pacing, automatic retry rules, and instant CRM logging.',
    heroTagline: 'Scale outbound calling safely within your organization capacity without manual dialing delays.',
    highlights: [
      'Concurrency controls tuned cleanly to available organization channels',
      'Filters no-answer and busy attempts automatically into retry queues',
      'Instant click-to-call from any CRM contact or browser session',
    ],
    workflowSteps: [
      { step: '01', title: 'Select Lead Queue', desc: 'Prioritize fresh leads or scheduled callbacks.' },
      { step: '02', title: 'Set Pacing Limit', desc: 'Choose parallel channel concurrency up to your plan capacity.' },
      { step: '03', title: 'Connect Qualified Answers', desc: 'AI qualifies prospects or routes answered calls immediately to agents.' },
    ],
    metrics: [
      { value: 'Smart Pacing', label: 'Channel-Safe Concurrency', tone: 'purple' },
      { value: 'Instant', label: 'Click-to-Call Softphone', tone: 'sky' },
      { value: 'Tracked', label: 'Outcome Filtering', tone: 'rose' },
    ],
    faqs: [
      { q: 'Can we test a single number before launching a batch?', a: 'Yes, every lead row includes a single-click Call button for quick verification.' },
    ],
  },
  'visual-voicemail': {
    slug: 'visual-voicemail',
    category: 'product',
    groupLabel: 'Products • Visual Voicemail',
    title: 'Visual Voicemail & AI Transcripts',
    shortDesc: 'Read accurate AI transcripts and urgency tags for every missed call and voice message.',
    heroTagline: 'Stop scrubbing through lengthy audio recordings — prioritize urgent follow-ups in seconds.',
    highlights: [
      'Automatic speech-to-text transcripts for every voicemail and missed interaction',
      'Urgent keyword flagging creating instant follow-up CRM tasks',
      'One-click callback directly from Customer 360°',
    ],
    workflowSteps: [
      { step: '01', title: 'Message Recorded', desc: 'Off-hour or busy callers leave a voice message cleanly.' },
      { step: '02', title: 'Transcribed & Summarized', desc: 'AI converts speech to concise text immediately.' },
      { step: '03', title: 'Flagged for Callback', desc: 'Teams resolve urgent callbacks first.' },
    ],
    metrics: [
      { value: 'Instant', label: 'Text Transcripts', tone: 'purple' },
      { value: 'Urgent', label: 'Priority Keyword Flags', tone: 'rose' },
      { value: '1-Click', label: 'Callback Dispatch', tone: 'sky' },
    ],
    faqs: [
      { q: 'Do transcripts sync to the customer profile?', a: 'Yes, transcripts and AI summaries appear inside Customer 360° timelines.' },
    ],
  },
  'call-analytics': {
    slug: 'call-analytics',
    category: 'product',
    groupLabel: 'Products • Analytics & Operations',
    title: 'Call Monitoring & Analytics',
    shortDesc: 'Real-time call volume trends, resolution mix, missed-call alerts, and channel readiness in frosted Glassmorphism views.',
    heroTagline: 'Track answer rates, missed-call follow-ups, and AI assistant performance at a glance.',
    highlights: [
      '7-Day Call Volume & Outcomes charts contrasting completed vs. missed calls',
      'Live Resolution Mix breakdown with real-time progress bars',
      '3-Way Supervisor Intercept & live active call status monitoring',
    ],
    workflowSteps: [
      { step: '01', title: 'Capture Every Call Event', desc: 'Inbound, outbound, cold-calling, and transferred calls log in real time.' },
      { step: '02', title: 'Visualize Trends', desc: 'Inspect daily call patterns and answer-rate ratios effortlessly.' },
      { step: '03', title: 'Act on Missed Alerts', desc: 'Follow up highlighted missed or callback items straight from CRM.' },
    ],
    metrics: [
      { value: '7-Day', label: 'Live Volume & Outcome Trends', tone: 'purple' },
      { value: 'Real-Time', label: 'Supervisor Intercept', tone: 'sky' },
      { value: 'Alerts', label: 'Missed & Callback Popouts', tone: 'rose' },
    ],
    faqs: [
      { q: 'Are remaining voice minutes visible to organization admins?', a: 'Yes, live Voice Minutes and Texts balance stay clearly visible in the top header bar.' },
    ],
  },
  'knowledge-base-ai': {
    slug: 'knowledge-base-ai',
    category: 'product',
    groupLabel: 'Products • Organization Knowledge Base',
    title: 'Knowledge Base Q&A',
    shortDesc: 'Upload official circulars, service checklists, pricing, and FAQs so your AI speaks with 100% accuracy.',
    heroTagline: 'Keep all spoken AI responses grounded directly in verified organizational policy.',
    highlights: [
      'Private, tenant-isolated knowledge documents per organization',
      'Instant retrieval during live phone calls and social chats',
      'Supports Nepali & English service guides, fees, timelines, and FAQs',
    ],
    workflowSteps: [
      { step: '01', title: 'Add Documents & FAQs', desc: 'Upload official guides or paste service procedures.' },
      { step: '02', title: 'AI Indexes Automatically', desc: 'Content becomes searchable in milliseconds.' },
      { step: '03', title: 'Accurate Live Answers', desc: 'Voice AI answers citizen and buyer questions reliably.' },
    ],
    metrics: [
      { value: 'Private', label: 'Per-Org Knowledge Vault', tone: 'purple' },
      { value: 'Instant', label: 'Sub-Second FAQ Lookup', tone: 'sky' },
      { value: 'Accurate', label: 'Policy-Grounded Replies', tone: 'rose' },
    ],
    faqs: [
      { q: 'Can each organization maintain its own separate knowledge base?', a: 'Yes, every workspace maintains isolated documents accessible only to its own AI agents.' },
    ],
  },
  'three-way-supervisor': {
    slug: 'three-way-supervisor',
    category: 'product',
    groupLabel: 'Products • Live Supervision',
    title: '3-Way Supervisor Intercept',
    shortDesc: 'Allow team leads to monitor active calls, join 3-way discussions, or seamlessly assist staff.',
    heroTagline: 'Maintain crisp service quality across human desks and AI workflows in real time.',
    highlights: [
      'Live visibility into active staff and AI calls',
      '3-way conference bridging for escalations and approvals',
      'Quality assurance paired with complete call recordings and transcripts',
    ],
    workflowSteps: [
      { step: '01', title: 'Spot Escalation Need', desc: 'Monitor live call duration and agent activity.' },
      { step: '02', title: 'Bridge Supervisor Line', desc: 'Join the conversation smoothly without dropping the caller.' },
      { step: '03', title: 'Review Post-Call Insights', desc: 'Inspect complete summary notes inside CRM.' },
    ],
    metrics: [
      { value: '3-Way', label: 'Live Supervisor Bridge', tone: 'purple' },
      { value: 'Zero Drop', label: 'Smooth Escalations', tone: 'sky' },
      { value: 'Audited', label: 'Full Outcome Logs', tone: 'rose' },
    ],
    faqs: [
      { q: 'Does it require external desktop hardware?', a: 'Supervisors can work via office desk extensions or mobile fallback numbers.' },
    ],
  },
  'mobile-fallback-forwarding': {
    slug: 'mobile-fallback-forwarding',
    category: 'product',
    groupLabel: 'Products • Continuity & Routing',
    title: 'Mobile Fallback Forwarding',
    shortDesc: 'Ensure callers transferred by AI still reach field staff on their mobile numbers if desk extensions are away.',
    heroTagline: 'Zero dropped opportunities even when key officers are out of the office.',
    highlights: [
      'Per-extension fallback mobile configuration',
      'Works cleanly with AI Cold Calling hot-lead transfers',
      'Quick ONLINE / OFFLINE status switching',
    ],
    workflowSteps: [
      { step: '01', title: 'Assign Fallback Mobile', desc: 'Add backup 98XXXXXXXX numbers to any office extension.' },
      { step: '02', title: 'Choose Ring Strategy', desc: 'Select FORWARD_MOBILE or AI_FALLBACK.' },
      { step: '03', title: 'Stay Reachable Everywhere', desc: 'Important calls connect seamlessly on the move.' },
    ],
    metrics: [
      { value: 'Always On', label: 'Desk-to-Mobile Continuity', tone: 'purple' },
      { value: 'Instant', label: 'Hot-Lead Transfer Backup', tone: 'sky' },
      { value: '1-Toggle', label: 'Staff Presence Control', tone: 'rose' },
    ],
    faqs: [
      { q: 'Can we turn off mobile forwarding after office hours?', a: 'Yes, staff can toggle availability or switch back to AI Receptionist fallback anytime.' },
    ],
  },
  'industry-municipalities': {
    slug: 'industry-municipalities',
    category: 'solution',
    groupLabel: 'Solutions • Industry',
    badge: 'Public Sector',
    title: 'Municipalities & Public Sector',
    shortDesc: '24/7 Nepali Voice AI citizen helpdesk for document requirements, service updates, complaint ticketing, and ward routing.',
    heroTagline: 'Empower municipalities and civic offices to serve every citizen cleanly with zero long phone queues.',
    highlights: [
      'Fluent Nepali AI answers document checklists, tax schedules & office hours 24/7',
      'Automatic complaint capture creating prioritized Support Tickets in Customer CRM',
      'Outbound notification calls informing citizens when documents or permits are ready',
      'Seamless transfer to ward or department office extensions',
    ],
    workflowSteps: [
      { step: '01', title: 'Upload Citizen Charters', desc: 'Load municipal service rules and ward info into Knowledge Base.' },
      { step: '02', title: 'Answer Queries Automatically', desc: 'AI responds politely in Nepali and logs inquiries.' },
      { step: '03', title: 'Escalate Complaints', desc: 'Grievances auto-create OPEN CRM tickets for department officers.' },
    ],
    metrics: [
      { value: 'Nepali AI', label: 'Citizen-Friendly Voice', tone: 'purple' },
      { value: 'Auto-Ticket', label: 'Instant Grievance Logging', tone: 'rose' },
      { value: 'Ward Route', label: 'Smart Office Extensions', tone: 'sky' },
    ],
    faqs: [
      { q: 'Can citizens speak naturally in Nepali?', a: 'Yes, Nexus Voice AI understands conversational Nepali and responds clearly.' },
    ],
  },
  'industry-healthcare': {
    slug: 'industry-healthcare',
    category: 'solution',
    groupLabel: 'Solutions • Industry',
    badge: 'Healthcare',
    title: 'Healthcare & Hospitals',
    shortDesc: 'Automate patient appointment confirmations, OPD timings, lab-ready callbacks, and doctor desk routing.',
    heroTagline: 'Let medical coordinators focus on patient care while AI handles routine reception and follow-up calls.',
    highlights: [
      'AI Cold Calling for appointment confirmations and health-camp reminders',
      'Department transfer to reception, lab, or emergency coordinators',
      'Patient 360° CRM tracking callbacks, follow-up reminders & service receipts',
    ],
    workflowSteps: [
      { step: '01', title: 'Inbound Triage', desc: 'Answer OPD timing and doctor availability questions immediately.' },
      { step: '02', title: 'Automated Follow-Up', desc: 'Remind scheduled patients cleanly before their visit.' },
      { step: '03', title: 'Coordinate Care Desks', desc: 'Transfer urgent queries straight to nursing/front desk extensions.' },
    ],
    metrics: [
      { value: 'Fewer No-Shows', label: 'Automated Confirmations', tone: 'purple' },
      { value: 'Instant', label: 'Department Transfers', tone: 'sky' },
      { value: 'Tracked', label: 'Follow-Up Reminders', tone: 'rose' },
    ],
    faqs: [
      { q: 'Can clinics manage follow-up reminders inside CRM?', a: 'Yes, Customer 360° CRM tracks upcoming and overdue patient reminders cleanly.' },
    ],
  },
  'industry-finance': {
    slug: 'industry-finance',
    category: 'solution',
    groupLabel: 'Solutions • Industry',
    badge: 'Financial Services',
    title: 'Financial Services, Cooperatives & Banks',
    shortDesc: 'Automated EMI reminders, product qualification outreach, verified CRM logging, and branch desk transfers.',
    heroTagline: 'Scale compliant customer outreach and responsive branch support without expanding call-center overhead.',
    highlights: [
      'Polite bilingual AI follow-ups for renewals, KYC updates, and inquiries',
      'Immediate live transfer to loan or relationship officers for interested callers',
      'NPR transaction logs, call transcripts, and DNC respect built in',
    ],
    workflowSteps: [
      { step: '01', title: 'Import Member Lists', desc: 'Load verified member segments cleanly from CRM or CSV.' },
      { step: '02', title: 'Run Compliant Outreach', desc: 'Respect DNC preferences and record full transcripts.' },
      { step: '03', title: 'Transfer Qualified Inquiries', desc: 'Bridge warm applicants straight to branch extensions.' },
    ],
    metrics: [
      { value: 'Bilingual', label: 'Nepali & English Scripts', tone: 'purple' },
      { value: 'DNC Safe', label: 'Strict Compliance Controls', tone: 'rose' },
      { value: '360° Log', label: 'Audit-Ready Transcripts', tone: 'sky' },
    ],
    faqs: [
      { q: 'Are all AI calls transcribed for audit review?', a: 'Yes, full transcripts and AI summaries are saved automatically per contact and lead.' },
    ],
  },
  'industry-real-estate': {
    slug: 'industry-real-estate',
    category: 'solution',
    groupLabel: 'Solutions • Industry',
    badge: 'Sales & Recruitment',
    title: 'Real Estate & Recruitment Teams',
    shortDesc: 'Qualify hundreds of buyer or candidate leads automatically with AI Cold Calling and live advisor handoff.',
    heroTagline: 'Spend human conversations exclusively with qualified buyers and shortlisted candidates.',
    highlights: [
      'AI Pitch Studio qualifies budget, timeline, or role availability automatically',
      'Hot-Lead live transfer connects ready prospects to agents in seconds',
      'Stay In-Touch follow-up reminders keep warm deals moving forward',
    ],
    workflowSteps: [
      { step: '01', title: 'Import Inquiry Lists', desc: 'Sync website/social leads straight into AI Cold Calling.' },
      { step: '02', title: 'Autonomous Pre-Screening', desc: 'AI handles initial questions and objection replies.' },
      { step: '03', title: 'Warm Transfer to Closer', desc: 'Interested prospects connect live to advisor desk or mobile.' },
    ],
    metrics: [
      { value: 'Hot Leads', label: 'Instant Closer Transfer', tone: 'purple' },
      { value: '5x Reach', label: 'Parallel Batch Screening', tone: 'sky' },
      { value: 'Zero Slip', label: 'CRM Callback Reminders', tone: 'rose' },
    ],
    faqs: [
      { q: 'Can prospects arriving from Facebook or Instagram DMs be dialed too?', a: 'Yes, leads captured across Omnichannel Inbox flow cleanly into CRM and outbound campaigns.' },
    ],
  },
  'industry-edtech': {
    slug: 'industry-edtech',
    category: 'solution',
    groupLabel: 'Solutions • Industry',
    badge: 'Edtech & IT Operations',
    title: 'Edtech, Colleges & IT Operations',
    shortDesc: 'Admissions counseling AI, fee/intake follow-ups, technical helpdesk ticketing, and omnichannel student support.',
    heroTagline: 'Deliver instant enrollment answers across voice calls and social DMs during peak admission seasons.',
    highlights: [
      'Knowledge Base answers course fees, intake dates, and scholarship eligibility 24/7',
      'Unified Inbox pairs WhatsApp & Instagram inquiries with Voice callbacks',
      'Priority Support Tickets track student and IT requests until resolved',
    ],
    workflowSteps: [
      { step: '01', title: 'Centralize Course FAQs', desc: 'Train Nexus on program brochures and intake deadlines.' },
      { step: '02', title: 'Automate Intake Outreach', desc: 'Follow up inquiry lists and schedule counseling callbacks.' },
      { step: '03', title: 'Track Until Enrollment', desc: 'Manage counselor notes and tickets inside Customer 360°.' },
    ],
    metrics: [
      { value: 'Peak Ready', label: 'Simultaneous Intake Calls', tone: 'purple' },
      { value: 'Social + Voice', label: 'Omnichannel Student Hub', tone: 'sky' },
      { value: 'CRM Synced', label: 'Counselor Notes & Tickets', tone: 'rose' },
    ],
    faqs: [
      {
        q: 'How does Customer 360° CRM stay synced with student admissions calls?',
        a: 'Every call summary, counseling callback reminder, urgent support ticket, and fee payment record syncs into one timeline.',
      },
    ],
  },
  'ai-business-receptionist': {
    slug: 'ai-business-receptionist',
    category: 'product',
    groupLabel: 'Products • AI Business Receptionist',
    badge: 'NEW 24/7 Front Desk',
    title: 'AI Business Receptionist',
    shortDesc: 'Answers every inbound call on the first ring 24/7, books callbacks & appointments, and transfers urgent cases to staff.',
    heroTagline: 'Never miss an important citizen, patient, or buyer call again — your bilingual digital front desk works day and night.',
    highlights: [
      'Instant first-ring pickup across phone lines with zero hold music or voicemail dead-ends',
      'Answers office timings, required documents, service fees & policy FAQs from your Knowledge Base',
      'Books structured callback appointments & urgent support tickets straight into Customer 360° CRM',
      'Live warm handoff to numbered Office Extensions (e.g. Ext 101 Support Desk) or staff fallback mobile',
    ],
    workflowSteps: [
      { step: '01', title: 'First-Ring Bilingual Welcome', desc: 'Greets every caller warmly in Nepali or English without delay.' },
      { step: '02', title: 'Intent & Inquiry Resolution', desc: 'Answers common service questions immediately using verified organization rules.' },
      { step: '03', title: 'Appointment & Task Scheduling', desc: 'Captures caller name, purpose, and preferred callback slot directly in CRM Reminders.' },
      { step: '04', title: 'Priority Human Handoff', desc: 'Transfers urgent requests seamlessly to on-duty office extensions with full context notes.' },
    ],
    metrics: [
      { value: '1 Ring', label: 'Instant 24/7 Pickup', tone: 'purple' },
      { value: 'Nepali & EN', label: 'Natural Voice Desk', tone: 'sky' },
      { value: 'Auto-CRM', label: 'Callbacks & Tickets Logged', tone: 'rose' },
    ],
    faqs: [
      { q: 'Does the AI Business Receptionist work after office hours?', a: 'Yes. It operates 24/7, schedules callbacks automatically into Customer CRM, and routes urgent calls per your desk rules.' },
      { q: 'Can callers still reach human staff anytime?', a: 'Yes, requesting a department or urgent assistance transfers the call live to your configured Office Extensions.' },
    ],
  },
  'website-voice-ai-chatbot': {
    slug: 'website-voice-ai-chatbot',
    category: 'product',
    groupLabel: 'Products • Website Voice AI Chatbot',
    badge: 'NEW Voice + Text Widget',
    title: 'Website Voice AI Chatbot',
    shortDesc: 'Talks and chats with website visitors in real time, guides them to the right pages, captures leads & syncs CRM.',
    heroTagline: 'Turn silent website traffic into interactive voice and text conversations that qualify inquiries automatically.',
    highlights: [
      'Dual Voice (Let\'s Talk) & Text (Let\'s Chat) floating glassmorphic widget ready for any organization site',
      'Grounded in your official service catalog, pricing, capabilities & FAQs in Nepali or English',
      'Recommends clickable page links directly inside chat responses to convert visitors faster',
      'Seamless lead handoff into Customer 360° CRM, callback queues, and outbound follow-ups',
    ],
    workflowSteps: [
      { step: '01', title: 'Embed on Any Site in Minutes', desc: 'Drop your customized Nexus concierge widget onto your organization portal cleanly.' },
      { step: '02', title: 'Voice or Text Interaction', desc: 'Visitors speak directly by microphone or type questions — day or night.' },
      { step: '03', title: 'Guided Product Discovery', desc: 'Assistant explains services accurately and surfaces clickable page shortcuts.' },
      { step: '04', title: 'Automatic Lead & CRM Sync', desc: 'Qualified visitors convert directly into Official Trial requests or CRM contacts.' },
    ],
    metrics: [
      { value: 'Voice + Text', label: 'Bimodal Web Widget', tone: 'purple' },
      { value: 'Instant Guides', label: 'Smart Page Link Routing', tone: 'sky' },
      { value: 'CRM Synced', label: 'Unified Lead Capture', tone: 'rose' },
    ],
    faqs: [
      { q: 'Can visitors choose between speaking and typing?', a: 'Yes, the floating widget features one-click LET\'S TALK (microphone voice) and LET\'S CHAT (text messaging) modes plus minimize controls.' },
      { q: 'How does the widget stay accurate about our services?', a: 'It connects directly to your organization Knowledge Base and Google Cloud AI engines once activated by your platform admin.' },
    ],
  },
};

export const INTEGRATIONS_LIST = [
  {
    name: 'WhatsApp Business',
    category: 'Omnichannel Messaging',
    desc: 'Automated AI customer replies, media sharing, and seamless human agent takeover inside Nexus Inbox.',
    badge: 'Live',
  },
  {
    name: 'Facebook Messenger',
    category: 'Social Commerce',
    desc: 'Capture page inquiries, track orders, and convert Messenger chats into CRM contacts automatically.',
    badge: 'Live',
  },
  {
    name: 'Instagram Direct',
    category: 'Social Engagement',
    desc: 'Respond instantly to DM inquiries and route qualified buyer phone numbers to sales teams.',
    badge: 'Live',
  },
  {
    name: 'Customer 360° CRM & Auto-Sync',
    category: 'Native CRM Engine',
    desc: 'Built-in contact profiles, AI call summaries, overdue follow-up alerts, support tickets & NPR ledger.',
    badge: 'Built-In',
  },
  {
    name: 'Google Sheets Lead Sync',
    category: 'Spreadsheet Automation',
    desc: 'Sync inbound inquiries and campaign outcomes cleanly into live organizational spreadsheets.',
    badge: 'Built-In',
  },
  {
    name: 'Office IP-PBX & Desk Extensions',
    category: 'Enterprise Voice',
    desc: 'Seamless AI-to-human transfers to internal desk phones with mobile fallback continuity.',
    badge: 'Enterprise',
  },
];

export const PRICING_TIERS = [
  {
    name: 'Starter Organization',
    price: 'Custom / Trial',
    tagline: 'Ideal for clinics, ward offices, and growing businesses automating inbound & follow-up calls.',
    highlighted: false,
    features: [
      'Dedicated Organization Workspace (White-Labeled)',
      '24/7 Nepali & English AI Voice Assistant',
      'Smart Office Extensions & Mobile Fallback',
      'Customer 360° CRM (Notes, Reminders, Tickets)',
      'Real-time Call Analytics & Transcripts',
    ],
  },
  {
    name: 'Growth AI & Outreach',
    price: 'Most Popular',
    tagline: 'Built for high-velocity sales teams, municipalities, and hospitals needing AI Cold Calling + Omnichannel.',
    highlighted: true,
    features: [
      'Everything in Starter Organization',
      'AI Cold Calling & Batch Concurrency Dialer',
      'AI Pitch Studio & Live Hot-Lead Transfer',
      'Unified Omnichannel Inbox (WhatsApp, IG, Messenger)',
      'Auto-CRM Ticket Creation & NPR Transaction Ledger',
      'Priority Onboarding & Custom Knowledge Base',
    ],
  },
  {
    name: 'Enterprise & Public Sector',
    price: 'Dedicated Scale',
    tagline: 'Multi-department institutions requiring high concurrent channels, SLAs, and dedicated governance.',
    highlighted: false,
    features: [
      'High-Concurrency Multi-Channel Voice Capacity',
      '3-Way Supervisor Intercept & QA Controls',
      'Visual Call Flow Studio with Custom Routing',
      'Dedicated Account Onboarding & Support SLA',
      'Multi-Department Extension Directory',
    ],
  },
];
