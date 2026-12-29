# Follow-up report: Gemini, IndianAPI, event display, event scheduling, today/tomorrow notifications

Date: 2026-12-28. Scope: the ten tasks of the follow-up request, implemented inside the existing project (nothing rebuilt).

**Read this first:** the environment that built this had **no network access to `jobs.indianapi.in` or `generativelanguage.googleapis.com`, no API keys and no MongoDB**.
So every IndianAPI, Gemini, MongoDB and cron result below is **mocked or simulated, not live**. Section G separates what is proven from what you still have to run
(`docs/23_MANUAL_TESTING_GUIDE.md` has the exact steps).

## A. Root causes identified

| Problem | Root cause |
|---|---|
| Gemini "AI service unavailable" | (1) The model name `gemini-3.8-flash` is **valid** (checked against Google's current docs), so the name was not the bug. (2) Google reports an **invalid API key as HTTP 400** (`API_KEY_INVALID`); the old client classified by status only and showed "bad request" / setup text. (3) Gemini 3 models "think" first and `maxOutputTokens` includes thinking, so the roadmap JSON could be **cut off** (`MAX_TOKENS`) and rejected as invalid. (4) Students saw technical setup text ("add GEMINI_API_KEY"). (5) `dotenv` loaded `.env` relative to the working directory, so starting the server from another folder silently found no key. |
| IndianAPI | The request shape was already correct (URL, GET, `X-Api-Key`, `limit`). Gaps: `job_title` was dropped, 429 was never retried, a CTC/yearly figure could be shown as a monthly stipend, `title=intern` was never verified (the old probe could not tell if the filter works). |
| Wrong interview / assessment dates | The browser formatted dates in its **own** zone and sent zone-less `datetime-local` text through `new Date()` (browser zone); date-only fields were stored as UTC midnight (the previous evening in India); the dashboard's "today" used the **server's** zone. Result: shifted times / off-by-one days and missing upcoming events. Also, the management list omitted duration, skills and deadline, and `assignmentDate` did not exist. |
| No automatic notifications for today/tomorrow | The old job used a rolling 24 h window, only for assessments and interviews, keyed by timestamp (a rescheduled event left a stale unread alert), and nothing was cleaned up when an application was deleted. |

## B. Files modified / created

**Backend (modified)**
- `src/services/geminiClient.js` rewritten: error classification by Google's body, retries for temporary errors only, thinking level, truncation detection, key redaction, `ping()`.
- `src/services/roadmapService.js`: profile-based prompt (sanitised), `AI_INVALID_ROADMAP`, retry on the unique-index race.
- `src/utils/ApiError.js`, `src/middleware/errorHandler.js`: optional machine-readable `code` in error responses.
- `src/config/env.js`: absolute `.env` path, Gemini thinking/retry settings; removed `EVENT_ALERT_HOURS`.
- `src/controllers/adminController.js`, `src/routes/adminRoutes.js`: `POST /api/admin/gemini/test`.
- `src/server.js`: startup line showing whether the two keys are set (never the keys).
- `src/services/indianApiClient.js`: 429 retry with capped `Retry-After`; `requestOnce` exported for tests.
- `src/services/internshipNormalizer.js`: `jobTitle`, CTC / implausible-amount guard, `experience` considered for "internship".
- `src/models/Internship.js`: `jobTitle`. `src/services/internshipQueryService.js`: `lastSyncFailed` in meta.
- `src/models/Application.js`: `assignmentDate` + partial indexes on the three dates. `src/validators/applicationValidators.js`: `assignmentDate`.
- `src/services/applicationService.js`: IST parsing, update returns application + listing, richer listing payload, IST "today" and assignments in stats, notification sync on save/delete.
- `src/models/Notification.js`: `meta` sub-document + `(user, meta.applicationId)` index. `src/utils/notificationTypes.js`: `ASSIGNMENT_REMINDER`.
- `src/services/notificationService.js`: `notify` accepts `meta`. `src/services/reminderService.js`: only saved-listing deadlines remain there. `src/jobs/reminderJob.js`: also runs `scanEvents`.
- `.env.example`, `.gitignore`, `backend/.gitignore`, `package.json` (scripts `test:gemini`, `job:events`).

**Backend (new)**
- `src/utils/istTime.js` (IST day maths, parsing, today/tomorrow), `src/services/eventNotificationService.js` (planner + reconcile + cron scan).
- `scripts/testGemini.js` (minimal Gemini check), `scripts/runEventJob.js` (date simulator), `scripts/probeIndianApi.js` (rewritten: tests the `title` filter).
- Tests: `tests/istTime.test.js`, `tests/eventNotifications.test.js`, `tests/applicationEvents.test.js`; extended `gemini`, `skills.http`, `indianApiClient`, `normalizer`, `reminders`, `applications` tests and the in-memory fakes.

**Frontend (modified)**: `src/utils-format.js`, `src/api/client.js` (no raw axios text), `src/components/applications/ApplicationCard.jsx`, `src/components/internships/{InternshipCard,SyncPanel}.jsx`, `src/components/notifications/NotificationItem.jsx`, `src/pages/{Dashboard,InternshipDetail,Internships,SkillAnalysis}.jsx`, `vite.config.js`, `package.json` (Vitest etc. as devDependencies).
**Frontend (new)**: `src/utils-datetime.js`, `src/utils-events.js`, `src/components/applications/EventScheduler.jsx`, `src/test/setup.js`, `src/__tests__/*` (6 files).

**Docs**: `docs/23_MANUAL_TESTING_GUIDE.md` (new), updated 06, 09, 11, 12, 13, 19, `PROJECT_STATUS.md`, `IMPLEMENTATION_LOG.md`, `BUG_TRACKER.md`, this report.

## C. Architecture

**IndianAPI -> listings.** `syncService` (cron / admin) -> `indianApiClient` (URL, header, timeout, retries; knows nothing else) -> `internshipNormalizer` (pure: maps documented fields, derives stipend/duration only from text, drops non-internships and unsafe links) -> `syncPlanner` (pure: insert / update / touch / expire decisions; "missing from API" is trusted only after a fully successful non-empty run) -> `Internship` (unique `sourceKey` = `indianapi:<id>`) -> `internshipQueryService` -> controller -> `internshipApi` -> React cards. The student-facing data lives in `Internship`; per-student data lives in `Application`.

**Resume/skills -> roadmap.** Resume skills + student profile + real listing demand -> `skillAnalysisService` (our code finds *missing skills*, so percentages are never invented by the AI) -> `roadmapService.buildPrompt` -> `geminiClient` (key in header, timeout, JSON mode, thinking level) -> `roadmapValidator` (every requested skill present, fields typed and capped, URLs dropped) -> saved only if valid (one retry on invalid output) -> `Roadmap` (unique `(user, role)`; regeneration replaces it and keeps progress for skills that remain) -> `skillApi` -> `RoadmapView`.

**Event -> notification.** Student saves a date (`EventScheduler`) -> `PATCH /api/applications/:id` -> `applicationService.updateDetails` (owner check in the query, IST parsing, save) -> `eventNotificationService.syncApplication` (immediate) and the cron `scanEvents` (every 5 min, also at startup) -> `planEvents` (pure: today/tomorrow by IST calendar day) -> `reconcile` (create missing via `notify`, which respects preferences; delete **unread** ones no longer valid; refresh text if only the time changed) -> `Notification` (unique `(user, dedupeKey)`) -> bell / Notifications page.

## D. Environment variables (names only)

Backend `.env`: `PORT`, `MONGODB_URI`, `JWT_SECRET`, `INDIANAPI_KEY`, `INDIANAPI_BASE_URL`, `INDIANAPI_LIMIT`, `SYNC_SEARCH_TERMS`, `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-3.8-flash`), `GEMINI_THINKING_LEVEL` (`low`), `GEMINI_RETRIES` (1), `GEMINI_RETRY_DELAY_MS` (1500), `REMINDERS_ENABLED`, `REMINDER_CRON`, `DEADLINE_ALERT_HOURS`. Removed: `EVENT_ALERT_HOURS`. Real `.env` files are git-ignored; only `.env.example` is tracked.

