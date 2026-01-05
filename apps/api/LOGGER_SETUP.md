# Pino Logger Installation Instructions

## Installation Steps

The structured logging implementation has been added to the API. To complete the setup:

### 1. Install Dependencies

Run the following command from the project root:

```bash
npm install
```

This will install the newly added dependencies:
- `nestjs-pino` - NestJS integration for Pino
- `pino-http` - HTTP request logging middleware
- `@apex-talent/utils` - Internal utils package with Pino logger

The utils package already has `pino` and `pino-pretty` installed.

### 2. Build the Utils Package

Before running the API, ensure the utils package is built:

```bash
npm run build --workspace=packages/utils
```

Or from the root:
```bash
npm run build
```

### 3. Start the API

```bash
npm run dev:api
```

## What Was Changed

### New Files Created

1. **apps/api/src/common/logger/logger.service.ts**
   - NestJS LoggerService implementation wrapping Pino
   - Makes existing `Logger` calls work with structured logging

2. **apps/api/src/common/logger/http-logger.middleware.ts**
   - HTTP request/response logging middleware
   - Adds correlation IDs to all requests
   - Tracks request timing

3. **apps/api/src/common/logger/logger.module.ts**
   - Global logger module configuration
   - Applies HTTP logging middleware

4. **apps/api/src/common/logger/index.ts**
   - Module exports

5. **apps/api/src/common/logger/README.md**
   - Complete documentation on using the logger

### Modified Files

1. **apps/api/src/app.module.ts**
   - Added `LoggerModule` import

2. **apps/api/src/main.ts**
   - Replaced NestJS Logger with PinoLoggerService
   - Updated bootstrap logs to use structured logging

3. **apps/api/src/common/filters/global-exception.filter.ts**
   - Updated to use Pino logger from utils
   - Enhanced structured error logging with request context

4. **apps/api/src/common/index.ts**
   - Added logger exports

5. **apps/api/package.json**
   - Added dependencies: `@apex-talent/utils`, `nestjs-pino`, `pino-http`

## Environment Variables

The logger respects the following environment variables:

- `LOG_LEVEL` - Set log level (trace, debug, info, warn, error, fatal)
  - Default: `debug` in development, `info` in production
- `NODE_ENV` - Automatically configures pretty printing vs JSON
  - Development: Pretty printed with colors
  - Production: JSON formatted

Example `.env`:
```bash
NODE_ENV=development
LOG_LEVEL=debug
```

## Verification

After starting the API, you should see:

### Development Mode (Pretty Logs)
```
[14:32:15.123] INFO (Bootstrap): Application started successfully
  environment: "development"
  port: 8001
  apiUrl: "http://localhost:8001/api/v1"
  ...

[14:32:20.456] INFO (HTTP): Incoming request
  requestId: "a1b2c3d4e5f6"
  method: "GET"
  path: "/api/v1/health"
  ...
```

### Production Mode (JSON)
```json
{"level":"info","time":"2026-01-06T14:32:15.123Z","service":"Bootstrap","msg":"Application started successfully","environment":"production","port":8001}
{"level":"info","time":"2026-01-06T14:32:20.456Z","service":"HTTP","requestId":"a1b2c3d4e5f6","method":"GET","path":"/api/v1/health","msg":"Incoming request"}
```

## Existing Code Compatibility

All existing logger usage continues to work without changes:

```typescript
// This still works
private readonly logger = new Logger(MyService.name);
this.logger.log('Message');
this.logger.error('Error', error.stack);
```

The NestJS Logger is now powered by Pino under the hood, providing structured logging automatically.

## Next Steps

1. **No code changes required** - Existing logger calls work as-is
2. **For new code** - Use the structured logging methods documented in `src/common/logger/README.md`
3. **Add context** - Consider adding user/company IDs to logs where relevant
4. **Monitor logs** - In production, logs are JSON and can be ingested by log aggregation tools

## Troubleshooting

### Build Errors

If you get errors about `@apex-talent/utils/logger`:

1. Build the utils package: `npm run build --workspace=packages/utils`
2. Verify `packages/utils/dist/logger/index.d.ts` exists

### Missing Dependencies

If you see pino-related errors:
```bash
cd apps/api
npm install nestjs-pino pino-http
```

### TypeScript Errors

If TypeScript complains about types:
```bash
npm install --save-dev @types/node
```

## Log Aggregation (Future)

The structured JSON logs are designed to work with log aggregation services:

- **AWS CloudWatch** - Native JSON support
- **Datadog** - Pino integration available
- **Elasticsearch/OpenSearch** - JSON logs work out of the box
- **Grafana Loki** - JSON log parsing

Configure your log shipper to forward stdout/stderr from the API container.
