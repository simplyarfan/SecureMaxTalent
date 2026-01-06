# CLAUDE.md - SecureMax Talent Development Guidelines

> **Project:** SecureMax Talent (Apex Talent ATS)
> **Last Updated:** January 2026
> **Purpose:** AI-assisted development rules and coding standards

---

## Project Overview

SecureMax Talent is an Applicant Tracking System (ATS) built as a **Turborepo monorepo** with:

- **apps/web** - HR Dashboard (Next.js 15, App Router)
- **apps/api** - Backend API (NestJS 10)
- **apps/careers** - Public careers portal & candidate dashboard (Next.js 15)
- **packages/database** - Shared Prisma schema and client
- **packages/ui** - Shared React component library

### Quick Commands

```bash
# Development
npm run dev              # Run all apps
npm run dev:web          # Run HR dashboard only (port 3000)
npm run dev:api          # Run API only (port 8001)
npm run dev:careers      # Run careers portal only (port 3001)

# Database
npm run db:generate      # Generate Prisma client
npm run db:push          # Push schema changes (dev only)
npm run db:studio        # Open Prisma Studio

# Build
npm run build            # Build all apps
npm run lint             # Lint all apps
```

---

## Tech Stack

| Layer | Technology | Version |
|-------|------------|---------|
| **Monorepo** | Turborepo | 2.3.0 |
| **Frontend** | Next.js (App Router) | 15.5.9 |
| **Backend** | NestJS | 10.4.15 |
| **Language** | TypeScript | 5.3.3 |
| **Database** | PostgreSQL (Neon) | Project ID: `muddy-mouse-08403730` |
| **ORM** | Prisma | 6.1.0 |
| **Styling** | Tailwind CSS | 3.4.17 |
| **State (Web)** | React Query + SWR | 5.62 / 2.3.8 |
| **Auth** | JWT (jose/jsonwebtoken) | - |
| **File Storage** | OneDrive (Microsoft Graph) | - |
| **Cache** | Upstash Redis | 1.36.0 |
| **Email** | Resend / Nodemailer | - |
| **AI** | Groq SDK / HuggingFace | - |

---

## Code Style & Conventions

### File Naming

| Type | Convention | Example |
|------|------------|---------|
| React Components | PascalCase | `AddCandidateModal.tsx` |
| Pages/Routes | lowercase | `page.tsx`, `route.ts` |
| Hooks | camelCase with `use` prefix | `useData.ts`, `use-api.ts` |
| Utilities | kebab-case | `rate-limit.ts`, `email-service.ts` |
| Types/Interfaces | PascalCase | `CandidateProfile.ts` |

### TypeScript Rules

```typescript
// ALWAYS define explicit types for API responses
interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
  pagination?: PaginationInfo;
}

// NEVER use `any` - define proper types
// BAD
const data: any = await fetch(...);

// GOOD
const data: ApiResponse<Candidate[]> = await fetch(...);

// ALWAYS export interfaces for reuse
export interface CreateJobDto {
  title: string;
  description: string;
  // ...
}
```

### Import Order

```typescript
// 1. React/Next.js
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

// 2. Third-party libraries
import { format } from 'date-fns';
import { clsx } from 'clsx';

// 3. Internal packages
import { prisma } from '@apex-talent/database';
import { Button } from '@apex-talent/ui';

// 4. Local imports
import { useUser } from '@/contexts/UserContext';
import { formatDate } from '@/lib/utils';

// 5. Types (last)
import type { Candidate } from '@prisma/client';
```

---

## Frontend Guidelines (apps/web & apps/careers)

### Component Structure

```typescript
'use client';  // Only when needed (interactivity, hooks)

import { useState } from 'react';
import { Button } from '@apex-talent/ui';

interface ComponentProps {
  title: string;
  onAction: () => void;
}

export function ComponentName({ title, onAction }: ComponentProps) {
  const [isLoading, setIsLoading] = useState(false);

  return (
    <div className="p-4">
      <h2>{title}</h2>
      <Button onClick={onAction} isLoading={isLoading}>
        Action
      </Button>
    </div>
  );
}
```

### Server vs Client Components

```typescript
// SERVER COMPONENT (default) - Use for:
// - Data fetching
// - Accessing backend resources
// - Keeping sensitive info server-side
// - Large dependencies

// CLIENT COMPONENT ('use client') - Use for:
// - Interactivity (onClick, onChange)
// - React hooks (useState, useEffect)
// - Browser APIs
// - Event listeners
```

### Data Fetching Pattern