## E. API endpoints

- `PATCH /api/applications/:id` (modified). Body: any of `assessmentDate`, `assignmentDate`, `interviewDate`, `appliedAt` (ISO string; no zone = IST; `null` clears), `notes`.
  `{ "assignmentDate": "2026-12-30T18:00" }` ->
  `{ "success": true, "message": "Application updated", "data": { "application": { "_id": "...", "status": "INTERVIEW", "assignmentDate": "2026-12-30T12:30:00.000Z", "assessmentDate": null, "interviewDate": null, "notes": "", "listing": { "company": "Google", "title": "Backend Intern", "durationMonths": 6, "skills": ["Java"], "deadline": null } } } }`
- `GET /api/applications`, `GET /api/applications/stats` (modified): items carry `assignmentDate` and the fuller `listing`; `upcoming[].type` can be `ASSIGNMENT`.
- `GET /api/notifications` (modified): event items include `meta: { applicationId, eventType, eventAt, period, company, role }`; new type `ASSIGNMENT_REMINDER` appears in preferences.
- `GET /api/internships/meta` (modified): adds `lastSyncFailed`.
- `POST /api/admin/gemini/test` (new, admin): `{ "data": { "configured": true, "model": "gemini-3.8-flash", "ok": true, "latencyMs": 640, "reply": "OK" } }`, or `ok:false` with `code` and a redacted `hint`.
- Error responses may add `code`, e.g. `{ "success": false, "message": "AI roadmap generation is temporarily unavailable. Please try again later.", "code": "AI_INVALID_KEY" }` (HTTP 502; quota = 429, timeout = 504, not configured = 503).

