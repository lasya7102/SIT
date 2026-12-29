# 21 Analytics and Dashboard Enhancements (Phase 8)

## Purpose
One read-only endpoint, `GET /api/analytics`, and an **Analytics** page (Recharts) that show the student's real numbers and charts. Nothing is stored, cached or hard-coded: each request recomputes from the database. With an empty database every number is zero (or `null` where it cannot be known) and the page shows empty states instead of charts.

## What is shown
| Item | Definition |
|---|---|
| Available internships | Listings with `status = ACTIVE` |
| Recommended | Active listings that state skill requirements and where the student's deterministic match is **at least 50%** (`RECOMMENDED_MIN_MATCH`). `null` (shown as a dash) when the student has no active resume |
| Saved | Applications with status SAVED |
| Applied | All applications that are not SAVED (every stage after saving) |
| Per-status counts | Applied, OA Pending, Shortlisted, Interview, Selected, Rejected (+ Saved) |

Charts (all Recharts, theme colours so they follow dark mode, numbers printed on the bars, a text summary in `aria-label`):
1. **Application status distribution**: bars per status.
2. **Monthly application activity**: last 6 calendar months (UTC), two series: *Applications* (applications whose `appliedAt` is in that month; a saved listing is not an application) and *Status updates* (history entries that are real changes; the first history entry is not a change).
3. **Most demanded skills**: top 10 skills across ACTIVE listings that state skills (same counting as the Skill Analysis page); a low-sample note appears when few listings list skills.
4. **Your skill distribution**: the active resume's skills by category (empty categories hidden).
5. **Recommendation match distribution**: bands 75-100, 50-74, 25-49, 1-24, 0 and *Unknown* (listing states no skills, so no score) from the same engine as the Recommended page.

## Dashboard enhancement
Four tiles at the top of the Dashboard (Available, Recommended, Saved, Applied) from the same endpoint, each linking to the relevant page; "Applied" links to Analytics. The tiles and the hook live in `components/analytics/` and do not import Recharts, so the Dashboard bundle stays small; the Analytics page is lazy-loaded.

## API
`GET /api/analytics` (login required; the student is `req.user`, query parameters are ignored).
```json
{ "hasResume": true, "recommendedThreshold": 50,
  "summary": { "available": 42, "recommended": 9, "saved": 2, "applied": 8, "counts": { "SAVED": 2, "APPLIED": 3, "...": 0 } },
  "statusDistribution": [{ "status": "SAVED", "count": 2 }],
  "monthlyActivity": [{ "key": "2026-12", "label": "Dec 26", "applications": 2, "updates": 4 }],
  "demandedSkills": { "withSkills": 30, "lowSample": false, "skills": [{ "skill": "Java", "count": 20, "percent": 67 }] },
  "skillDistribution": [{ "category": "Databases", "count": 1, "skills": ["MySQL"] }],
  "matchDistribution": { "75-100": 4, "50-74": 5, "25-49": 8, "1-24": 10, "0": 7, "unknown": 8 } }
```
Without a resume: `recommended` and `matchDistribution` are `null`, `skillDistribution` is `[]`.

## Data flow
```mermaid
flowchart LR
  P[Analytics page / Dashboard tiles] -->|GET /api/analytics| R[analyticsRoutes protect]
  R --> C[analyticsController: req.user._id]
  C --> S[analyticsService]
  S -->|active resume| DB1[(Resume)]
  S -->|ACTIVE listings| DB2[(Internship)]
  S -->|own applications only| DB3[(Application)]
  S --> E[analyticsEngine pure maths + recommendationEngine]
  E --> S --> P
```

## Important functions
- `analyticsEngine.statusCounts`, `monthlyActivity(applications, now, months)`, `skillDistribution`, `recommendationSummary`, `topDemand`: pure, no database.
- `analyticsService.getAnalytics(userId, now, deps)`: loads three collections in parallel (limits: 5000 listings, 2000 applications) and assembles the response. The clock and loaders are injectable for tests.

## Error handling
401 without login; unexpected errors go through the central handler. The page shows an error state with the server message and never a partial chart.

## Testing
`backend/tests/analytics.test.js` (16 tests): empty database gives zeros/nulls, real data gives matching numbers, expired listings excluded, other students' applications never counted, a client-sent user id ignored, month windows (incl. year boundary and UTC edges), threshold boundary (exactly 50% counts), saved vs applied. Browser check with a mocked API: tiles, 5 charts' data summaries, links, empty states, low-sample note, error state, dark, mobile. Not run against a real MongoDB.

## Limits
- Months are UTC, so an application at 01:00 IST on the 1st counts in the previous month.
- "Recommended" uses a fixed 50% line (not the per-student alert threshold).
- Only the last 6 months are charted; the Application model records history from Phase 5 onwards.
