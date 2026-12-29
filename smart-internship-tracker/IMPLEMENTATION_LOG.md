# IMPLEMENTATION LOG

## Phase 1 (2026-12-15/16)

### Features
- Email/password registration and login, logout, `GET /me`, change password.
- Profile read/update (personal info + career preferences).
- App shell: left sidebar (6 sections), top bar (title, theme toggle, bell shell, user menu with logout), mobile drawer.
- Light/dark theme via CSS variables + `.dark` class on `<html>`, saved in `localStorage`, applied by an inline script in `index.html` before React loads (no flash).
- Toasts, empty states, skeleton component, form validation (client + server).

### Files
Backend `src/`: `app.js`, `server.js`, `config/{env,db}.js`, `models/User.js`, `middleware/{auth,validate,errorHandler}.js`, `validators/{auth,profile}Validators.js`, `services/authService.js`, `controllers/{auth,profile}Controller.js`, `routes/{index,authRoutes,profileRoutes}.js`, `utils/{ApiError,asyncHandler,response,token}.js`.
Backend tests: `tests/auth.test.js`, `tests/helpers/fakeUserModel.js`, `tests/integration/auth.integration.test.js`, `tests/setup.js`.
Frontend `src/`: `main.jsx`, `App.jsx`, `index.css`, `api/{client,index}.js`, `context/{Theme,Toast,Auth}Context.jsx`, `config/navigation.js`, `components/{ThemeToggle,NotificationBell,UserMenu,ProtectedRoute}.jsx`, `components/layout/{Layout,Sidebar,Topbar}.jsx`, `components/ui/{Button,Card,EmptyState,FormField,Skeleton}.jsx`, `pages/{Login,Register,Dashboard,Profile,ComingSoon,AuthLayout}.jsx`.

### Decisions
- **bcryptjs** instead of native `bcrypt`: same algorithm and API, no native compile step on Windows/CI. Easy to swap.
- **Cookie, not localStorage, for the JWT**: JavaScript cannot read it (XSS-safe). `sameSite=lax` in dev, `none`+`secure` in production.
- **Vite dev proxy** (`/api` -> :5000) so cookies are same-origin in development.
- **Token holds only the user id**; the user is reloaded from the DB on every request, so deleted users lose access immediately. `req.user._id` is the only identity source; request-body ids are ignored (tested).
- **Profile update uses a field whitelist** so email/role/password cannot be changed through it (tested).
- Same error text for unknown email and wrong password (prevents account enumeration).
- Login route rate-limited (20 / 15 min) outside test mode.
- Roles: `student` (default) and `admin`; admin is for Phase 2 manual sync.

### Business logic worth knowing
- Password rule: 8-72 chars, at least one letter and one number (server `authValidators.js`, mirrored in the React forms).
- Empty `graduationYear`/`cgpa` are sent as `null` to clear them.

## Phase 2 (2026-12-16/17)

### Features
IndianAPI client with retries; normalizer (internship filter, safe apply link, skills, stipend, duration, work mode, deadline-if-present, closed flag); sync with freshness statuses; DB lock + node-cron; admin manual sync + status + mark inactive; internship list/meta/detail API; All Internships page, detail page, top-bar search, sync panel.

### Files
Backend: `models/{Internship,SyncRun,SyncLock}.js`, `utils/skills.js`, `services/{indianApiClient,internshipNormalizer,syncPlanner,syncService,syncLock,internshipQueryService}.js`, `jobs/syncJob.js`, `controllers/{internship,admin}Controller.js`, `routes/{internship,admin}Routes.js`, `scripts/{makeAdmin,probeIndianApi}.js`; modified `config/env.js`, `routes/index.js`, `server.js`, `app.js` (named rate-limit import), `.env.example`, `package.json` scripts.
Backend tests: `skills, normalizer, syncPlanner, syncService, indianApiClient, internshipQuery` + `integration/sync.integration.test.js`.
Frontend: `pages/{Internships,InternshipDetail}.jsx`, `components/internships/*`, `utils-format.js`; modified `App.jsx`, `Topbar.jsx`, `api/index.js`.

### Decisions
- **Planner/service split**: `planSync` is a pure function; all I/O is injected into `runSync`, so the freshness rules are unit-tested without a database.
- **"Missing" is only information after a fully successful, non-empty fetch** (`trustMissing`); otherwise no listing is touched except date-based expiry.
- **STALE, not INACTIVE, for unseen listings** because the API gives no removal confirmation; INACTIVE is terminal for sync and reversible by an admin.
- Skill dictionary shared with Phase 3 so job and resume skills use identical canonical names (`Java` never matches `JavaScript`).
- Filter state lives in URL query params.
- Descriptions rendered as plain text; apply links restricted to http(s).
- `startSync`/`runSync` split so the admin endpoint can return 409 immediately and 202 otherwise.

