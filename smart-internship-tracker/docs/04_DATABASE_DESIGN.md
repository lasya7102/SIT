# 04 Database Design (Phases 1-7)

```mermaid
erDiagram
  USER ||--o{ RESUME : "owns (one active)"
  USER ||--o{ SYNCRUN : "triggers (manual only)"
  USER ||--o{ APPLICATION : "tracks"
  USER ||--o{ ROADMAP : "one per role"
  USER ||--o{ NOTIFICATION : "receives"
  USER ||--o{ REMINDER : "creates"
  USER ||--o| NOTIFICATIONSETTINGS : "preferences"
  INTERNSHIP ||--o{ APPLICATION : "is tracked by"
  INTERNSHIP }o--|| SOURCE : "comes from IndianAPI"
  USER { string email UK  string passwordHash  string role  string college  number cgpa  array targetRoles }
  INTERNSHIP { string sourceKey UK  string fingerprint  string contentHash  string title  string company  array skills  number stipendMin  number stipendMax  string status  date lastSeenAt  date lastSyncedAt  date lastVerifiedAt }
  RESUME { objectId user  string originalName  string storedName  bool isActive  array extractedSkills  array skills  bool manuallyEdited  array education }
  APPLICATION { objectId user  objectId internship  string status  date statusChangedAt  date appliedAt  date assessmentDate  date interviewDate  string notes  array history }
  ROADMAP { objectId user  string role  array items  number totalWeeks  array completedSkills  object basedOn  string model  date generatedAt }
  NOTIFICATION { objectId user  string type  string title  string link  date readAt  string dedupeKey UK-per-user }
  REMINDER { objectId user  string title  string type  date dueAt  bool completed  date notifiedAt }
  NOTIFICATIONSETTINGS { objectId user UK  array disabledTypes  number matchThreshold }
  SYNCRUN { string trigger  string status  number inserted  number updated  number markedStale }
  SYNCLOCK { string _id  date lockedUntil }
```
Later phases add Application, SavedInternship, Reminder, Notification, Roadmap (not built yet).

## User
Unique `email` (index). `passwordHash` is `select:false`. `role` = `student` | `admin`.

## Internship (`models/Internship.js`)
| Field | Meaning |
|---|---|
| `sourceKey` (unique) | identity: `indianapi:<id>`, or `indianapi:fp:<hash>` when the API gives no id |
| `fingerprint` | hash of company+title+location; catches the same posting under a different id *within one sync batch* |
| `contentHash` | hash of the listing fields; differs => the listing was edited at the source |
| `skills` | canonical names from `utils/skills.js` (e.g. `Node.js`) |
| `stipendMin/Max` | INR per month. **`null` = not stated** (different from `0` = unpaid). `isPaid` is true/false/null |
| `status` | ACTIVE, EXPIRED, INACTIVE, STALE: availability of the *listing*, never of a student's application |
| `lastSeenAt` | last time the API returned it |
| `lastSyncedAt` | last time a sync run processed/changed the record |
| `lastVerifiedAt` | last time the source confirmed it as open |
| `missedSyncCount` | consecutive *trusted* runs where it was missing |

Indexes: unique `sourceKey`; `fingerprint`; `status`; `{status, postedAt}`; `{status, company}`; `skills`.

## Resume (`models/Resume.js`)
| Field | Meaning |
|---|---|
| `user` | owner; every query filters by it |
| `originalName` | display only. `storedName` = random `uuid.pdf` on disk under `UPLOAD_DIR/<userId>/` |
| `isActive` | partial **unique** index `{user}` where `isActive: true` => one active resume per student |
| `extractedSkills` / `skills` | parser result (never edited) / student's current list |
| `manuallyEdited` | true once the student edits `skills` |
| `education` | `[{degree, institution, years, line}]` |
| `text` | extracted text (max 60k chars), `select:false`, never sent to the client |
Indexes: `{user}` unique when active; `{user, createdAt:-1}`.

## SyncRun
One row per sync attempt: trigger (`cron`/`manual`/`startup`), status (`RUNNING`/`SUCCESS`/`PARTIAL`/`FAILED`), counts (fetched, kept, inserted, updated, unchanged, markedStale/Expired/Inactive, reactivated), `missingCheckSkipped`, `errorMessages`.

## SyncLock
Single document `_id: "internship-sync"` with `lockedUntil`. See flow doc.

## Application (`models/Application.js`, Phase 5)
One record per student and internship (unique index `user + internship`). `status` is SAVED (bookmark only) or one of six application stages; `history[]` holds `{from, to, at}`. Independent of `Internship.status`. See 09_APPLICATION_MANAGEMENT.md.

## Roadmap (`models/Roadmap.js`, Phase 6)
One per student and role (unique `user + role`). `items[]` (skill, why, topics, exercises, project, weeks, resources) in learning order; `completedSkills[]` is the progress. See 11_GEMINI_INTEGRATION.md.

## Notification, NotificationSettings, Reminder (Phase 7)
`Notification`: unique `(user, dedupeKey)`, TTL 90 days on `createdAt`. `NotificationSettings`: one row per student, created on first change. `Reminder`: indexes `(user, dueAt)` and `(completed, notifiedAt, dueAt)` for the cron query. See 12_NOTIFICATION_SYSTEM.md.
