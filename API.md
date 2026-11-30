# SmartIT REST API Documentation

Base URL: `/api/v1` (Health check: `GET /api/health`)

## Authentication

All endpoints except `/api/health`, `/api/v1/auth/bootstrap`, `/api/v1/auth/login`, `/api/v1/auth/register`, `/api/v1/auth/google`, and `/api/v1/auth/demo-session` require:

```http
Authorization: Bearer <token>
```

Tokens can be SmartIT HS256 JWTs issued by `/auth/*` or verified Firebase ID tokens.

### Auth Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server health, active backend mode, and Gemini AI configuration status |
| `GET` | `/api/v1/auth/bootstrap` | Public | Returns departments and demo quick-access accounts (if `ALLOW_DEMO_LOGIN=true`) |
| `POST` | `/api/v1/auth/login` | Public | Email & password login (`{ email, password }`) -> returns `{ token, tokenType, user }` |
| `POST` | `/api/v1/auth/register` | Public | Creates an `Analyst` account (`{ name, email, password, title?, departmentId? }`) |
| `POST` | `/api/v1/auth/google` | Public | Exchanges Firebase Google ID token (`{ idToken }`) for SmartIT JWT |
| `POST` | `/api/v1/auth/demo-session` | Public* | Signs into an active demo role account (`{ userId }`) when enabled |
| `GET` | `/api/v1/auth/me` | Authenticated | Returns the authenticated user's sanitized profile |

### Incidents

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/incidents` | Authenticated | Paginated list (`search`, `status`, `priority`, `departmentId`, `assigneeId`, `page`, `size`, `sortBy`, `sortDir`). Requesters only see own tickets without internal notes. |
| `GET` | `/api/v1/incidents/:id` | Authenticated | Fetch single incident; internal work notes stripped for `Requester`. |
| `POST` | `/api/v1/incidents` | Authenticated | Create incident; calculates `responseDueAt` & `resolutionDueAt` from active SLA policy. |
| `PATCH` | `/api/v1/incidents/bulk` | Admin, Manager, Engineer, Analyst | Bulk update status/assignee with audit trail. |
| `PATCH` | `/api/v1/incidents/:id` | Admin, Manager, Engineer, Analyst | Update fields, recalculate SLA on priority change, shift deadlines on resume, clear `resolvedAt` on reopen. |
| `POST` | `/api/v1/incidents/:id/comments` | Authenticated | Add public reply (or internal work note for operators only). |

### SLA Policies

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/sla-policies` | Authenticated | List all SLA policies ordered by priority |
| `POST` | `/api/v1/sla-policies` | Admin, Manager | Create SLA policy (`resolutionTargetMins > responseTargetMins`) |
| `PUT` | `/api/v1/sla-policies/:id` | Admin, Manager | Update SLA policy (supports partial updates with target validation) |
| `PATCH` | `/api/v1/sla-policies/:id/toggle` | Admin, Manager | Toggle `active` state |
| `DELETE` | `/api/v1/sla-policies/:id` | Admin, Manager | Delete SLA policy |

### Knowledge Base

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/kb-articles` | Authenticated | List KB articles (`Draft` articles hidden from `Requester`) |
| `POST` | `/api/v1/kb-articles` | Admin, Manager, Engineer, Analyst | Create KB article |
| `PUT` | `/api/v1/kb-articles/:id` | Admin, Manager, Engineer, Analyst | Update KB article |
| `POST` | `/api/v1/kb-articles/:id/view` | Authenticated | Increment article view counter |
| `POST` | `/api/v1/kb-articles/:id/vote` | Authenticated | Record `{ helpful: boolean }` feedback |
| `DELETE` | `/api/v1/kb-articles/:id` | Admin, Manager | Delete KB article |

### Users & Departments

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/users` | Authenticated | Paginated user directory (`search`, `role`, `status`, `page`, `size`) |
| `POST` | `/api/v1/users` | Admin, Manager | Provision user (`Manager` cannot provision `Admin`) |
| `PUT` | `/api/v1/users/:id` | Self or Admin/Manager | Update profile; `Manager` cannot modify `Admin` accounts or grant `Admin` role |
| `PATCH` | `/api/v1/users/:id/toggle-status` | Admin, Manager | Activate/deactivate user (`Manager` cannot toggle `Admin` accounts) |
| `GET` | `/api/v1/departments` | Authenticated | List support groups |
| `POST` | `/api/v1/departments` | Admin, Manager | Create support group |
| `PUT` | `/api/v1/departments/:id` | Admin, Manager | Update support group |
| `DELETE` | `/api/v1/departments/:id` | Admin | Delete empty support group (blocked if incidents are assigned) |

### Notifications, Reports, Settings & Audit

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/notifications` | Authenticated | Role-scoped notifications |
| `PATCH` | `/api/v1/notifications/:id/read` | Authenticated | Mark notification read/unread |
| `POST` | `/api/v1/notifications/mark-all-read` | Authenticated | Mark visible notifications read |
| `DELETE` | `/api/v1/notifications/:id` | Authenticated | Delete notification (broadcast alerts restricted to operators) |
| `GET` | `/api/v1/reports/summary` | Authenticated | Time-series created vs. resolved metrics (`days`, `departmentId`, `priority`) |
| `GET` | `/api/v1/settings` | Authenticated | Fetch workspace configuration |
| `PUT` | `/api/v1/settings` | Admin, Manager | Validate and persist workspace defaults |
| `GET` | `/api/v1/audit-logs` | Admin, Manager | Paginated security and operational audit log |
| `POST` | `/api/v1/workspace/reset` | Admin | Restore PostgreSQL seed baseline |

### Gemini AI Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/ai/classify` | Authenticated | Classifies draft incident symptoms into validated category, priority, impact, urgency, and department |
| `POST` | `/api/v1/ai/triage` | Admin, Manager, Engineer, Analyst | Generates full 5-part operational triage (classification, priority, summary, troubleshooting steps + KB match, resolution & reply drafts) |
| `POST` | `/api/v1/ai/chat` | Authenticated | Context-grounded operational Service Desk Copilot |

## Standard Error Codes

- `400 Bad Request` (`VALIDATION_ERROR`): Invalid input payload or state transition.
- `401 Unauthorized` (`UNAUTHORIZED`, `INVALID_CREDENTIALS`, `INVALID_TOKEN`): Missing or invalid credentials/token.
- `403 Forbidden` (`FORBIDDEN`, `ACCOUNT_DEACTIVATED`, `MISSING_API_KEY`): Role restriction or deactivated account.
- `404 Not Found` (`NOT_FOUND`): Entity does not exist.
- `409 Conflict` (`CONFLICT`): Duplicate email or conflicting resource state.
- `429 Too Many Requests` (`RESOURCE_EXHAUSTED`): Upstream AI quota limit reached.