```typescript
// USE React Query for complex data needs (apps/web)
import { useCandidates, useCreateCandidate } from '@/hooks/use-api';

function CandidatesPage() {
  const { data, isLoading, error } = useCandidates({ status: 'active' });
  const createMutation = useCreateCandidate();

  // ...
}

// USE SWR for simple fetching with real-time updates
import useSWR from 'swr';

function Dashboard() {
  const { data: tasks } = useSWR('/api/tasks', fetcher, {
    refreshInterval: 30000,  // 30 second polling
  });
}
```

### Form Handling

```typescript
// ALWAYS use React Hook Form + Zod for forms
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const schema = z.object({
  email: z.string().email('Invalid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type FormData = z.infer<typeof schema>;

function LoginForm() {
  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = (data: FormData) => {
    // Handle submission
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input {...register('email')} />
      {errors.email && <span>{errors.email.message}</span>}
    </form>
  );
}
```

### Styling with Tailwind

```typescript
// USE the design system tokens from tailwind.config.ts
// Primary: securemaxRed (#DC2626)
// Accent: deepIndigo, charcoal
// Status: success (green), warning (amber), error (red)

// USE clsx for conditional classes
import { clsx } from 'clsx';

<div className={clsx(
  'p-4 rounded-lg border',
  isActive ? 'border-securemaxRed' : 'border-gray-200',
  isDisabled && 'opacity-50 cursor-not-allowed'
)} />

// NEVER hardcode hex colors inline - use theme tokens
// BAD
<div className="bg-[#DC2626]" />

// GOOD
<div className="bg-securemaxRed" />
```

### Error Boundaries

```typescript
// ALWAYS wrap page sections with error boundaries
'use client';

import { ErrorBoundary } from 'react-error-boundary';

function ErrorFallback({ error, resetErrorBoundary }) {
  return (
    <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
      <h3>Something went wrong</h3>
      <button onClick={resetErrorBoundary}>Try again</button>
    </div>
  );
}

export default function Page() {
  return (
    <ErrorBoundary FallbackComponent={ErrorFallback}>
      <MainContent />
    </ErrorBoundary>
  );
}
```

---

## Backend Guidelines (apps/api)

### Controller Pattern

```typescript
import { Controller, Get, Post, Body, Param, UseGuards, Req } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateJobDto } from './dto/create-job.dto';

@Controller('jobs')
@UseGuards(JwtAuthGuard)  // ALWAYS protect endpoints
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post()
  async create(@Body() dto: CreateJobDto, @Req() req) {
    // ALWAYS use company isolation
    return this.jobsService.create({
      ...dto,
      companyId: req.user.companyId,
      createdById: req.user.id,
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req) {
    const job = await this.jobsService.findById(id);

    // ALWAYS verify company ownership
    if (job.companyId !== req.user.companyId) {
      throw new ForbiddenException('Access denied');
    }

    return { success: true, data: job };
  }
}
```

### DTO Validation Pattern

```typescript
// ALWAYS create DTOs with class-validator decorators
import { IsString, IsEmail, MinLength, IsOptional, IsEnum } from 'class-validator';

export class CreateCandidateDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(2)
  fullName: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsEnum(EmploymentType)
  @IsOptional()
  preferredEmploymentType?: EmploymentType;
}
```

### Service Pattern

```typescript
@Injectable()
export class CandidatesService {
  constructor(private prisma: PrismaService) {}

  async create(data: CreateCandidateDto & { companyId: string }) {
    // ALWAYS use transactions for complex operations
    return this.prisma.$transaction(async (tx) => {
      const candidate = await tx.candidate.create({
        data: {
          email: data.email,
          fullName: data.fullName,
          companyId: data.companyId,
        },
      });

      await tx.activity.create({
        data: {
          entityType: 'candidate',
          entityId: candidate.id,
          action: 'CANDIDATE_CREATED',
        },
      });

      return candidate;
    });
  }

  async findById(id: string) {
    const candidate = await this.prisma.candidate.findUnique({
      where: { id },
      include: {
        applications: { take: 10, orderBy: { createdAt: 'desc' } },
      },
    });

    if (!candidate) {
      throw new NotFoundException(`Candidate ${id} not found`);
    }

    return candidate;
  }
}
```

### Error Handling

