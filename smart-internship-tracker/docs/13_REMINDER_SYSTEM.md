# 13 Reminder System (Phase 7)

Notifications are explained in `12_NOTIFICATION_SYSTEM.md`; this file is only about **reminders** and the background job that runs them.

## Purpose
Students create their own reminders (follow-up email, prepare for an interview...) and the app also warns them about dates they already entered (assessment, interview, deadline). Everything arrives as an in-app notification.

## Frontend
`pages/Notifications.jsx` (tab *Reminders*) with `components/notifications/RemindersPanel.jsx`: list (upcoming / overdue / completed), create and edit form, complete/reopen, delete. The Dashboard card "Upcoming events" merges application dates with the next 5 reminders.

## Backend
| File | Role |
|---|---|
| `models/Reminder.js` | user, title, type, dueAt, notes, optional application link, completed, notifiedAt |
| `services/reminderService.js` | create/update/remove/list (always filtered by the logged-in student) + `processDue` + `scanUpcomingEvents` |
| `jobs/reminderJob.js` | node-cron schedule that calls the two functions above (also once at startup) |
| `controllers/notificationController.js`, `routes/reminderRoutes.js`, `validators/notificationValidators.js` | HTTP layer |

## API (login required)
`GET /api/reminders?status=upcoming|overdue|completed|all`, `POST /api/reminders`, `PATCH /api/reminders/:id`, `DELETE /api/reminders/:id`. Another student's id returns 404.

## Data flow
```mermaid
flowchart TD
  C[node-cron every REMINDER_CRON] --> D[processDue]
  C --> U[scanUpcomingEvents]
  D -->|completed=false, notifiedAt=null, dueAt <= now| R[(Reminder)]
  D --> N[notify: unique user + dedupeKey]
  D -->|set notifiedAt| R
  U -->|assessment / assignment / interview date: IST today or tomorrow (eventNotificationService)| A[(Application)]
  U -->|saved listing deadline within DEADLINE_ALERT_HOURS| A
  U --> N
  N --> DB[(Notification)]
  B[Bell polls every 60 s] --> DB
```

## Important rules
- Editing the due time clears `notifiedAt`, so the reminder fires again at the new time.
- Completed reminders never fire.
- The notification key contains the reminder id and due time, so even if the server crashes between "notify" and "mark", the student is never notified twice.
- If the student turned the reminder type off, the reminder is still marked processed (no endless retries).
- Deadline warnings only apply to internships the student **saved but did not apply to**.

## Error handling
`notify()` never throws; the job logs errors and keeps running. Invalid dates/titles are rejected with 400 and field messages.

## Testing
`tests/reminders.test.js` (17 tests) calls `processDue` and `scanUpcomingEvents` directly with fake data and clocks. **The schedule itself (node-cron firing in real time) has never been observed**; see the manual checklist in `16_TESTING_GUIDE.md`.

## Limits
Delivery resolution = cron interval (default 5 minutes). In-app only: no email or push.
