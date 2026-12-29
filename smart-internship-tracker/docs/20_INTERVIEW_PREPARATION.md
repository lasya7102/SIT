# 20 Interview Preparation

Questions a placement panel can ask about this project, with answers that match the real code. Say "not tested against X" when that is the truth: it scores better than bluffing.

## 30-second pitch
"Smart Internship Tracker pulls real internship listings from IndianAPI into MongoDB, reads my PDF resume, scores every listing against my skills with a deterministic formula, shows the skills I am missing for each role, lets me track each application through its stages, and warns me about deadlines and interviews. Gemini is used only to write a learning roadmap for the missing skills, never for scoring."

## Architecture
- **Why MERN with plain JavaScript?** The brief; one language end to end, simple to explain.
- **Folder layout?** `routes -> controllers -> services -> models`: routes validate and authorize, controllers are 1-3 lines, services hold the rules, models define schema and indexes (`docs/15`).
- **How does login work?** bcrypt hash, JWT with only the user id in an HTTP-only cookie, `protect` middleware loads `req.user`; the user id is never taken from the request body (`docs/05`).
- **Why a cookie, not localStorage?** JavaScript cannot read an HTTP-only cookie, so an XSS bug cannot steal the token. Cost: need CORS credentials/SameSite thinking (and CSRF awareness).

## Data and sync
- **No seed data?** Correct: the DB starts empty; only the real API fills it. Empty states are designed.
- **How do you avoid duplicates?** Each listing gets a `sourceKey` (source id, or a hash of company+title+location) with a unique index; sync upserts.
- **Listing disappeared from the API?** It becomes STALE after 7 days without being returned (hidden by default, shown on request); EXPIRED only when its deadline has passed; nothing is deleted. An empty API response is not trusted (so one bad day cannot expire everything).
- **Two syncs at once?** A DB lock document with a timeout; the second request gets 409.
- **IndianAPI has no skills field. What did you do?** Extracted skills from the description with an alias dictionary (`utils/skills.js`) so the same spelling is used for resumes and listings.

## Recommendation engine
- **Formula?** `percent = matched required skills / required skills x 100`, with implications (MySQL satisfies SQL). Listings with no detectable skills are "Unknown", not 0%.
- **Why not ask the AI?** Non-deterministic, not explainable, costs quota. Same input must give the same number; it is unit tested.
- **Complexity?** O(listings x skills) per request, computed on demand (cap 5000 listings), nothing cached, so a new resume is reflected immediately.

## Applications
- **Why one collection for Saved and Applied?** A bookmark and an application are the same relationship at different stages; unique index `(user, internship)` makes duplicates impossible, even under a double click race (E11000 is caught and the existing record is loaded).
- **History?** Each change pushes `{from,to,at}`; choosing the same status again is a no-op, so history has no fake entries.

## Skills and Gemini
- **Gap calculation?** Demand = how many ACTIVE listings (for a role chosen by title keywords) require each skill; gap = the top 15 demanded skills the student lacks; coverage = share held.
- **How do you stop the AI making things up?** The prompt contains only our computed skill names; the answer must be JSON that covers exactly those skills, with no URLs, weeks clamped 1-12; one retry; otherwise a clear error.

## Notifications and jobs
- **Idempotency?** Unique `(user, dedupeKey)`: repeating a sync or a cron tick cannot duplicate a notification.
- **Why can alerts not flood the user after the first sync?** Per-student cap per run, best matches first.
- **What if the server is down at the reminder time?** The next tick sends it (`dueAt <= now and notifiedAt = null`).
- **Limitations?** In-process cron: one instance only; in-app notifications only.

## Security (docs/22)
- Rate limits, helmet, validators, query guard against array/operator injection, allow-listed profile fields, ownership checks, PDF magic-number check, plain-text rendering of external data, 0 production vulnerabilities in `npm audit`.
- **Honest gaps:** no email verification/password reset, sessions cannot be revoked before expiry, no CSRF token (relies on SameSite + CORS origin).

## Testing
- **What did you test?** 342 automated tests with in-memory fakes, plus mutation checks (break the code on purpose and see a test fail), plus mocked-API browser checks of every page.
- **What did you NOT test?** Real MongoDB, live IndianAPI, real Gemini, and cron timing in real time (the sandbox had none of them). Integration tests for the database exist and are skipped unless `MONGO_TEST_URI` is set.
- **Biggest lesson?** The first version of the race-condition test passed even with the fix removed; I rewrote it until it failed without the fix. A test that cannot fail proves nothing.

## "What would you improve?"
Email verification and password reset, refresh/revocable sessions, websocket/email notifications, a queue (BullMQ) instead of in-process cron, caching match scores per resume, OCR for scanned PDFs, CI pipeline, request logging and monitoring.
