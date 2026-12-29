# 06 Internship Sync Flow

## Purpose
Keep MongoDB in step with the external API without ever deleting history or being fooled by a bad API day.

## What IndianAPI actually provides (read from its documentation, 2026-12-16)
Only a **Jobs API**: `GET https://jobs.indianapi.in/jobs`, header `X-Api-Key`, query `limit` (and `title`, `company`, `location`... listed as "to be confirmed"). Fields: `id, title, company, about_company, job_description, job_title, job_type, location, experience, role_and_responsibility, education_and_skills, apply_link, posted_date`.
Consequences (all handled in code, none invented):
- It is a general jobs feed, so we **keep only items whose title/job_type contain "intern"** (`isInternship`).
- No stipend / duration / deadline / skills fields: we **parse them from the text** when explicitly stated, else store `null` and show "Not specified".
- No deadline => `EXPIRED` rarely triggers from this API. The logic exists for when a deadline is present.
- No "listing removed" signal and no per-listing lookup => absence from results is *not proof* of removal, so missing listings become **STALE**, not INACTIVE.
- No documented pagination: one request per search term with `limit`.
**Run `npm run probe:api` to compare the real response with these assumptions.**

## Files
`services/indianApiClient.js` (HTTP, retries) · `services/internshipNormalizer.js` (raw -> our shape) · `services/syncPlanner.js` (pure decision logic) · `services/syncService.js` (orchestration) · `services/syncLock.js` · `jobs/syncJob.js` (node-cron) · `controllers/adminController.js`.

```mermaid
flowchart TD
  T[cron / admin click / startup when DB empty] --> L{acquire DB lock}
  L -- held --> X[409 already running]
  L -- got it --> F[fetch each search term, retry 5xx/network x2]
  F --> N[normalize + drop non-internships]
  N --> TR{all requests OK and results non empty?}
  TR -- yes --> P1[plan with trustMissing=true]
  TR -- no --> P2[plan with trustMissing=false]
  P1 --> W[bulkWrite updates, insertMany new]
  P2 --> W
  W --> R[save SyncRun] --> U[release lock]
```

## Status rules (`syncPlanner.js`)
| Situation | Result |
|---|---|
| New listing | inserted ACTIVE |
| Returned again, same content | timestamps refreshed only |
| Returned again, content changed | fields updated |
| Returned, source says closed (`status`/`is_active`) | INACTIVE |
| Returned, deadline passed | EXPIRED |
| Not returned, deadline passed | EXPIRED (even if the API failed: it is only a date check) |
| Not returned for `SYNC_STALE_AFTER_DAYS` (default 7) on a trusted run | STALE |
| STALE / EXPIRED returns (deadline moved) | ACTIVE again |
| INACTIVE returns | stays INACTIVE (only an admin reactivates) |
| API failed / partial / empty result | **nothing is marked missing** |
Nothing is ever deleted. Posting age never expires a listing. Applications (Phase 5) will reference the internship by id, so they survive any status.

## Duplicates
Same `sourceKey` => same record (unique index). Same fingerprint inside one batch => inserted once. A repost under a *new id* on a later day will appear as a new listing (limitation).

## No overlap
`node-cron` `noOverlap` + a MongoDB lock document. `findOneAndUpdate` with `upsert` only matches a free/expired lock; if held, the upsert collides on `_id` (E11000) => "locked". A crashed run's lock expires after `SYNC_LOCK_TIMEOUT_MINUTES`.

## API
| Method | Path | Who |
|---|---|---|
| POST | /api/admin/sync | admin: start sync (202), 409 if running, 400 if no key |
| GET | /api/admin/sync/status | admin: `running`, last 10 runs, config |
| PATCH | /api/admin/internships/:id/status | admin: body `{status:"ACTIVE"|"INACTIVE"}` |
Make yourself admin: register, then `cd backend && npm run make-admin -- you@example.com`.

## Frontend
`SyncPanel` (last sync time; admin "Sync now" polls `/admin/sync/status` every 3 s until finished).

## Error handling
401 bad key, 422 bad params, 429 rate limit: no retry. 5xx/network/timeout: retry twice (1 s, 2 s). Non-list or non-JSON body: error. Every failure is written to `SyncRun.errorMessages`.

## Testing
`npm test`: `syncPlanner.test.js` (every row of the table), `syncService.test.js` (API failure, partial failure, empty result, overlap, write failure), `indianApiClient.test.js` (mocked fetch), `normalizer.test.js`. Real DB: `tests/integration/sync.integration.test.js` (needs `MONGO_TEST_URI`). **Never tested against the live API or a real MongoDB in the build sandbox.**

## Follow-up (Dec 2026)

- Request shape re-checked against the documentation: `GET https://jobs.indianapi.in/jobs`, header `X-Api-Key`, parameter `limit`. `title` is **unconfirmed**; `npm run probe:api` now sends the same request with and without `title` and prints whether the filter is honoured.
- `job_title` is stored as `jobTitle`; `title` (fallback `job_title`) is the display title.
- 429 is retried a bounded number of times (waits for `Retry-After`, at most 15 s). 401/422 are never retried; 5xx, network errors and timeouts are.
- Stipend parsing ignores CTC / package / yearly figures and implausible monthly amounts (> ₹150,000 without a "per month" marker).
- A failed sync never removes listings (missing-from-API is only trusted after a fully successful, non-empty run). `GET /api/internships/meta` returns `lastSyncFailed`, and the page then says "Showing previously fetched internships. New listings could not be loaded."
- **Not verified live** (no key / blocked host in the build sandbox): the real response shape, whether `title` filtering works, real rate limits.
