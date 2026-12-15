# Project Map: where to look first

Use this file to open only the files for the area that has the problem. Paths are relative to the repo root. Look for a function by name, because line numbers change.

## 1. Voice calls (SIP, AI receptionist on the phone)
| File | What it does |
|---|---|
| `sip-gateway.js` | Main SIP/RTP gateway (registers with the PABX, answers calls, speaks, transfers). Large file; see the function list below. |
| `voice-engines/index.js`, `voice-engines/rapidx/*` | RapidX realtime voice engine (audio, turns, live client, connection test). |
| `src/lib/voice-pipeline-resolver.ts`, `src/lib/ai/resolveEngine.ts`, `src/lib/ai/voice-engine.ts` | Choose which voice engine and pipeline a call uses. |
| `src/lib/ai/voice-tone.ts`, `voice-profile*.ts`, `voice-library.ts` | Voice tone presets and voice profiles. |
| `src/lib/connectors/{llm,stt,tts}Connector.ts` | LLM, speech-to-text and text-to-speech connections. |
| `tests/sip-gateway-pickup.test.ts`, `tests/office-hours.test.ts` | Tests for call pickup and office hours. |

Functions inside `sip-gateway.js` (search by name):
- `isWithinBusinessHours`, `normalizeHoursPair`, `parseOfficeScheduleFromKb`: open/closed decision.
- `spokenTimeNe`: how times are spoken in Nepali.
- `runInitialInboundStep`: what the AI says first (greeting, holiday, after hours).
- `resolveTargetExtensionNumber`, `sendSipRefer`: transfer to an extension.
- `speakTextToCall`, `startRapidXEngine`: text-to-voice on the call.
- `persistCallSnapshot`: saves the call log.

## 2. Telephony setup (admin side: trunks, extensions, status)
| File | What it does |
|---|---|
| `src/lib/telephony/*` (`sip-probe.ts`, `service.ts`, `registry.ts`, `nepalDial.ts`, `sip-node-selection.ts`) | Trunk checks, dialing rules, SIP node selection. |
| `src/app/api/admin/telephony/test-connection/route.ts`, `src/app/api/admin/providers/telephony/route.ts` | Connection test and trunk list (the "Connected / Not Connected" badge). |
| `src/app/api/org/extensions/*`, `src/app/api/org/routing/*`, `src/app/api/org/ai-pbx/route.ts`, `src/app/api/org/ivr/*` | Extensions, routing rules, AI PBX, IVR. |
| `src/app/(org-dashboard)/capabilities/{extensions,transfers,ai-pbx,ivr-builder,voicemail}` | Matching dashboard pages. |

## 3. AI Receptionist and Knowledge Base (what the AI knows and says)
| File | What it does |
|---|---|
| `src/app/api/org/receptionist-chatbot/route.ts` | Saves receptionist settings (greeting, hours, spoken name, transfer extension). |
| `src/app/api/org/knowledge-base/route.ts` | Saves office hours schedule, holidays, urgent notices and KB documents. |
| `src/lib/knowledge/nepaliCalendar.ts`, `urgentNotice.ts`, `webScraper.ts` | Office-hours/holiday data format, urgent notices, website import. |
| `src/app/(org-dashboard)/capabilities/{ai-receptionist,knowledge-base}/page.tsx` | Dashboard pages. |

## 4. Website chat widget (embedded on customer websites)
| File | What it does |
|---|---|
| `src/components/public/OrgChatOnlyWidget.tsx` | The widget UI (starts minimized). |
| `src/app/embed/widget/[orgId]/page.tsx` | The iframe page. |
| `src/app/api/public/org-chat/route.ts`, `src/lib/ai/org-widget-service.ts` | Chat answers, live office status, credit use, CRM history. |

## 5. CRM
| File | What it does |
|---|---|
| `src/app/api/crm/*` | Contacts, notes, reminders, tickets, reports, customer 360. |
| `src/lib/crm/industryProfiles.ts` | Sector-specific labels and dashboards. |
| `src/components/crm/*` | CRM UI parts. |

## 6. Google Calendar and Gmail
| File | What it does |
|---|---|
| `src/lib/google/googleOAuth.ts`, `src/app/api/auth/google/*` | Connect / disconnect Google. |
| `src/lib/calendar/googleCalendarService.ts`, `src/app/api/org/calendar/*` | Free slots and booking. |

## 7. Billing and credits
`src/lib/billing/*` (wallet, calculator, entitlements, gateways), `src/app/api/org/billing/*`, `src/app/api/org/payments/*`, `src/app/api/billing/deduct`.

## 8. Accounts, sign-up, admin
`src/app/api/auth/*`, `src/lib/auth/*`, `src/lib/authorization.ts`, `src/app/api/admin/*`, `src/app/api/free-trial`.

## 9. Public website and SEO
`src/lib/seo/seoConfig.ts` (business details), `src/app/robots.ts`, `src/app/sitemap.ts`, `src/app/llms.txt/route.ts`, `src/data/helpArticles.ts`, `src/lib/public/catalog.ts`.

## 10. Database
`prisma/schema.prisma`, `src/lib/db.ts`.

## Debugging rule of thumb
1. Pick the section above that matches the symptom.
2. Open only its files; search inside big files by function name.
3. Run the matching tests, then `npx tsc --noEmit` and `npm run build`.

## Housekeeping note
The repo root contains many one-off scripts (`check*.js`, `del*.js`, `fix.js`, `seed*.js`, `signup.js` and similar). Their purpose is not documented here. Review them before deleting anything.
