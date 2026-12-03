# Voice AI SaaS - Development Guide

## Project Structure

```
voice-ai-saas/
├── src/
│   ├── app/                          # Next.js App Router
│   │   ├── dashboard/                # Customer dashboard pages
│   │   │   └── page.tsx              # Minutes tracking, packages
│   │   ├── agents/                   # AI Agent management
│   │   │   └── page.tsx              # Agent creator/configuration
│   │   ├── analytics/                # Call records & transcripts
│   │   │   └── page.tsx              # Analytics and insights
│   │   ├── api/                      # API Routes
│   │   │   ├── stt/route.ts          # Speech-to-Text API
│   │   │   ├── llm/route.ts          # Language Model API
│   │   │   └── tts/route.ts          # Text-to-Speech API
│   │   ├── layout.tsx                # Root layout with sidebar
│   │   └── globals.css               # Global styles
│   ├── components/                   # Reusable React components
│   │   ├── Button.tsx                # Button component
│   │   ├── Sidebar.tsx               # Navigation sidebar
│   │   ├── README.md                 # Components documentation
│   │   └── [other components]
│   ├── lib/                          # Utility functions & services
│   │   ├── utils.ts                  # Class name utilities
│   │   ├── db.ts                     # Database configuration (Prisma)
│   │   └── connectors/               # External API integrations
│   │       ├── sttConnector.ts       # Speech-to-Text providers
│   │       ├── llmConnector.ts       # LLM providers
│   │       └── ttsConnector.ts       # Text-to-Speech providers
│   └── [other files]
├── .env.example                      # Environment variables template
├── .gitignore
├── package.json
├── tsconfig.json
├── tailwind.config.js
└── README.md
```

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env.local
# Edit .env.local with your API keys and configuration
```

Set `ENCRYPTION_KEY` to a unique 32-character value in `.env.local` and in each production environment. Generate one with:
```bash
node -e "console.log(require('crypto').randomBytes(24).toString('base64'))"
```
Keep the value private and stable; changing it makes previously encrypted provider credentials unreadable.

### Emailing activation codes

Approved registrations receive a six-digit activation code, valid for 15 minutes. Configure Gmail SMTP in `.env.local` and in the production environment:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=nexusaicall@gmail.com
SMTP_PASS=your_google_app_password
SMTP_FROM=nexusaicall@gmail.com
```

Use a Google App Password for `SMTP_PASS`; do not use or commit the Gmail account password. For Gmail SMTP, `SMTP_FROM` must match `SMTP_USER`. The activation-code hash is protected with `NEXTAUTH_SECRET`, which must be at least 32 characters. After deploying schema changes, apply migrations with `npx prisma migrate deploy`.

### Voice engines (SIP calls)

`sip-gateway.js` (run with `node sip-gateway.js`) answers SIP calls and drives one of two voice engines, chosen per call in `voice-engines/index.js`:

| Engine | How a call runs |
|---|---|
| `cascade` (default) | Energy VAD, then `/api/proxy/stt` -> `/api/proxy/llm` -> `/api/proxy/tts`, one turn at a time. |
| `rapidx` (shown as "Nexus engine") | One realtime speech-to-speech session (`voice-engines/rapidx/`, backed by the Gemini Live API). Caller audio streams continuously; the model handles turn-taking and barge-in; transfers and hang-ups arrive as tool calls (`transfer_call` -> SIP REFER, `end_call` -> SIP BYE). |

Setting up the Nexus engine:
1. Admin > AI Engines > Create Global Node > Engine Type **Nexus engine (realtime, best quality)**. Enter the API key and pick a voice; the key is stored encrypted. Use **Test engine** on the node card to check the connection (it reports connect time and whether audio came back).
2. Assign it to the client: Admin > AI Engines > **Client Assignments** > pick the client > **Assigned Nexus engine** > Bind AI Pipeline. Every call for that client then runs on it (the LLM / STT / TTS engines stay as the automatic fallback). A trunk set to BOT Provider `CASCADE` opts out.
3. Or select it per trunk instead: Admin > Telephony > SIP trunk > BOT Provider **Nexus engine**. This stores `botProvider = 'RAPIDX'`. For an existing trunk: `UPDATE "OrganizationSipTrunk" SET "botProvider" = 'RAPIDX' WHERE id = '<trunk id>';`
- Fleet-wide: set `VOICE_ENGINE=rapidx` for the gateway (trunks with `botProvider = 'CASCADE'` still opt out).
- Key lookup order: the Nexus engine global node (trunk's node first, then the node assigned to the trunk's client, else the default active one), then `RAPIDX_GEMINI_API_KEY` / `GEMINI_API_KEY` in the gateway environment. Without a key anywhere, or if the realtime session fails (setup error, timeout, billing/quota close such as 1011), the call continues on the cascade pipeline. The close reason is logged.

