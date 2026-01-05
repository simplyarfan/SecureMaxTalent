# Structured Logging with Pino

This module provides enterprise-grade structured logging for the NestJS API using Pino.

## Features

- **Structured JSON logging** - All logs are formatted as JSON for easy parsing and analysis
- **Request correlation IDs** - Every request gets a unique ID for tracing across services
- **Automatic HTTP logging** - Incoming requests and responses are logged with timing
- **Different log levels** - Development vs production configurations
- **Sensitive data redaction** - Passwords, tokens, and other secrets are automatically redacted
- **User context propagation** - User and company IDs are included in logs when available
- **Performance tracking** - Request duration and slow operation warnings

## Log Levels

Logs are automatically configured based on environment:

- **Development**: `debug` level with pretty-printed colored output
- **Production**: `info` level with JSON output

You can override the log level with the `LOG_LEVEL` environment variable:
```bash
LOG_LEVEL=debug  # trace, debug, info, warn, error, fatal
```

## Usage in Controllers and Services

### Using the NestJS Logger (recommended for existing code)

All existing `Logger` usage continues to work:

```typescript
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MyService {
  private readonly logger = new Logger(MyService.name);

  async doSomething() {
    this.logger.log('Doing something');
    this.logger.warn('Something might be wrong');
    this.logger.error('Something went wrong', error.stack);
  }
}
```

### Using the Pino Logger directly (recommended for new code)

For more control and structured logging:

```typescript
import { Injectable } from '@nestjs/common';
import { createLogger } from '@apex-talent/utils/logger';

@Injectable()
export class MyService {
  private readonly logger = createLogger('MyService');

  async doSomething(userId: string, data: any) {
    // Structured logging with context
    this.logger.info('Processing request', {
      userId,
      operation: 'doSomething',
      dataSize: JSON.stringify(data).length,
    });

    try {
      const result = await this.heavyOperation();
      return result;
    } catch (error) {
      // Errors are automatically serialized with stack traces
      this.logger.error('Operation failed', error, {
        userId,
        operation: 'doSomething',
      });
      throw error;
    }
  }

  async heavyOperation() {
    // Time an operation
    return await this.logger.time('heavyOperation', async () => {
      // do work
      return result;
    });
  }
}
```

### Using Request Logger in Controllers

The HTTP middleware automatically attaches a request-scoped logger to each request:

```typescript
import { Controller, Get, Req } from '@nestjs/common';
import { Request } from 'express';

@Controller('users')
export class UsersController {
  @Get()
  async findAll(@Req() req: Request) {
    // Access the request-scoped logger
    req.logger.info('Fetching users', {
      userId: req.user?.id,
      companyId: req.user?.companyId,
    });

    // Request ID is automatically included
    return this.usersService.findAll();
  }
}
```

## HTTP Request Logging

All HTTP requests are automatically logged with:

- **Request ID** (also sent as `X-Request-Id` response header)
- **Method and path**
- **Status code**
- **Response time in milliseconds**
- **User agent and IP address**
- **User ID and Company ID** (if authenticated)

Example log output (development):
```
[14:32:15.123] INFO (HTTP): Incoming request
  requestId: "a1b2c3d4e5f6"
  method: "POST"
  path: "/api/v1/candidates"
  ipAddress: "127.0.0.1"
  userAgent: "Mozilla/5.0..."

[14:32:15.456] INFO (HTTP): Request completed
  requestId: "a1b2c3d4e5f6"
  method: "POST"
  path: "/api/v1/candidates"
  statusCode: 201
  responseTime: 333
```

Example log output (production JSON):
```json
{
  "level": "info",
  "time": "2026-01-06T14:32:15.123Z",
  "service": "HTTP",
  "requestId": "a1b2c3d4e5f6",
  "method": "POST",
  "path": "/api/v1/candidates",
  "statusCode": 201,
  "responseTime": 333,
  "msg": "Request completed"
}
```

## Specialized Logging Methods

The Pino logger provides specialized methods for common scenarios:

