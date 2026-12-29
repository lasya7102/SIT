# 19 Environment Variables (Phase 1)

Backend `backend/.env` (copy from `.env.example`):

| Variable | Default | Notes |
|---|---|---|
| NODE_ENV | development | `production` enables secure cookies |
| PORT | 5000 | |
| MONGODB_URI | mongodb://127.0.0.1:27017/smart-internship-tracker | |
| JWT_SECRET | – (required) | 32+ chars; the server refuses to start otherwise |
| JWT_EXPIRES_IN | 7d | |
| COOKIE_MAX_AGE_DAYS | 7 | keep equal to JWT lifetime |
| CLIENT_URL | http://localhost:5173 | CORS origin |

### Resume uploads (Phase 3)
| Variable | Default | Notes |
|---|---|---|
| UPLOAD_DIR | `backend/uploads` | where PDFs are stored; keep it out of any public folder, back it up |
| MAX_RESUME_MB | 5 | server limit; the frontend shows the same number (`ResumeCard.jsx`, `MAX_MB`) |
| MAX_RESUME_HISTORY | 5 | previous resumes kept per student |

### IndianAPI + sync (Phase 2)
| Variable | Default | Notes |
|---|---|---|
| INDIANAPI_KEY | – | **required for sync**; without it the app still runs and sync is skipped |
| INDIANAPI_BASE_URL | https://jobs.indianapi.in | |
| INDIANAPI_LIMIT | 100 | sent as `limit` |
| INDIANAPI_TIMEOUT_MS | 20000 | |
| SYNC_ENABLED | true | |
| SYNC_CRON | `0 */12 * * *` | node-cron expression |
| SYNC_RUN_ON_START_IF_EMPTY | true | first sync when no internships are stored |
| SYNC_SEARCH_TERMS | intern | comma list; **one API request per term** |
| SYNC_STALE_AFTER_DAYS | 7 | not returned this long => STALE |
| SYNC_LOCK_TIMEOUT_MINUTES | 30 | |
| SYNC_TRUST_EMPTY_RESULTS | false | if true, an empty successful response may stale everything |

| GEMINI_API_KEY | (empty) | roadmaps only; empty disables them, the rest of the app works |
| GEMINI_MODEL | gemini-3.8-flash | change if Google retires the name |
| GEMINI_TIMEOUT_MS | 45000 | |
| ROADMAP_MAX_PER_HOUR | 10 | per student |
| ALERT_MATCH_THRESHOLD | 60 | default match % that triggers a "new match" alert (students can override) |
| ALERT_HIGH_MATCH_THRESHOLD | 80 | "high match" from this % |
| ALERT_MAX_PER_RUN | 10 | max alerts per student per sync |
| REMINDERS_ENABLED | true | |
| REMINDER_CRON | `*/5 * * * *` | how often reminders and dates are checked |
| GEMINI_THINKING_LEVEL | low | Gemini 3+ thinking effort (minimal/low/medium/high). Thinking tokens count toward the output limit, so keep it low |
| GEMINI_RETRIES | 1 | Extra tries for temporary Gemini trouble (500/503/504, network). Never for 4xx, quota or timeout |
| GEMINI_RETRY_DELAY_MS | 1500 | First pause between tries (doubles each time) |
| DEADLINE_ALERT_HOURS | 48 | saved-internship deadline heads-up |

### Security and deployment (Phase 9)
| Variable | Default | Notes |
|---|---|---|
| RATE_LIMIT_API_MAX | 600 | requests per IP per 15 minutes, whole API |
| RATE_LIMIT_AUTH_MAX | 20 | login + register + change-password attempts per IP per 15 minutes |
| TRUST_PROXY | 0 | set 1 behind one reverse proxy (Render, Railway, Nginx) so limits use the real client IP |
| SERVE_CLIENT | false | `true` = Express also serves `frontend/dist` (single-origin deployment) |
| CLIENT_DIST | `frontend/dist` | other location of the built frontend |

The frontend has no environment variables: it calls the relative `/api` (Vite proxy in development, same origin in production).
