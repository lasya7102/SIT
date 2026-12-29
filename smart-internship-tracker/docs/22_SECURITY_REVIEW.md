# 22 Security Review (Phase 9)

Method: read the code for each area below, wrote hostile-client tests (`backend/tests/security.test.js`, 36 tests), removed each defence once to confirm a test notices, and ran `npm audit`. This is a student-project review, **not a penetration test**.

| Area | What the code does | Evidence |
|---|---|---|
| Passwords | bcrypt, 12 rounds; 8-72 chars with letter + digit; hash is `select:false` and never in responses | tests: no hash in register/me/profile responses |
| Login enumeration | same message for unknown email and wrong password | test |
| Session | JWT (`sub` only) in an **HTTP-only** cookie; `Secure` + `SameSite=None` in production, `Lax` in development; no `Authorization` header or `?token=` accepted | tests incl. forged, wrong-secret, expired, `alg:none`, deleted-user tokens |
| Secret | server refuses to start with a `JWT_SECRET` under 32 characters | `config/env.js` |
| Authorization | `protect` on every private route; `restrictTo('admin')` on `/api/admin`; every service takes the student id from `req.user`; other students' records return 404 | tests per phase (applications, resumes, notifications, reminders, roadmaps, analytics) + 403/401 admin test |
| Role escalation / mass assignment | register ignores `role`; profile update uses an allow-list (no role, email, hash) | tests |
| NoSQL injection | validators reject non-string email/password; query guard refuses array/object query values (400); user text in regex searches is escaped | tests; removing the guard makes 5 tests fail |
| Malformed input | invalid ids -> 400/404, wrong body types -> 4xx, bad JSON -> 400, body over 100 kB -> 413, never 500 | tests sweep every `:id` route and body-taking route |
| Brute force / abuse | per-IP limits: 20 auth attempts and 600 API calls per 15 min (env-configurable); `TRUST_PROXY` for real client IPs | limiter test (429 + JSON) |
| Uploads | PDF only (type + content check), size limit, random stored filename, original name never used as a path, ownership-checked download | resume tests (Phase 3) |
| XSS | React escapes output; no `dangerouslySetInnerHTML`; external links only `http(s)` (normalizer) with `rel="noopener noreferrer"`; notification links must start with `/`; Gemini output is plain text and URLs are rejected | browser tests (`<img onerror>` stays text), normalizer + notification tests |
| Headers | helmet (CSP, nosniff, no `x-powered-by`...). The theme script was moved out of `index.html` because the CSP blocked the inline version | test + real browser check with `SERVE_CLIENT=true`: no CSP violations |
| Error leakage | in production a 500 says "Internal server error" (no stack, no connection strings) | test |
| AI | Gemini receives only canonical skill names, counts and a fixed role label: no resume text, no personal data; its output is strictly validated; percentages never come from it | `geminiClient`/`roadmapValidator` tests |
| Dependencies | `npm audit --omit=dev`: **0 vulnerabilities** (backend and frontend). Full audit: moderate advisories in `glob` inside Jest (dev-only, not shipped) | run on the build date |

## Found and fixed in this review
1. Repeated query parameters (`?search=a&search=b`) reached code that calls string methods -> would crash with a 500. Now a 400 via `middleware/queryGuard.js`.
2. Only login was rate limited. Added a general API limiter and a stricter limiter for register/login/change-password.
3. Behind a proxy all visitors would share one rate-limit bucket: added `TRUST_PROXY`.
4. Inline theme script violated the CSP when the server serves the app: moved to `public/theme-init.js`.

## Known gaps (accepted for a student project; fix before a real launch)
- No email verification, password reset or account lockout (only IP rate limits).
- Changing the password does not invalidate other existing sessions (JWT lives until it expires, default 7 days).
- Logout clears the cookie but cannot revoke a copied token (stateless JWT).
- No CSRF token: protection relies on `SameSite` cookies and a JSON-only API with an explicit CORS origin.
- Resumes are stored unencrypted on disk and contain personal data: restrict disk access and back it up securely.
- The sandbox had no MongoDB, so database-level behaviour (indexes, filters) was **not** verified here; see `tests/integration/`.
- No graceful shutdown handler (SIGTERM) and no request logging/monitoring.