## Phase 3 (2026-12-17)

### Features
PDF resume upload (multer, size/type/magic checks, random file names), text extraction (pdf-parse), skill extraction with the shared dictionary, education heuristics, one active resume per student, history with activate/download/delete and pruning, manual skill editing with reset, owner-checked file streaming, Dashboard and Profile resume UI.

### Files
Backend: `models/Resume.js`, `middleware/uploadResume.js`, `services/{resumeParser,resumeService}.js`, `controllers/resumeController.js`, `routes/resumeRoutes.js`; modified `utils/skills.js` (list-context skills, categories, grouping), `config/env.js`, `middleware/errorHandler.js` (multer errors), `routes/index.js`, `.env.example`, `package.json` (test script).
Tests: `resume.test.js`, `skillsLists.test.js`, `helpers/{makePdf,pdfWorker,fakeResumeModel}.js`, `integration/resume.integration.test.js`; modified `setup.js`.
Frontend: `context/ResumeContext.jsx`, `components/resume/*`; modified `api/index.js`, `main.jsx`, `pages/Dashboard.jsx`, `pages/Profile.jsx`.

### Decisions
- Parse before touching data; compensate (reactivate old resume) if creating the new one fails.
- `extractedSkills` kept separate from editable `skills` so "reset" is possible and edits are never lost by re-parsing.
- No Gemini in resume analysis: deterministic dictionary is enough and testable.
- Skills belong to the Resume (not duplicated on User): the active resume IS the skill profile.
- File access only through an owner-checked endpoint; other students' ids answer 404.
- pdfkit (dev only) runs in a child process to generate test PDFs because it is ESM-only under Jest.

## Phase 4 (2026-12-18)
Recommendation engine, `/api/recommendations`, Recommended page, Dashboard card, detail match panel. See docs/08_RECOMMENDATION_ENGINE.md.
### Files
Backend: `services/{recommendationEngine,recommendationService}.js`, `controllers/recommendationController.js`, `routes/recommendationRoutes.js`; `internshipQueryService` exports `LIST_FIELDS`; tests `recommendationEngine.test.js`, `recommendations.test.js`.
Frontend: `pages/Recommended.jsx`, `components/recommendations/*`, `components/internships/MobileSearch.jsx`; modified `InternshipCard`, `InternshipDetail`, `Dashboard`, `Topbar`, `App`, `api/index.js`.
### Decisions
- Percent computed in pure code, recomputed per request (no cache, so skill edits show instantly).
- Unknown requirements -> null percent, ranked last, never shown as 0 %.
- Small one-directional implication map (MySQL counts as SQL, etc.); disable with `IMPLICATIONS = {}`.
- `actions` slot on InternshipCard reserved for Phase 5 status menu.

## Phase 5 (2026-12-18)
Application management. See docs/09_APPLICATION_MANAGEMENT.md.
### Files
Backend: `models/Application.js`, `utils/applicationStatus.js`, `services/applicationService.js`, `controllers/applicationController.js`, `routes/applicationRoutes.js`, `validators/applicationValidators.js`; tests `applications.test.js`, `helpers/fakeApplicationModel.js`.
Frontend: `context/ApplicationsContext.jsx`, `components/applications/{StatusMenu,StatusBadge,ApplicationCard,ApplicationOverview}.jsx`, `pages/InternshipManagement.jsx`, `utils-status.js`; modified `InternshipCard`, `InternshipDetail`, `Dashboard`, `App`, `main`, `api/index.js`.
### Decisions
- One `Application` model with status SAVED for bookmarks (not two collections): simpler, and the unique pair guarantees no duplicates. "Applied" counts exclude SAVED.
- Separate endpoints for save (idempotent, never downgrades) and status (six application stages only).
- Duplicate safety: look first, then rely on the unique index; on E11000 reload the winner's record.
- Card buttons read from one context map (one request) instead of one lookup per card.
- List/filter/sort in memory (student-scale), tab counts independent of filters.
- Status notifications deferred to Phase 7.

