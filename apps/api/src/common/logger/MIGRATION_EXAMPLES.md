# Logger Migration Examples

This document shows how to gradually enhance existing logger usage with structured logging.

## Current State

All existing logger calls continue to work as-is. The NestJS Logger now uses Pino under the hood.

```typescript
// This works exactly as before, now with structured logging
private readonly logger = new Logger(MyService.name);
this.logger.log('User created');
this.logger.error('Failed to create user', error.stack);
```

## Enhancement Examples

Here are practical examples of how to enhance existing code with structured logging.

### Example 1: Auth Service

**Before (Current Code - Still Works):**
```typescript
this.logger.log(`Login attempt for email: ${dto.email}`);
const result = await this.authService.login(dto);
this.logger.log(`Login successful for user: ${result.user.id}`);
```

**After (Enhanced with Structured Logging):**
```typescript
// Option A: Enhance existing logger
this.logger.log(`Login attempt`, { email: dto.email });
const result = await this.authService.login(dto);
this.logger.log(`Login successful`, {
  userId: result.user.id,
  companyId: result.user.companyId,
  email: result.user.email,
});

// Option B: Use specialized auth logging
import { createLogger } from '@apex-talent/utils/logger';
const logger = createLogger('AuthController');

logger.authEvent('login', true, {
  userId: result.user.id,
  email: result.user.email,
  ipAddress: req.ip,
});
```

### Example 2: Candidate Service

**Before (Current Code - Still Works):**
```typescript
this.logger.log(`Creating candidate with email: ${data.email}`);
try {
  const candidate = await this.prisma.candidate.create({ data });
  this.logger.log(`Candidate created successfully: ${candidate.id}`);
  return candidate;
} catch (error) {
  this.logger.error(`Failed to create candidate: ${error.message}`, error.stack);
  throw error;
}
```

**After (Enhanced with Structured Logging):**
```typescript
this.logger.log('Creating candidate', {
  email: data.email,
  companyId: data.companyId,
});

try {
  const startTime = Date.now();
  const candidate = await this.prisma.candidate.create({ data });
  const duration = Date.now() - startTime;

  this.logger.log('Candidate created successfully', {
    candidateId: candidate.id,
    email: candidate.email,
    companyId: candidate.companyId,
    durationMs: duration,
  });

  // Or use business event logging
  logger.businessEvent('candidate_created', {
    candidateId: candidate.id,
    companyId: data.companyId,
  });

  return candidate;
} catch (error) {
  this.logger.error('Failed to create candidate', error as Error, {
    email: data.email,
    companyId: data.companyId,
  });
  throw error;
}
```

### Example 3: Job Service with Performance Tracking

**Before (Current Code - Still Works):**
```typescript
async findAll(companyId: string, filters: JobFilters) {
  this.logger.debug(`Fetching jobs for company: ${companyId}`);
  const jobs = await this.prisma.job.findMany({
    where: { companyId, ...this.buildFilters(filters) },
  });
  this.logger.debug(`Found ${jobs.length} jobs`);
  return jobs;
}
```

**After (Enhanced with Performance Tracking):**
```typescript
async findAll(companyId: string, filters: JobFilters) {
  // Use the time() method for automatic performance tracking
  return await this.logger.time('findAllJobs', async () => {
    const jobs = await this.prisma.job.findMany({
      where: { companyId, ...this.buildFilters(filters) },
    });

    this.logger.debug('Jobs query completed', {
      companyId,
      filters,
      resultCount: jobs.length,
    });

    return jobs;
  });
}

// Alternative: Manual timing with more control
async findAll(companyId: string, filters: JobFilters) {
  const timer = this.logger.startTimer('findAllJobs');

  const jobs = await this.prisma.job.findMany({
    where: { companyId, ...this.buildFilters(filters) },
  });

  timer({
    companyId,
    resultCount: jobs.length,
    hasFilters: Object.keys(filters).length > 0,
  });

  return jobs;
}
```

### Example 4: Application Status Change with Audit Trail

**Before (Current Code - Still Works):**
```typescript
async updateStatus(id: string, status: ApplicationStatus, userId: string) {
  this.logger.log(`Updating application ${id} to status ${status}`);
  const updated = await this.prisma.application.update({
    where: { id },
    data: { status, updatedById: userId },
  });
  return updated;
}
```

**After (Enhanced with Audit Trail):**
```typescript
async updateStatus(
  id: string,
  status: ApplicationStatus,
  userId: string,
  companyId: string
) {
  const existing = await this.prisma.application.findUnique({ where: { id } });

  this.logger.info('Updating application status', {
    applicationId: id,
    candidateId: existing.candidateId,
    jobId: existing.jobId,
    previousStatus: existing.status,
    newStatus: status,
    userId,
    companyId,
  });

  const updated = await this.prisma.application.update({
    where: { id },
    data: { status, updatedById: userId },
  });

  // Log as business event for analytics
  this.logger.businessEvent('application_status_changed', {
    applicationId: id,
    candidateId: updated.candidateId,
    jobId: updated.jobId,
    fromStatus: existing.status,
    toStatus: status,
    userId,
    companyId,
  });

  return updated;
}
```

