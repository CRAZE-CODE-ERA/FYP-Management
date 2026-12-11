# End-to-End Academic Workflows — University FYP Management System

This document details every operational workflow across the five portal roles from initial batch creation to final Semester 8 graduation clearance.

---

## 1. Super Admin Workflow
1. **System Configuration (`/admin/settings`)**:
   - Configure department-wide constraints: `maxTeamsPerSupervisor` (default `5`), `teamSize` (default `2`), `proposalSimilarityThreshold` (default `60%`), and `allowOwnTopic` (`true`/`false`).
2. **Account Provisioning (`/admin/users`)**:
   - Create `ADMIN`, `FACULTY`, or `STUDENT` accounts. Passwords are hashed with `bcryptjs` and synced for visible institutional record keeping.
   - Student accounts display their assigned `Student Reg No` column directly in the User Management directory.
   - Toggle account status (`ACTIVE` / `INACTIVE`).
3. **Batch Lifecycle (`/admin/batches`)**:
   - Create academic batches (e.g., `BSCS Spring 2026`) starting in Semester `7`.
   - Advance a batch from Semester `7` to Semester `8` when academic term progression occurs.
4. **Faculty Responsibility Assignments (`/admin/assignments`)**:
   - Assign faculty members to `(Batch, Semester 7 | 8, COORDINATOR | SUPERVISOR | EXAMINER)`.
   - Automated email notifications dispatch assignment details to the faculty member.
   - Revoke assignments without deleting historical documents, approvals, or audit trails.
5. **System Oversight (`/admin/dashboard`, `/admin/audit-logs`)**:
   - Review real-time departmental counts, audit logs, and optional demo data seeding (`/api/admin/seed-demo`).

---

## 2. Batch Coordinator Workflow
Coordinators manage a specific `(Batch, Semester)` scope (and automatically inherit supervisor eligibility for their assigned batch):
1. **Student Roster & Bulk Excel Onboarding (`/coordinator/students`)**:
   - Register individual students manually or click **Export Template** to download a structured `.xlsx` template (`Registration No`, `Full Name`, `Institutional Email`, `Initial Password`).
   - Click **Import Batch** to upload a populated `.xlsx`/`.xls`/`.csv` roster. Duplicate registration numbers or emails are safely reported/skipped, accounts are provisioned, and credentials-only emails are sent to each imported student.
   - Set the **Team Registration Deadline** for the batch.
2. **Team Pairing Review & Portal Activation (`/coordinator/team-requests`)**:
   - Review pending 2-member team registration requests submitted by students (displaying `student1RegNo` and `student2RegNo`).
   - Click **Create Portals** (`POST /api/coordinator/batch/:batchId/create-portals`) to officially activate `PORTAL_ACTIVE` status for pending teams, initialize Semester `7` (`OPEN`) and Semester `8` (`LOCKED`) phase records, and email activation credentials (without direct URL links) to team members.
3. **Templates, Topics & Announcements**:
   - Upload departmental templates (`/coordinator/templates`) for proposals, SRS, and theses.
   - View supervisor topics (`/coordinator/topics`) and broadcast batch-wide or team-specific announcements (`/coordinator/announcements`).
4. **Proposal Approval & Document Sealing (`/coordinator/proposals`)**:
   - View batch proposals (with `Team`, `Student Reg No`, and AI similarity indicators) after supervisor endorsement and issue final coordinator approval (`APPROVED`) or request changes.
   - Review supervisor-signed deliverables (`SUPERVISOR_SIGNED`), verify signature & stamp readiness, and click **Sign & Official Seal** to stamp the coordinator's signature + departmental seal onto the document (`APPROVED` + `isLocked: true`) and notify the team and supervisor.
5. **Defense Scheduling (`/coordinator/presentations`)**:
   - Schedule Semester `7` or Semester `8` presentations for teams, assign an `EXAMINER`, and set the evaluation date/time. Both team members, supervisor, and examiner receive email notifications.

---

## 3. Student Workflow (Phase-Gated Progression)

### Stage 1 — Pre-Portal Team Registration (`/student/team-registration`)
- Upon login prior to portal activation, the sidebar and dashboard lock navigation strictly to **Team Registration**.
- Student enters their own registration number and selects an unassigned batch classmate's registration number.
- Backend validates: same batch, neither student already belongs to a team, not selecting self, and current server timestamp is before `batch.registrationDeadline`.
- A `TEAM-XXX` code and `TeamRegistrationRequest` are generated and emailed to both teammates.