## F. Database changes

- `Application.assignmentDate` (Date, null). Old documents need no migration.
- Partial indexes on `assessmentDate`, `assignmentDate`, `interviewDate` (only documents that have a date).
- `Notification.meta` (sub-document, only for event notifications); index `(user, meta.applicationId)` (partial). Existing unique `(user, dedupeKey)` is the dedupe guarantee; key = `eventType:applicationId:ISTdate:today|tomorrow`.
- `Internship.jobTitle` (String). Existing unique `sourceKey` still prevents duplicates; sync still uses bulk upserts/updates.
- Roadmap uniqueness `(user, role)` unchanged.

## G. Testing results

| | Result |
|---|---|
| Automated, backend (`npm test`) | **416 passed, 0 failed, 15 skipped** (the 15 are the real-MongoDB suites, which need a database) |
| Automated, frontend (`npm test`, new) | **33 passed, 0 failed**; production build succeeds |
| Mutation spot checks (change the code, confirm tests fail) | IST day maths, rolling-24h, stale-notification cleanup, dedupe key, finished-status skip: all caught |
| **Live integrations verified** | **None.** IndianAPI, Gemini, MongoDB and real cron timing were not reachable/available here |
| Mocked / simulated | IndianAPI client (headers, endpoint, 401/422/429/5xx, invalid JSON, empty, timeout, duplicates); Gemini client (missing/invalid key, wrong model, quota, billing, network, timeout, truncated/invalid output, retries, key never in messages/logs); roadmap generation, regeneration, no duplicates; application events; IST notifications incl. midnight, reruns, restart (same DB), reschedule, cancel, past, null, multi-user, preferences, read status |
| **Manual tests still pending (yours)** | All of `docs/23`: probe (is `title=` honoured?), real sync, real Gemini ping and roadmap, real MongoDB checks, `job:events` simulation, browser pass. A visual browser check of the new event UI was **not** done in this round (component tests only) |

