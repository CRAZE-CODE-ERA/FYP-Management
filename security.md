# Security Architecture & Access Controls — University FYP Management System

## 1. Authentication & Session Security
- **Password Hashing**: All user passwords are hashed using `bcryptjs` with `10` salt rounds (`bcrypt.hash(password, 10)`) before persistence in `Users`. Plaintext passwords are never compared during authentication (`bcrypt.compare`).
- **JWT Signing & Transport (`server/middleware/auth.ts`)**:
  - Tokens are signed with `HS256` via `jsonwebtoken` using `process.env.JWT_SECRET` with a **7-day expiration (`7d`)**.
  - Issued tokens are transmitted via both an **HTTP-only cookie (`token`)** (`httpOnly: true`, `sameSite: 'lax'`, `secure: true` in production) and an `Authorization: Bearer <token>` header fallback for SPA Axios clients.
- **Active Account Verification**: On every authenticated request (`authenticate` middleware), the server reloads the user from `db.Users` and rejects deactivated users (`accountStatus !== 'ACTIVE'`) with HTTP `401`.
- **Token-Recovery Resilience**: If a user's record ID was re-seeded while preserving email, `authenticate` reconciles `AcademicAssignments` and `Students` mappings cleanly against the active record.

---

## 2. Capability + Scoped RBAC Authorization (`server/middleware/authorization.ts`)
Access control separates **identity capabilities** from **per-semester academic responsibilities**:

| Middleware / Guard | Enforcement Rule |
| :--- | :--- |
| `requireCapability(role)` | Checks `user.capabilities` (`ADMIN`, `FACULTY`, `STUDENT`). `ADMIN` overrides capability gates. |
| `requireSuperAdmin` | Strictly requires `ADMIN` capability; returns `403 Forbidden` otherwise. |
| `requireCoordinatorAccess` | Verifies an `ACTIVE` `AcademicAssignment` with `responsibility === 'COORDINATOR'` matching target `batchId` and optional `semesterNumber`. Prevents cross-batch tampering. |
| `requireSupervisorAccess` | Verifies either `team.supervisorId === userId` OR an active `SUPERVISOR` / `COORDINATOR` assignment for the target batch. |
| `requireTeamMember` | Verifies the caller has a `Students` profile whose `teamId` matches the requested `teamId` (blocking cross-team access). |

---

## 3. Domain Integrity & Business Rule Enforcement (Server-Side)
Never trusting client-side UI checks alone, the Express backend enforces every academic rule:

1. **Server-Authoritative Deadlines**:
   - `registerTeam` compares `Date.now()` against `batch.registrationDeadline`. Late team registrations fail with HTTP `400` regardless of client clock manipulation.
2. **Duplicate & Self-Pairing Prevention**:
   - Prevents a student from pairing with themselves, pairing across different batches, or joining multiple teams.
3. **Supervisor Capacity Guard**:
   - When approving a proposal, `supervisorController.ts` counts active teams supervised by that faculty member in the batch and rejects approvals exceeding `SystemSettings.maxTeamsPerSupervisor`.
4. **Topic Exclusivity**:
   - Once a proposal tied to a `SupervisorTopic` is approved, the topic becomes `OCCUPIED` and cannot be claimed by another team.
5. **Pre-Approval Chat Isolation**:
   - `getTeamChatRoom` and `sendChatMessage` return HTTP `403` unless a team's proposal has reached `SUPERVISOR_APPROVED`, `COORDINATOR_REVIEW`, or `APPROVED`.
6. **AI Similarity Gate**:
   - Proposal submission checks `aiAnalysis` and blocks duplicate ideas exceeding policy limits or lacking AI evaluation.
7. **Sequential Phase & Document Locking**:
   - Coordinator sealing sets `document.status = 'APPROVED'` and `document.isLocked = true`.
   - Uploading deliverables to a `LOCKED` semester phase fails with HTTP `403`.
   - Passing Semester 7 defense automatically locks Semester 7 (`Phases.status = 'LOCKED'`, all Sem 7 `Documents.isLocked = true`) so graded records remain tamper-proof while opening Semester 8.

---

## 4. Own-Portal Isolation & Notification Privacy
- **Student Notification Endpoint (`GET /api/student/notifications`)**:
  - Resolves `student` strictly from `req.user` (never from query/body IDs).
  - Pre-portal students (`!portalActive`) only see their own registration onboarding/pending notice.
  - Active-portal students only receive events bound strictly to their own `teamId`, `student.batchId`, and `team.supervisorId` (for announcements).
  - Returns normalized notification metadata only—**zero email addresses, SMTP headers, HTML email payloads, other teams' activities, or account credentials** are exposed.
- **Staff/Admin Email Center (`GET /api/emails`)**:
  - Non-Admin staff (`Coordinator`, `Supervisor`, `Examiner`) only view emails addressed to their email or dispatched by their `userId`.
  - Super Admin has global audit visibility across departmental dispatches.

---

## 5. Email Credential Policy (No Direct Login Links)
- Portal creation and credential emails intentionally set `omitDirectLinks: true`, removing one-click login or direct portal URLs from credential dispatches.
- Users receive their verified registration number, institutional email, assigned batch/team code, and initial password, and authenticate explicitly through the university portal login screen.

---

## 6. Immutable Audit Logging & Historical Preservation
- Critical state mutations (user creation, batch updates, assignment grants/revocations, portal creation, proposal evaluations, document signing/sealing, defense grading, meeting scheduling, announcements) write append-only records to `AuditLogs` via `auditService.ts`.
- Revoking a faculty member's `AcademicAssignment` marks `status = 'REVOKED'` rather than deleting the faculty user, preserving historical signatures, stamps, and audit attribution on past certificates.