### Stage 2 — Portal Activation & Topic / Proposal Submission (`/student/proposal`)
- Once the Coordinator triggers **Create Portals**, the student unlocks Dashboard, Proposal, Templates, Semester 7, Meetings, and Announcements.
- Team either selects an `AVAILABLE` supervisor topic or enters a custom project idea (if `allowOwnTopic` is enabled).
- **Mandatory AI Originality Gate**: Team must run `POST /api/student/proposal/ai-check` against `PreviousProjects` before submission.
- Team submits the proposal (`SUBMITTED_TO_SUPERVISOR`).

### Stage 3 — Private Chat Activation (`/student/chat`)
- Once the assigned Supervisor accepts the proposal (`SUPERVISOR_APPROVED`), `ChatRooms` is activated for the team + supervisor. Chat is blocked before proposal acceptance.

### Stage 4 — Semester 7 Deliverables & Defense (`/student/semester-7`)
- Team uploads Semester 7 artifacts (`PROPOSAL`, `PRESENTATION_S7`, etc.) while Semester 7 phase status is `OPEN`.
- Tracks version history, supervisor signatures, and coordinator dual-stamped certificate PDFs.
- Attends scheduled Semester 7 defense. On `PASS`, Semester 7 locks (`LOCKED`) and Semester 8 unlocks (`OPEN`).

### Stage 5 — Semester 8 Final Deliverables & Graduation (`/student/semester-8`)
- Team uploads final source code repository links, live deployment links, thesis document (`THESIS`), and final presentation (`PRESENTATION_S8`).
- Completes dual-signing with Supervisor & Coordinator and passes Semester 8 final defense (`PASS` -> team status `COMPLETED`).

### Student Portal Notifications
- The header bell icon (`StudentNotificationModal`) displays **own-portal notifications only** (registration status, proposal reviews, document signatures/seals, scheduled meetings, defense results, team chat messages, and relevant batch/team announcements) without raw email logs or external credentials.

---

## 4. Faculty Supervisor Workflow
1. **Topic Publishing (`/supervisor/topics`)**:
   - Publish research/project ideas for assigned `(Batch, Semester)` scopes. Topics auto-mark `OCCUPIED` upon proposal approval.
2. **Proposal Evaluation (`/supervisor/proposals`)**:
   - Review incoming team proposals (showing `Team`, `Student Reg No`, `Project Title`, and AI Similarity score).
   - Enforces `maxTeamsPerSupervisor` capacity limit before approving.
   - Actions: **Approve** (assigns `team.supervisorId`, sets `projectTitle`, opens `ChatRoom`, sets `SUPERVISOR_APPROVED`), **Request Changes**, or **Reject**.
3. **Team Supervision & Document Signing (`/supervisor/teams`, `/supervisor/documents`, `/supervisor/chat`, `/supervisor/meetings`)**:
   - Monitor assigned teams (`Team Code`, `Student Members`, `Student Reg No`, `Project Title`, `Phase`).
   - Communicate via private team chat rooms and schedule consultation meetings.
   - Digitally sign uploaded deliverables (`SUPERVISOR_SIGNED`) using stored faculty signature, advancing them to the Coordinator for official departmental sealing.

---

## 5. External / Internal Examiner Workflow (`/examiner/dashboard`)
1. Examiner views all presentations assigned to their `userId` (displaying `Team Code`, `Student Reg No`, `Defense Title`, `Semester`, `Schedule`, and `Result`).
2. Submits marks, maximum marks, evaluation comments, and verdict (`PASS` or `FAIL_IDEA`):
   - **Semester 7 `PASS`**: Automatically locks Semester 7 phase (`LOCKED`) and locks all Sem 7 documents (`isLocked: true`), opens Semester 8 phase (`OPEN`), and advances `team.semesterNumber = 8`.
   - **Semester 8 `PASS`**: Completes Semester 8 phase (`COMPLETED`) and graduates the team (`team.status = 'COMPLETED'`).
   - **`FAIL_IDEA`**: Resets proposal flow so the team must revise/resubmit a fresh project idea for re-approval.
3. Dispatches automated defense result emails to students, supervisor, and coordinator.