```typescript
// ALWAYS throw appropriate NestJS exceptions
import {
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';

// Check resource exists
if (!job) throw new NotFoundException('Job not found');

// Check permissions
if (job.companyId !== user.companyId) {
  throw new ForbiddenException('Access denied');
}

// Check business rules
if (application.status !== 'OFFER') {
  throw new BadRequestException('Can only hire from OFFER status');
}

// Check duplicates
const existing = await this.prisma.candidate.findFirst({
  where: { email, companyId },
});
if (existing) {
  throw new ConflictException('Candidate with this email already exists');
}
```

---

## Database Guidelines (packages/database)

### Schema Conventions

```prisma
// Model naming: PascalCase singular
model Candidate {
  id        String   @id @default(uuid())

  // Required fields first
  email     String
  fullName  String   @map("full_name")
  companyId String   @map("company_id")

  // Optional fields
  phone     String?
  location  String?

  // JSON fields for flexible data
  parsedData Json?   @map("parsed_data")

  // Timestamps ALWAYS at the end
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  // Relations after timestamps
  company   Company  @relation(fields: [companyId], references: [id])
  applications Application[]

  // Indexes
  @@index([companyId])
  @@index([email, companyId])
  @@map("candidates")
}
```

### Query Best Practices

```typescript
// ALWAYS include pagination for list queries
async findAll(companyId: string, options: { page: number; limit: number }) {
  const skip = (options.page - 1) * options.limit;

  const [data, total] = await Promise.all([
    prisma.candidate.findMany({
      where: { companyId },
      skip,
      take: options.limit,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.candidate.count({ where: { companyId } }),
  ]);

  return {
    data,
    pagination: {
      page: options.page,
      limit: options.limit,
      total,
      totalPages: Math.ceil(total / options.limit),
    },
  };
}

// AVOID N+1 queries - use include/select
// BAD
const applications = await prisma.application.findMany();
for (const app of applications) {
  const candidate = await prisma.candidate.findUnique({
    where: { id: app.candidateId },
  });
}

// GOOD
const applications = await prisma.application.findMany({
  include: {
    candidate: true,
    job: { select: { id: true, title: true } },
  },
});

// USE transactions for multi-step operations
await prisma.$transaction(async (tx) => {
  await tx.application.update({ where: { id }, data: { status: 'HIRED' } });
  await tx.activity.create({ data: { ... } });
  await tx.candidate.update({ where: { id: candidateId }, data: { hiredAt: new Date() } });
});
```

### Sensitive Data Handling

```typescript
// NEVER store plain text tokens - always hash
import { createHash } from 'crypto';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// Store hashed
await prisma.user.update({
  where: { id },
  data: { resetToken: hashToken(token) },
});

// Compare hashed
const user = await prisma.user.findFirst({
  where: { resetToken: hashToken(providedToken) },
});
```

---

## Shared UI Guidelines (packages/ui)

### Component Props Pattern

```typescript
// ALWAYS extend native HTML attributes
import { forwardRef, ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', isLoading, children, className, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={clsx(
          'rounded-lg font-medium transition-colors',
          variants[variant],
          sizes[size],
          isLoading && 'opacity-50 cursor-wait',
          className
        )}
        disabled={isLoading || props.disabled}
        {...props}
      >
        {isLoading ? <Spinner /> : children}
      </button>
    );
  }
);

Button.displayName = 'Button';
```

### Accessibility Requirements

```typescript
// ALWAYS include proper ARIA attributes
<input
  aria-label={label}
  aria-invalid={!!error}
  aria-describedby={error ? `${id}-error` : undefined}
/>
{error && <span id={`${id}-error`} role="alert">{error}</span>}

// ALWAYS handle keyboard navigation
<button
  onKeyDown={(e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      onClick();
    }
  }}
/>
```

---

## Security Requirements

### Authentication

```typescript
// NEVER use hardcoded secrets
// BAD
secret: process.env.JWT_SECRET || 'fallback-secret'

// GOOD
const secret = process.env.JWT_SECRET;
if (!secret) throw new Error('JWT_SECRET environment variable is required');

// ALWAYS hash passwords with sufficient rounds
import bcrypt from 'bcryptjs';
const BCRYPT_ROUNDS = 12;  // Minimum 12 for production

const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);

// ALWAYS set secure cookie options in production
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: 7 * 24 * 60 * 60,  // 7 days
};
```

### Authorization

```typescript
// ALWAYS verify company ownership
if (resource.companyId !== req.user.companyId) {
  throw new ForbiddenException();
}

// ALWAYS check user roles for sensitive operations
if (!['ADMIN', 'RECRUITER'].includes(req.user.role)) {
  throw new ForbiddenException('Insufficient permissions');
}

// NEVER expose sensitive fields in API responses
const { passwordHash, resetToken, ...safeUser } = user;
return { success: true, data: safeUser };
```

