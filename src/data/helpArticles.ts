export interface HelpArticle {
  slug: string;
  question: string;
  title: string;
  metaDescription: string;
  publishedAt: string;
  updatedAt: string;
  directAnswer: string;
  sections: Array<{ heading: string; body: string }>;
  faqs: Array<{ q: string; a: string }>;
  relatedService: { label: string; href: string };
}

export const HELP_ARTICLES: HelpArticle[] = [
  {
    slug: 'ai-receptionist-nepali-and-english',
    question: 'How does a 24/7 AI Receptionist work in Nepali and English?',
    title: '24/7 AI Receptionist in Nepali & English | Nexus AI',
    metaDescription:
      'Learn how Nexus AI answers phone calls 24/7 in natural Nepali and English, checks office hours, and routes callers.',
    publishedAt: '2026-12-10',
    updatedAt: '2026-12-14',
    directAnswer:
      'A 24/7 AI Receptionist answers incoming phone calls automatically in natural Nepali and English without hold queues. Nexus AI Calling System connects to your office phone line, understands caller questions using your organization knowledge base, books appointments on Google Calendar, and transfers urgent calls to staff extensions when human assistance is required.',
    sections: [
      {
        heading: 'Natural Bilingual Voice Conversations',
        body: 'Callers can speak in Nepali, English, or mixed Nepali-English phrasing. The AI listens in real time, responds with low-latency speech, and adapts terminology automatically to match your organization sector such as Patient, Guest, Citizen, or Student.',
      },
      {
        heading: 'Office Hours, Holidays, and Smart Escalation',
        body: 'You configure weekly opening hours and AD/BS holidays inside your dashboard. During office hours, AI answers questions or transfers to live extensions. After hours, it handles FAQs, records visual voicemails, or schedules follow-up callbacks.',
      },
    ],
    faqs: [
      {
        q: 'Can the AI Receptionist transfer a call to a human staff member?',
        a: 'Yes. Whenever a caller requests a specific department or falls outside AI confidence rules, Nexus AI transfers the call directly to the assigned office extension.',
      },
      {
        q: 'Does it work 24 hours a day including public holidays?',
        a: 'Yes. The AI Receptionist runs 24/7 and automatically follows your configured weekly schedule and holiday calendar.',
      },
    ],
    relatedService: { label: 'Explore AI Receptionist', href: '/products/ai-receptionist' },
  },
  {
    slug: 'sip-pabx-integration-for-office-landlines',
    question: 'How does SIP and PABX integration connect existing office landlines to AI?',
    title: 'SIP & PABX Integration Guide | Nexus AI Calling System',
    metaDescription:
      'Connect Yeastar, Asterisk, or Grandstream PABX extensions to Nexus AI over SIP without replacing your office number.',
    publishedAt: '2026-12-10',
    updatedAt: '2026-12-14',
    directAnswer:
      'SIP and PABX integration links your existing office landline or IP-PBX extension directly to Nexus AI Calling System over standard SIP UDP/TCP and RTP audio. You keep your current telephone number while enabling AI reception, automated outbound cold calling, and instant extension transfers to human staff.',
    sections: [
      {
        heading: 'Works With Existing Yeastar, Asterisk, and Grandstream Systems',
        body: 'Instead of replacing your telecom hardware, Nexus AI registers as a SIP extension or IP trunk on your PABX. Incoming calls ring the AI gateway immediately and can be bridged back to any internal extension.',
      },
      {
        heading: 'Secure Audio & Call Control',
        body: 'All SIP credentials are encrypted at rest, and every call is logged with duration, direction, transcript summary, and RTP health diagnostics inside your admin and organization dashboard.',
      },
    ],
    faqs: [
      {
        q: 'Do we need to change our published office phone number?',
        a: 'No. Your existing landline or SIP trunk number remains unchanged; your PABX simply routes calls to the AI extension.',
      },
      {
        q: 'Can staff still pick up or receive transferred calls?',
        a: 'Yes. AI transfers callers to any configured extension or mobile fallback number seamlessly.',
      },
    ],
    relatedService: { label: 'Explore Smart Office & AI PBX', href: '/products/ai-pbx' },
  },
  {
    slug: 'nexus-ai-pricing-and-credit-structure',
    question: 'How do Nexus AI Calling System pricing and per-minute credits work?',
    title: 'Pricing & Per-Minute Credits | Nexus AI Calling System',
    metaDescription:
      'Understand how Nexus AI Calling System manages voice balance minutes, per-minute call rates, and top-ups.',
    publishedAt: '2026-12-10',
    updatedAt: '2026-12-14',
    directAnswer:
      'Nexus AI Calling System uses a transparent prepaid voice credit and plan structure tailored to your organization channel size. Call usage is calculated automatically from completed call logs in rounded-up minutes at your assigned per-minute rate, while admins can monitor remaining balance and top up credits anytime.',
    sections: [
      {
        heading: 'Automatic Per-Minute Call Accounting',
        body: 'Every inbound and outbound AI call records exact duration and deducts credits automatically based on the rate configured for your organization. You can inspect itemized call deductions and top-up transactions in Customer 360° CRM.',
      },
      {
        heading: 'Flexible Scaling by Channel Capacity',
        body: 'Organizations can start with a small extension tier for a single reception desk and scale up to multi-department concurrent call channels without re-architecting their workflow.',
      },
    ],
    faqs: [
      {
        q: 'Where can I check remaining voice minutes and call costs?',
        a: 'Your remaining Voice Balance and itemized transaction ledger are visible in the top bar and inside Customer CRM Transactions.',
      },
      {
        q: 'Can we start with an official trial before full rollout?',
        a: 'Yes. Request an Official Free Trial from the website and our team will provision your organization workspace.',
      },
    ],
    relatedService: { label: 'View Plans & Pricing', href: '/pricing' },
  },
  {
    slug: 'setup-timeline-for-nexus-ai',
    question: 'How long does it take to set up Nexus AI for an organization?',
    title: 'Setup Timeline & Onboarding | Nexus AI Calling System',
    metaDescription:
      'See the step-by-step setup timeline to launch Nexus AI Receptionist, Knowledge Base, and CRM for your team.',
    publishedAt: '2026-12-10',
    updatedAt: '2026-12-14',
    directAnswer:
      'Most organizations can configure their Nexus AI workspace, upload Knowledge Base documents or website links, connect Google Calendar in one click, and test their AI Receptionist on the same day. Full SIP/PABX landline routing typically completes once your telecom extension and firewall ports are verified.',
    sections: [
      {
        heading: 'Step 1: Organization Profile & Knowledge Base',
        body: 'Choose your industry sector during signup so CRM terminology and AI persona adapt automatically. Upload PDFs, notices, or website links so the AI answers from your verified data.',
      },
      {
        heading: 'Step 2: 1-Click Google Connect & SIP Trunk Verification',
        body: 'Authorize Gmail and Google Calendar in one click for automated appointment booking and OTP-verified document dispatch, then pair your SIP extension for live inbound and outbound calling.',
      },
    ],
    faqs: [
      {
        q: 'Can we test the AI before connecting our main office landline?',
        a: 'Yes. You can test both voice/chat widgets and extension calls before routing your public landline.',
      },
    ],
    relatedService: { label: 'Start Official Free Trial', href: '/free-trial' },
  },
  {
    slug: 'what-is-included-in-nexus-ai',
    question: 'What features are included in Nexus AI Calling System?',
    title: 'All Features Included | Nexus AI Calling System',
    metaDescription:
      'Explore 24/7 AI Receptionist, AI Cold Calling, Voice Broadcasting, OTP File Sender, and Customer 360° CRM.',
    publishedAt: '2026-12-10',
    updatedAt: '2026-12-14',
    directAnswer:
      'Nexus AI Calling System includes a 24/7 bilingual AI Receptionist, AI Cold Calling, Voice Broadcasting, Email and WhatsApp AI File Sender with Mobile OTP verification, Smart Office and AI PBX extension routing, Google Calendar booking, and a sector-aware Customer 360° CRM with Reports and Call Logs.',
    sections: [
      {
        heading: 'Voice AI + Automated Outreach',
        body: 'Handle incoming customer support 24/7 while running scheduled AI Cold Calling follow-ups and Voice Broadcasting campaigns from the same unified platform.',
      },
      {
        heading: 'OTP-Protected File Delivery & Customer 360° CRM',
        body: 'Verify callers via Mobile OTP before sending confidential lab reports, fee receipts, or statements over Email and WhatsApp, with full audit trails inside CRM Reports.',
      },
    ],
    faqs: [
      {
        q: 'Does Nexus AI send marketing emails to unknown people?',
        a: 'No. Email and WhatsApp document delivery is restricted to verified CRM contacts and OTP-authenticated requests.',
      },
    ],
    relatedService: { label: 'Explore Customer 360° CRM', href: '/products/customer-crm' },
  },
  {
    slug: 'industry-use-cases-hospitals-hotels-schools-government',
    question: 'How do hospitals, hotels, schools, and government offices use Nexus AI?',
    title: 'Sector Use Cases: Hospitals, Hotels & Schools | Nexus AI',
    metaDescription:
      'Discover how hospitals, hotels, schools, municipalities, and enterprises automate calls and bookings with Nexus AI.',
    publishedAt: '2026-12-10',
    updatedAt: '2026-12-14',
    directAnswer:
      'Nexus AI Calling System adapts automatically to 19 industry sectors. Hospitals manage Patient OPD bookings and OTP-verified lab reports, hotels handle Guest room reservations, schools assist Students with admissions, and government offices guide Citizens through document notices and desk appointments in Nepali and English.',
    sections: [
      {
        heading: 'Healthcare, Hospitality, and Education',
        body: 'Clinics and hospitals book doctor slots on Google Calendar and dispatch lab PDFs after OTP verification. Hotels confirm room and banquet availability 24/7, while schools answer admission and fee inquiries.',
      },
      {
        heading: 'Government Services, Finance, and Enterprises',
        body: 'Government offices publish urgent public notices directly to the AI Knowledge Base, while cooperatives, ISPs, real estate, and logistics teams route calls and track every interaction in Customer 360° CRM.',
      },
    ],
    faqs: [
      {
        q: 'Does the CRM change labels based on our industry?',
        a: 'Yes. Selecting Healthcare switches CRM and AI terminology to Patient, Hotels to Guest, Schools to Student, and Government Services to Citizen.',
      },
    ],
    relatedService: { label: 'Explore Integrations', href: '/integrations' },
  },
];
