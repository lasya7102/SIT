# 17 Debugging Guide

Start with: what does the **browser Network tab** show for the failing request (status + JSON `message`), and what does the **backend terminal** print? Most problems are one of the rows below.

## Server will not start
| Message | Cause / fix |
|---|---|
| `JWT_SECRET must be set in .env and be at least 32 characters long` | create `backend/.env` from `.env.example`; use a long random string |
| `Failed to start server: connect ECONNREFUSED 127.0.0.1:27017` | MongoDB is not running (or wrong `MONGODB_URI`). Atlas: whitelist your IP |
| `EADDRINUSE :5000` | something else uses the port: change `PORT` (and the proxy target in `frontend/vite.config.js`) |

## Frontend
| Symptom | Cause / fix |
|---|---|
| "Cannot reach the server. Is the backend running?" | backend not running, or not on port 5000 |
| Logged out on every refresh | cookie not stored: in production check `NODE_ENV=production` + HTTPS, and that the frontend and API share an origin (`SERVE_CLIENT=true` or a proxy). Cross-site cookies are blocked by some browsers |
| Redirected to login after a while | JWT expired (`JWT_EXPIRES_IN`, default 7d); log in again |
| Blank page | open the browser console; the error names the file. Run `npm run build` to catch import mistakes |
| 429 "Too many requests" | rate limit; wait 15 min or raise `RATE_LIMIT_API_MAX` / `RATE_LIMIT_AUTH_MAX` |
| 400 `Query parameter "x" must be a single value` | the URL repeats a parameter (`?a=1&a=2`) |

## Internships and sync
| Symptom | Check |
|---|---|
| All Internships is empty | the database starts empty by design. Register, `npm run make-admin -- you@example.com`, log in again, trigger a sync from the admin button or `POST /api/admin/sync`, then read `GET /api/admin/sync/status` |
| Sync fails | `INDIANAPI_KEY` set? Run `npm run probe:api` (one request, prints the response shape, saves nothing). The latest `SyncRun` document has `errorMessages` |
| Sync "succeeds" but nothing is expired | by design an empty result is not trusted (`SYNC_TRUST_EMPTY_RESULTS=false`) so a bad API day cannot expire everything |
| Few skills / low match numbers | IndianAPI has no skills field: skills are extracted from the description text with `utils/skills.js`. Add missing aliases there |
| Second sync refused (409) | one is running; a crashed run releases its lock after `SYNC_LOCK_TIMEOUT_MINUTES` |

## Resume
| Symptom | Fix |
|---|---|
| "Could not read this PDF" (422) | scanned/image PDF or corrupt: there is no OCR. Export a text-based PDF |
| 0 skills found | the text has no skill names the dictionary knows; add them manually or extend `utils/skills.js` |
| 413 | file over `MAX_RESUME_MB` |

## Recommendations / analytics
- Match % is `matched required skills / required skills`, plus implications (e.g. MySQL counts for SQL). "Unknown" means the listing has no detectable skills: it never gets a number.
- Dashboard and Analytics disagree? Both use `rankInternships`; "Recommended" = 50%+.
- A skill the student has is shown missing: check spelling in the resume skills (canonical names such as `Node.js`) and `IMPLICATIONS` in `recommendationEngine.js`.

## Gemini roadmap
| Message shown | Meaning / fix |
|---|---|
| "AI roadmaps are not set up: add GEMINI_API_KEY..." (503) | key missing: set it in `backend/.env` and restart |
| "Gemini rejected the request (400). Check GEMINI_MODEL and GEMINI_API_KEY" | usually a retired or misspelt model name: set a current `GEMINI_MODEL` |
| "Gemini does not know the model..." (404) | Google retired `GEMINI_MODEL`: set a current name |
| "The Gemini quota is used up for now" (429) | Google-side quota |
| "Gemini rejected the API key" | wrong or restricted key |
| "Gemini returned a roadmap we could not use. Please try again" (502) | the answer failed our validation twice (wrong skills, URLs, bad JSON) |
| "Gemini took too long..." / "Could not reach Gemini..." | timeout (`GEMINI_TIMEOUT_MS`) or no internet |
| 422 "Upload your resume first..." / "...nothing real to base a roadmap on" / "You already hold every skill..." | not errors: there is nothing to plan yet |
| 429 from us | per-student limit `ROADMAP_MAX_PER_HOUR` |
Gemini only writes the plan; the missing skills and all percentages come from our code. The Gemini integration has **never been run against the real API** by the author, so the first real call is the first real test.

## Notifications / reminders
| Symptom | Check |
|---|---|
| No "new match" alerts | needs a resume; the listing must state skills; match >= your threshold (Notifications > Preferences, default 60); the type must be switched on; max `ALERT_MAX_PER_RUN` per sync; only listings inserted by that sync are considered |
| Reminder did not arrive | `REMINDERS_ENABLED=true`? it can be up to 5 min late; completed reminders never fire; look for `[reminders]` log lines |
| Same notification missing a second time | intended: one per event (unique key) |
| Bell number stale | polls every 60 s; actions in the app refresh it immediately |

## Tests
| Symptom | Fix |
|---|---|
| `npm test` errors about dynamic import / vm modules | run it through the npm script (it passes `--experimental-vm-modules`) |
| Integration tests all skipped | by design; set `MONGO_TEST_URI` to a **throwaway** database |
| Test passes but the feature fails in the app | the unit tests use in-memory fakes that ignore query filters. Run the integration tests with a real MongoDB |

## Handy commands
```bash
curl -i http://localhost:5000/api/health
curl -c jar -H 'Content-Type: application/json' -d '{"email":"a@b.com","password":"Password123"}' http://localhost:5000/api/auth/login
curl -b jar http://localhost:5000/api/analytics
```
