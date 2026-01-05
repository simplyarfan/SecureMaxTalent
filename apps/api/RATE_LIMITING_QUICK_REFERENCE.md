# Rate Limiting Quick Reference

## Quick Start

### Add Rate Limiting to a New Endpoint

```typescript
import { Throttle } from "@nestjs/throttler";

// Use global default (100 req/min)
@Post('endpoint')
async myEndpoint() { }

// Custom limit (10 req/min)
@Post('heavy-operation')
@Throttle({ default: { limit: 10, ttl: 60000 } })
async heavyOperation() { }

// Very strict (5 req/15min)
@Post('sensitive-operation')
@Throttle({ default: { limit: 5, ttl: 900000 } })
async sensitiveOperation() { }
```

## Common Configurations

| Use Case | Code |
|----------|------|
| **Very Strict** (Auth) | `@Throttle({ default: { limit: 5, ttl: 900000 } })` |
| **Heavy** (AI, Files) | `@Throttle({ default: { limit: 10, ttl: 60000 } })` |
| **Standard** | `@Throttle({ default: { limit: 30, ttl: 60000 } })` |
| **Relaxed** (Default) | No decorator needed - 100 req/min |

## TTL Quick Reference

| Duration | Milliseconds | Code |
|----------|-------------|------|
| 1 second | 1000 | `ttl: 1000` |
| 1 minute | 60000 | `ttl: 60000` |
| 5 minutes | 300000 | `ttl: 300000` |
| 15 minutes | 900000 | `ttl: 900000` |
| 1 hour | 3600000 | `ttl: 3600000` |

## Current Endpoint Limits

| Endpoint | Limit | Window | Key Type |
|----------|-------|--------|----------|
| `POST /auth/register` | 5 | 15 min | IP |
| `POST /auth/login` | 5 | 15 min | IP |
| `POST /auth/refresh` | 30 | 1 min | User |
| `POST /candidates/parse-cv` | 10 | 1 min | User |
| All other endpoints | 100 | 1 min | User/IP |

## How It Works

### For Unauthenticated Requests (Auth Endpoints)
- **Key:** IP Address
- **Purpose:** Prevent brute force from single IP
- **Handles:** X-Forwarded-For, X-Real-IP, CF-Connecting-IP

### For Authenticated Requests (Other Endpoints)
- **Key:** User ID (from JWT)
- **Purpose:** Fair per-user rate limiting
- **Benefit:** Multiple users behind same IP not affected

## Testing

```bash
# Test rate limit (should block after 5 attempts)
for i in {1..6}; do
  curl -X POST http://localhost:8001/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"test@example.com","password":"wrong"}' \
    -v
done
```

## Error Response

When rate limited, API returns:

**Status:** `429 Too Many Requests`

**Body:**
```json
{
  "statusCode": 429,
  "message": "Too many requests. Please try again later."
}
```

**Headers:**
```
X-RateLimit-Limit: 5
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1735689600
Retry-After: 45
```

## Full Documentation

See `C:\Users\PCD\securemaxtalent\apps\api\src\common\rate-limit\README.md` for:
- Complete configuration guide
- Production setup (Redis)
- Security best practices
- Troubleshooting