The UI shows the option as "Nexus engine"; the model vendor (Google / Gemini) is never shown on screen. The existing providers stay available as the default. See `.env.example` for all RapidX variables.

### 3. Set Up Database (Optional - Prisma)
```bash
npm install @prisma/client
npm install -D prisma
npx prisma init
npx prisma db push
```

### 4. Start Development Server
```bash
npm run dev
```
Visit: http://localhost:3000

## Feature Implementation Order

### Phase 1: Core Structure ✓
- [x] Project structure
- [x] UI components (Button, Sidebar)
- [x] API route scaffolding
- [x] Database configuration template

### Phase 2: Authentication
- [ ] User authentication (NextAuth.js or Clerk)
- [ ] User dashboard
- [ ] API key management

### Phase 3: STT Integration
- [ ] Choose STT provider (AssemblyAI, Deepgram, Google Cloud, etc.)
- [ ] Implement STT connector
- [ ] Audio recording component
- [ ] Transcription display

### Phase 4: LLM Integration
- [ ] Choose LLM provider (OpenAI, Anthropic, Groq, etc.)
- [ ] Implement LLM connector
- [ ] Context/system prompt management
- [ ] Response handling

### Phase 5: TTS Integration
- [ ] Choose TTS provider (ElevenLabs, Google, Polly, etc.)
- [ ] Implement TTS connector
- [ ] Voice selection UI
- [ ] Audio playback component

### Phase 6: Voice Conversation Flow
- [ ] Orchestrate STT → LLM → TTS pipeline
- [ ] Call recording and storage
- [ ] Transcript saving
- [ ] Agent configuration and settings

### Phase 7: Analytics & Monitoring
- [ ] Call history display
- [ ] Transcript viewer
- [ ] Usage analytics (minutes, calls, etc.)
- [ ] Performance metrics

### Phase 8: Payments & Billing
- [ ] Package management
- [ ] Stripe integration
- [ ] Usage tracking
- [ ] Billing dashboard

## Technology Stack

- **Frontend**: Next.js 15+ with React
- **Styling**: Tailwind CSS + Shadcn UI components
- **Language**: TypeScript
- **Icons**: Lucide React
- **Database**: Prisma ORM (PostgreSQL recommended)
- **Authentication**: NextAuth.js (planned)
- **External APIs**:
  - STT: AssemblyAI / Deepgram / Google Cloud
  - LLM: OpenAI / Anthropic / Groq
  - TTS: ElevenLabs / Google Cloud / Amazon Polly

## Available Scripts

```bash
npm run dev      # Start development server
npm run build    # Build for production
npm run start    # Start production server
npm run lint     # Run ESLint
```

## API Endpoints

### STT (Speech-to-Text)
- **Endpoint**: `POST /api/stt`
- **Body**: FormData with audio file
- **Response**: `{ text: string, duration: number }`

### LLM (Language Model)
- **Endpoint**: `POST /api/llm`
- **Body**: `{ text: string, agentId: string }`
- **Response**: `{ response: string, tokens: { prompt, completion } }`

### TTS (Text-to-Speech)
- **Endpoint**: `POST /api/tts`
- **Body**: `{ text: string, voice?: string }`
- **Response**: `{ audioUrl: string, duration: number }`

## Environment Variables Reference

See `.env.example` for all available configuration options.

## Troubleshooting

### Issue: Cannot find module '@/...'
**Solution**: Check that `jsconfig.json` or `tsconfig.json` has the path alias configured:
```json
{
  "compilerOptions": {
    "paths": {
      "@/*": ["./src/*"]
    }
  }
}
```

### Issue: Tailwind styles not applying
**Solution**: Ensure `tailwind.config.js` includes the correct content paths:
```js
content: [
  './src/**/*.{js,ts,jsx,tsx}',
]
```

## Resources

- [Next.js Documentation](https://nextjs.org/docs)
- [React Documentation](https://react.dev)
- [Tailwind CSS](https://tailwindcss.com)
- [TypeScript Handbook](https://www.typescriptlang.org/docs)
- [Lucide React Icons](https://lucide.dev)

## Contributing

1. Create feature branches from `main`
2. Follow TypeScript strict mode
3. Add JSDoc comments for public functions
4. Test components before pushing
5. Keep components focused and reusable

## License

TODO: Add license information

---

**Last Updated**: 2026-08-17
