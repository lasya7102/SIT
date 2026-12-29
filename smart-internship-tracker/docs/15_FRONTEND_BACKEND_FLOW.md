# 15 Frontend and Backend Flow

How one click travels through the whole app. Use it to find the file to open when something is wrong.

## Layers
```mermaid
flowchart LR
  UI[React page / component] --> CTX[Context: state shared by pages]
  UI --> API[src/api/index.js: one function per endpoint]
  API --> AX[src/api/client.js: axios, baseURL /api, cookie]
  AX -->|HTTP + HTTP-only cookie| EX[Express app.js: helmet, cors, limits, query guard]
  EX --> RT[routes/*.js: protect + validators]
  RT --> CT[controllers/*.js: read req, call a service]
  CT --> SV[services/*.js: business rules]
  SV --> MD[models/*.js: Mongoose]
  MD --> DB[(MongoDB)]
  SV -->|errors| EH[middleware/errorHandler.js -> JSON]
```
Rule of thumb: **routes** say who may call and what shape the input has, **controllers** are 1-3 lines, **services** hold the rules, **models** hold the schema and indexes.

## Frontend structure
- `main.jsx` nests providers: Theme > Toast > Auth > Notification > Resume > Applications. Notification sits above the others because they call `refreshCount()` after changes.
- `context/AuthContext`: current user, login/logout, listens for the `auth:expired` event the axios interceptor fires on a 401.
- `context/ResumeContext`: active resume + skills; `context/ApplicationsContext`: saved/applied map (`statuses`) and a `version` counter other components watch to reload; `context/NotificationContext`: unread count (polls 60 s).
- `ProtectedRoute` redirects to `/login`; `PublicOnlyRoute` keeps logged-in users out of login/register.
- Pages `SkillAnalysis` and `Analytics` are lazy-loaded because only they use Recharts.
- `config/navigation.js` is the single list of sidebar items and page titles.

## Example 1: log in
1. `Login.jsx` calls `authApi.login` -> `POST /api/auth/login`.
2. `authLimiter` (20 / 15 min / IP) -> `loginRules` validate email/password -> `authController.login` -> `authService.loginUser` (bcrypt compare, same error for unknown email and wrong password).
3. `setAuthCookie` stores a JWT (`{ sub: userId }`) in an HTTP-only cookie. The response body has the user without the hash.
4. `AuthContext` stores the user; every later request carries the cookie automatically (`withCredentials`).
5. `protect` verifies the cookie on each call and loads `req.user`. Controllers use `req.user._id` and never an id from the body or URL for "who".

## Example 2: mark an internship as Applied
1. `StatusMenu` -> `ApplicationsContext.setStatus` -> `PUT /api/applications/internship/:id/status {status}`.
2. `statusRules` check the value; `applicationService.setStatus` finds or creates the one Application (unique index `(user, internship)`), pushes a history entry, sets `appliedAt` the first time, then `notify()` creates a STATUS_UPDATE notification (unique key per change).
3. The context bumps `version` and calls `refreshCount()`: the Dashboard stats, Analytics tiles and the bell reload themselves.

## Example 3: sync (no user involved)
`jobs/syncJob.js` (cron or admin button) -> `syncService.startSync` takes a DB lock -> `indianApiClient` fetches -> `internshipNormalizer` cleans/dedupes -> upsert -> expire missing listings -> `afterInsert` hook -> `notifyNewInternships` scores new listings per student resume and creates capped alerts.

## Response and error shape
Success: `{ success: true, message, data }`. Failure: `{ success: false, message, details? }`. The axios interceptor turns failures into `Error(message)` so components just show `error.message`.
