# System Architecture — University FYP Management System

## 1. Architectural Overview
The **University Final Year Project (FYP) Management System** is a unified full-stack TypeScript/React web application engineered for the Department of Computer Science & Software Engineering. It runs on a single Express HTTP server on port `3000` that serves both the RESTful `/api/*` backend and the React Single-Page Application (via Vite middleware in development and static `dist/` assets in production).

```
┌────────────────────────────────────────────────────────────────────┐
│                    Browser Client (React 19 + Vite)                │
│  AuthContext │ ProtectedRoute │ Role Portals (Admin/Coord/Sup/     │
│              │                │ Student/Examiner) │ Doc Viewer     │
└───────────────────────────────┬────────────────────────────────────┘
                                │ HTTPS / Cookie + Bearer JWT (/api/*)
┌───────────────────────────────▼────────────────────────────────────┐
│              Unified Express Server (server.ts :3000)              │
│  CORS + CookieParser + JSON (25MB) + API Router (/server/routes)   │
├────────────────────────────────────────────────────────────────────┤
│ Middleware Layer: authenticate (JWT) · requireSuperAdmin ·         │
│ requireCoordinatorAccess · requireSupervisorAccess · requireTeam   │
├────────────────────────────────────────────────────────────────────┤
│ Controllers Layer:                                                 │
│ auth · admin · coordinator · supervisor · student · examiner ·     │
│ common (chat, meetings, announcements, templates, files, emails)   │
├────────────────────────────────────────────────────────────────────┤
│ Domain Services Layer:                                             │
│ • emailService.ts       (Nodemailer SMTP + persistent Email log)   │
│ • aiService.ts          (@google/genai Gemini + word fallback)     │
│ • documentStampService  (pdf-lib & JSZip digital sig/seal stamps)  │
│ • cloudinaryService.ts  (Cloudinary REST / local disk fallback)    │
│ • auditService.ts       (Immutable AuditLog recorder)              │
└───────────────────────────────┬────────────────────────────────────┘
                                │
┌───────────────────────────────▼────────────────────────────────────┐
│       Dual Persistence Layer (UniversalCollection<T> in db.ts)     │
│   Primary: MongoDB Atlas via Mongoose (when MONGODB_URI active)    │
│   Mirror / Fallback: Local JSON Store (/server/data/*.json)        │
└────────────────────────────────────────────────────────────────────┘
```

---

## 2. Technology Stack

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Frontend UI** | React 19, React Router DOM v7, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React, Motion |
| **API Client & Docs** | Axios (`src/api/client.js`), SheetJS (`xlsx`) for Excel roster export/import, `docx-preview`, `mammoth` |
| **Backend Runtime** | Node.js, Express 4, TypeScript (`tsx` runtime), `dotenv`, `cookie-parser`, `cors` |
| **Authentication** | `jsonwebtoken` (7-day JWT), `bcryptjs` (salt rounds = 10), HTTP-only cookies + Bearer headers |
| **Persistence** | Mongoose 9 (MongoDB / MongoDB Atlas) + mirrored JSON file stores in `server/data/` |
| **AI Originality** | `@google/genai` (`gemini-3.8-flash` structured JSON output) with deterministic heuristic fallback |
| **PDF / DOCX Stamping** | `pdf-lib` (binary PDF certificate stamping) and `jszip` (OOXML DOCX manipulation) |
| **Email Pipeline** | `nodemailer` (live SMTP when configured, `jsonTransport` tracked simulation otherwise) |
| **File Storage** | Cloudinary upload integration with local `/server/uploads` disk fallback |

---

## 3. Repository Structure

```text
/
├── server.ts                          # Single entry point (Express + Vite dev / static dist)
├── index.html                         # SPA HTML shell
├── package.json                       # Scripts (dev, build, start, lint) & dependencies
├── .env.example                       # Environment template
├── server/
│   ├── config/
│   │   └── db.ts                      # UniversalCollection (MongoDB + JSON dual-store)
│   ├── models/
│   │   └── types.ts                   # 20 TypeScript entity schemas & interfaces
│   ├── middleware/
│   │   ├── auth.ts                    # JWT signToken, authenticate, requireCapability
│   │   └── authorization.ts           # Dynamic AcademicAssignments RBAC guards
│   ├── routes/
│   │   └── api.ts                     # Central REST API route definitions
│   ├── controllers/
│   │   ├── authController.ts          # Login, profile, password change, sig/stamp upload
│   │   ├── adminController.ts         # Users, Batches, Assignments, Settings, Audit, Seed
│   │   ├── coordinatorController.ts   # Students, Excel batch import, Portals, Defenses
│   │   ├── supervisorController.ts    # Teams, Topics, Proposal reviews, Doc signatures
│   │   ├── studentController.ts       # Team registration, AI check, Docs, Notifications
│   │   ├── examinerController.ts      # Assigned defenses & grading (Sem 7->8 transition)
│   │   └── commonController.ts        # Chat, Meetings, Announcements, Files, Emails
│   ├── services/
│   │   ├── aiService.ts               # Gemini proposal originality engine
│   │   ├── auditService.ts            # Audit log persistence
│   │   ├── cloudinaryService.ts       # Binary cloud/local upload handler
│   │   ├── documentStampService.ts    # PDF & DOCX dual-signature & seal embedding
│   │   └── emailService.ts            # Nodemailer departmental notification dispatcher
│   ├── seed/
│   │   └── seedData.ts                # Initial Super Admin, settings, & optional demo reset
│   └── data/                          # JSON persistence mirrors (*.json)
└── src/
    ├── App.jsx                        # BrowserRouter & portal route tree
    ├── api/client.js                  # Axios instance with JWT interceptor
    ├── context/AuthContext.jsx        # Session state & activeAssignment switcher
    ├── layouts/DashboardLayout.jsx    # Sidebar + Header + Outlet workspace shell
    ├── components/
    │   ├── common/                    # Header, Sidebar, DataTable, Modal, Modals
    │   └── guards/ProtectedRoute.jsx  # Client-side route protection
    └── pages/
        ├── auth/                      # Login
        ├── admin/                     # 6 Admin management pages
        ├── coordinator/               # 9 Coordinator workflow pages
        ├── supervisor/                # 8 Supervisor workspace pages
        ├── student/                   # 9 Student portal pages
        ├── examiner/                  # Examiner defense grading page
        └── common/                    # DocumentViewerPage
```

