# 10 Skill Analysis (Phase 6)

## Purpose
Show what active internships really ask for (market demand), compare the student's skills with that demand for a chosen role (skill gap), and feed the Dashboard "Skill improvement overview". **No AI is involved here.** Every number is a count from the database.

## Rules
- **Demand** = number of internships with `status = ACTIVE` that list a skill (one count per internship). Expired, stale and closed listings do not count. `percent` = count / listings that mention skills. Listings with no detected skills are reported separately (`withSkills` vs `totalInternships`), never guessed. `lowSample` is true below 5 listings with skills, and the page warns about it.
- **Roles** (`utils/roles.js`): All internships, Backend, Frontend, Full Stack, Java, Software Engineer, Python, Data Analyst, DevOps/Cloud. A listing belongs to a role when its **title** matches a keyword pattern. This is a visible keyword rule, not machine learning, so odd titles can be missed. `\bjava\b` does not match JavaScript.
- **Gap**: take the 15 most demanded skills for the role. `existing` = skills the student holds, `missing` = the rest, `coverage = round(existing / considered x 100)`, `priority` = the 5 most demanded missing skills. "Holds" uses the same rule as recommendations (`holdsSkill`: MySQL counts as SQL, etc.; hover shows why). No data -> `coverage: null`, not 0 or 100.
- One role is analysed at a time (selector on the page, `?role=` in the URL). Multi-role comparison is not built.

## API (login required)
| Endpoint | Returns |
|---|---|
| `GET /api/skills/meta` | `roles[]`, `aiConfigured` |
| `GET /api/skills/demand?role=` | `role, totalInternships, withSkills, lowSample, skills[{skill,count,percent}]` (top 20) |
| `GET /api/skills/gap?role=` | `hasResume, skillCount, considered, existing, missing, coverage, priority, ...` |
| `GET /api/skills/overview` | Dashboard card: coverage, `topMissing`, `suggested`, roadmap progress for the role of the latest roadmap (or All) |
Unknown role -> 400. Missing role means `ANY`.

## Files
Backend: `utils/roles.js`, `services/skillAnalysis.js` (pure), `services/skillAnalysisService.js` (DB), `controllers/skillController.js`, `routes/skillRoutes.js`; `recommendationEngine.holdsSkill` is shared.
Frontend: `pages/SkillAnalysis.jsx` (lazy-loaded, it is the only user of Recharts), `components/skills/{DemandChart,SkillOverview}.jsx`; Dashboard card.

## Testing
`tests/skillAnalysis.test.js`, `tests/skills.http.test.js`. Mutation checks listed in 16_TESTING_GUIDE.md.

## Limits
Skills come from text heuristics on IndianAPI listings, so demand reflects what the parser could detect. Up to 5000 active listings are loaded and counted in memory per request.
