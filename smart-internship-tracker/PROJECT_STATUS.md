# PROJECT STATUS

Last updated: 2026-12-28 (follow-up fixes)

## Completed phases
- **Follow-up (2026-12-28)** – Gemini error classification + minimal connectivity test, personalised roadmap prompt; IndianAPI 429 retry, `jobTitle`, CTC guard, filter probe; `assignmentDate` + independent event editing; India-time (IST) date handling end to end; automatic today/tomorrow event notifications with dedupe/reconcile; frontend Vitest suite. 416 backend + 33 frontend tests pass. **Nothing live was verified** (no IndianAPI/Gemini/MongoDB access in the build environment). See `FOLLOWUP_REPORT.md` and `docs/23_MANUAL_TESTING_GUIDE.md`.
- **Phase 9** – security review (docs/22; query guard, rate limits, CSP fix), docs 13/15/17/18/20/22, FINAL_REPORT.md, README, real-database integration tests written (not run), SERVE_CLIENT single-origin deployment (343 tests pass). **All 9 phases built; live verification (MongoDB, IndianAPI, Gemini, cron) is the remaining step and is yours to run.**
- **Phase 8** – `GET /api/analytics` + Analytics page (status distribution, monthly activity, demanded skills, skill distribution, match distribution; Recharts, lazy-loaded) and Dashboard summary tiles (307 tests pass; browser-checked with mocks; **MongoDB never used**).
- **Phase 7** – in-app notifications (bell + page, 90-day TTL), preferences (types, match threshold), smart alerts after sync (capped per run, best first), status/resume/roadmap notifications, reminders with node-cron (291 tests pass; browser-checked with mocks; **MongoDB never used, cron timing never observed live**).
- **Phase 6** – market demand (counts over ACTIVE listings), role skill gap (coverage, priority), Gemini roadmap with strict validation, progress tracking, Skill Analysis page (Recharts), Dashboard overview (242 tests pass; browser-checked with mocks; **Gemini never called for real, MongoDB never used**).
- **Phase 5** – Application model (one record per student+internship, unique index), save/unsave, direct status actions on All Internships / Recommended / detail, status history, dates + notes, Internship Management page (8 tabs, search, filters, sort), Dashboard statistics + upcoming events (184 tests pass; browser-checked with a mocked stateful API only; NOT run against real MongoDB).
- **Phase 4** – recommendation engine (match %, skill gap, matched/missing, implications map), `/api/recommendations`, Recommended page, Dashboard top matches, detail-page match panel (155 tests pass; browser-checked with a mocked API only; NOT run against real MongoDB). Save/status buttons on cards come in Phase 5.
- **Phase 1** – project init, auth, profile, theme system, app shell.
- **Phase 3** – resume upload (multer), PDF text extraction, skill + education extraction, manual skill editing, history, ownership-checked download, Dashboard + Profile resume UI (code complete; not yet run against a real MongoDB / real backend in a browser).
- **Phase 2** – IndianAPI client, normalizer, sync (cron + manual + lock), freshness statuses, All Internships + detail page (code complete; NOT yet run against the live API or a real MongoDB, see Known issues).

## Pending phases

## Current implementation status (Phases 1-2)
| Area | Status |
|---|---|
| Backend: register / login / logout / me / change-password | Done, 27 automated tests pass (in-memory fake User model) |
| Backend: profile get/update with whitelist of editable fields | Done, tested |
| JWT in HTTP-only cookie, bcrypt (cost 12), protect middleware, central error handler | Done, tested |
| Frontend: sidebar, top bar, theme toggle (persisted), toasts, protected routes | Done; production build succeeds |
| Frontend: Login, Register, Profile, empty-state Dashboard, placeholder pages | Done |
| Browser check (Playwright, no backend): redirect to /login, theme toggle, theme survives reload, login form validation | Passed |
| Phase 2 backend: normalizer, skill matcher, sync planner, orchestration, API client, query builder | Done; 93 tests pass (mutation-checked the key "do not trust missing data" rule) |
| Phase 2 frontend: All Internships (search, 11 filters, 5 sorts, pagination, URL state), detail page, sync panel | Done; browser-tested with a **mocked API** (light, dark, mobile) |
| Live IndianAPI call | **NOT RUN** – needs your key (`npm run probe:api`) |
| Phase 3 backend: parser, upload safety, replace-not-append, edit/reset, history, ownership | Done; tested with real generated PDFs (valid, corrupt, empty, password, fake, oversized); 124 tests pass; ownership + replacement rules mutation-checked |
| Phase 3 frontend: ResumeCard, SkillsPanel (5 categories, editable), EducationList, ResumeHistory | Done; browser-tested with a mocked API, real PDFs, light/dark/mobile |
| Real MongoDB end-to-end (register in browser -> data in DB) | **NOT RUN** – no MongoDB available in the build sandbox |

