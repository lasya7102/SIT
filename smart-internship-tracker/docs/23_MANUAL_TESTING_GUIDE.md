# 23. Manual testing guide (follow-up fixes)

Everything below runs on **your** computer. The automated tests use fakes; these steps are how you check the real
MongoDB, the real IndianAPI and the real Gemini. Commands assume a terminal opened in the project folder.

## A. Setup (steps 1-4)

1. **Start MongoDB**
   - Local install: `mongod` (or start the "MongoDB" service). Docker: `docker run -d -p 27017:27017 --name mongo mongo:7`.
   - Check: `mongosh --eval "db.runCommand({ ping: 1 })"` prints `ok: 1`.
2. **Configure the backend**: `cd backend && cp .env.example .env`, then fill in
   `JWT_SECRET` (any 32+ random characters), `MONGODB_URI`, `INDIANAPI_KEY`, `GEMINI_API_KEY`.
   Keep `GEMINI_MODEL=gemini-3.8-flash` unless the Gemini test (step 20) tells you otherwise.
   `.env` is ignored by git; never paste a key into chat, code or screenshots.
3. **Start the backend**: `npm install && npm run dev`. The first lines must say `IndianAPI key: set` and
   `Gemini key: set (model gemini-3.8-flash)`, then `MongoDB connected`.
4. **Start the frontend** (second terminal): `cd frontend && npm install && npm run dev`, open http://localhost:5173.
   Register an account. Make yourself admin: `cd backend && npm run make-admin -- you@example.com`, then log in again.

## B. Internships (steps 5-9)

5. **Test the IndianAPI connection**: `npm run probe:api` (uses 2 API requests).
   - It prints the item counts and the line `Title filter: HONOURED | NOT HONOURED | INCONCLUSIVE | UNKNOWN`.
   - `NOT HONOURED` is fine: the app does not depend on the filter, it recognises internships itself.
   - `401` = wrong key, `429` = rate limit (wait), `422` = the API rejected a parameter.
6. **Synchronize**: as admin open *All Internships* and press **Sync now** (or `POST /api/admin/sync`). Wait for the toast.
7. **Verify in MongoDB**: `mongosh smart-internship-tracker`
   - `db.internships.countDocuments()`
   - `db.internships.findOne({}, {title:1, jobTitle:1, company:1, sourceKey:1, stipendMin:1, durationMonths:1})`
   - No duplicates: `db.internships.aggregate([{$group:{_id:"$sourceKey",n:{$sum:1}}},{$match:{n:{$gt:1}}}])` returns nothing.
   - Run **Sync now** a second time: the count must not grow for the same listings.
8. **View listings**: cards show company, role, location, stipend. A listing without a stipend must say
   **Not disclosed**, never ₹0. Missing duration / deadline say **Not specified**. Open a card: description,
   responsibilities, skills, apply link.
9. **Search / filter / sort**: try the search box, each filter, and each sort. Only fields the data really has are used.

## C. Application events (steps 10-14, 18, 19, 25)

10. On a card press **Save** or choose a status such as *Applied*. Open **Internship Management**.
11. **Online assessment**: on the card press **Add** next to *Online Assessment*, pick a date and time, **Save**.
    Toast: `Assessment scheduled successfully.`
12. **Assignment**: same with *Assignment*. Toast: `Assignment scheduled successfully.`
13. **Interview**: same with *Interview*. Toast: `Interview schedule updated successfully.` appears when you change an existing one.
14. **Dates are stored correctly**: the times you typed are India time (IST). In mongosh:
    `db.applications.findOne({}, {assessmentDate:1, assignmentDate:1, interviewDate:1})`
    MongoDB shows UTC, which is **5 h 30 min earlier** than what you typed: 10:00 AM IST is `04:30:00Z`.
    The card must still show 10:00 AM.
18. **Edit** one event: only that event changes.
19. **Clear** one event: it becomes `Not scheduled`; the others stay.
25. **Refresh the browser**: everything is still there. Open the same account in another browser: same values.

## D. Notifications and the date simulator (steps 15-17)

The scheduled job runs every 5 minutes. To test without waiting for real days, **simulate the date** with the script;
it never changes your computer's clock and refuses to run when `NODE_ENV=production`.
Use a development database only.

Suppose today is 28 Dec 2026 and your interview is on 29 Dec 2026 11:00 AM IST.
15. **Tomorrow notification**: saving the date already creates it. You can also run
    `cd backend && npm run job:events -- --now "2026-12-28T09:00"`
    (a time without a zone means IST). The bell shows `Tomorrow you have an interview for <role> at <company>.`
    Preview without writing anything: add `--dry-run`.
16. **Today notification**: `npm run job:events -- --now "2026-12-29T08:00"`. The unread "tomorrow" notification is replaced
    by `Today you have an interview ...`. After the interview time (`--now "2026-12-29T12:00"`) the unread one disappears.
17. **Duplicate prevention**: run the same command 3 times. The output says `created: 1` once, then `created: 0`.
    In mongosh: `db.notifications.find({"meta.applicationId":{$exists:true}}, {dedupeKey:1, message:1})` shows one row per event.
    Midnight check: `--now "2026-12-28T23:59"` says *tomorrow* for an event at 00:30 on the 29th; `--now "2026-12-29T00:01"` says *today*.
    Reschedule the event in the UI and reload the bell: the outdated unread notification is gone. Clear the date: gone too.
    Mark one as read: the red unread count drops by one and survives a refresh.

## E. Gemini and roadmap (steps 20-23)

20. **Gemini connectivity** (one tiny request, before any roadmap): `npm run test:gemini`
    (or as admin `POST /api/admin/gemini/test`). Expected: `OK`. Any failure prints a code and advice:
    `AI_NOT_CONFIGURED` (no key), `AI_INVALID_KEY` (Google reports an invalid key as HTTP 400 "API key not valid"),
    `AI_UNSUPPORTED_MODEL` (404: change `GEMINI_MODEL`), `AI_QUOTA_EXCEEDED` (429), `AI_BILLING_REQUIRED`,
    `AI_NETWORK_ERROR`, `AI_TIMEOUT`, `AI_UNAVAILABLE`, `AI_INVALID_RESPONSE`.
21. **Resume**: Profile -> upload a PDF resume (or edit skills by hand).
22. **Generate a roadmap**: *Skill Analysis & Roadmap* -> choose a role -> **Generate roadmap**. It is built from your resume
    skills, the real listings' demand and your missing skills. In mongosh: `db.roadmaps.countDocuments()` is 1 for that role.
23. **Regenerate**: mark one skill completed, press **Regenerate**. Still one roadmap for that role; completed skills that remain
    in the new plan stay completed.

## F. Failure behaviour (step 24)

- Wrong Gemini key (change `GEMINI_API_KEY` to `abc`, restart): the page says
  `AI roadmap generation is temporarily unavailable. Please try again later.` Nothing technical on screen; the backend log shows
  `[gemini] AI_INVALID_KEY: ...` without the key. No roadmap is saved.
- Wrong IndianAPI key: **Sync now** reports a failed run; the listings page keeps showing the saved internships with
  `Showing previously fetched internships. New listings could not be loaded.` and `db.internships.countDocuments()` is unchanged.
- Backend stopped: pages show `Cannot reach the server. Please check your connection and try again.`

## G. Automated tests

- Backend: `cd backend && npm test`  (fake in-memory models; no MongoDB, no API keys needed)
- Frontend: `cd frontend && npm test`  (Vitest + React Testing Library)
- Real-database tests (need MongoDB): see `docs/16_TESTING_GUIDE.md`.