## H. Remaining issues and assumptions

- Unverified provider behaviour: real IndianAPI field values and whether it returns internships at all; whether `title` works. `isInternship` only trusts title / job_title / job_type / experience, so if the provider rarely labels internships you may see few results; the probe shows this.
- The Gemini model name was validated from documentation, not by a call. If your key's project lacks access, `npm run test:gemini` prints `AI_UNSUPPORTED_MODEL` or `AI_BILLING_REQUIRED`.
- Event notifications skip applications whose status is Rejected or Selected, and are not created for a listing that no longer exists (it could not be described correctly).
- A **read** notification stays as history when its event is rescheduled; only unread ones are retired.
- Times are always India time. A student in another country sees and enters IST (labelled in the UI).
- Server clock is assumed roughly correct; `scanEvents` is idempotent so overlapping runs are safe.
- Gemini 3.8 Flash pricing changes on 2027-01-01 (per Google's pricing notes); check cost if you leave it on.

## I. Interview preparation (plain language)

- **REST API integration**: our server is an HTTP *client* of IndianAPI/Gemini. One small module per provider (`indianApiClient`, `geminiClient`) builds the URL, sets headers, parses JSON and turns failures into our own error types. Nothing else knows URLs.
- **Environment variables / API key security**: secrets live in `backend/.env` (git-ignored), loaded by `dotenv`, read in one `config/env.js`. The key is only used in a server-side request header (Gemini: `x-goog-api-key`, not the URL), never sent to React, and a `redact()` function strips it from logs and errors.
- **Timeouts**: `AbortController` cancels a request after N ms so a slow provider cannot hang our server.
- **Retry logic**: retry only *temporary* failures (network, 500/503/504, 429) with exponential backoff and a cap; never retry a wrong key (401/400/403) or a bad request, because the result cannot change.
- **Normalization**: the provider's field names and messy text are converted to our own shape in one pure function, so the database and UI never see provider quirks; missing values stay `null` instead of being invented.
- **MongoDB upsert / idempotent sync**: each listing has a stable `sourceKey`; a unique index makes duplicates impossible, and re-running a sync with the same data changes nothing.
- **References and populate**: `Application` stores the *id* of an `Internship` (public data) and holds the student's private data. We join them (like populate; here a batched `$in` query) so one listing is stored once but shown in many applications. Always query with the logged-in user's id so students cannot touch others' records.
- **Scheduled jobs**: `node-cron` runs `scanEvents` every 5 minutes and at startup, so a restart cannot lose reminders. Jobs must be safe to run again: that is idempotency.
- **Timezone handling / calendar days**: store instants in UTC, interpret and display in `Asia/Kolkata`. India has no daylight saving, so +05:30 is a constant. "Tomorrow" means *the next IST calendar date*, not "within 24 hours", which is why an event at 00:30 is "tomorrow" at 23:59 the day before.
- **Deduplication**: a unique index on `(user, dedupeKey)` where the key encodes event type, application, IST date and period. A second insert fails with `E11000`, which we treat as "already done".
- **Keeping notifications truthful**: after each change we compute what *should* exist and delete unread notifications that no longer match (reschedule, cancel, delete) - "reconcile to the desired state".
- **Error handling**: a typed error with a `code` and a student-safe `message`; technical detail only in server logs; the frontend shows `message` and never raw axios/stack text.
- **Gemini structured output**: we ask for JSON (`responseMimeType: application/json`), but never trust it: the validator checks every field, requires every requested skill, caps lengths, drops URLs, and a roadmap is saved only if it passes (one retry otherwise). Our code, not the AI, computes missing skills and percentages.
- **Frontend/backend data flow**: React component -> `api/index.js` (axios, cookie auth) -> Express route -> validator -> controller (thin) -> service (logic) -> Mongoose model -> JSON `{success, message, data}` -> component state -> UI; after a save the card reloads the list so the screen always shows stored data.