### Authentication Events
```typescript
logger.authEvent('login', true, { userId: user.id, email: user.email });
logger.authEvent('password_reset', false, { email });
```

### Business Events
```typescript
logger.businessEvent('candidate_hired', {
  candidateId,
  jobId,
  companyId,
});
```

### Security Events
```typescript
logger.securityEvent('suspicious_login', 'high', {
  ipAddress,
  attempts: 5,
  userId,
});
```

### Performance Tracking
```typescript
// Manual timing
const timer = logger.startTimer('database_query');
const result = await prisma.candidate.findMany();
timer({ rowCount: result.length });

// Automatic timing
const result = await logger.time('complex_operation', async () => {
  return await this.doComplexWork();
});
```

### Database Queries
```typescript
logger.dbQuery('findMany', 'Candidate', 45, { filters: { status: 'ACTIVE' } });
```

### External API Calls
```typescript
logger.externalCall('Microsoft Graph', 'uploadFile', 230, true, {
  fileSize: 1024000,
});
```

## Log Context

You can create child loggers with additional context:

```typescript
// Service-scoped logger
const serviceLogger = logger.forService('CandidatesService');

// Request-scoped logger
const requestLogger = logger.forRequest(requestId);

// User-scoped logger
const userLogger = logger.forUser(userId, companyId);

// Custom context
const customLogger = logger.child({
  module: 'EmailProcessing',
  batchId: 'batch-123',
});
```

## Sensitive Data Redaction

The logger automatically redacts sensitive information:

- Passwords and password hashes
- Tokens (access tokens, refresh tokens, API keys)
- Authorization headers
- Credit cards and SSNs
- Any field containing "password", "token", "secret", or "key"

Example:
```typescript
logger.info('User data', {
  email: 'user@example.com',
  password: 'supersecret',  // Will be logged as "[REDACTED]"
  token: 'abc123...',       // Will be logged as "abc1..123"
});
```

## Error Logging

Errors are automatically serialized with stack traces:

```typescript
try {
  await riskyOperation();
} catch (error) {
  logger.error('Operation failed', error, {
    userId,
    operation: 'riskyOperation',
  });
}
```

## Skipped Paths

The following paths skip detailed HTTP logging (but still get request IDs):

- `/api/v1/health`
- `/health`
- `/metrics`
- `/favicon.ico`

## Environment Variables

- `LOG_LEVEL` - Override log level (trace, debug, info, warn, error, fatal)
- `NODE_ENV` - Automatically configures production vs development mode

## Best Practices

1. **Use structured data** - Include relevant context as object fields, not in the message string
   ```typescript
   // Good
   logger.info('User created', { userId, email, companyId });

   // Bad
   logger.info(`User created: ${userId} with email ${email}`);
   ```

2. **Use appropriate log levels**
   - `trace` - Very detailed debugging (rarely used)
   - `debug` - Detailed debugging information
   - `info` - General informational messages
   - `warn` - Warning messages (something unexpected but handled)
   - `error` - Error messages (something failed)
   - `fatal` - Fatal errors (application crash)

3. **Include request/user context** - Always log user and company IDs for multi-tenant isolation

4. **Don't log sensitive data** - The logger will redact some things, but be careful

5. **Use specialized methods** - Use `authEvent`, `businessEvent`, etc. for better log categorization

## Migration Guide

To migrate existing Logger usage to Pino:

1. **No changes needed** - Existing `Logger` instances automatically use Pino under the hood

2. **For new code**, prefer the Pino logger:
   ```typescript
   // Old
   import { Logger } from '@nestjs/common';
   private readonly logger = new Logger(MyService.name);

   // New
   import { createLogger } from '@apex-talent/utils/logger';
   private readonly logger = createLogger('MyService');
   ```

3. **Add structured context** where it makes sense:
   ```typescript
   // Old
   this.logger.log(`User ${userId} logged in`);

   // New
   this.logger.info('User logged in', { userId, email, companyId });
   ```