---

## 4. Dual Persistence Layer (`UniversalCollection<T>`)
Defined in `server/config/db.ts`, all 20 collections use `UniversalCollection<T>` with consistent string `_id` and `id` synchronization:
- When `MONGODB_URI` is connected (`mongoose.connection.readyState === 1`), reads and writes execute against Mongoose models (`{ strict: false, timestamps: true }`) and synchronize updates back to `server/data/<Collection>.json`.
- If MongoDB is unavailable or offline, operations seamlessly read/write from `server/data/<Collection>.json` with zero downtime, supporting `$in`, `$ne`, and functional predicates.

### Database Collections (20 Entities)
1. `Users` — Core identities (`ADMIN`, `FACULTY`, `STUDENT`), password hashes, signatures, stamps.
2. `Batches` — Academic cohorts (e.g., BSCS Spring 2026), current semester (`7` or `8`), deadlines, portal status.
3. `Semesters` — Semester 7 & Semester 8 lifecycle records per batch.
4. `AcademicAssignments` — Dynamic faculty scopes (`COORDINATOR`, `SUPERVISOR`, `EXAMINER`) bound to `(userId, batchId, semesterNumber)`.
5. `Students` — Student academic profiles linked to `userId`, `batchId`, `registrationNo`, and `teamId`.
6. `SupervisorTopics` — Project topics offered by supervisors (`AVAILABLE` / `OCCUPIED`).
7. `Teams` — Paired student teams (`TEAM-001`), assigned supervisor, semester, project title.
8. `TeamRegistrationRequests` — Pre-portal pairing submissions awaiting coordinator portal activation.
9. `Proposals` — Project abstracts, methodology, AI similarity score/reasoning, and review status.
10. `Phases` — Semester 7 (`phaseNumber: 1`) and Semester 8 (`phaseNumber: 2`) unlock/lock states per team.
11. `Documents` — Versioned submissions (`PROPOSAL`, `PRESENTATION_S7`, `CODE_REPO`, `THESIS`, `PRESENTATION_S8`) with embedded `supervisorApproval` and `coordinatorApproval`.
12. `Templates` — Downloadable departmental document templates managed by coordinators.
13. `ChatRooms` — Supervisor-team rooms unlocked strictly after proposal acceptance.
14. `Messages` — Timestamped team chat messages.
15. `Announcements` — Notices scoped to `BATCH`, `TEAM`, or `SUPERVISOR_TEAMS`.
16. `Meetings` — Scheduled consultations with date, time, location, and optional meeting link.
17. `Presentations` — Scheduled defense sessions with assigned examiner, marks, and `PASS` / `FAIL_IDEA` / `PENDING` result.
18. `AuditLogs` — Immutable chronological event trail of administrative and academic actions.
19. `PreviousProjects` — Historical FYP archive used as corpus for AI similarity detection.
20. `SystemSettings` — Configurable rules (`maxTeamsPerSupervisor`, `teamSize`, `proposalSimilarityThreshold`, `allowOwnTopic`).
21. `Emails` — Persistent dispatch log of automated system emails (credentials, proposals, documents, meetings, chat, defenses, announcements).

---

## 5. Core Subsystems

### 5.1 Dual-Signature & Certificate Stamping (`documentStampService.ts`)
- **PDF Stamping (`pdf-lib`)**: Appends or embeds a formatted **Official Digital Approval & Endorsement Certificate** onto the submitted PDF containing the Supervisor's digital signature image, Coordinator's signature image, Departmental Seal stamp image, approval timestamps, and verification metadata.
- **DOCX Stamping (`jszip`)**: Injects verification endorsement blocks and signature image relationships directly inside `.docx` OOXML archives when downloading certificates.

### 5.2 AI Originality & Similarity Check (`aiService.ts`)
- Compares a student team's draft proposal against `db.PreviousProjects` using Google's Gemini SDK (`@google/genai`, model `gemini-3.8-flash`) with a strict JSON schema returning `similarityScore`, `riskLevel`, `similarProjects`, `matchingAreas`, `reasoning`, and `improvementSuggestions`.
- Automatically degrades to a deterministic weighted token-overlap comparison engine (`computeFallbackSimilarity`) if `GEMINI_API_KEY` is unconfigured or unreachable.

### 5.3 Portal Notifications vs. Email Dispatches
- **Staff & Admin Portals**: Poll `/api/emails` and render `EmailNotificationModal` showing delivered/simulated HTML emails (`SMTP` + internal persistent records).
- **Student Portal**: Polls `/api/student/notifications` and renders `StudentNotificationModal`, aggregating updates strictly from that student's own `teamId`, `batchId`, and `portalActive` state with zero exposure to raw email logs or other students' portals.