### Input Validation

```typescript
// ALWAYS validate file uploads
const ALLOWED_FILE_TYPES = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const MAX_FILE_SIZE = 10 * 1024 * 1024;  // 10MB

if (!ALLOWED_FILE_TYPES.includes(file.type)) {
  throw new BadRequestException('Invalid file type');
}
if (file.size > MAX_FILE_SIZE) {
  throw new BadRequestException('File too large');
}

// ALWAYS sanitize user input displayed in UI
import DOMPurify from 'dompurify';

const sanitizedHtml = DOMPurify.sanitize(userInput);
```

### Rate Limiting

```typescript
// ALWAYS rate limit auth endpoints
import { rateLimit } from '@/lib/rate-limit';

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for') || 'unknown';

  const { success, remaining } = await rateLimit.check(ip, 'auth', {
    limit: 5,
    window: 15 * 60,  // 15 minutes
  });

  if (!success) {
    return Response.json(
      { error: 'Too many attempts. Try again later.' },
      { status: 429, headers: { 'Retry-After': '900' } }
    );
  }

  // Continue with auth...
}
```

---

## Error Handling Patterns

### API Response Format

```typescript
// Standard success response
{
  "success": true,
  "data": { ... },
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}

// Standard error response
{
  "success": false,
  "error": "User-friendly error message",
  "code": "VALIDATION_ERROR"  // Optional error code
}
```

### Frontend Error Handling

```typescript
// ALWAYS handle errors gracefully in hooks
const { data, error, isLoading } = useQuery({
  queryKey: ['candidates'],
  queryFn: fetchCandidates,
  retry: 3,
  retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30000),
});

if (error) {
  return <ErrorState message="Failed to load candidates" onRetry={refetch} />;
}

// ALWAYS show loading states
if (isLoading) {
  return <CandidatesListSkeleton />;
}
```

### Backend Exception Filter

```typescript
// Create global exception filter
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = 500;
    let message = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      message = exception.message;
    }

    // Log error for debugging
    console.error('API Error:', exception);

    response.status(status).json({
      success: false,
      error: message,
      timestamp: new Date().toISOString(),
    });
  }
}
```

---

## Performance Guidelines

### Database Query Optimization

```typescript
// ALWAYS use select for partial data
const jobs = await prisma.job.findMany({
  select: {
    id: true,
    title: true,
    status: true,
    _count: { select: { applications: true } },
  },
});

// ALWAYS add database indexes for frequently queried fields
// In schema.prisma:
@@index([companyId, status])
@@index([createdAt])

// AVOID fetching related data you don't need
// BAD
include: { applications: true, candidate: true, company: true }

// GOOD
include: { applications: { take: 5 } }
```

### Frontend Performance

```typescript
// USE React.memo for expensive list items
const CandidateCard = React.memo(({ candidate }: Props) => {
  return <div>...</div>;
});

// USE useCallback for event handlers in lists
const handleSelect = useCallback((id: string) => {
  setSelected(prev => prev.includes(id)
    ? prev.filter(x => x !== id)
    : [...prev, id]
  );
}, []);

// USE dynamic imports for heavy components
const PDFViewer = dynamic(() => import('@/components/PDFViewer'), {
  loading: () => <Skeleton />,
  ssr: false,
});
```

### Caching Strategy

```typescript
// USE Redis for frequently accessed data
import { redis } from '@/lib/redis';

async function getJobs(companyId: string) {
  const cacheKey = `jobs:${companyId}`;

  // Try cache first
  const cached = await redis.get(cacheKey);
  if (cached) return JSON.parse(cached);

  // Fetch from database
  const jobs = await prisma.job.findMany({ where: { companyId } });

  // Cache for 5 minutes
  await redis.set(cacheKey, JSON.stringify(jobs), { ex: 300 });

  return jobs;
}

// ALWAYS invalidate cache on mutations
async function updateJob(id: string, data: UpdateJobDto) {
  const job = await prisma.job.update({ where: { id }, data });
  await redis.del(`jobs:${job.companyId}`);
  return job;
}
```

---

## Common Pitfalls to Avoid

### 1. Mixed State Management
```typescript
// WRONG: Using both React Query AND SWR
// Pick ONE and use it consistently

// RECOMMENDED: Use React Query for apps/web (complex state)
// Use SWR for apps/careers (simpler needs)
```

### 2. Missing Company Isolation
```typescript
// WRONG: Querying without company filter
const candidates = await prisma.candidate.findMany();

// RIGHT: Always filter by company
const candidates = await prisma.candidate.findMany({
  where: { companyId: user.companyId },
});
```

