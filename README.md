<p align="center">
  <img src="apps/web/public/images/readme-banner.svg" alt="SecureMaxTalent Banner" width="100%" />
</p>

<p align="center">
  <a href="#"><img src="https://img.shields.io/badge/Status-In_Development-DC2626?style=for-the-badge&logoColor=white" alt="Status" /></a>
  <img src="https://img.shields.io/badge/Version-1.0.0-DC2626?style=for-the-badge" alt="Version" />
  <img src="https://img.shields.io/badge/License-Proprietary-gray?style=for-the-badge" alt="License" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js" alt="Next.js" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/TailwindCSS-3-38bdf8?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind" />
  <img src="https://img.shields.io/badge/Neon-PostgreSQL-00e599?style=flat-square&logo=postgresql&logoColor=white" alt="Neon" />
  <img src="https://img.shields.io/badge/Prisma-ORM-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma" />
  <img src="https://img.shields.io/badge/Turborepo-Monorepo-EF4444?style=flat-square&logo=turborepo&logoColor=white" alt="Turborepo" />
</p>

---

## Overview

**SecureMaxTalent** is an enterprise-grade Applicant Tracking System (ATS) built with modern technologies. It streamlines the entire recruitment process from job posting to candidate onboarding, featuring CV parsing for quick profile entry, Microsoft 365 email and calendar integration, OneDrive document storage, and a beautiful candidate careers portal.

---

## Key Features

### 🏢 HR Dashboard
A comprehensive management interface for recruitment teams:
- **Job Management** - Create, edit, and manage job postings with rich descriptions
- **Candidate Pipeline** - Visual Kanban board for tracking applicants through stages
- **Application Review** - Detailed candidate profiles with resume viewer
- **Team Collaboration** - Multi-user support with role-based permissions
- **Analytics Dashboard** - Track hiring metrics and pipeline health

### 🌐 Careers Portal
Beautiful public-facing careers page for candidates:
- **Job Listings** - Browse open positions with filters and search
- **Easy Applications** - Streamlined application process
- **Mobile Responsive** - Apply from any device
- **Company Branding** - Customizable to match your brand

### 📄 CV Parsing
Fast, rule-based extraction (no AI services or keys needed):
- **Profile prefill** - Name, contact details, experience and education read from PDF and DOCX CVs
- **Skills Extraction** - Skills picked out of the CV text for the candidate profile

### 📁 Document Management
Seamless file handling with cloud integration:
- **Microsoft OneDrive** - Direct integration for resume storage
- **Multi-format Support** - PDF, DOCX, and image resume uploads
- **Secure Storage** - Enterprise-grade document security
- **Quick Preview** - In-app document viewing

### 📧 Communication Hub
Built-in tools for candidate engagement:
- **Email Integration** - Send emails directly from the platform
- **Template Library** - Pre-built email templates for common scenarios
- **Automated Notifications** - Keep candidates informed automatically
- **Interview Scheduling** - Coordinate interviews with ease

---

## Tech Stack

| Category | Technology |
|----------|------------|
| Monorepo | Turborepo |
| Frontend | Next.js 15 (App Router), TypeScript 5 |
| Backend | Next.js Route Handlers (in each app) |
| Styling | Tailwind CSS 3 |
| Database | PostgreSQL (Neon Serverless) |
| ORM | Prisma |
| Cache | PostgreSQL-backed distributed cache + in-memory L1 |
| Auth | JWT (jose) in httpOnly cookies, Google/Microsoft sign-in for candidates |
| Storage | Microsoft OneDrive (Graph API) |
| Email & Calendar | Microsoft 365 (Graph API) for candidate emails and Teams interviews, SMTP for account emails |
| Deployment | Vercel |

---

## Project Structure

```
securemaxtalent/
├── apps/
│   ├── web/                # HR dashboard (Next.js 15, API in src/app/api)
│   └── careers/            # Public careers site + candidate portal (Next.js 15)
├── packages/
│   ├── auth/               # JWT and password helpers
│   ├── database/           # Prisma schema and client
│   ├── ui/                 # Shared React components
│   └── utils/              # DB, cache, rate limit, storage, parsers, email, OAuth
├── e2e/                    # Playwright tests
├── turbo.json              # Turborepo configuration
└── README.md
```

---

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm 8+
- PostgreSQL (or Neon account)
- PostgreSQL (Neon or equivalent; used for DB and distributed cache/rate limits)
- Microsoft Azure AD app (for OneDrive)

### Installation

```bash
# Clone the repository
git clone https://github.com/syedarfan/securemaxtalent.git
cd securemaxtalent

# Install dependencies
pnpm install

# Set up environment variables
cp apps/web/.env.example apps/web/.env
cp apps/api/.env.example apps/api/.env
# Edit .env files with your credentials

# Generate Prisma client
pnpm db:generate

# Run database migrations
pnpm db:push

# Start development servers
pnpm dev
```

### Available Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start all apps in development mode |
| `pnpm build` | Build all apps for production |
| `pnpm lint` | Run ESLint across all packages |
| `pnpm db:generate` | Generate Prisma client |
| `pnpm db:push` | Push schema changes to database |
| `pnpm db:studio` | Open Prisma Studio |

---

## Screenshots

<details>
<summary>Click to expand screenshots</summary>

### Dashboard Overview
Main HR dashboard with key recruitment metrics and quick actions.

### Job Management
Create and manage job postings with rich text descriptions.

### Candidate Pipeline
Visual Kanban board for tracking candidates through hiring stages.

### Resume Viewer
In-app document preview alongside the parsed candidate profile.

### Careers Portal
Public-facing careers page with job listings and application form.

</details>

---

## API Documentation

Each app serves its own API from Next.js route handlers under `src/app/api`.

### Key Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/jobs` | List all job postings |
| POST | `/api/jobs` | Create new job posting |
| GET | `/api/candidates` | List candidates |
| POST | `/api/candidates` | Create candidate application |
| GET | `/api/applications/:id` | Application details |
| PATCH | `/api/applications/:id` | Update application stage |
| POST | `/api/applications/:id/interviews` | Schedule an interview |

---

## Changelog

### v1.0.0 (January 2025)
- Initial release
- HR Dashboard with job and candidate management
- Public careers portal
- CV parsing
- Microsoft OneDrive integration
- Email communication features
- Real-time notifications
- Mobile-responsive design

---

## Author

**Syed Arfan**

[![GitHub](https://img.shields.io/badge/GitHub-syedarfan-181717?style=flat-square&logo=github)](https://github.com/syedarfan)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-syedarfan-0A66C2?style=flat-square&logo=linkedin)](https://linkedin.com/in/syedarfan)

---

<p align="center">
  <sub>Built for modern recruitment teams who demand excellence</sub>
</p>
