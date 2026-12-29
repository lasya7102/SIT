# Smart Internship Tracker

MERN app for discovering, matching and tracking internship applications.

- Real internship listings from **IndianAPI** (no seed or fake data: the database starts empty)
- PDF **resume parsing** -> skills
- Deterministic **match %** and **skill gap** per listing and role
- **Application tracking** (Saved, Applied, OA Pending, Shortlisted, Interview, Selected, Rejected) with history
- **Gemini** learning roadmaps (AI writes the plan only; it never scores anything)
- **Notifications, smart alerts and reminders**
- **Analytics** dashboard (Recharts), dark/light mode

## Run it (development)
You need Node 20+ and MongoDB (local or Atlas).
```bash
cd backend
cp .env.example .env     # set JWT_SECRET (32+ chars), MONGODB_URI, INDIANAPI_KEY, optionally GEMINI_API_KEY
npm install
npm run dev              # http://localhost:5000

cd ../frontend           # second terminal
npm install
npm run dev              # http://localhost:5173
```
Then: register, `cd backend && npm run make-admin -- you@example.com`, log in again, press **Sync now** on All Internships, upload your resume.

## Test it
```bash
cd backend && npm test                                   # 342 tests, in-memory fakes
MONGO_TEST_URI=mongodb://127.0.0.1:27017/sit-test npm test   # also the real-database tests (WIPES that database)
cd frontend && npm run build
```

## Read next
| File | What |
|---|---|
| `FINAL_REPORT.md` | feature completion report, API list, schema summary, test results, limitations |
| `PROJECT_STATUS.md` | where the project stands, commands, next steps |
| `docs/` | one file per feature (01-22), including testing, debugging, deployment, security and interview prep |
| `IMPLEMENTATION_LOG.md`, `BUG_TRACKER.md` | history and bugs |