### Example 5: Error Handling in Controllers

**Before (Current Code - Still Works):**
```typescript
@Post()
async create(@Body() dto: CreateCandidateDto, @Req() req: Request) {
  try {
    const candidate = await this.candidatesService.create(dto, req.user.companyId);
    return { success: true, data: candidate };
  } catch (error) {
    this.logger.error('Failed to create candidate', error.stack);
    throw error;
  }
}
```

**After (Enhanced with Request Context):**
```typescript
@Post()
async create(@Body() dto: CreateCandidateDto, @Req() req: Request) {
  // Use request logger with correlation ID
  const requestLogger = req.logger || this.logger;

  try {
    const candidate = await this.candidatesService.create(dto, req.user.companyId);

    requestLogger.info('Candidate created via API', {
      candidateId: candidate.id,
      userId: req.user.id,
      companyId: req.user.companyId,
    });

    return { success: true, data: candidate };
  } catch (error) {
    requestLogger.error('Failed to create candidate via API', error as Error, {
      email: dto.email,
      userId: req.user.id,
      companyId: req.user.companyId,
    });
    throw error;
  }
}
```

### Example 6: Database Query Logging

**Before:**
```typescript
async findById(id: string, companyId: string) {
  const candidate = await this.prisma.candidate.findFirst({
    where: { id, companyId },
    include: { applications: true },
  });
  return candidate;
}
```

**After (with Query Performance Tracking):**
```typescript
async findById(id: string, companyId: string) {
  const start = Date.now();

  const candidate = await this.prisma.candidate.findFirst({
    where: { id, companyId },
    include: { applications: true },
  });

  const duration = Date.now() - start;

  this.logger.dbQuery('findFirst', 'Candidate', duration, {
    candidateId: id,
    companyId,
    includeApplications: true,
    found: !!candidate,
  });

  return candidate;
}
```

### Example 7: External API Calls

**Before:**
```typescript
async uploadToOneDrive(file: Buffer, fileName: string) {
  try {
    this.logger.debug(`Uploading file to OneDrive: ${fileName}`);
    const result = await this.microsoftGraph.uploadFile(file, fileName);
    this.logger.debug('File uploaded successfully');
    return result;
  } catch (error) {
    this.logger.error(`Failed to upload file: ${error.message}`);
    throw error;
  }
}
```

**After (with External Call Tracking):**
```typescript
async uploadToOneDrive(file: Buffer, fileName: string, companyId: string) {
  const start = Date.now();

  try {
    this.logger.debug('Uploading file to OneDrive', {
      fileName,
      fileSize: file.length,
      companyId,
    });

    const result = await this.microsoftGraph.uploadFile(file, fileName);
    const duration = Date.now() - start;

    this.logger.externalCall('Microsoft Graph', 'uploadFile', duration, true, {
      fileName,
      fileSize: file.length,
      companyId,
    });

    return result;
  } catch (error) {
    const duration = Date.now() - start;

    this.logger.externalCall('Microsoft Graph', 'uploadFile', duration, false, {
      fileName,
      fileSize: file.length,
      companyId,
      error: (error as Error).message,
    });

    throw error;
  }
}
```

## Security Event Logging

For security-critical operations:

```typescript
// Rate limit exceeded
this.logger.securityEvent('rate_limit_exceeded', 'medium', {
  ipAddress: req.ip,
  path: req.path,
  userId: req.user?.id,
});

// Suspicious activity
this.logger.securityEvent('suspicious_login_pattern', 'high', {
  userId,
  ipAddress,
  failedAttempts: 5,
  timeWindow: '5 minutes',
});

// Data access
this.logger.securityEvent('sensitive_data_accessed', 'low', {
  userId: req.user.id,
  companyId: req.user.companyId,
  resource: 'candidate_ssn',
  candidateId,
});
```

## Migration Strategy

1. **Phase 1 (Done)**: Install Pino, existing code works as-is
2. **Phase 2**: Add context to high-value logs (auth, errors, business events)
3. **Phase 3**: Add performance tracking to slow operations
4. **Phase 4**: Add security event logging
5. **Phase 5**: Use request-scoped loggers in controllers

## Key Benefits

- **Request Tracing**: Every log includes the request ID for correlation
- **Performance Monitoring**: Track slow operations automatically
- **Security Auditing**: Structured security events
- **User Attribution**: Every action logged with user/company context
- **Production Ready**: JSON logs work with log aggregation tools
- **Backwards Compatible**: No breaking changes, enhance gradually