## Known issues / not yet verified
- **IndianAPI only documents a generic Jobs API** (no stipend, deadline, skills, internship flag or pagination). The code keeps items with "intern" in title/job_type, derives skills/stipend/duration from text, and stores `null` when unknown. Real data may show many "Not specified" values. The `title` filter is documented as "to be confirmed"; if the API ignores it you may fetch mostly non-internships. Run `npm run probe:api` first.
- Because the API has no removal signal and no deadline, listings go STALE after 7 unseen days but are never auto-INACTIVE; admins can mark INACTIVE (API exists, no UI button yet).
- A repost under a new API id on a later day becomes a new listing (dedupe across runs is by id only).
- Status-change notifications (spec Phase 5 item 7) and date reminders are not built; they come with the notification system in Phase 7. History is already stored.
- "Apply" still just opens the company link; marking Applied is a separate, manual click (we cannot know whether you applied on the company site).
- Bell notifications for new internships: `runSync` already returns `insertedIds` for Phase 7.
- Never run against a real MongoDB. 3 integration tests exist (`backend/tests/integration`) but are skipped unless `MONGO_TEST_URI` is set. Please run them on your machine (see below).
- Full logged-in UI (sidebar, profile form, light-mode dashboard) has not been viewed in a browser, because it needs the backend + DB. Only the login page was screenshot-checked.
- Inter font loads from Google Fonts; it was blocked in the sandbox so the fallback font was used in my check.
- No admin account creation path yet (needed for manual sync in Phase 2). Plan: `npm run make-admin -- email` script.
- `npm audit --omit=dev`: 0 vulnerabilities (Phase 9). Full audit lists moderate advisories in Jest's `glob` (dev-only).
- Recharts is installed (Phase 6) and only loaded on the Skill Analysis page; Phase 8 reuses it.
- **Gemini integration is untested against the real API.** Default model name comes from Google's docs as fetched during the build; set `GEMINI_MODEL` if it 404s. Roadmap resources are names only (no links) on purpose.
- Role detection is a title keyword rule (`utils/roles.js`); one role is analysed at a time.

- Resume parser is dictionary based (no OCR, no Gemini). Skills outside `utils/skills.js` are not auto-detected; scanned PDFs are rejected. Education extraction is best effort.
- Resume files are stored on local disk (`backend/uploads`); fine locally, needs a persistent volume or object storage when deployed.
- `npm test` now runs Jest with `--experimental-vm-modules` (pdf.js needs it inside Jest); use `npm test`, not bare `npx jest`.
- "Recalculate recommendations / refresh skill gap" after a new resume is automatic by design: Phases 4 and 6 compute from the active resume on request, nothing is cached. The "resume analysis completed" notification is added in Phase 7.

## Next steps
1. You: run the app with your real MongoDB; upload your real resume and check the extracted skills; report anything odd (and any skill the dictionary should know).
2. Check Recommended percentages (docs/16 Phase 4 checklist) and the Phase 5 checklist.
3. Add GEMINI_API_KEY and try a real roadmap (docs/16 Phase 6 checklist); report any error message.
4. Check the Phase 7 and Phase 8 checklists in docs/16.
5. Run `MONGO_TEST_URI=... npm test` (real-database tests) and fix anything it reveals.
6. Deploy following docs/18, then re-read docs/22 "Known gaps".

## Commands
```bash
# Backend
cd backend
cp .env.example .env        # then set JWT_SECRET (32+ chars) and MONGODB_URI
npm install
npm run dev                 # http://localhost:5000
npm test                    # unit tests
MONGO_TEST_URI=mongodb://127.0.0.1:27017/sit-test npm test   # also runs real-DB tests (wipes that DB's users!)

npm run probe:api           # ONE real API request, prints the response shape, saves nothing
npm run make-admin -- you@example.com   # after registering

# Frontend (second terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173 (proxies /api to :5000)
npm run build
```

## Phase 7 known limitations
- Notifications are in-app only (60 s polling, no push/email).
- Reminder resolution is the cron interval (default 5 min).
- Alerts are capped per student per sync run (`ALERT_MAX_PER_RUN`).
- Not verified against real MongoDB or a live cron run.

## Phase 8 known limitations
- Monthly chart uses UTC months and only the last 6 months.
- "Recommended" = deterministic match of 50% or more.
- Not verified against a real MongoDB.