## Phase 6 (2026-12-19)
Skill analysis and Gemini roadmap. See docs/10_SKILL_ANALYSIS.md and docs/11_GEMINI_INTEGRATION.md.
### Files
Backend: `models/Roadmap.js`, `utils/roles.js`, `services/{skillAnalysis,skillAnalysisService,geminiClient,roadmapValidator,roadmapService}.js`, `controllers/skillController.js`, `routes/skillRoutes.js`; `recommendationEngine` gained `holdsSkill` (shared); `config/env.js` + `.env.example` (Gemini); tests `skillAnalysis`, `gemini`, `skills.http`, `helpers/fakeRoadmapModel.js`.
Frontend: `pages/SkillAnalysis.jsx`, `components/skills/{DemandChart,RoadmapView,SkillOverview}.jsx`, `api/index.js` (skillApi), Dashboard, `App.jsx` (lazy route); dependency `recharts`.
### Decisions
- Our code finds the missing skills; Gemini only writes the plan. Validation requires exactly the requested skills.
- No URLs accepted from the model; resources are names.
- Plain `generateContent` + `responseMimeType` JSON (not the newer structured-output field, whose REST name was unclear in the docs).
- Demand counts ACTIVE listings only; roles are title keyword rules.
- One roadmap per (user, role); regenerate keeps still-relevant progress; per-student hourly limit.
- Page lazy-loaded so Recharts does not slow the rest of the app.

## Phase 7 (2026-12-20)
Notifications, smart alerts, reminders. See docs/12_NOTIFICATION_SYSTEM.md.
### Files
Backend: `utils/notificationTypes.js`, `models/{Notification,NotificationSettings,Reminder}.js`, `services/{notificationService,reminderService}.js`, `jobs/reminderJob.js`, `controllers/notificationController.js`, `routes/{notificationRoutes,reminderRoutes}.js`, `validators/notificationValidators.js`; hooks in `syncService` (`afterInsert`), `applicationService`, `resumeService`, `roadmapService`; env `ALERT_*`, `REMINDER_CRON`, `EVENT_ALERT_HOURS`, `DEADLINE_ALERT_HOURS`.
Frontend: `context/NotificationContext.jsx`, `components/NotificationBell.jsx`, `components/notifications/*`, `pages/Notifications.jsx`, Dashboard upcoming events merge reminders.
### Decisions
- `notify()` never throws; unique `(user, dedupeKey)` makes alerts idempotent.
- Alerts use the deterministic recommendation score; unknown fit never alerts.
- Links must be internal (start with `/`).
- Tests set `bufferCommands=false` so unmocked models fail fast.

## Phase 8 (2026-12-20)
Analytics and dashboard enhancements. See docs/21_ANALYTICS.md.
### Files
Backend: `services/{analyticsEngine,analyticsService}.js`, `controllers/analyticsController.js`, `routes/analyticsRoutes.js` (mounted at `/api/analytics`), `tests/analytics.test.js`.
Frontend: `pages/Analytics.jsx` (lazy route `/analytics`, sidebar item), `components/analytics/{charts.jsx,StatTile.jsx,useAnalytics.js}`, `api/index.js` (`analyticsApi`), Dashboard tiles.
### Decisions
- One endpoint, pure engine + thin service; reuses `countDemand`, `rankInternships`, `matchDistribution`, `groupByCategory` so numbers agree with the other pages.
- No new collections; nothing cached.
- The hook and tile avoid importing Recharts so the Dashboard bundle stays small.
- Charts print values and carry text summaries (not colour-only).

## Phase 9 (2026-12-20)
Security review, docs, deployment. See docs/22_SECURITY_REVIEW.md, FINAL_REPORT.md.
### Files
Backend: `middleware/{queryGuard,rateLimits}.js`; `app.js` (limiters, query guard, optional static serving); `config/env.js` (`rateLimit`, `trustProxy`, `serveClient`, `clientDist`); `.env.example`; tests `security.test.js`, `integration/phases4to8.integration.test.js`, fake Internship `countDocuments`.
Frontend: `public/theme-init.js`, `index.html` (no inline script).
Docs: 13_REMINDER_SYSTEM, 15, 17, 18, 20, 22; analytics doc renamed to 21; README, FINAL_REPORT, BUG_TRACKER.
### Decisions
- One origin in production (`SERVE_CLIENT=true`) instead of cross-site cookies.
- Reject array/object query values globally (400) rather than patch each service.
- Honest labelling: DB integration tests written but unrun; deployment steps unexercised.

## Follow-up 2026-12-28
See FOLLOWUP_REPORT.md section B for the file list. Key decisions: classify Gemini errors by Google's error body (invalid key = HTTP 400); IST calendar-day notifications reconciled to a pure plan (`planEvents`); dates stored as UTC instants and interpreted/formatted in Asia/Kolkata; dev clock via `npm run job:events -- --now`.
