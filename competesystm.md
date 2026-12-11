# Complete System Specification — University FYP Management System

Master technical and functional reference consolidating system architecture, user roles, complete REST API catalog, frontend routing matrix, AI & document-stamping engines, notification architecture, and deployment operations.

---

## 1. System Overview
The **University Final Year Project (FYP) Management System** automates the complete two-semester lifecycle (Semester 7 & Semester 8) of university capstone projects—from student roster onboarding and Excel batch import to team pairing, Gemini AI originality verification, supervisor-team collaboration, dual-stamped PDF/DOCX deliverables, defense grading, and automated departmental notifications.

---

## 2. Role & Capability Matrix

| Role / Assignment | Access Model | Core Responsibilities |
| :--- | :--- | :--- |
| **Super Admin** | `capabilities: ['ADMIN']` | Global oversight, user directory (with Student Reg No column), batch lifecycle, semester advancement, faculty assignments, system rules, audit logs, email dispatch logs. |
| **Batch Coordinator** | `FACULTY` + `COORDINATOR` assignment (`batchId`, `semesterNumber`) | Single & Excel batch student import/template export, deadlines, team portal activation, proposal final approval, official document sealing/stamping, defense scheduling, announcements. |
| **Supervisor** | `FACULTY` + `SUPERVISOR` (or `COORDINATOR`) assignment | Topic publishing, proposal evaluation & acceptance, team mentoring, private chat rooms, meeting scheduling, supervisor digital signing of deliverables. |
| **Examiner** | `FACULTY` + `EXAMINER` assignment | Defense presentation evaluation, numerical marks, feedback, `PASS` / `FAIL_IDEA` verdicts triggering automatic Semester 7 lock & Semester 8 unlock. |
| **Student** | `capabilities: ['STUDENT']` | Teammate pairing (`StudentTeamRegistration`), AI proposal originality checks, template downloads, Sem 7 & Sem 8 deliverable uploads, supervisor chat, meetings, announcements, own-portal notifications. |

---

## 3. Complete Frontend Route Matrix (`src/App.jsx`)

- **Public / Common**: `/login`, `/document-viewer/:docId`, `/` (`RootRedirect`)
- **Super Admin**:
  - `/admin/dashboard`, `/admin/batches`, `/admin/assignments`, `/admin/users`, `/admin/settings`, `/admin/audit-logs`
- **Batch Coordinator**:
  - `/coordinator/dashboard`, `/coordinator/students`, `/coordinator/team-requests`, `/coordinator/topics`, `/coordinator/proposals`, `/coordinator/templates`, `/coordinator/presentations`, `/coordinator/announcements`, `/coordinator/meetings`
- **Supervisor**:
  - `/supervisor/dashboard`, `/supervisor/teams`, `/supervisor/topics`, `/supervisor/proposals`, `/supervisor/documents`, `/supervisor/chat`, `/supervisor/meetings`, `/supervisor/announcements`
- **Student**:
  - `/student/team-registration` *(sole accessible view until portal is active)*
  - `/student/dashboard`, `/student/proposal`, `/student/templates`, `/student/chat`, `/student/semester-7`, `/student/semester-8`, `/student/meetings`, `/student/announcements`
- **Examiner**:
  - `/examiner/dashboard`

---

## 4. Complete REST API Catalog (`server/routes/api.ts`)

### Authentication (`/api/auth/*`)
- `POST /api/auth/login` — Authenticate with email + password, issue 7-day JWT & HTTP-only cookie.
- `GET /api/auth/me` — Fetch logged-in user, active assignments, and student profile.
- `POST /api/auth/logout` — Clear authentication cookie.
- `PUT /api/auth/profile` — Update user display name.
- `POST /api/auth/change-password` — Validate current password & sync new password across `Users` and `Students`.
- `POST /api/auth/upload-credential` — Upload/save digital `signature` or official `stamp` PNG/SVG asset.

### Super Admin (`/api/admin/*`)
- `GET /api/admin/stats` — Department-wide metrics & entity counts.
- `GET /api/admin/users` — List all accounts enriched with `registrationNo` and `batchId` for students.
- `POST /api/admin/users` — Create account & send credential email.
- `PUT /api/admin/users/:id/status` — Activate/deactivate account.
- `GET /api/admin/batches`, `POST /api/admin/batches`, `PUT /api/admin/batches/:id`, `POST /api/admin/batches/:id/advance-semester`
- `GET /api/admin/assignments`, `POST /api/admin/assignments`, `DELETE /api/admin/assignments/:id`
- `GET /api/admin/settings`, `PUT /api/admin/settings`
- `GET /api/admin/audit-logs`, `POST /api/admin/seed-demo`

### Coordinator (`/api/coordinator/*`)
- `GET /api/coordinator/batches` — Batches assigned to active coordinator.
- `GET /api/coordinator/batch/:batchId/students`, `POST /api/coordinator/batch/:batchId/students`
- `POST /api/coordinator/batch/:batchId/students/import-batch` — Bulk Excel student roster onboarding.
- `POST /api/coordinator/batch/:batchId/deadline` — Set/update team registration deadline.
- `GET /api/coordinator/batch/:batchId/team-requests` — Pending & activated team pairing requests.
- `POST /api/coordinator/batch/:batchId/create-portals` — Activate portals, initialize Sem 7/8 phases, email credentials.
- `GET /api/coordinator/batch/:batchId/teams`, `.../proposals`, `.../documents`, `.../topics`, `.../presentations` (enriched with `teamCode`, `studentNames`, `studentRegNos`).
- `POST /api/coordinator/proposals/:proposalId/review` — Final coordinator proposal decision.
- `POST /api/coordinator/documents/:documentId/sign` — Official signature + departmental seal stamp + lock.
- `POST /api/coordinator/batch/:batchId/presentations` — Schedule defense & assign examiner.
- `GET /api/coordinator/faculty` — List active faculty members for examiner selection.

