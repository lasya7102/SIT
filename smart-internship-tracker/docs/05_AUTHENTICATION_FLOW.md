# 05 Authentication Flow

## Purpose
Let students create accounts and keep every request tied to the verified user.

## Backend
- `models/User.js` – unique lowercase `email`; `passwordHash` has `select:false`; `toJSON` strips it.
- `services/authService.js` – `registerUser` (bcrypt cost 12), `loginUser` (same 401 message for bad email or bad password), `changeUserPassword`.
- `utils/token.js` – signs `{ sub: userId }`, sets cookie `token` (`httpOnly`, `secure` in prod, `sameSite`, 7 days).
- `middleware/auth.js` – `protect`: reads cookie → `jwt.verify` → loads user → `req.user`. **The user id never comes from the body/URL.** `restrictTo('admin')` for later.
- `middleware/validate.js` + `validators/` – input rules, 400 with details.

## API
| Method | Path | Auth | Body |
|---|---|---|---|
| POST | /api/auth/register | – | name, email, password |
| POST | /api/auth/login | – | email, password |
| POST | /api/auth/logout | – | – |
| GET | /api/auth/me | yes | – |
| PUT | /api/auth/change-password | yes | currentPassword, newPassword |
| GET | /api/profile | yes | – |
| PUT | /api/profile | yes | any of: name, phone, college, degree, branch, graduationYear, cgpa, targetRoles, preferredLocations, workMode, minStipend |

## Frontend
`AuthContext` calls `/auth/me` on load to learn if a session exists. `ProtectedRoute` redirects to `/login`; `PublicOnlyRoute` redirects logged-in users away from login/register. The axios interceptor fires an `auth:expired` event on a 401 from any non-auth call, which clears the user.

```mermaid
sequenceDiagram
  participant U as Browser
  participant API as Express
  participant DB as MongoDB
  U->>API: POST /auth/login {email,password}
  API->>DB: find user (+passwordHash)
  API->>API: bcrypt.compare
  API-->>U: 200 + Set-Cookie token (HttpOnly)
  U->>API: GET /profile (cookie sent automatically)
  API->>API: verify JWT, load user -> req.user
  API-->>U: 200 profile
```

## Errors
401 not logged in / expired / tampered; 400 validation; 409 duplicate email; handled centrally in `middleware/errorHandler.js`.

## Testing
`cd backend && npm test` – 27 tests: register/login/logout, duplicate email, weak passwords, hash is bcrypt, forged and expired tokens, protected routes, change password, profile whitelist, "cannot edit another user by sending their id". These use an in-memory fake of the User model, so Mongo-specific behaviour (unique index, schema validators) is only covered by `tests/integration/` which needs `MONGO_TEST_URI`.
Manual: register → refresh page (still logged in) → logout → visit `/profile` (redirected to login).
