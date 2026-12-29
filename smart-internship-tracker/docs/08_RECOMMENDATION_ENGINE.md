# 08 Recommendation Engine (Phase 4)

## Purpose
Show each student how well every internship fits their skills: a match percentage, the skills they have, the skills they lack, and a ranked "Recommended" list. All numbers are computed by plain code in the backend. Gemini is never involved in percentages.

## The formula
```
required = the internship's known required skills (canonical names, de-duplicated)
matched  = required skills the student has
percent  = round(matched / required x 100)
gap      = 100 - percent
```
Example from the spec: student has Java, SQL, React, Node.js; internship needs Java, Spring Boot, SQL, Docker, REST API. Matched = Java, SQL; missing = Spring Boot, Docker, REST API; 2/5 = **40 %**, gap **60 %**. (Covered by a test.)

Rules:
- Skills are compared by canonical name from `utils/skills.js`, so `node js` and `Node.js` are equal while `Java` never equals `JavaScript`.
- An internship with **no known required skills** gets `hasRequirements:false` and `percent:null`. It is shown as "Match unavailable" and ranked last. It is never shown as 0 % because we simply do not know.
- **Implications** (small explicit map `IMPLICATIONS` in `recommendationEngine.js`): having MySQL/PostgreSQL/SQLite/Oracle counts as SQL; Next.js/React Native count as React; TypeScript counts as JavaScript. One-directional (SQL does not imply MySQL). The UI shows why ("counts because you have MySQL"). This is a deliberate small deviation from a pure string comparison. Set `IMPLICATIONS = {}` to turn it off.

## Ranking
Percent (high to low), then more matched skills, then newer `postedAt`, then company name. Recomputed on every request; nothing is cached, so editing skills or uploading a resume changes results immediately.

## API (login required; user comes from the cookie, never from the request)
### GET /api/recommendations
Query: `page`, `limit` (max 50), `search`, the same filters as `/api/internships`, `sort` (default `match`), `minMatch` (0-100).
Response data: `{ hasResume, skillCount, items[], total, page, limit, totalPages, distribution }`. Each item is an internship plus `match: { hasRequirements, percent, gapPercent, requiredCount, matched[], missing[], matchedVia{} }`.
`distribution` counts buckets `75-100, 50-74, 25-49, 1-24, 0, unknown` before `minMatch` is applied, so the filter chips can show counts (Phase 8 reuses it for analytics).
No resume: `hasResume:false`, empty list (not an error).
### GET /api/recommendations/internship/:id
`{ hasResume, match }` for one listing (detail page). 404 unknown id, 400 malformed id.

## Data flow
```mermaid
sequenceDiagram
  participant UI as Recommended page
  participant API as /api/recommendations
  participant R as Resume (active)
  participant I as Internship
  UI->>API: GET ?minMatch=50&sort=match
  API->>R: active resume skills (by req.user.id)
  API->>I: candidates via filters (max 5000)
  API->>API: scoreInternship for each, rankInternships
  API-->>UI: items + distribution (+ paging)
```

## Files
Backend: `services/recommendationEngine.js` (pure functions), `services/recommendationService.js` (loading + filtering + paging), `controllers/recommendationController.js`, `routes/recommendationRoutes.js`.
Frontend: `pages/Recommended.jsx`, `components/recommendations/{MatchMeter,MatchSkills,DashboardRecommendations,DetailMatch}.jsx`, `components/internships/{InternshipCard,MobileSearch}.jsx`.

## Frontend behaviour
- Recommended page: URL-driven state (search, filters, sort, minMatch); chips All / Any match / 25%+ / 50%+ / 75%+ with counts; reloads when skills change.
- Dashboard card: top 6 with at least 1 % match. Detail page: "How you match" panel.
- Empty states: no resume, resume with no skills, nothing synced yet, no matches for the filters, error with retry.

## Error handling
Unknown/invalid ids, bad query values (clamped or 400), no resume (empty result, not an error), database errors go to the central error handler.

## Testing
`tests/recommendationEngine.test.js`, `tests/recommendations.test.js` (HTTP with in-memory fake model). Browser check with mocked API: see 16_TESTING_GUIDE.md.

## Limits
- Required skills come from text heuristics on IndianAPI job text, so some listings have no skills (shown as unavailable).
- Scoring is in memory over up to 5000 matching listings per request; fine for a single-college project, not for millions of rows.
- Save/Applied status buttons on the cards arrive in Phase 5 (a slot is reserved).
