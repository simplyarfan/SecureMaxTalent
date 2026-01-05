# Apex Talent - Comprehensive Codebase Audit Report

**Audit Date:** January 4, 2026
**Project:** /Users/syedarfan/Projects/apex-talent
**Auditor:** Automated Code Analysis
**Overall Health Score:** 5.5/10 (Needs Significant Improvement)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Dead Code & Unused Exports](#2-dead-code--unused-exports)
3. [Code Complexity & Duplication](#3-code-complexity--duplication)
4. [CI/CD Pipeline](#4-cicd-pipeline)
5. [Test Coverage](#5-test-coverage)
6. [API Rate Limiting](#6-api-rate-limiting)
7. [Security Audit](#7-security-audit)
8. [Project Structure](#8-project-structure)
9. [Dependencies Health](#9-dependencies-health)
10. [Error Handling](#10-error-handling)
11. [Performance Issues](#11-performance-issues)
12. [Logging & Monitoring](#12-logging--monitoring)
13. [Documentation](#13-documentation)
14. [Priority Action Items](#14-priority-action-items)

---

## 1. Executive Summary

### Overall Assessment

| Category | Score | Status |
|----------|-------|--------|
| Dead Code | 7/10 | Good - Minor cleanup needed |
| Code Duplication | 4/10 | Poor - Significant duplication |
| CI/CD | 2/10 | Critical - Not implemented |
| Test Coverage | 0/10 | Critical - Zero tests |
| Rate Limiting | 3/10 | Poor - Partial implementation |
| Security | 6/10 | Fair - Critical fixes needed |
| Project Structure | 6/10 | Fair - Some issues |
| Dependencies | 5/10 | Fair - 13 vulnerabilities |
| Error Handling | 5/10 | Fair - Gaps exist |
| Performance | 5/10 | Fair - N+1 queries found |
| Logging | 2/10 | Poor - No structured logging |
| Documentation | 2/10 | Poor - Missing most docs |

### Critical Issues Requiring Immediate Action

1. **ZERO TEST COVERAGE** - No tests exist
2. **NO CI/CD PIPELINE** - Manual deployments only
3. **13 SECURITY VULNERABILITIES** - 9 high severity
4. **MISSING AUTHORIZATION CHECKS** - IDOR vulnerabilities
5. **HARDCODED JWT SECRET FALLBACK** - Authentication bypass risk
6. **NO STRUCTURED LOGGING** - Production not ready
7. **3,500+ LINES OF DUPLICATED CODE** - Maintenance burden

---

## 2. Dead Code & Unused Exports

### Status: GOOD (Minor Cleanup Needed)

**Total Files Analyzed:** 351 TypeScript/JavaScript files

### Unused Dependencies (Safe to Remove)

| Package | App | Action |
|---------|-----|--------|
| recharts | web | Remove - never imported |
| framer-motion | web | Remove - never imported |
| zustand | web | Remove - never imported |
| react-email | web | Remove - redundant |

**Command to remove:**
```bash
npm remove recharts framer-motion zustand react-email --workspace=web
```

### Unused Exports

**React Email Components (6 exports never used):**
- `/apps/web/src/lib/email-templates/index.ts`
  - `ApplicationReceivedEmail`
  - `InterviewScheduledEmail`
  - `RejectionEmail`
  - `OfferLetterEmail`
  - `BaseLayout`
  - `render` (re-exported)

**Action:** Delete `/apps/web/src/lib/email-templates/` folder (5 component files) - these are orphaned.

### Deprecated Code

- `getGroqClient()` in `/apps/web/src/lib/groq.ts:483-486` - marked deprecated, remove entirely

### Cleanup Effort: ~50 minutes

---

## 3. Code Complexity & Duplication

### Status: POOR (Significant Refactoring Needed)

### Critical Duplication Found

| Category | Files | Lines Duplicated | Priority |
|----------|-------|------------------|----------|
| Authentication | 3 files | 747 lines | CRITICAL |
| Rate Limiting | 2 files | 213 lines | HIGH |
| Document Parsing | 4 files | 120+ lines | HIGH |
| Validation Logic | 3+ files | 50+ lines | HIGH |
| Email/Notifications | 4 files | 1,000+ lines | MEDIUM |
| Redis Cache | 2 files | 250 lines | MEDIUM |
| Database Init | 2 files | 68 lines | LOW |
| **TOTAL** | ~35 files | ~3,500 lines | - |

### Triple Authentication Implementation (CRITICAL)

Three completely separate auth systems:
- `/apps/api/src/auth/auth.service.ts` - NestJS/JWT
- `/apps/web/src/lib/auth.ts` - Next.js/JWT
- `/apps/careers/src/lib/portal-auth.ts` - Next.js/JOSE

**Issue:** Different bcrypt rounds (10 vs 12) creates security discrepancy!

### Duplicate Utilities (Both in web and careers)

- `background-jobs.ts`
- `db.ts`
- `notifications.ts`
- `onedrive.ts`
- `portal-auth.ts`
- `rate-limit.ts`
- `redis.ts`
- `smtp-email.ts`
- `pdf-parser.ts`
- `docx-parser.ts`

### Hardcoded Values Found

```typescript
// File size limits (3 locations)
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// JWT expiration (3 locations)
expiresIn: "15m"  // API
expiresIn: "7d"   // Web
setExpirationTime("7d")  // Careers

// Rate limits (2 locations with different interfaces)
{ limit: 5 }      // web
{ maxRequests: 5 } // careers - DIFFERENT FIELD NAME!
```

### Recommended Refactoring

**Phase 1 (Critical):** Extract to `packages/auth` - 40 hours
**Phase 2 (High):** Extract to `packages/utils` - 60 hours
**Phase 3 (Medium):** Consolidate notifications - 50 hours

---

## 4. CI/CD Pipeline

### Status: CRITICAL (Not Implemented)

### Current State

| Component | Status |
|-----------|--------|
| GitHub Actions | None |
| Automated Testing | None |
| Code Quality Gates | None |
| Docker | None |
| Deployment Automation | Partial (Vercel only) |
| Branch Protection | None |

### What Exists

- **Turbo** - Build orchestration configured
- **Vercel** - Web/Careers deployment (no API)
- **ESLint** - Per-app configuration (not enforced)

### Critical Missing

1. **No CI/CD workflows** - All manual
2. **No test pipelines** - Zero testing
3. **No security scanning** - Vulnerabilities undetected
4. **API has no deployment** - NestJS requires manual deploy
5. **No Docker configuration** - Can't containerize

### Recommended Workflow Structure

```
.github/workflows/
├── pr-checks.yml      # Lint, type-check, build, test
├── deploy.yml         # Deploy on merge to main
├── security-scan.yml  # CodeQL, npm audit
└── release.yml        # Version tagging
```

### Implementation Effort: 2-3 weeks

---

## 5. Test Coverage

### Status: CRITICAL (Zero Coverage)

### Current State

| Metric | Value |
|--------|-------|
| Test Files | 0 |
| Test Frameworks | None installed |
| Unit Tests | 0 |
| Integration Tests | 0 |
| E2E Tests | 0 |
| Coverage | 0% |

### Files Requiring Tests (88 total)

**Critical Priority:**
- Authentication (login, register, JWT, OAuth)
- CV Parsing & AI Match Scoring
- Email & Notification Services
- Database Operations (all CRUD)
- File Upload & Processing

### Recommended Testing Stack

```json
{
  "api": "jest + supertest",
  "web": "vitest + react-testing-library",
  "careers": "vitest + react-testing-library",
  "e2e": "playwright"
}
```

### Implementation Effort: 8-10 weeks to 80% coverage

---

## 6. API Rate Limiting

### Status: POOR (Partial Implementation)

### Protected Endpoints

| Endpoint | App | Limit | Status |
|----------|-----|-------|--------|
| POST /api/auth/login | web | 5/15min | Protected |
| POST /api/auth/forgot-password | web | 3/60min | Protected |
| POST /api/portal/auth/login | careers | 5/15min | Protected |

### UNPROTECTED Critical Endpoints

| Endpoint | Risk | Priority |
|----------|------|----------|
| POST /api/auth/register | Enumeration attacks | CRITICAL |
| POST /api/candidates/parse-cv | AI abuse ($$$) | CRITICAL |
| POST /api/applications/[id]/ai-match | AI abuse ($$$) | CRITICAL |
| POST /api/careers/apply/guest | Public, CV parsing | CRITICAL |
| ALL NestJS API endpoints | Full exposure | CRITICAL |
| All file upload endpoints | DoS risk | HIGH |
| All email endpoints | Spam relay | HIGH |

### Implementation Issues

1. **In-Memory Rate Limiting** - Doesn't work across serverless instances
2. **Upstash Redis Available but NOT Used** - Infrastructure exists, not utilized
3. **Inconsistent Interfaces** - `limit` vs `maxRequests` field names
4. **IP Detection Fallback** - Returns "127.0.0.1" in serverless (ineffective)

### Recommended Solution

Migrate to Upstash Ratelimit (already have Redis):
```typescript
import { Ratelimit } from '@upstash/ratelimit';
const ratelimit = new Ratelimit({
  redis: redis,
  limiter: Ratelimit.slidingWindow(5, '15m'),
});
```

---

## 7. Security Audit

### Status: MEDIUM-HIGH RISK

### Critical Vulnerabilities

#### 1. Missing Authorization Checks (IDOR)

**Affected Endpoints:**
- `GET /api/v1/candidates/:id` - Any user can access ANY candidate
- `GET /api/v1/applications/:id` - Cross-company access possible
- `GET /api/v1/jobs/:id` - No ownership verification

**Impact:** Cross-company data breach

#### 2. Hardcoded JWT Secret Fallback

**Location:** `/apps/api/src/auth/auth.module.ts:17`
```typescript
secret: configService.get<string>("JWT_SECRET") || "apex-talent-secret-key"
```

**Impact:** Authentication bypass if env var missing

#### 3. Sensitive Data in API Responses

Responses may include:
- `microsoftAccessToken`
- `microsoftRefreshToken`
- `emailVerifyToken`
- `resetToken`

### OWASP Top 10 Assessment

| Category | Status | Severity |
|----------|--------|----------|
| A01 Broken Access Control | FOUND | CRITICAL |
| A02 Cryptographic Failures | PARTIAL | MEDIUM |
| A03 Injection | SAFE | - |
| A04 Insecure Design | FOUND | MEDIUM |
| A05 Security Misconfiguration | FOUND | MEDIUM |
| A06 Vulnerable Components | CHECK | Unknown |
| A07 Authentication Failures | FOUND | CRITICAL |
| A08 Data Integrity Failures | PARTIAL | MEDIUM |
| A09 Logging Failures | FOUND | MEDIUM |
| A10 SSRF | SAFE | - |

### Missing Security Features

- No Row-Level Security (RLS) in PostgreSQL
- No CSRF protection on OAuth state (sameSite: "lax")
- No rate limiting on auth endpoints
- No token refresh rotation
- No `Strict-Transport-Security` header
- No `Content-Security-Policy` header
- No 2FA/MFA
- No account lockout after failed attempts

### Immediate Fixes Required

1. Remove JWT secret fallback - throw error if missing
2. Add authorization checks to all controllers
3. Exclude sensitive fields from API responses
4. Implement rate limiting on auth endpoints
5. Add HSTS and CSP headers

---

## 8. Project Structure

### Status: FAIR (Some Issues)

### Current Structure

```
apex-talent/
├── apps/
│   ├── api              (NestJS - 6 modules)
│   ├── careers          (Next.js - portal)
│   └── web              (Next.js - dashboard)
├── packages/
│   ├── config-tailwind  (EMPTY - unused)
│   ├── config-typescript (EMPTY - unused)
│   ├── database         (Prisma - good)
│   └── ui               (Components - misconfigured)
```

### Issues Found

1. **Empty Config Packages** - `config-tailwind` and `config-typescript` serve no purpose
2. **UI Package Misconfigured** - Points to source, not dist
3. **No Shared Utilities Package** - 8+ duplicated utilities
4. **Missing ESLint/Prettier Root Config** - Each app has own config
5. **No Testing Infrastructure** - Zero test setup
6. **Missing Documentation** - No README files

### Recommendations

1. Delete empty `config-*` packages
2. Create `packages/utils` for shared code
3. Fix UI package.json (point to dist)
4. Add root ESLint/Prettier configuration
5. Add comprehensive documentation

---

## 9. Dependencies Health

### Status: FAIR (Security Issues)

### Security Vulnerabilities: 13 Total

**High Severity (9):**
- glob - Command injection
- qs - DoS via memory exhaustion
- tmp - Arbitrary file write
- @nestjs/cli, @nestjs/core, @nestjs/platform-express
- express, body-parser, eslint-config-next

**Resolution:** Upgrade NestJS to v11 (breaking changes)

### Version Inconsistencies

| Package | API | Web | Careers |
|---------|-----|-----|---------|
| bcryptjs | 2.4.3 | 3.0.3 | 3.0.3 |

**Issue:** Different bcrypt versions = potential hash incompatibility

### Outdated Packages (Major Updates)

| Package | Current | Latest |
|---------|---------|--------|
| @nestjs/* | 10.x | 11.x |
| next | 15.5.9 | 16.1.1 |
| react | 18.3.1 | 19.2.3 |
| tailwindcss | 3.4.19 | 4.1.18 |
| zod | 3.25.76 | 4.3.5 |
| framer-motion | 11.18.2 | 12.23.26 |

### Bundle Size Concerns

| Package | Size | Concern |
|---------|------|---------|
| pdfjs-dist | ~800KB | Very large |
| mammoth | ~200KB | Consider server-only |
| recharts | ~200KB | Outdated (v2 vs v3) |
| @azure/identity | ~150KB | Large auth lib |

---

## 10. Error Handling

### Status: FAIR (Gaps Exist)

### Strengths

- Consistent try-catch blocks (341+ catch blocks)
- Proper HTTP status codes (400, 401, 404, 500)
- User-friendly error messages (mostly)

### Critical Issues

1. **No React Error Boundaries** - App crashes on component errors
2. **Silent Promise Rejections** - `.catch(() => {})` patterns hide failures
3. **No Centralized Error Logging** - Errors lost after restart
4. **Third-party API Failures Not Handled** - Teams, OneDrive, Groq

### Files with Poor Error Handling

```
CRITICAL:
- /apps/web/src/app/layout.tsx (missing error boundary)
- /apps/web/src/app/providers.tsx (no ErrorBoundary wrapper)

HIGH:
- /apps/web/src/app/api/jobs/route.ts (.catch(() => {}) patterns)
- /apps/web/src/app/api/interviews/schedule/route.ts (email failures silent)
```

### Missing Error Types

No custom error classes for:
- ValidationError
- DatabaseError
- ExternalAPIError
- AuthenticationError

---

## 11. Performance Issues

### Status: FAIR (Optimization Needed)

### Database Issues

#### N+1 Query in `/api/jobs/[id]/applicants` (CRITICAL)

```typescript
// Sequential queries in loop - 20 applicants = 20+ queries
for (const group of otherApps) {
  const candidate = await prisma.candidate.findUnique({...});
  // or
  const guest = await prisma.guestApplicant.findUnique({...});
}
```

#### Missing Database Indexes

- `applications(jobId, status, createdAt DESC)`
- `activities(entityType, entityId, createdAt DESC)`
- `interviews(applicationId, scheduledAt DESC)`

### Frontend Issues

#### Missing useCallback/useMemo

```typescript
// Creates new function every render
const toggleSelect = (id: string) => {...}

// Should be:
const toggleSelect = useCallback((id: string) => {...}, []);
```

**Affected Files:**
- `/apps/web/src/app/(dashboard)/dashboard/candidates/page.tsx`
- `/apps/web/src/app/(dashboard)/dashboard/jobs/page.tsx`

#### No React.memo on Table Rows

List items re-render unnecessarily when parent state changes.

### Caching Issues

- **Cache fragmentation** - Too granular cache keys
- **Career pages TTL too short** - 60s should be 300s+
- **Missing component-level caching** - User profile, settings

### Missing Optimizations

- No `next/dynamic` imports for modals
- No code splitting for large components
- No image optimization for avatars

---

## 12. Logging & Monitoring

### Status: POOR (Not Production Ready)

### Current State

| Feature | Status |
|---------|--------|
| Structured Logging | Not implemented |
| Log Aggregation | Not configured |
| APM/Monitoring | Not integrated |
| Error Tracking (Sentry) | Not integrated |
| Health Checks | Basic only |
| Request Tracing | None |
| Metrics Collection | None |

### Console.log Usage

- 100+ console.log/error/warn statements
- Prefixed logging used: `[Redis]`, `[Email]`, `[AI Match]`
- Logs lost after container restart

### Missing Production Requirements

1. **No structured logging** (Winston, Pino)
2. **No error tracking** (Sentry, DataDog)
3. **No request correlation IDs**
4. **No sensitive data masking**
5. **No log retention policy**
6. **Health check only returns status** - No DB, Redis, external service checks

### Audit Logging (Partial)

Activity tracking exists for:
- Application status changes

Missing:
- User login/logout attempts
- Failed authentication
- Permission changes
- Data exports
- Admin actions

---

## 13. Documentation

### Status: POOR (Critical Gaps)

### Documentation Inventory

| Document | Status | Score |
|----------|--------|-------|
| README | Missing | 0/10 |
| API Documentation | Missing | 1/10 |
| Code Comments | Poor | 2/10 |
| JSDoc/TSDoc | Critical | 1/10 |
| Architecture | Minimal | 2/10 |
| Setup Guide | Insufficient | 2/10 |
| Environment Vars | Good | 7/10 |
| Deployment | Critical | 1/10 |
| Contributing | Absent | 0/10 |
| Changelog | Absent | 0/10 |

**Overall: 1.6/10**

### What Exists

- `.env.example` - Well documented (7/10)
- Feature plans in `/docs/` - Implementation focused
- Prisma schema - Well structured

### What's Missing

1. **Project README** - No entry point for developers
2. **API Documentation** - No endpoint reference
3. **Setup Guide** - How to run locally
4. **Architecture Docs** - System design
5. **Deployment Guide** - Production setup
6. **Contributing Guide** - PR process

---

## 14. Priority Action Items

### Phase 1: Critical (Week 1-2)

| # | Task | Effort | Impact |
|---|------|--------|--------|
| 1 | Remove JWT secret fallback | 15 min | Security |
| 2 | Add authorization checks to controllers | 4 hours | Security |
| 3 | Standardize bcryptjs version to 3.0.3 | 30 min | Security |
| 4 | Create basic GitHub Actions workflow | 4 hours | CI/CD |
| 5 | Add React Error Boundaries | 2 hours | Stability |
| 6 | Fix N+1 query in applicants route | 2 hours | Performance |

### Phase 2: High Priority (Week 3-4)

| # | Task | Effort | Impact |
|---|------|--------|--------|
| 7 | Implement Redis-based rate limiting | 4 hours | Security |
| 8 | Add missing database indexes | 2 hours | Performance |
| 9 | Exclude sensitive fields from responses | 2 hours | Security |
| 10 | Setup Sentry error tracking | 4 hours | Monitoring |
| 11 | Create project README | 2 hours | Documentation |
| 12 | Add HSTS and CSP headers | 1 hour | Security |

### Phase 3: Important (Month 2)

| # | Task | Effort | Impact |
|---|------|--------|--------|
| 13 | Implement test framework | 1 week | Quality |
| 14 | Create packages/utils for shared code | 1 week | Maintenance |
| 15 | Add structured logging (Pino) | 3 days | Monitoring |
| 16 | Upgrade NestJS to v11 | 3 days | Security |
| 17 | Create comprehensive documentation | 1 week | Onboarding |
| 18 | Implement 2FA/MFA | 1 week | Security |

### Phase 4: Enhancement (Month 3+)

| # | Task | Effort | Impact |
|---|------|--------|--------|
| 19 | Write unit tests (80% coverage) | 6 weeks | Quality |
| 20 | Add E2E tests | 2 weeks | Quality |
| 21 | Implement RLS in PostgreSQL | 1 week | Security |
| 22 | Add component lazy loading | 3 days | Performance |
| 23 | Create Docker configuration | 2 days | Deployment |
| 24 | Set up staging environment | 1 week | CI/CD |

---

## Quick Wins (< 1 hour each)

1. Remove unused dependencies (recharts, framer-motion, zustand)
2. Delete empty config packages
3. Standardize bcryptjs version
4. Add React Error Boundary component
5. Remove JWT secret fallback
6. Add HSTS header to next.config.js
7. Update career page cache TTL to 300s
8. Clean up .catch(() => {}) patterns

---

## Estimated Total Remediation Effort

| Phase | Duration | Focus |
|-------|----------|-------|
| Critical Fixes | 2 weeks | Security, Stability |
| High Priority | 2 weeks | Rate Limiting, Monitoring |
| Important | 4 weeks | Testing, Documentation |
| Enhancement | 6 weeks | Full Test Coverage, RLS |

**Total: ~14 weeks** for production-ready state

---

## Conclusion

The Apex Talent project has a **solid architectural foundation** with modern tech stack (Next.js 15, NestJS 10, Prisma 6, TypeScript) and good monorepo organization. However, it suffers from:

1. **Critical security gaps** that must be fixed before production
2. **Zero test coverage** making refactoring risky
3. **No CI/CD pipeline** requiring manual deployments
4. **Extensive code duplication** increasing maintenance burden
5. **Missing production infrastructure** (logging, monitoring, error tracking)

**Recommendation:** Focus on Phase 1 (Critical) immediately, then establish CI/CD and testing before adding new features.

---

*Report generated: January 4, 2026*
*Audit tools: Automated code analysis with 12 parallel audit agents*
