# 02 System Architecture (as of Phase 1)

```mermaid
flowchart LR
  B[Browser - React SPA] -- "/api/* + cookie" --> V[Vite dev proxy]
  V --> E[Express app]
  E --> MW[middleware: helmet, cors, json, cookie-parser]
  MW --> R[routes] --> C[controllers] --> S[services] --> M[(MongoDB via Mongoose)]
  R -. "protect" .-> A[auth middleware: verify JWT cookie, load user]
  E --> EH[central errorHandler]
```

Layering: **routes** wire URLs to **controllers** (HTTP only) which call **services** (business logic) which use **models** (schemas). **middleware** handles auth and validation. `jobs/` is empty until Phase 2.

Every response is `{ success, message, data }` (or `{ success:false, message, details? }` on error).
