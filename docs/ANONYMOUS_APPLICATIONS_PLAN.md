# Anonymous Applications & Candidate Management Plan

> **Status**: Phase 3 Complete (Core)
> **Last Updated**: December 31, 2025
> **Author**: Development Team

---

## Table of Contents

1. [Overview](#overview)
2. [Application Flows](#application-flows)
3. [Database Schema Changes](#database-schema-changes)
4. [OneDrive Integration](#onedrive-integration)
5. [Implementation Phases](#implementation-phases)
6. [API Endpoints](#api-endpoints)
7. [Progress Tracking](#progress-tracking)

---

## Overview

### Goals

1. Allow **anonymous job applications** without requiring signup
2. Maintain **registered candidates** with full profiles for one-click apply
3. Store all CVs/documents in **OneDrive** with structured folders
4. **AI-powered CV parsing** for both anonymous and registered applicants
5. Email notifications for application status updates

### Key Decisions

| Decision | Choice |
|----------|--------|
| Anonymous applicant storage | New `GuestApplicant` table |
| Auto-link on signup | Yes - match by email |
| Show in Candidates list | No - only in job pipeline |
| Convert to Candidate action | No - not needed |
| Duplicate anonymous apps | Allowed - prompt to register |
| Email verification | Trust provided email |
| File storage | OneDrive (single folder, structured) |

---

## Application Flows

### Flow 1: Registered Candidate (Careers Portal)

```
┌─────────────────────────────────────────────────────────────────┐
│                    REGISTERED CANDIDATE FLOW                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. SIGNUP                                                       │
│     └─> Email + Password                                         │
│         └─> Email verification (optional)                        │
│                                                                  │
│  2. ONBOARDING                                                   │
│     └─> Enter: Name, Phone, LinkedIn (optional)                  │
│     └─> Upload CV                                                │
│         └─> CV → OneDrive (/Candidates/{id}/)                    │
│         └─> AI parses CV → Extract skills, experience            │
│     └─> Create Candidate profile in database                     │
│                                                                  │
│  3. APPLY TO JOB                                                 │
│     └─> One-click apply (CV already on file)                     │
│     └─> Optional: Add cover letter                               │
│     └─> Application created with candidateId                     │
│                                                                  │
│  4. TRACK & NOTIFICATIONS                                        │
│     └─> View all applications in dashboard                       │
│     └─> Receive job alert emails (new matching jobs)             │
│     └─> Receive application status emails                        │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Flow 2: HR-Added Candidate (HR Portal)

```
┌─────────────────────────────────────────────────────────────────┐
│                    HR-ADDED CANDIDATE FLOW                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. HR CLICKS "Add Candidate"                                    │
│     └─> Upload CV (required)                                     │
│     └─> Enter email (required), name (optional - AI extracts)    │
│                                                                  │
│  2. BACKEND PROCESSING                                           │
│     └─> CV → OneDrive (/Candidates/{id}/)                        │
│     └─> AI parses CV → Extract name, email, phone, skills, etc.  │
│     └─> Create Candidate profile                                 │
│                                                                  │
│  3. ADD TO JOB PIPELINE                                          │
│     └─> HR selects job(s) to add candidate to                    │
│     └─> Application(s) created with candidateId                  │
│                                                                  │
│  4. CANDIDATE RECEIVES                                           │
│     └─> Email: "You've been added to [Job] pipeline"             │
│     └─> Link to create account (optional)                        │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Flow 3: Anonymous Applicant (Careers Portal)

```
┌─────────────────────────────────────────────────────────────────┐
│                   ANONYMOUS APPLICANT FLOW                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  1. VIEW JOB & CLICK "Apply"                                     │
│     └─> Prompt: "Sign up for benefits" (dismissable)             │
│     └─> User chooses "Continue without account"                  │
│                                                                  │
│  2. APPLICATION FORM                                             │
│     └─> Required: Name, Email, Phone, CV upload                  │
│     └─> Optional: Cover letter, LinkedIn URL                     │
│                                                                  │
│  3. BACKEND PROCESSING                                           │
│     └─> CV → OneDrive (/Applications/{jobId}/{visitorId}/)       │
│     └─> AI parses CV → Extract skills, experience                │
│     └─> Create AnonymousApplicant record                         │
│     └─> Create Application with anonymousApplicantId             │
│     └─> Parsed data stored as JSON on AnonymousApplicant         │
│                                                                  │
│  4. CONFIRMATION                                                 │
│     └─> Show success message                                     │
│     └─> Prompt again: "Create account to track your application" │
│     └─> Email: Application received confirmation                 │
│                                                                  │
│  5. SUBSEQUENT APPLICATIONS (same email)                         │
│     └─> Allowed - creates new AnonymousApplicant record          │
│     └─> Prompt: "You've applied before. Sign up to manage all"   │
│                                                                  │
│  6. IF USER LATER SIGNS UP                                       │
│     └─> System detects email match                               │
│     └─> All AnonymousApplicant records → linked to new Candidate │
│     └─> Applications updated: anonymousApplicantId → candidateId │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### HR View of Anonymous Applicants

```
┌─────────────────────────────────────────────────────────────────┐
│                    HR PIPELINE VIEW                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  "All Candidates" Page:                                          │
│     └─> Shows ONLY Candidate profiles (registered + HR-added)   │
│     └─> Anonymous applicants NOT shown here                      │
│                                                                  │
│  Job Pipeline (Kanban) View:                                     │
│     └─> Shows ALL applicants for that job                        │
│     └─> Registered: Normal card                                  │
│     └─> Anonymous: Card with "Guest" badge                       │
│                                                                  │
│  Anonymous Applicant Card:                                       │
│     ┌────────────────────────────┐                               │
│     │ 👤 John Doe        [Guest] │                               │
│     │ john@email.com             │                               │
│     │ Applied: Dec 30, 2025      │                               │
│     │ ─────────────────────────  │                               │
│     │ 📄 View CV  📧 Send Email  │                               │
│     │ ⚠️ Applied to 2 other jobs │ (if duplicate email)          │
│     └────────────────────────────┘                               │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Database Schema Changes

### New Tables

```prisma
// Guest applicant - no account, data stored per-application
model GuestApplicant {
  id          String   @id @default(uuid())

  // Basic info (provided by applicant)
  email       String
  fullName    String   @map("full_name")
  phone       String?
  linkedinUrl String?  @map("linkedin_url")

  // Parsed CV data (extracted by AI)
  parsedData  Json?    @map("parsed_data")

  // File references
  cvFileId    String?  @map("cv_file_id")
  cvFileName  String?  @map("cv_file_name")
  cvFileUrl   String?  @map("cv_file_url")

  // Company association
  companyId   String   @map("company_id")

  // Metadata
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")

  // Relations
  application Application?

  @@index([email])
  @@index([companyId])
  @@index([email, companyId])
  @@map("guest_applicants")
}

// Document storage for OneDrive files
model Document {
  id            String   @id @default(uuid())

  // OneDrive metadata
  oneDriveId    String   @unique  // OneDrive item ID
  fileName      String
  fileSize      Int?
  mimeType      String?
  webUrl        String?  // OneDrive web view URL
  downloadUrl   String?  // Direct download URL (may expire)

  // Organization
  folder        String   // e.g., "/Candidates/123/" or "/Applications/456/789/"
  documentType  DocumentType

  // Relations
  candidateId   String?
  candidate     Candidate? @relation(fields: [candidateId], references: [id])

  applicationId String?
  application   Application? @relation(fields: [applicationId], references: [id])

  // Metadata
  uploadedBy    String?  // User ID who uploaded
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  @@index([candidateId])
  @@index([applicationId])
  @@index([oneDriveId])
}

enum DocumentType {
  CV
  COVER_LETTER
  PORTFOLIO
  CERTIFICATE
  OTHER
}
```

### Modified Tables

```prisma
model Application {
  id                    String   @id @default(uuid())

  // EITHER candidateId OR anonymousApplicantId (not both)
  candidateId           String?
  candidate             Candidate? @relation(fields: [candidateId], references: [id])

  anonymousApplicantId  String?  @unique  // One-to-one with AnonymousApplicant
  anonymousApplicant    AnonymousApplicant? @relation(fields: [anonymousApplicantId], references: [id])

  jobId                 String
  job                   Job @relation(fields: [jobId], references: [id])

  // Application data
  status                ApplicationStatus @default(NEW)
  stage                 String?
  coverLetter           String?

  // Documents attached to this application
  documents             Document[]

  // ... rest of existing fields

  @@index([candidateId])
  @@index([anonymousApplicantId])
  @@index([jobId])
}

model Candidate {
  id            String   @id @default(uuid())

  // Link to user account (for registered candidates)
  userId        String?  @unique
  user          User?    @relation(fields: [userId], references: [id])

  // Profile data
  email         String
  name          String
  phone         String?
  linkedinUrl   String?

  // Parsed CV data
  parsedData    Json?

  // Primary CV (most recent)
  cvFileId      String?
  cvFileName    String?
  cvFileUrl     String?

  // All documents
  documents     Document[]

  // ... rest of existing fields

  @@index([email])
  @@index([userId])
}
```

---

## OneDrive Integration

### Folder Structure

```
/TalentPool/                          # Root folder (configured in env)
├── /Candidates/                      # Registered candidates
│   ├── /{candidateId}/
│   │   ├── cv_2025-01-15.pdf        # CV with date
│   │   ├── cover_letter.pdf
│   │   └── portfolio.zip
│   └── /{candidateId}/
│       └── ...
│
└── /Applications/                    # Anonymous applications
    ├── /{jobId}/
    │   ├── /{visitorId}_2025-01-15/
    │   │   ├── cv.pdf
    │   │   └── cover_letter.pdf
    │   └── /{visitorId}_2025-01-15/
    │       └── ...
    └── /{jobId}/
        └── ...
```

### Environment Variables

```env
# OneDrive / Microsoft Graph API
MICROSOFT_CLIENT_ID=your-app-client-id
MICROSOFT_CLIENT_SECRET=your-app-client-secret
MICROSOFT_TENANT_ID=your-tenant-id
ONEDRIVE_ROOT_FOLDER=/TalentPool       # Root folder path in OneDrive
```

### Required Azure Permissions

The Azure App Registration needs these Microsoft Graph API permissions:

| Permission | Type | Description |
|------------|------|-------------|
| `Files.ReadWrite` | Delegated | Read/write user's files |
| `Files.ReadWrite.All` | Application | Read/write all files (for backend service) |
| `User.Read` | Delegated | Sign in and read user profile |

### OneDrive Service (Backend)

```typescript
// services/oneDriveService.ts

interface UploadResult {
  fileId: string;
  fileName: string;
  webUrl: string;
  downloadUrl: string;
  size: number;
}

class OneDriveService {
  // Upload file to specific folder
  async uploadFile(
    buffer: Buffer,
    fileName: string,
    folder: string
  ): Promise<UploadResult>

  // Get download URL (refreshes if expired)
  async getDownloadUrl(fileId: string): Promise<string>

  // Delete file
  async deleteFile(fileId: string): Promise<void>

  // Create folder if not exists
  async ensureFolder(folderPath: string): Promise<void>

  // List files in folder
  async listFiles(folderPath: string): Promise<FileInfo[]>
}
```

---

## Implementation Phases

### Phase 1: Database Schema ✅ Complete

**Goal**: Set up new tables and modify existing ones

**Tasks**:
- [x] Create `GuestApplicant` model (stores anonymous applicant info)
- [x] Create `Document` model (OneDrive file references)
- [x] Add `DocumentType` enum (CV, COVER_LETTER, PORTFOLIO, CERTIFICATE, ID_DOCUMENT, OTHER)
- [x] Modify `Application` model (make candidateId optional, add guestApplicantId)
- [x] Modify `Candidate` model (add documents relation)
- [x] Add `GUEST` to `ApplicationSource` enum
- [x] Push schema to database
- [x] Generate Prisma client

**Files modified**:
- `packages/database/prisma/schema.prisma`

**Completed**: December 31, 2025

---

### Phase 2: OneDrive Integration ✅ Complete

**Goal**: Connect to OneDrive and enable file uploads

**Tasks**:
- [x] Set up Azure App Registration (user task - Files.ReadWrite.All Application permission)
- [x] Install dependencies (@microsoft/microsoft-graph-client, @azure/identity)
- [x] Create OneDrive service with Microsoft Graph API (Client Credentials flow)
- [x] Implement file upload function (simple + resumable for large files)
- [x] Implement file download/URL refresh
- [x] Implement folder creation (recursive)
- [x] Add environment variables (ONEDRIVE_USER_ID, ONEDRIVE_ROOT_FOLDER)
- [x] Create file upload API endpoint (POST /api/files/upload)
- [x] Create file download/view/delete API endpoint (GET/DELETE /api/files/[id])

**Files created**:
- `apps/web/src/lib/onedrive.ts` - OneDrive service with Graph API
- `apps/web/src/app/api/files/upload/route.ts` - File upload endpoint
- `apps/web/src/app/api/files/[id]/route.ts` - File get/delete endpoint

**Dependencies installed**:
- `@microsoft/microsoft-graph-client`
- `@azure/identity`

**Completed**: December 31, 2025

---

### Phase 3: Careers Portal - Anonymous Flow ✅ Complete (Core)

**Goal**: Allow anonymous job applications

**Tasks**:
- [x] Create application form component (name, email, phone, CV)
- [x] Add CV upload to OneDrive
- [x] Create API endpoint for anonymous applications
- [ ] Integrate AI CV parsing (deferred to Phase 5)
- [x] Add "sign up for benefits" prompts
- [x] Confirmation page with register prompt
- [ ] Application received email (deferred to Phase 6)

**Files created**:
- `apps/careers/src/components/GuestApplicationForm.tsx` - Guest application form with CV upload
- `apps/web/src/app/api/careers/apply/guest/route.ts` - API endpoint for guest applications

**Files modified**:
- `apps/careers/src/app/jobs/[id]/page.tsx` - Added "Apply as Guest" option in sidebar and mobile view

**Completed**: December 31, 2025

---

### Phase 4: Careers Portal - Registered Flow ⬜ Not Started

**Goal**: Full candidate registration and one-click apply

**Tasks**:
- [ ] Signup page with email/password
- [ ] Onboarding wizard (profile + CV upload)
- [ ] Candidate dashboard (view applications)
- [ ] One-click apply button for registered users
- [ ] Auto-link anonymous applications on signup
- [ ] Job alert email preferences

**Files to create**:
- `apps/careers/src/app/signup/page.tsx`
- `apps/careers/src/app/onboarding/page.tsx`
- `apps/careers/src/app/dashboard/page.tsx`
- `apps/careers/src/app/dashboard/applications/page.tsx`
- `apps/web/src/app/api/careers/candidates/route.ts`

---

### Phase 5: HR Portal Updates ⬜ Not Started

**Goal**: Display anonymous applicants in job pipeline

**Tasks**:
- [ ] Update job pipeline to show anonymous applicants
- [ ] Add "Guest" badge to anonymous applicant cards
- [ ] Show "applied to X other jobs" for duplicate emails
- [ ] CV viewer component (loads from OneDrive)
- [ ] Update "Add Candidate" to upload CV to OneDrive

**Files to modify**:
- `apps/web/src/app/(dashboard)/jobs/[id]/pipeline/page.tsx`
- `apps/web/src/components/pipeline/ApplicantCard.tsx`
- `apps/web/src/components/CVViewer.tsx` (create)

---

### Phase 6: Email Notifications ⬜ Not Started

**Goal**: Send appropriate emails to all applicant types

**Tasks**:
- [ ] Application received email (all)
- [ ] Application status change email (all)
- [ ] New job alert email (registered only)
- [ ] "Complete your profile" reminder (registered, incomplete)
- [ ] Email templates

**Files to create/modify**:
- `apps/web/src/lib/email/templates/`
- `apps/web/src/lib/email/sendApplicationEmail.ts`
- `apps/web/src/lib/email/sendJobAlert.ts`

---

## API Endpoints

### New Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/careers/apply/anonymous` | Submit anonymous application |
| POST | `/api/careers/candidates` | Register new candidate |
| POST | `/api/careers/candidates/onboard` | Complete onboarding |
| GET | `/api/careers/candidates/me` | Get current candidate profile |
| GET | `/api/careers/candidates/me/applications` | Get my applications |
| POST | `/api/careers/apply/registered` | One-click apply (registered) |
| POST | `/api/files/upload` | Upload file to OneDrive |
| GET | `/api/files/[id]` | Get file download URL |
| GET | `/api/files/[id]/view` | Proxy file for viewing |

### Modified Endpoints

| Method | Endpoint | Changes |
|--------|----------|---------|
| GET | `/api/jobs/[id]/applications` | Include anonymous applicants |
| POST | `/api/candidates` | Upload CV to OneDrive |

---

## Progress Tracking

### Checklist

| Phase | Status | Started | Completed |
|-------|--------|---------|-----------|
| Phase 1: Database Schema | ✅ Complete | Dec 30, 2025 | Dec 31, 2025 |
| Phase 2: OneDrive Integration | ✅ Complete | Dec 31, 2025 | Dec 31, 2025 |
| Phase 3: Anonymous Flow | ✅ Complete (Core) | Dec 31, 2025 | Dec 31, 2025 |
| Phase 4: Registered Flow | ⬜ Not Started | - | - |
| Phase 5: HR Portal Updates | ⬜ Not Started | - | - |
| Phase 6: Email Notifications | ⬜ Not Started | - | - |

### Blockers

| Blocker | Status | Notes |
|---------|--------|-------|
| Azure App Permission grant | ✅ Resolved | `Files.ReadWrite.All` Application permission granted |

### Notes

- **2025-12-30**: Initial plan created. Waiting for Azure/OneDrive setup confirmation.
- **2025-12-31**: Phase 1 complete - Database schema updated with GuestApplicant, Document models. Used `prisma db push` to sync (drift from migrations).
- **2025-12-31**: Phase 2 complete - OneDrive integration implemented. Created service with Client Credentials flow, file upload/download API endpoints. Ready for Phase 3 (Anonymous Applications Flow).
- **2025-12-31**: Phase 3 (Core) complete - Anonymous applications now working! Created GuestApplicationForm component with CV upload, guest apply API endpoint, and integrated "Apply as Guest" button in job detail page. Deferred AI CV parsing to Phase 5 and email notifications to Phase 6.

---

## Appendix

### A. AI CV Parsing Schema

The AI will extract and structure CV data as follows:

```typescript
interface ParsedCVData {
  // Personal
  name?: string;
  email?: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;

  // Professional
  summary?: string;
  currentTitle?: string;
  yearsOfExperience?: number;

  // Skills
  skills: string[];
  languages?: { language: string; proficiency: string }[];

  // Experience
  experience: {
    company: string;
    title: string;
    startDate?: string;
    endDate?: string;
    current?: boolean;
    description?: string;
  }[];

  // Education
  education: {
    institution: string;
    degree: string;
    field?: string;
    graduationDate?: string;
  }[];

  // Certifications
  certifications?: {
    name: string;
    issuer?: string;
    date?: string;
  }[];
}
```

### B. Email Templates Needed

1. **application_received.html** - Sent when application submitted
2. **application_status_change.html** - Sent when status changes
3. **new_job_alert.html** - Sent when matching job posted (registered only)
4. **complete_profile_reminder.html** - Sent if profile incomplete
5. **welcome_registered.html** - Sent on successful registration
