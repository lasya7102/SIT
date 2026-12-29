# 18 Deployment Guide

> The deployment steps below were written from the code and standard hosting behaviour. **Nothing has been deployed by the author**; test on a free tier first.

## Recommended: one service, one URL
Express can serve the built React app, so there is no CORS and no cross-site cookie problem.

1. **Database**: MongoDB Atlas free cluster. Create a database user, allow the host's IPs (or `0.0.0.0/0` for a student demo), copy the connection string.
2. **Build the frontend**: `cd frontend && npm ci && npm run build` (creates `frontend/dist`).
3. **Backend environment** (host dashboard, never committed):
```
NODE_ENV=production
PORT=<given by the host>
MONGODB_URI=<Atlas string>
JWT_SECRET=<openssl rand -hex 32>
CLIENT_URL=https://your-app.example.com
SERVE_CLIENT=true
TRUST_PROXY=1
INDIANAPI_KEY=...
GEMINI_API_KEY=...        # optional
```
4. **Start**: `cd backend && npm ci --omit=dev && npm start`. On Render/Railway use build command `cd frontend && npm ci && npm run build && cd ../backend && npm ci --omit=dev` and start command `cd backend && npm start`.
5. **First admin**: register in the app, then run `npm run make-admin -- you@example.com` against the production `MONGODB_URI` (host shell or locally with that variable), log in again.
6. Trigger the first sync from the admin screen. The cron then runs every 12 h.

## Things that must be true in production
- `NODE_ENV=production` (secure cookies, generic 500 messages). Serve over **HTTPS**, otherwise the secure cookie is never sent.
- `TRUST_PROXY=1` behind one proxy, so rate limits are per visitor, not per proxy.
- The server must stay running for the **cron jobs** (sync, reminders). Serverless or sleeping free tiers (idle spin-down) will miss them: use an always-on instance, or accept late reminders.
- `UPLOAD_DIR` must be a **persistent disk**. Free tiers with ephemeral disks lose uploaded resumes (the extracted skills in MongoDB survive, but the PDF download breaks).
- Run **one** instance. Cron jobs are in-process; two instances would run every job twice (the sync lock and unique notification keys prevent damage but waste API credits).

## Alternative: separate frontend and API
Possible, but the frontend calls a relative `/api`, so the static host must **proxy** `/api/*` to the backend (Vercel `rewrites`, Netlify `_redirects` with status 200). Without a proxy the code needs a configurable API base URL (not built). Cross-site cookies (`SameSite=None; Secure`) are blocked by some browsers, which is why the single-service route is recommended.

## Checklist before sharing the link
- [ ] `GET /api/health` returns success
- [ ] Register, log in, refresh the page: still logged in
- [ ] Upload a PDF resume and see skills
- [ ] Admin sync fills All Internships
- [ ] `npm audit --omit=dev` shows 0 vulnerabilities in both folders (it did at the time of writing)
- [ ] `.env` is not in git; the IndianAPI and Gemini keys are rotated if ever exposed
- [ ] MongoDB backups enabled (Atlas has them on paid tiers; otherwise `mongodump`)