### 3. Exposing Sensitive Data
```typescript
// WRONG: Returning full user object
return { success: true, data: user };

// RIGHT: Exclude sensitive fields
const { passwordHash, resetToken, microsoftRefreshToken, ...safeUser } = user;
return { success: true, data: safeUser };
```

### 4. No Input Validation
```typescript
// WRONG: Using raw request body
@Post()
create(@Body() body: any) { ... }

// RIGHT: Using validated DTO
@Post()
create(@Body() dto: CreateCandidateDto) { ... }
```

### 5. Hardcoded Values
```typescript
// WRONG: Magic numbers inline
if (attempts > 5) { ... }
setTimeout(() => {}, 300000);

// RIGHT: Named constants
const MAX_LOGIN_ATTEMPTS = 5;
const CACHE_TTL_MS = 5 * 60 * 1000;  // 5 minutes
```

### 6. Missing Error Boundaries
```typescript
// WRONG: No error handling in pages
export default function Page() {
  return <DataComponent />;  // Crashes entire page on error
}

// RIGHT: Wrap with error boundary
export default function Page() {
  return (
    <ErrorBoundary fallback={<ErrorState />}>
      <DataComponent />
    </ErrorBoundary>
  );
}
```

---

## Testing Requirements

> **Current Status:** Zero test coverage - this is a critical gap

### Required Testing Stack

```json
{
  "apps/api": "jest + supertest",
  "apps/web": "vitest + @testing-library/react",
  "apps/careers": "vitest + @testing-library/react",
  "e2e": "playwright"
}
```

### Priority Test Areas

1. **Authentication flows** - Login, register, password reset
2. **API endpoints** - All CRUD operations
3. **Form validation** - Client and server-side
4. **Authorization** - Role-based access, company isolation
5. **File upload** - CV parsing, storage

---

## Environment Variables

### Required Variables

```bash
# Database
DATABASE_URL=postgresql://...

# Authentication
JWT_SECRET=your-secret-key-min-32-chars
PORTAL_JWT_SECRET=candidate-portal-secret

# Microsoft Integration
MICROSOFT_CLIENT_ID=...
MICROSOFT_CLIENT_SECRET=...
MICROSOFT_TENANT_ID=...
ONEDRIVE_USER_ID=...
ONEDRIVE_ROOT_FOLDER=/TalentPool

# Redis Cache
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...

# Email
RESEND_API_KEY=...
EMAIL_FROM=noreply@securemaxtech.com

# AI Services
HF_API_TOKEN=...
GROQ_API_KEY=...

# URLs
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_CAREERS_URL=http://localhost:3001
```

---

## Git Workflow

### CRITICAL: Git Identity Rules

**NEVER add any Claude branding to commits. All commits must appear as if made by the repository owner.**

- **Author:** Syed Arfan Hussain <syedarfan101@gmail.com>
- **NO** "Generated with Claude Code" in commit messages
- **NO** "Co-Authored-By: Claude" trailers
- **NO** robot emojis or AI references
- **NEVER** push to GitHub without explicit user approval
- **ASK** before committing or pushing - do not auto-push

### Branch Naming
- `feature/description` - New features
- `fix/description` - Bug fixes
- `refactor/description` - Code improvements
- `docs/description` - Documentation

### Commit Messages
```
type(scope): description

Types: feat, fix, refactor, docs, test, chore
Scope: web, api, careers, database, ui
```

**Example commit (CORRECT):**
```
fix(api): resolve TypeScript errors in test files

- Fix supertest imports in integration tests
- Add missing mock methods to Prisma service mocks
```

**Example commit (WRONG - DO NOT USE):**
```
fix(api): resolve TypeScript errors

🤖 Generated with Claude Code

Co-Authored-By: Claude <noreply@anthropic.com>
```

### Pre-commit Checklist
- [ ] TypeScript compiles without errors
- [ ] ESLint passes
- [ ] No console.log statements (except error handling)
- [ ] Sensitive data not exposed
- [ ] Company isolation maintained
- [ ] Input validation in place

---

## Additional Resources

- **Existing Audit Report:** `COMPREHENSIVE_AUDIT_REPORT.md`
- **Feature Plans:** `docs/ANONYMOUS_APPLICATIONS_PLAN.md`, `docs/COMMUNICATION_ENHANCEMENT_PLAN.md`
- **Prisma Schema:** `packages/database/prisma/schema.prisma`
