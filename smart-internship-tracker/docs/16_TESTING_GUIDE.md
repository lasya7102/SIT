# 16 Testing Guide (Phase 1)

| What | How | Result when written (2026-12-16) |
|---|---|---|
| Backend unit/API tests | `cd backend && npm test` | Phase 9: 343 passed, 15 skipped (security 36; analytics 16; auth 27, Phase 2 69, Phase 3 32, Phase 4 31, Phase 5 34, Phase 6 59, Phase 7: notifications 22, reminders 17) |
| Real-MongoDB tests (auth + sync, lock, idempotency) | `MONGO_TEST_URI=mongodb://127.0.0.1:27017/sit-test npm test` (wipes users in that DB) | **Not run** (no MongoDB in build sandbox) |
| Frontend build | `cd frontend && npm run build` | Succeeded |
| Browser (Playwright, API mocked as logged-out) | redirect to /login, theme toggle, theme persists after reload, empty-form validation messages | Passed |
| Browser, API mocked (Phase 2): All Internships cards, search, filters, sort, pagination, URL persistence after reload, clear, empty + error states, detail page escapes HTML, light/dark, mobile no horizontal scroll | Passed |
| Browser, API mocked (Phase 3): real PDFs uploaded through the UI; client validation (txt, 6 MB), server error toast, grouped skills, edit/add/remove/dedupe/save, reset, replace (old skills gone), history, delete, dark mode, mobile | Passed |
| Browser, API mocked (Phase 4; the mock re-implements the formula): Dashboard + Recommended + detail panel show 40 % / 60 % gap with matched and missing chips, order by match, 50%+ chip sends `minMatch=50`, editing skills recalculates, no-resume / nothing-synced / error states, dark mode, mobile no horizontal scroll, no page errors | Passed (after fixing a real bug: the Dashboard still had the placeholder and a missing `Sparkles` import crashed the page) |
| Mutation checks (Phase 4): floor instead of round; no skill-name normalisation | each made tests fail (1 and 2). Removing the "unknown last" guard changed nothing (equivalent mutant: null sorts below 0) |
| Browser, API mocked with a stateful fake server (Phase 5): Save and status menu on All Internships, Recommended and detail; save is not applied; saved -> applied updates the same record; direct jump to Shortlisted; failed change keeps the UI; Management tabs + counts, search/company/sort, empty tab and no-match states, edit dates + notes, history, remove with confirm, unsave; Dashboard counts + upcoming events; light/dark; mobile no horizontal scroll; no page errors | Passed |
| Mutation checks (Phase 5): no owner check on edit, appliedAt overwritten, history not recorded, same-status no-op removed, no duplicate-key recovery | each made at least 1 test fail. The first version of the race test did NOT catch the missing recovery (the two HTTP calls never overlapped); it now calls the service directly and does |
| Browser, API mocked (Phase 6): demand chart (Recharts bars + text label), low-sample notice, gap coverage/priority/have/missing, role selector -> URL + request, AI-not-configured and no-resume states (button disabled), loading text, failed generation message, roadmap order, plain-text rendering of `<img onerror>` (no script ran), mark/undo completed -> progress bar, regenerate keeps progress, Dashboard overview, light/dark, mobile, no page errors | Passed |
| Mutation checks (Phase 6): role filter ignored, ACTIVE filter dropped, missing-skill validation off, progress kept blindly, no owner check on progress, no retry, URLs accepted, demand double counting, coverage floor | all made tests fail; the coverage-floor one first survived (my examples were 33.3% and 25%), so a 2-of-3 = 67 test was added |
| Browser, API mocked (Phase 7): bell badge + dropdown, click marks read and navigates, mark all, delete, status change raises badge, Notifications page paging/unread filter/delete all, reminders (validation, create, overdue, edit, complete, delete), Dashboard reminder, preference switches + threshold validation + persistence, dark, mobile, no page errors | Passed |
| Mutation checks (Phase 7): preferences ignored, student threshold ignored, no per-run cap, boundary exclusive, no owner check (notifications, reminders), external links allowed, due ignores completed, edit does not re-arm, unbounded event window, constant status key, deadline alerts for all statuses | all made tests fail (the `<=` boundary one first survived; an exactly-at-threshold test was added). Alert for unknown-fit is an equivalent mutant |
| Cron timing in real life (Phase 7) | run backend, create a reminder 1 minute ahead, wait for `REMINDER_CRON` | **Not run** (logic tested by calling `processDue` / `scanUpcomingEvents` directly) |
| Browser, API mocked (Phase 8): Dashboard tiles, Analytics tiles (recommended shows a dash without a resume, not 0), 5 charts' data summaries, status links, empty states per chart, low-sample note, error state, dark, mobile no horizontal scroll, no page errors | Passed |
| Mutation checks (Phase 8): saved counted as applied, first history entry counted as an update, exclusive 50% threshold, month window off by one, no owner filter, non-ACTIVE listings included, applied includes saved, empty categories kept | all made tests fail. "Unknown fit counted as recommended" survives because it cannot change the result (unknown listings score 0) |
| Security probes (Phase 9) | `tests/security.test.js` (36): operator-object login, role escalation, forged/alg:none/expired tokens, cookie-only auth, admin 401/403, mass assignment, repeated/bracket query params on 8 list endpoints, bad ids on 14 routes, wrong body types, bad/oversized JSON, rate limiter 429, helmet headers, production error masking, Secure cookie, SERVE_CLIENT mode | Passed. Removing the query guard makes 5 fail |
| Browser, real Express serving the built app (Phase 9) | strict CSP: found an inline script blocked, moved it; afterwards saved dark theme applies and 0 CSP violations | Passed |
| Real-database tests (Phase 9) | `tests/integration/phases4to8.integration.test.js` (filters, unique indexes, race, notification dedupe + TTL index, reminders, analytics) | **Written, NOT run** (no MongoDB in the sandbox). Run with `MONGO_TEST_URI` |
| npm audit | `npm audit --omit=dev` in backend and frontend | 0 vulnerabilities (dev-only moderate advisories in Jest's `glob`) |
| **Real Gemini call** | `GEMINI_API_KEY` in `.env`, generate a roadmap on the Skills page | **Not run** (no key/network in the build sandbox; mocks only) |
| Logged-in UI, light-mode screens, responsiveness, real register/login in browser | manual | **Not done** |

## Manual checklist for you
1. Start MongoDB, backend and frontend. 2. Register; confirm you land on the empty dashboard. 3. Refresh: still logged in. 4. Toggle theme, refresh: persists. 5. Profile: save fields, refresh, values remain; try CGPA 11 (rejected). 6. Change password; log out; log in with new one. 7. Shrink the window below 1024px: sidebar becomes a drawer.

## Phase 2 manual checklist
1. Put your key in `backend/.env`; run `npm run probe:api` and confirm the fields match 06_INTERNSHIP_SYNC_FLOW.md (send me the output if not).
2. Start the backend: with an empty DB it syncs once automatically; check the log line `[sync:startup] ...`.
3. `npm run make-admin -- you@example.com`, reload, click **Sync now**.
4. Run it twice: the second run must show 0 inserted (no duplicates).
5. Try search/filters; open a card; click Apply.
6. Temporarily set a wrong key: the sync must FAIL and existing listings must stay ACTIVE.

## Phase 3 manual checklist
1. Register, open Dashboard: Resume and Current skills show empty states.
2. Upload your real resume PDF: skills appear grouped; compare with what is really on the resume and add anything missing under *Edit skills*.
3. Upload a `.docx` renamed to `.pdf`, a scanned/image PDF and a password PDF: each must show a clear error and keep your current resume.
4. Upload a second, different resume: the skill list must contain only the new resume's skills; the first appears under Profile > Previous resumes.
5. Make the old one active again, download it, delete it.
6. Log in as a second account: it must not see the first account's resume (and `/api/resumes/<id>/file` of the other account returns 404).

## Phase 4 manual checklist
1. With synced internships and your resume, open Recommended: percentages should match your own count of matched/required skills.
2. Edit your skills (add one an internship needs): its percentage rises right away.
3. Try the 50%+ chip, sort options and filters; reload the page, the state stays in the URL.
4. Open a listing: "How you match" shows the same numbers as the card.
5. Check a listing with no skills detected: "Match unavailable", ranked last.
6. A new account without a resume sees "Upload your resume" and no list.

## Phase 5 manual checklist
1. On All Internships click the bookmark on a card: Dashboard shows 1 saved, 0 applied; Internship Management > Saved lists it.
2. Use the Status menu to choose Applied: the bookmark disappears, the same item is now under Applied and no longer under Saved.
3. On another card choose Shortlisted directly (no Applied first): it works.
4. Edit details: add an interview date and a note; the Dashboard "Upcoming events" shows the date.
5. Open History: every change is listed with a time.
6. Open the same internship in two browser tabs and choose different statuses: still only one record in Management.
7. Wait for / pick an expired listing and mark it Applied: it stays tracked and shows "Listing expired" beside your status.
8. Log in as a second student: none of the first student's items appear.
9. Remove an application: it disappears everywhere; saving it again starts a fresh history.

## Phase 6 manual checklist
1. With synced internships and your resume open Skill Analysis: the chart counts match what you see on All Internships (check one skill by hand).
2. Pick Backend Developer: demand and gap change; the URL has `?role=BACKEND`.
3. Without `GEMINI_API_KEY`: the roadmap section explains it and the button is disabled.
4. Add your key, restart, Generate roadmap: skills in the plan are exactly your top missing skills. If you get a 404/400 message, set `GEMINI_MODEL`.
5. Mark skills completed, reload: progress stays. Regenerate: completed skills still in the plan stay ticked.
6. Dashboard "Skill improvement overview" shows the same coverage as the page for that role.
7. Edit your skills: coverage and missing list update.

## Phase 7 manual checklist
1. Fresh account: bell shows no badge; Notifications page shows the empty state.
2. Run a sync (or wait for cron) with a resume uploaded: a "New match" notification appears only for listings at or above your threshold; none for listings with unknown fit.
3. Upload a resume, change an application status, generate a roadmap: each adds one notification; repeating the same status change adds none.
4. Bell: click an item (marks read, opens its page), "Mark all read", delete one.
5. Reminders tab: add one 2 minutes ahead; within one cron tick (default 5 min) a notification appears and the reminder is marked sent. Editing the date re-arms it.
6. Preferences: switch a type off, raise the threshold, reload, confirm they persist.
7. A user must never see another user's notifications or reminders (try ids from a second account: expect 404).

## Phase 8 manual checklist
1. Empty database: Analytics shows zeros, a dash for Recommended, and empty states instead of charts.
2. After a sync + resume upload: Available equals the number of ACTIVE listings in All Internships; Recommended is at most that.
3. Save one internship and apply to another: Saved 1, Applied 1; status chart and this month's "Applications" bar update after you return to the page.
4. Change a status: this month's "Status updates" bar increases by one; repeating the same status changes nothing.
5. Edit your resume skills: skill distribution and match bands update.
6. Compare "Most demanded skills" with the Skill Analysis page (role = All): same order and counts (top 10).

## Follow-up (Dec 2026)
- Frontend tests now exist: `cd frontend && npm test` (Vitest, React Testing Library, jsdom).
- New backend suites: `istTime`, `eventNotifications`, `applicationEvents`. To simulate dates by hand use `npm run job:events -- --now "2026-12-29T08:00"` (see docs/23).
