# 12 Notification System and Reminders (Phase 7)

## Purpose
Tell the student about things that matter, in the app (bell + page): new matching internships, deadlines, assessment and interview heads-ups, status changes, resume analysis, roadmaps and their own reminders. In-app only (no email/push yet).

## Notification types
NEW_MATCH, HIGH_MATCH, DEADLINE, OA_REMINDER, INTERVIEW_REMINDER, STATUS_UPDATE, RESUME_ANALYZED, ROADMAP_UPDATE, REMINDER (follow-up / preparation). Each can be switched off per student (`NotificationSettings.disabledTypes`). Turning a type off stops new ones; existing ones stay.

## No duplicates
Every notification has a `dedupeKey` and the database has a unique index on `(user, dedupeKey)`. A repeated event hits the index (E11000) and is ignored. Keys:
| Event | Key |
|---|---|
| New/high match | `match:<internshipId>` |
| Status change | `status:<applicationId>:<history length>` (each real change once) |
| Reminder due | `reminder:<id>:<dueAt ms>` (editing the time = a new event) |
| Assessment / interview heads-up | `oa:<appId>:<date ms>` / `interview:<appId>:<date ms>` |
| Saved internship deadline | `deadline:<internshipId>` |
| Resume / roadmap | `resume:<resumeId>` / `roadmap:<id>:<generatedAt ms>` |
`notify()` never throws: a failed notification is logged and never breaks the status change, upload, roadmap or sync that caused it. Notifications delete themselves after 90 days (TTL index).

## Smart alerts (after each synchronization)
```mermaid
flowchart LR
  S[Sync inserts internships] --> I[insertedIds]
  I --> L[Load ACTIVE new internships + all active resumes]
  L --> M[scoreInternship per student: same engine as Recommended]
  M --> T{match >= student's threshold?}
  T -- no / unknown fit --> X[skip]
  T -- yes --> H{>= high threshold?}
  H -- yes --> HM[HIGH_MATCH]
  H -- no --> NM[NEW_MATCH]
  HM --> C[best N per student]
  NM --> C
  C --> D[insertMany, duplicates ignored]
```
- Thresholds: `ALERT_MATCH_THRESHOLD` (default 60), `ALERT_HIGH_MATCH_THRESHOLD` (80); a student can set their own threshold (25-100). If HIGH_MATCH is off but NEW_MATCH is on, a high match is still sent as NEW_MATCH.
- Internships with no known required skills never alert (fit unknown).
- `ALERT_MAX_PER_RUN` (default 10) caps one student's alerts per sync, best matches first, so the very first sync (everything is new) cannot flood the bell.
- Hooked into `syncService` through `deps.afterInsert`; an alert failure never fails the sync. Works for cron and manual syncs.

## Reminders
Student-created: title, kind (OA, Interview, Application deadline, Follow-up email, Preparation), date and time, notes, optional link to one of their applications (ownership checked). Create, edit, complete / reopen, delete. Editing the due time re-arms the reminder.
Cron (`jobs/reminderJob.js`, `REMINDER_CRON`, default every 5 minutes, also once at startup):
1. `processDue`: reminders not completed, not yet notified, due now or earlier -> one notification (kind mapped: OA -> OA_REMINDER, Interview -> INTERVIEW_REMINDER, Deadline -> DEADLINE, others -> REMINDER) and `notifiedAt` set. If the student turned the type off the reminder is still marked so it is not retried forever. A crash between notify and mark is safe (the key blocks a second notification).
2. `scanUpcomingEvents`: deadlines of internships the student **saved but did not apply to** within `DEADLINE_ALERT_HOURS` (48).
3. `eventNotificationService.scanEvents`: assessment / assignment / interview dates become **"today" / "tomorrow" notifications by IST calendar day** (not a rolling 24 h). Dedupe key `eventType:applicationId:ISTdate:period`; unread notifications for rescheduled, cleared, past or deleted events are removed; read ones stay as history. Notification `meta` holds applicationId, eventType, eventAt, period, company, role. The same sync also runs right after a student saves a date. See docs/23.
Resolution is the cron interval (5 minutes), so a reminder can arrive up to 5 minutes late.

## Status-update notifications
Created in `applicationService` for every real status change (not for plain saving). OA Pending / Interview messages remind the student to add the date so the heads-up can fire.

## API (login required, everything scoped to `req.user`)
| Endpoint | |
|---|---|
| `GET /api/notifications?page&limit&unread=true` | list + `unreadCount` |
| `GET /api/notifications/unread-count` | bell badge (polled every 60 s while the tab is visible) |
| `PATCH /api/notifications/:id/read`, `POST /read-all` | mark read |
| `DELETE /api/notifications/:id`, `DELETE /api/notifications` | delete one / all of mine |
| `GET/PUT /api/notifications/preferences` | `{types:[{type,label,enabled}], matchThreshold}`; PUT `{enabled:{TYPE:bool}, matchThreshold: 25..100 or null}` |
| `GET/POST /api/reminders`, `PATCH/DELETE /api/reminders/:id` | reminders (`status=upcoming|overdue|completed|all`) |
Someone else's id answers 404 and changes nothing.

## Frontend
`context/NotificationContext.jsx` (count + polling + refresh after changes), `components/NotificationBell.jsx` (badge, 8 recent, mark read, mark all, delete, View all), `pages/Notifications.jsx` with tabs Notifications / Reminders / Preferences (`/notifications?tab=`), Dashboard "Upcoming events" merges reminders and application dates.

## Data
`Notification` (user, type, title, message, link [in-app path only], readAt, dedupeKey), `NotificationSettings` (user, disabledTypes, matchThreshold), `Reminder` (user, title, type, dueAt, notes, application, completed, notifiedAt).

## Testing
`notifications.test.js`, `reminders.test.js`, hooks in `applications`, `resume`, `skills.http`, `syncService` tests. See 16_TESTING_GUIDE.md.

## Limits
In-app only; polling (no live push), so a new notification appears within a minute unless the student acts in the app. Alert scoring loads all active resumes in memory per sync (capped at 20000). The cron runs inside the web server process: with several server instances the keys keep it correct but each does the work.
