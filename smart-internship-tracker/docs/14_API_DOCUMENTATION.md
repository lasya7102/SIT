# 14 API Documentation (Phases 1-3)

All responses: `{ success, message, data }`; errors `{ success:false, message, details? }`. Auth = HTTP-only cookie `token`.

## Auth / profile (see 05_AUTHENTICATION_FLOW.md)
`POST /api/auth/register|login|logout`, `GET /api/auth/me`, `PUT /api/auth/change-password`, `GET|PUT /api/profile`.

## Internships (login required)
### GET /api/internships
| Query | Meaning |
|---|---|
| `search` | text in title, company, location or skills |
| `role`, `company`, `location` | contains, case-insensitive |
| `workMode` | REMOTE / HYBRID / ONSITE |
| `minStipend`, `maxStipend` | monthly INR; listings with unknown stipend are excluded when used |
| `paid` | `true` / `false` |
| `skills` | comma list; listing must require **all**; names are normalized (`reactjs` -> React) |
| `minDuration`, `maxDuration` | months |
| `postedWithin` | days |
| `includeStale` | `true` to also show STALE listings (default: ACTIVE only) |
| `sort` | `recent` (default), `stipendHigh`, `stipendLow`, `company`, `deadline` (the three nullable ones hide listings without that value) |
| `page`, `limit` | default 1 / 12, max limit 50 |
Returns `{ items, total, page, limit, totalPages }`.
### GET /api/internships/meta
`{ total, active, companies[], locations[], lastSync }` for dropdowns and the "last synced" label.
### GET /api/internships/:id
Full listing (descriptions included). 404 if unknown, 400 if the id is malformed.

## Resumes (login required)
See 07_RESUME_PARSING.md: `POST/GET /api/resumes`, `PUT /api/resumes/active/skills`, `POST /api/resumes/active/skills/reset`, `POST /api/resumes/:id/activate`, `GET /api/resumes/:id/file`, `DELETE /api/resumes/:id`.

## Recommendations (login required)
See 08_RECOMMENDATION_ENGINE.md: `GET /api/recommendations` (match %, filters, `minMatch`, `distribution`) and `GET /api/recommendations/internship/:id`.

## Applications (login required)
See 09_APPLICATION_MANAGEMENT.md: `GET /api/applications`, `/statuses`, `/stats`; `PUT /api/applications/internship/:id/save`, `PUT .../status`; `PATCH /api/applications/:id`; `DELETE /api/applications/:id`.

## Skills and roadmaps (login required)
See 10_SKILL_ANALYSIS.md and 11_GEMINI_INTEGRATION.md: `GET /api/skills/{meta,overview,demand,gap,roadmap}`, `POST /api/skills/roadmap`, `PATCH /api/skills/roadmap/:id/progress`.

## Notifications and reminders (login required)
See 12_NOTIFICATION_SYSTEM.md: `/api/notifications` (list, unread-count, read, read-all, delete, preferences) and `/api/reminders` (CRUD).

## Analytics (login required)
See 21_ANALYTICS.md: `GET /api/analytics` returns summary counts and the data for the five charts.

## Admin (role = admin)
See 06_INTERNSHIP_SYNC_FLOW.md.

## Follow-up (Dec 2026)
- `PATCH /api/applications/:id` accepts `assessmentDate`, `assignmentDate`, `interviewDate`, `appliedAt`, `notes`; returns the application with `listing`.
- `POST /api/admin/gemini/test` (admin): minimal Gemini connectivity check.
- Error bodies may include `code` (for example `AI_QUOTA_EXCEEDED`). Notifications of event types include `meta`. See `FOLLOWUP_REPORT.md` section E.
