# BUG TRACKER

| # | Bug | Root cause | Fix | Testing status |
|---|---|---|---|---|
| - | Numbered bugs found by tests/browser checks are listed per phase below. Anything you find in real use goes at the end. | | | |

## Notes from Phase 1 (not bugs, but unverified)
- Real MongoDB flows are untested (see PROJECT_STATUS.md). Report anything you hit here.

## Found and fixed during Phase 2
| # | Bug | Root cause | Fix | Testing status |
|---|---|---|---|---|
| 1 | Mongoose warning: `errors` is a reserved schema path | SyncRun field named `errors` | renamed to `errorMessages` | app loads without warning |
| 2 | Admin "start sync" detected an already-running sync via a 300 ms timer | quick hack | split `runSync` into `startSync` (takes lock, throws 409) + background `done` | `syncService.test.js` "startSync reports the lock failure" |
| 3 | express-rate-limit deprecation warning | default import | named import `{ rateLimit }` | app loads without warning |
| 4 | No search box on phones | top-bar search hidden below `md` | search input added to the page for small screens | browser check: visible at 390px, no horizontal scroll |

## Found and fixed during Phase 3
| # | Bug | Root cause | Fix | Testing status |
|---|---|---|---|---|
| 5 | Every upload test failed with a 422 "Could not read this PDF" | pdf.js loads its worker with a dynamic `import()`, which Jest's sandbox forbids without `--experimental-vm-modules` (plain Node worked) | test script runs Jest with that flag | all resume tests pass |
| 6 | Test file could not load `pdfkit` under Jest | pdfkit -> fontkit is ES-module only | PDFs generated in a child process (`pdfWorker.js`) | resume tests pass |
| 7 | Dashboard "Skill improvement" card wrapped to a second row | bottom grid had 2+1+1 columns of a 3-column layout | Skill improvement moved to its own full-width card | seen in browser screenshot |
| 8 | Skill-list test asserted a wrong expectation ("option C" is not a list item) | test bug, not code | assertion corrected | passes |

## Found and fixed during Phase 4
| # | Bug | Root cause | Fix | Testing status |
|---|---|---|---|---|
| 9 | Dashboard crashed (blank page, "Sparkles is not defined") | my edit replacing the placeholder with `<DashboardRecommendations />` had not been applied; the page still used the old placeholder whose icon import I had removed | placeholder replaced by the component | caught by browser test, passes now |

## Found and fixed during Phases 5-8
| # | Bug | Root cause | Fix | Testing status |
|---|---|---|---|---|
| 10 | Race test for duplicate applications passed even with the duplicate-key recovery removed | the two HTTP calls never overlapped, so the race never happened (a test that could not fail) | test now calls the service twice with `Promise.all` against a fake that enforces the unique index | mutation (recovery removed) now fails the test |
| 11 | Coverage rounding mutant survived (Phase 6) | my example values (33.3% / 25%) gave the same result either way | added a 2-of-3 = 67% case | mutant now caught |
| 12 | `roadmapService` SyntaxError: `result` declared twice (Phase 7) | variable name clash after adding the notification hook | renamed to `output` | suite passes |
| 13 | Match-threshold boundary mutant survived (Phase 7) | no test with a score exactly at the threshold | added exactly-at-threshold test | mutant now caught |
| 14 | Other suites hung or failed when the new Notification model was not mocked | Mongoose buffers queries for 10 s with no database | `tests/setup.js` sets `bufferCommands=false` (fail fast) and the fakes were added | all suites pass |
| 15 | Browser test false failures (Phase 7/8) | test-script issues: Playwright route order, strict-mode locators, a screenshot taken during a CSS colour transition made dark mode look broken | script fixes (not app bugs); waited for the transition | passes |

## Found and fixed during Phase 9 (security review)
| # | Bug | Root cause | Fix | Testing status |
|---|---|---|---|---|
| 16 | Repeated query parameters (`?search=a&search=b`) would crash list endpoints with a 500 | the value becomes an array and code calls `.trim()` on it | `middleware/queryGuard.js` rejects non-string query values with 400 | `security.test.js`; with the guard removed 5 tests fail |
| 17 | Only login was rate limited | original limiter covered one route | general API limiter + stricter auth limiter; `TRUST_PROXY` | limiter test (429) |
| 18 | With `SERVE_CLIENT=true` the browser blocked the inline theme script (CSP) | inline `<script>` in `index.html` vs helmet's `script-src 'self'` | moved to `public/theme-init.js` | real browser: saved dark theme applies, 0 CSP violations |
| 19 | Test fake for Internship had no `countDocuments`, so the list endpoint returned 500 in tests | fake incomplete (not an app bug) | method added | security suite passes |

## Open / unverified
- Everything touching a real MongoDB, live IndianAPI, real Gemini and real-time cron is unverified (no access in the build environment). `tests/integration/phases4to8.integration.test.js` was written for the database part but **has not been run**.

## Follow-up 2026-12-28
| ID | Bug | Root cause | Status |
|---|---|---|---|
| F-1 | Roadmap generation showed 'AI service unavailable' / setup text | invalid key reported as HTTP 400 and misclassified; thinking tokens could truncate JSON; technical text shown | Fixed + tested (mocked); live check pending |
| F-2 | Event dates/times wrong or off by a day | browser-zone formatting/parsing, UTC-midnight date-only values, server-zone 'today' | Fixed + tested |
| F-3 | No assignment date; management card lacked duration/skills/deadline | missing field and narrow projection | Fixed + tested |
| F-4 | Reminders used rolling 24 h; stale alerts after reschedule | timestamp-keyed dedupe, no cleanup | Fixed + tested |
| F-5 | CTC could appear as stipend; 429 never retried; job_title dropped | normalizer/client gaps | Fixed + tested |
| F-6 | Whether `title=intern` works at IndianAPI | unverified | OPEN: run `npm run probe:api` |