### Supervisor (`/api/supervisor/*`)
- `GET /api/supervisor/teams` — Assigned teams (`teamCode`, `studentNames`, `studentRegNos`, `projectTitle`, phases).
- `GET /api/supervisor/topics`, `POST /api/supervisor/topics`
- `GET /api/supervisor/proposals`, `POST /api/supervisor/proposals/:proposalId/review`
- `POST /api/supervisor/documents/:documentId/sign` — Apply supervisor digital signature.

### Student (`/api/student/*`)
- `GET /api/student/status` — Full student workspace state (batch, team, proposal, chatActive, Sem 7 & 8 phases).
- `GET /api/student/notifications` — Own-portal notifications only (no emails/credentials).
- `POST /api/student/register-team` — Pair with a batch teammate before deadline.
- `GET /api/student/supervisors-and-topics` — Supervisors within capacity & `AVAILABLE` topics.
- `POST /api/student/proposal/ai-check` — AI originality & similarity check.
- `POST /api/student/proposal/submit` — Submit proposal to selected supervisor.
- `POST /api/student/documents/upload` — Upload Sem 7 / Sem 8 files or repo/live links (enforces phase lock).

### Examiner (`/api/examiner/*`)
- `GET /api/examiner/presentations` — Presentations assigned to examiner (with team `studentRegNos`).
- `POST /api/examiner/presentations/:presentationId/grade` — Record marks, comments, `PASS`/`FAIL_IDEA` verdict & phase transitions.

### Common, Chat, Files & Notifications (`/api/*`)
- `GET /api/chat/:teamId`, `POST /api/chat/:teamId` — Private supervisor-team chat (active after proposal acceptance).
- `GET /api/meetings`, `POST /api/meetings`
- `GET /api/announcements`, `POST /api/announcements`
- `GET /api/templates`, `POST /api/templates`, `DELETE /api/templates/:templateId`
- `GET /api/teams/:teamId/documents`, `GET /api/teams/:teamId/presentations`
- `GET /api/documents/:docId/meta`, `/raw`, `/view` (`?format=certificate` triggers PDF/DOCX signature+stamp embedding)
- `GET /api/files/download/:folder/:filename`
- `GET /api/emails`, `POST /api/emails/test` — Staff/Admin email dispatch log & pipeline verification.

---

## 5. Automated Email & Notification Matrix

| Trigger Event | Recipients Emailed | Student Portal Bell Notice |
| :--- | :--- | :--- |
| Admin / Coordinator / Excel creates account | Provisioned user (credentials without direct links) | Pre-portal onboarding notice |
| Faculty assigned role (`Coordinator`/`Supervisor`/`Examiner`) | Assigned faculty member | N/A |
| Student registers team pair | Both student teammates | Team Registration Submitted notice |
| Coordinator activates portals (`create-portals`) | Student team members (credentials without direct links) | Team Portal Active notice |
| Student runs/submits proposal | Supervisor & student team members | Proposal submitted notice (own team) |
| Supervisor / Coordinator reviews proposal | Student team members (+ coordinator on supervisor approval) | Proposal status & feedback (own team) |
| Student uploads document | Supervisor & student team members | Deliverable uploaded notice (own team) |
| Supervisor signs / Coordinator stamps document | Student team members & supervisor | Signature / Departmental Seal notice |
| Supervisor / Coordinator schedules meeting | Team members & supervisor | Meeting notice with time & location |
| Coordinator schedules defense presentation | Team members, supervisor & examiner | Defense schedule notice (own team) |
| Examiner grades defense (`PASS` / `FAIL_IDEA`) | Team members, supervisor & coordinator | Defense grade & verdict (own team) |
| Chat message sent in team chat room | Counterparty (Supervisor <-> Team students) | Chat message alert (incoming only, own room) |
| Announcement published | Target `BATCH` students or `TEAM` students | Announcement notice (scoped batch/team) |

---

## 6. Student Registration Number Visibility
Student registration numbers (`registrationNo` / `studentRegNos`) are surfaced and searchable across all institutional tables:
- **Admin**: User Management table (`Student Reg No` column + search).
- **Coordinator**: Student Roster, Team Requests, Proposals (`Student Reg No` column & document cards), Presentations (`Student Reg No` column).
- **Supervisor**: Supervised Teams (`Student Reg No` column), Proposals (`Student Reg No` column), Document Reviews selector.
- **Examiner**: Assigned Defenses table (`Student Reg No` column).

---

## 7. Build, Verification & Run Commands

```bash
# Install dependencies
npm install

# Run unified development server (Express API + Vite HMR/SPA on port 3000)
npm run dev

# TypeScript verification
npm run lint

# Build production SPA bundle into dist/
npm run build

# Start production server
NODE_ENV=production npm start
```
