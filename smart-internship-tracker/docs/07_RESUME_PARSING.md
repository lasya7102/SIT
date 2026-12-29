# 07 Resume Parsing

## Purpose
Let a student upload a PDF resume, extract their technical skills and education automatically, correct them by hand, and keep one *active* resume (plus a short history). The active resume's skill list is the "skill profile" used for recommendations (Phase 4) and skill gaps (Phase 6).

## Files
| Layer | File |
|---|---|
| Model | `models/Resume.js` |
| Upload | `middleware/uploadResume.js` (multer) |
| Parsing | `services/resumeParser.js` (PDF text, skills, education; pure, no DB) |
| Business logic | `services/resumeService.js` |
| HTTP | `controllers/resumeController.js`, `routes/resumeRoutes.js` |
| Shared skill dictionary | `utils/skills.js` (also used for internship requirements) |
| Frontend | `context/ResumeContext.jsx`, `components/resume/{ResumeCard,SkillsPanel,EducationList,ResumeHistory}.jsx`, used by `pages/Dashboard.jsx` and `pages/Profile.jsx` |

## Data flow (upload)
```mermaid
sequenceDiagram
  participant UI as ResumeCard
  participant API as Express
  participant M as multer
  participant P as resumeParser
  participant DB as MongoDB
  UI->>UI: check .pdf / size (instant feedback)
  UI->>API: POST /api/resumes (multipart "resume")
  API->>API: protect (login) then multer
  M->>M: PDF mime + extension, size limit, save as <userId>/<uuid>.pdf
  API->>API: check "%PDF-" header
  API->>P: extract text -> skills + education
  alt parse fails (corrupt / password / no text)
    API->>M: delete saved file
    API-->>UI: 4xx message, existing resume untouched
  else ok
    API->>DB: deactivate old active, create new active (skills from THIS file only)
    API->>DB: prune history (keep newest N)
    API-->>UI: resume + skill groups + education
  end
  UI->>API: GET /api/resumes (context refresh)
```

## Rules that matter
- **Parse first, change data second.** A failed upload never removes the current resume and never leaves a file on disk.
- **Replace, never append.** `skills` and `extractedSkills` of the new resume come only from the new file; manual edits on the old resume are not carried over. The old resume goes to history.
- **One active resume per student**, enforced by a partial unique index (`isActive: true`) as well as by code.
- **Two lists per resume:** `extractedSkills` (what the parser found, never edited) and `skills` (what the student maintains). "Reset to extracted" copies the first back.
- Edited skills are canonicalized (`reactjs` -> `React`), trimmed, de-duplicated (case-insensitive), `<`/`>`/control characters stripped, max 100 skills, max 40 chars each. Unknown skills are allowed and shown under *Tools*.
- **History:** newest `MAX_RESUME_HISTORY` (default 5) previous resumes are kept; older ones are deleted with their files. A previous resume can be made active again, downloaded or deleted.
- **No Gemini here.** A shared dictionary is free, instant, deterministic and testable. Gemini is used only for roadmaps (Phase 6).

## How skills are extracted
`matchSkills` finds dictionary aliases with a boundary rule (the characters before/after must not be letters, digits, `+` or `#`), so `java` does not match inside `javascript`, `c++`/`c#` are not read as `c`. Plain-English words (`node`, `spring`, `rest`, `swift`, `ruby`...) only count when capitalised. `C`, `Go`, `R` only count as an item of a comma/pipe separated list (`matchSkillLists`). Result is sorted and grouped into Programming Languages, Frontend, Backend, Databases, Tools.

## Education
Heuristic: a line containing a degree keyword (B.Tech, B.E, BCA, B.Sc, M.Tech, MCA, MBA, M.Sc, Master's, Bachelor's, Ph.D, Diploma) becomes an entry; the institution is the nearest line (same, previous or next) containing University/College/Institute/IIT/NIT/...; years are 4-digit years on those lines. Max 4 entries. Best effort only.

## API (login required; the user always comes from the cookie)
| Method | Path | Notes |
|---|---|---|
| POST | /api/resumes | multipart, field `resume`; 201 `{resume, warning}`; 400 bad type/not a PDF; 413 too large; 422 corrupt / password / no readable text |
| GET | /api/resumes | `{ active, history[] }` (active has skills, groups, education) |
| PUT | /api/resumes/active/skills | `{ skills: [...] }` replaces the list; 404 if no resume |
| POST | /api/resumes/active/skills/reset | back to extracted |
| POST | /api/resumes/:id/activate | make a previous resume active |
| GET | /api/resumes/:id/file | PDF; inline, or attachment with `?download=1` |
| DELETE | /api/resumes/:id | removes record + file |
Someone else's resume id returns **404**, exactly like a missing one.

## Security notes
Random on-disk names (client name only stored for display, path stripped); files live outside any public folder and are served only by the owner-checked endpoint; `nosniff` + `private, no-store` headers; mime + extension + `%PDF-` magic check; size limit; rejected/failed uploads are deleted.

## Error handling
Corrupt PDF, password-protected PDF, image-only PDF and unexpected parser errors become clear 422 messages (see `resumeParser.js`); multer errors (too large, wrong field) are translated in `errorHandler.js`. The UI shows the server message in a toast.

## Known limitations
- Dictionary based: skills not in `utils/skills.js` are not auto-detected (the student can add them). Extend the dictionary in one place.
- No OCR: scanned/image resumes are rejected with advice to export a text PDF.
- Multi-column layouts can interleave text; skills usually still match, education may not.
- Files are stored on local disk (`UPLOAD_DIR`). On hosts with ephemeral disks, mount a volume or move to object storage (see deployment guide later).
- PDF parsing runs inside the API process; size limit is the only guard against very heavy PDFs (revisit in the Phase 9 security review).

## Testing
`cd backend && npm test` (needs `--experimental-vm-modules`, already in the script): `resumeParser`/skills unit tests and `resume.test.js` which uploads **real PDFs** (generated by `tests/helpers/pdfWorker.js`): valid, no text, corrupt, password-protected, fake-PDF, wrong type, oversized; replacement and non-merging of skills; manual edits and reset; history pruning; download; ownership across two users. Real MongoDB: `tests/integration/resume.integration.test.js` (unique active index). Manual: upload a real resume, check skills, edit, upload another and confirm old skills are gone.
