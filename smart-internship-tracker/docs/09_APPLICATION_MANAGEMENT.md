# 09 Application Management (Phase 5)

## Purpose
Let a student keep every internship they care about in one pipeline: **Save** it (a bookmark), or jump straight to any stage (**Applied, OA Pending, Shortlisted, Interview, Selected, Rejected**), add dates and notes, and see a timestamped history.

## Key rules
- **One record per student and internship.** Enforced twice: the service looks for an existing record first, and the database has a unique index on `(user, internship)`. If two requests race, the second hits the index (E11000) and loads the first one's record instead of creating a duplicate.
- **Saved is not applied.** A saved internship is an `Application` row with status `SAVED` and `appliedAt = null`. The Dashboard counts it under "saved", not "applied", and the bookmark disappears once it becomes a real application.
- **Save never downgrades.** Saving something already at INTERVIEW changes nothing.
- **No forced order.** Any of the six statuses can be chosen first or at any time. Choosing the current status again is a no-op (no fake history entry).
- **Application status and listing availability are separate.** `Application.status` is yours; `Internship.status` (ACTIVE/EXPIRED/STALE/INACTIVE) is the listing's. An expired listing can still have a live application; the card shows a "Listing expired" badge next to your status.
- **Ownership.** The student comes from the login cookie (`req.user`). A `user` field in a request body is ignored. Another student's record answers 404.
- **History.** Every change appends `{from, to, at}`. `appliedAt` is set the first time the record leaves SAVED and is not overwritten later (it can be edited by hand).

## Database: `Application`
| Field | Notes |
|---|---|
| user, internship | ObjectIds; unique together |
| status | SAVED, APPLIED, OA_PENDING, SHORTLISTED, INTERVIEW, SELECTED, REJECTED |
| statusChangedAt, appliedAt | dates (`appliedAt` null while only saved) |
| assessmentDate, interviewDate | optional dates (with time) |
| notes | text, max 2000 |
| history[] | `{from, to, at}` |

## API (all require login)
| Method and path | What it does |
|---|---|
| `PUT /api/applications/internship/:internshipId/save` | Save (idempotent, never downgrades). 201 created / 200 already tracked |
| `PUT /api/applications/internship/:internshipId/status` `{status}` | Create-or-update with one of the six statuses (`SAVED` is rejected: 400) |
| `PATCH /api/applications/:id` | `assessmentDate`, `interviewDate`, `appliedAt` (ISO date or `null` to clear), `notes` |
| `DELETE /api/applications/:id` | Unsave or remove from tracker (history and notes go with it) |
| `GET /api/applications` | Management list. Query: `status`, `search`, `company`, `role`, `sort` (recent/oldest/applied/company), `page`, `limit`. Returns `items, total, counts, companies` (counts ignore search/filters so tabs stay accurate) |
| `GET /api/applications/statuses` | `{ internshipId: {id, status} }` so every card shows the right button with one request |
| `GET /api/applications/stats` | Dashboard: counts per status, `applied`, and the next 5 assessment/interview dates from today on |
Errors: 400 bad id / status / date / notes too long, 404 unknown internship or someone else's record, 401 not logged in.

## Data flow
```mermaid
sequenceDiagram
  participant Card as StatusMenu (card / detail)
  participant Ctx as ApplicationsContext
  participant API as /api/applications
  participant DB as Application
  Card->>Ctx: setStatus(internshipId, "SHORTLISTED")
  Ctx->>API: PUT /internship/:id/status
  API->>DB: findOne(user, internship)
  alt none
    API->>DB: create (unique index guards races)
  else exists
    API->>DB: push history, update status
  end
  API-->>Ctx: application
  Ctx->>Ctx: update map, version++
  Note over Ctx: Dashboard and Management reload when version changes
```

## Frontend
- `context/ApplicationsContext.jsx`: the status map, busy flag, `save / setStatus / remove`, toasts for failures (a failed change leaves the UI as it was).
- `components/applications/StatusMenu.jsx`: bookmark + status dropdown (Escape / outside click close, current status ticked, "Remove" with a confirm for real applications). Used on All Internships and Recommended cards (through `InternshipCard`) and the detail page.
- `pages/InternshipManagement.jsx`: tabs All, Saved, Applied, OA Pending, Shortlisted, Interview, Selected, Rejected with counts; search, role, company, sort; URL holds the state.
- `components/applications/ApplicationCard.jsx`: company, role, location, stipend, application date, status, link, assessment and interview dates, notes, edit form, history.
- Dashboard: Application overview (counts link to the tabs) and Upcoming events (dates you entered).

## Not in this phase
"Generate a notification on status change" (spec item 7) waits for the notification system in Phase 7; the history is already recorded so nothing is lost. Reminders for the dates are also Phase 7.

## Testing
`tests/applications.test.js` (29 tests, in-memory fake model that enforces the unique pair): save vs apply, no downgrade, direct jumps, history, same-status no-op, simultaneous requests, ownership (404), ignored body user id, validation, expired listing, filters/sorting, stats. See 16_TESTING_GUIDE.md.

## Limits
Listing, filtering and sorting happen in memory over at most 2000 of a student's records (fine for a person, not for bulk data). Timestamps shown in the browser's local time zone.

## Follow-up (Dec 2026): three independent event dates, India time

- Application has `assessmentDate`, `assignmentDate` (new), `interviewDate`, each nullable. Old records without `assignmentDate` read as "Not scheduled".
- `PATCH /api/applications/:id` accepts any subset of `{ assessmentDate, assignmentDate, interviewDate, appliedAt, notes }`; `null` clears. It now returns the application **with its listing** (company, role, duration, skills, deadline) so the card updates without another request.
- **Root cause of the wrong dates**: the frontend formatted with the browser's time zone, sent zone-less `datetime-local` text through `new Date()` (browser zone), stored date-only values as UTC midnight, and the dashboard computed "today" in the *server's* zone. Fix: dates are stored as UTC instants, interpreted and formatted in `Asia/Kolkata` everywhere (`backend/src/utils/istTime.js`, `frontend/src/utils-datetime.js`). A value without a zone means IST; a date-only value means IST midnight.
- Dashboard "upcoming" includes assignments and starts at 00:00 IST.
