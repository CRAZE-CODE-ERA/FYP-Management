# Credentials, Digital Seals & Environment Reference

This document summarizes account credential lifecycles, password synchronization, faculty digital signatures/stamps, email credential delivery rules, and required runtime environment variables.

---

## 1. Initial Bootstrap & Seeded Accounts
On server startup (`seedInitialData(false)` in `server/seed/seedData.ts`):
- **Default Super Admin**:
  - **Email**: `admin@university.edu`
  - **Password**: `Admin@123`
  - **Capability**: `ADMIN`
- On startup, no dummy batches or student records are created automatically unless a Super Admin explicitly triggers demo seeding (`POST /api/admin/seed-demo`).

When demo seeding is explicitly invoked via Super Admin settings:
- **Faculty Demo Accounts** use password `Faculty@123` (e.g., `ahmed@university.edu`, `bilal@university.edu`, `hamza@university.edu`, `usman@university.edu`).
- **Student Demo Accounts** use password `Student@123`.

> **Production Note**: Immediately change the default Super Admin password via the header **Profile / Change Password** modal after first deployment.

---

## 2. Account & Student Credential Lifecycle

### 2.1 Super Admin User Creation (`POST /api/admin/users`)
- Creates `ADMIN`, `FACULTY`, or `STUDENT` accounts.
- Hashes the password with `bcryptjs` (`passwordHash`) and maintains `visiblePassword` (and `portalPassword` on `Students`) so institutional coordinators/administrators can verify initial onboarding credentials when troubleshooting student access.
- Immediately dispatches an account credential email (without direct login URLs) to the provisioned user's email address.

### 2.2 Coordinator Single Registration & Excel Batch Import
- **Manual Registration (`POST /api/coordinator/batch/:batchId/students`)**: Creates both `User` (`STUDENT`) and `Student` (`registrationNo`, `batchId`, `portalPassword`) records and emails credentials to the student.
- **Excel Batch Import (`POST /api/coordinator/batch/:batchId/students/import-batch`)**:
  - Uses the **Export Template** `.xlsx` structure (`Registration No`, `Full Name`, `Institutional Email`, `Initial Password`).
  - Defaults `Initial Password` to `Student@123` if left blank in a row.
  - Skips conflicting/duplicate registration numbers or emails safely with per-row diagnostics, creates active accounts in bulk, and dispatches credentials-only notification emails to every newly imported student.

### 2.3 Portal Activation Credentials (`POST /api/coordinator/batch/:batchId/create-portals`)
- When the Coordinator activates portals for pending teams in a batch, each team member receives an email containing:
  - Team Code (`TEAM-XXX`) and Batch Name
  - Login Email, Registration Number, and current `portalPassword`
  - Teammate details (`name`, `registrationNo`)
- Direct login URLs are deliberately omitted (`omitDirectLinks: true`) from credential emails.

### 2.4 User Password Change (`POST /api/auth/change-password`)
- Available from the header **Change Password** modal across all roles.
- Validates `currentPassword` against `passwordHash` (`bcrypt.compare`), enforces minimum 6 characters, updates `passwordHash` and `visiblePassword`, syncs `Students.portalPassword` for student accounts, and records an audit event (`CHANGE_PASSWORD`).

---

## 3. Digital Signatures & Departmental Seals
Faculty (`SUPERVISOR`, `COORDINATOR`) and Super Admins configure reusable cryptographic-workflow visual credentials in the Header Profile modal (`POST /api/auth/upload-credential`):
- **Digital Signature (`signatureUrl` / `signatureDataUrl`)**:
  - Either upload a transparent PNG signature image OR click **Generate Digital Signature** (HTML5 canvas renders formatted signature image).
  - Required when a Supervisor signs team deliverables (`POST /api/supervisor/documents/:documentId/sign`).
- **Official Departmental Stamp (`stampUrl` / `stampDataUrl`)**:
  - Either upload a stamp image OR click **Generate Official Seal** (renders `CS & SE DEPARTMENT — OFFICIAL FYP SEAL`).
  - Required alongside the Coordinator's signature when officially sealing and locking deliverables (`POST /api/coordinator/documents/:documentId/sign`).
- Uploaded assets are stored via `cloudinaryService.ts` (Cloudinary REST API when configured, or local `/server/uploads` served via `/api/files/download/...`).

---

## 4. Environment Configuration (`.env` / `.env.example`)
Never commit real secrets into source control. Configure these variables in the deployment environment:

| Variable | Purpose |
| :--- | :--- |
| `PORT` | HTTP server port (defaults to `3000`) |
| `MONGODB_URI` | MongoDB / MongoDB Atlas connection URI (optional; JSON file store used if omitted) |
| `JWT_SECRET` | Secret key for signing 7-day authentication JWTs |
| `GEMINI_API_KEY` | Google Gemini API key for AI proposal originality evaluation |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud namespace for uploaded PDFs, signatures, and stamps |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `SMTP_HOST` | Outbound SMTP hostname for real email delivery |
| `SMTP_PORT` | SMTP port (e.g., `587` or `465`) |
| `SMTP_SECURE` | `true` for TLS port `465`, `false` for STARTTLS `587` |
| `SMTP_USER` | SMTP authentication username |
| `SMTP_PASS` | SMTP authentication password |
| `SMTP_FROM` | Sender identity header (e.g., `"Department of CS & SE" <fyp-notifications@university.edu.pk>`) |
| `APP_URL` | Public deployment base URL |
