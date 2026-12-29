# 11 Gemini Integration (Phase 6)

## What Gemini does, and does not do
**Does:** writes the learning plan (why, topics, exercises, project idea, weeks, resource names) for a list of skills.
**Does not:** calculate any percentage, parse resumes, choose which skills are missing, or see any free text from students or listings. Our code decides the missing skills from real counts; Gemini only explains how to learn them.

## Flow
```mermaid
sequenceDiagram
  participant UI as Skill page
  participant API as POST /api/skills/roadmap
  participant Calc as skillAnalysis (counts)
  participant G as Gemini
  participant V as roadmapValidator
  participant DB as Roadmap
  UI->>API: {role}
  API->>Calc: gap for role (resume skills vs ACTIVE listings)
  Calc-->>API: up to 6 most demanded missing skills
  API->>G: prompt (role label, skills, counts only)
  G-->>API: JSON text
  API->>V: validate against the requested skills
  alt invalid (first time)
    API->>G: one retry
  end
  V-->>API: clean items
  API->>DB: upsert one roadmap per (user, role), keep progress
  API-->>UI: roadmap + progress
```

## Safety and validation
- Prompt holds only canonical skill names, counts and a fixed role label: nothing a user typed, so no prompt-injection path.
- Response must be a JSON object with `skills[]` covering **exactly** the requested skills (extras and duplicates dropped, a missing one fails). Each entry needs why, 1+ topics, 1+ exercises, project and a numeric `weeks` (clamped to 1-12). Text is trimmed and length-capped; lists are capped. `totalWeeks` is summed by the backend.
- **No URLs are accepted** (models invent plausible links). Resources are names only, shown as text.
- Markdown fences are stripped. One retry on an unusable answer, then 502 "could not use". Stored text is rendered as plain text in React (escaped).
- Not retried: API/network failures.

## Failure handling
| Situation | Response |
|---|---|
| No `GEMINI_API_KEY` | 503 with setup instruction; page also disables the button and explains |
| 400 | 502 "check GEMINI_MODEL / key" |
| 401 / 403 | 502 "rejected the API key" |
| 404 | 502 "does not know the model ..., set GEMINI_MODEL" |
| 429 | 429 quota message |
| 5xx / network | 502; timeout (45 s) 504 |
| Blocked / empty / non-JSON | 502 |
The key travels in the `x-goog-api-key` header, never in the URL, and no error message contains it. Per-student limit: `ROADMAP_MAX_PER_HOUR` (default 10).

## Preconditions (422, Gemini not called)
No resume; no active listings with skills for the role; nothing missing.

## Roadmap storage and progress
`Roadmap` (unique per user + role): `items[]` in learning order, `totalWeeks`, `completedSkills[]`, `basedOn`, `model`, `generatedAt`. `PATCH /api/skills/roadmap/:id/progress {skill, completed}` (owner only, skill must be in the plan). Regenerating replaces the plan and keeps completed skills that are still in it.

## API
`GET /api/skills/roadmap?role=` (roadmap or null), `POST /api/skills/roadmap {role}`, `PATCH /api/skills/roadmap/:id/progress`.

## Configuration and an honest caveat
Env: `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-3.8-flash`, taken from Google's docs as fetched during the build), `GEMINI_TIMEOUT_MS`, `ROADMAP_MAX_PER_HOUR`.
**The code was never run against the real Gemini API** (no network or key in the build sandbox). The request uses the long-standing `generateContent` shape with `responseMimeType: application/json`, verified only against mocks. If your first call returns 404/400, adjust `GEMINI_MODEL`.

## Testing
`tests/gemini.test.js` (client errors, key never leaked, validator), `tests/skills.http.test.js` (end to end with Gemini mocked: prompt content, retry, invalid answers, regenerate, ownership).

## Follow-up (Dec 2026): error classes, thinking tokens, personalised prompt

- **Model**: `gemini-3.8-flash` was checked against Google's current model list and is valid (the default stays). `gemini-2.0-flash` is shut down.
- **Errors are classified by Google's error body, not only the HTTP status.** An invalid key arrives as **HTTP 400** with reason `API_KEY_INVALID`, so the old status-only code misreported it. Codes: `AI_NOT_CONFIGURED`, `AI_INVALID_KEY`, `AI_UNSUPPORTED_MODEL`, `AI_BILLING_REQUIRED`, `AI_BAD_REQUEST`, `AI_QUOTA_EXCEEDED`, `AI_NETWORK_ERROR`, `AI_TIMEOUT`, `AI_UNAVAILABLE`, `AI_INVALID_RESPONSE`, `AI_INVALID_ROADMAP`. The API returns `{ success:false, message, code }`; `message` is student-safe, the technical text goes to the server log (key removed) and to the admin test.
- **Retries** only for temporary trouble (500/503/504, network) with exponential backoff; never for 400/403/404, quota or timeout.
- **Thinking tokens**: Gemini 3 models "think" before answering and `maxOutputTokens` includes that thinking, which could cut the roadmap JSON off (`finishReason: MAX_TOKENS`). We send `thinkingLevel` (`GEMINI_THINKING_LEVEL`, default `low`) for Gemini 3+ only, and treat a truncated answer as `AI_INVALID_RESPONSE`.
- **Minimal connectivity test** before a full roadmap: `npm run test:gemini` or admin `POST /api/admin/gemini/test`.
- **Personalisation**: the prompt contains the target role, the student's degree and branch (sanitised), resume skills, the skills our own gap analysis found missing, and real market demand. The model may only write about the skills our code asked for; the validator drops anything else.
- **Concurrency**: the unique `(user, role)` index prevents duplicate roadmaps; a race between two generations retries once on `E11000`.
- **Not verified live**: the sandbox that built this could not reach Google and had no key. Unit tests use a mocked `fetch`.
