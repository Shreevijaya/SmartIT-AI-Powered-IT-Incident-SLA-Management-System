# Security Summary

A full-stack audit of the SmartIT platform (`server.ts`, `src/db/repository.ts`, `src/middleware/auth.ts`, `src/utils/`, and `src/pages/`) identified and remediated the following security and operational defects:

1. **Internal Work Note Redaction for Requesters** (`src/db/repository.ts`, `server.ts`)
   - **Risk**: `Requester` accounts querying their submitted incidents received `isInternal: true` engineering work notes and `"Internal Work Note"` activity log entries.
   - **Remediation**: Updated `hydrateIncidents`, `queryIncidents`, `getIncidentById`, and `addIncidentCommentRecord` to filter out internal comments and internal note activity previews whenever the caller is a `Requester`.

2. **Admin Account Escalation & Deactivation Protection** (`src/db/repository.ts`, `server.ts`)
   - **Risk**: `Manager` accounts could edit or deactivate `Admin` accounts via `PUT /api/v1/users/:id` and `PATCH /api/v1/users/:id/toggle-status`.
   - **Remediation**: Enforced target-role checks in `updateUserRecord` and `toggleUserStatusRecord` returning `403 Forbidden` when any non-`Admin` user attempts to modify or toggle an `Admin` account, alongside strict role/status enum validation.

3. **Notification & Knowledge Base Draft Scoping** (`src/db/repository.ts`, `server.ts`)
   - **Risk**: `Requester` accounts could delete shared broadcast alerts or attempt view/vote operations on `Draft` KB articles.
   - **Remediation**: Scoped notification reads, mark-read updates, and deletions by user ID and role (`403` when `Requester` attempts to delete broadcast notifications), and restricted `Draft` KB article views/votes for non-operator roles.

4. **AI Triage Role Enforcement** (`server.ts`)
   - **Risk**: `POST /api/v1/ai/triage` lacked an explicit operator role check on the server despite being gated in the UI.
   - **Remediation**: Added `requireRoles("Admin", "Manager", "Engineer", "Analyst")` to `/api/v1/ai/triage`.

5. **CSV Formula Injection Mitigation** (`src/utils/formatters.ts`)
   - **Risk**: Exported CSV incident and report fields beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` could trigger formula evaluation in spreadsheet applications.
   - **Remediation**: Updated `escapeCsvCell` to prefix formula-triggering values with `'` before CSV quoting.

6. **SLA Lifecycle Accuracy & Validation Error Handling** (`src/db/repository.ts`, `server.ts`, `src/services/api.ts`, `src/pages/KnowledgeBasePage.tsx`)
   - **Remediation**: Recalculated `responseDueAt` and `resolutionDueAt` on priority updates, extended SLA deadlines on resume after pause, cleared `resolvedAt` on incident reopen, eliminated ID generation races with PostgreSQL transaction advisory locks, mapped `VALIDATION:` / `FORBIDDEN:` / `CONFLICT:` errors cleanly to `400`/`403`/`409` instead of `500`, hardened non-JSON HTTP error parsing in `apiClient`, and aligned Knowledge Base active selection with filtered results.

7. **Dependency Audit (`bun audit`)**
   - Ran `bun audit` against `/bun.lock`. Reported 3 transitive advisories: `@grpc/grpc-js@1.9.16` (pulled via unused Firestore submodules inside `firebase`/`firebase-admin`; SmartIT uses Cloud SQL PostgreSQL + Firebase Auth only) and `esbuild@0.18.20` (nested dev tooling inside `drizzle-kit`; runtime/Vite builds use patched `esbuild@0.28.2` / `0.25.12`).

## PoC Verification

All findings and core capabilities were verified directly against the live Express gateway (`http://127.0.0.1:3000`), Cloud SQL PostgreSQL (`asia-southeast1`), and live Gemini AI (`gemini-4-hydrogen`):

- **TypeScript & Production Bundle Verification**: `tsc --noEmit` (`npm run lint`) and Vite build (`compile_applet`) passed with zero errors.
- **Automated Unit Suite (`npm run test:unit`)**: 13/13 passed — SLA state transitions (`On Track`, `At Risk`, `Breached`, `Paused`, `Met`, malformed date resilience), CSV formula escaping (`=`, `+`, `-`, `@`), RBAC permissions matrix, JWT tamper rejection, `scrypt` hashing, and ITIL AI rule fallback.
- **Automated Integration Suite (`npm run test:integration`)**: 5/5 passed end-to-end against live PostgreSQL + Gemini AI:
  - Unauthenticated (`401`), tampered JWT (`401`), deactivated user (`400`), registration (`201`), login (`200`/`401`).
  - `Requester` blocked from `INC-1046` (`403`), blocked from internal notes (`403`), stripped of `cmt-1048-2` (`isInternal: true`) on `INC-1048`, blocked from `POST /ai/triage` (`403`), blocked from `DELETE /notifications/notif-1` (`403`), and blocked from `Draft` KB voting (`404`).
  - `Manager` blocked from modifying or toggling `usr-sarah` (`403`), deleting departments (`403`), and resetting workspace (`403`).
  - Incident P1 auto-assignment + SLA window (`240m`), priority change `P1 -> P3` SLA recalculation (`1440m`), resolve -> reopen clearing `resolvedAt`, pause -> resume shifting `resolutionDueAt`, invalid enum returning `400`, SLA policy partial-update validation returning `400`, KB/Department/Settings/Reports/Audit CRUD, and live Gemini AI responses (`source: "gemini"`).
