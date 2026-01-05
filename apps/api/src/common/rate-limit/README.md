# Rate Limiting Documentation

## Overview

The SecureMax Talent API implements comprehensive rate limiting using `@nestjs/throttler` to protect against:
- Brute force attacks
- Credential stuffing
- Account enumeration
- API abuse
- Excessive AI service costs

## Implementation Details

### Global Configuration

The API has a global rate limit of **100 requests per minute per user**, configured in `app.module.ts`:

```typescript
ThrottlerModule.forRoot([
  {
    name: 'default',
    ttl: 60000, // 60 seconds (1 minute)
    limit: 100, // 100 requests per minute
  },
])
```

### Custom Rate Limiting Strategy

The `CustomThrottlerGuard` implements intelligent rate limiting:

#### For Unauthenticated Routes (Auth Endpoints)
- **Key:** IP address
- **Purpose:** Prevents brute force attacks from a single IP
- **Endpoints:** `/auth/register`, `/auth/login`

#### For Authenticated Routes (All Other Endpoints)
- **Key:** User ID
- **Purpose:** Fair per-user rate limiting
- **Endpoints:** All other API endpoints

### IP Address Detection

The guard handles various proxy configurations:
1. `X-Forwarded-For` (standard proxy header)
2. `X-Real-IP` (Nginx)
3. `CF-Connecting-IP` (Cloudflare)
4. Fallback to `request.ip`

## Endpoint-Specific Rate Limits

### Authentication Endpoints

#### POST /auth/register
- **Limit:** 5 requests per 15 minutes per IP
- **Rationale:** Prevents account enumeration and spam registrations
- **Implementation:**
  ```typescript
  @Throttle({ default: { limit: 5, ttl: 900000 } })
  ```

#### POST /auth/login
- **Limit:** 5 requests per 15 minutes per IP
- **Rationale:** Prevents brute force and credential stuffing attacks
- **Implementation:**
  ```typescript
  @Throttle({ default: { limit: 5, ttl: 900000 } })
  ```

#### POST /auth/refresh
- **Limit:** 30 requests per minute per user
- **Rationale:** Allows frequent token refreshes while preventing abuse
- **Implementation:**
  ```typescript
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  ```

### Heavy Operations

#### POST /candidates/parse-cv
- **Limit:** 10 requests per minute per user
- **Rationale:** Prevents AI service abuse and controls API costs
- **Implementation:**
  ```typescript
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  ```

### All Other Endpoints
- **Limit:** 100 requests per minute per user (global default)
- **Rationale:** Fair usage across all standard operations

## Response Headers

Rate limit information is included in response headers:

```
X-RateLimit-Limit: 100          # Maximum requests allowed
X-RateLimit-Remaining: 95       # Remaining requests in window
X-RateLimit-Reset: 1735689600   # Unix timestamp when limit resets
Retry-After: 45                 # Seconds to wait (only when limited)
```

## Error Response

When rate limit is exceeded, the API returns:

**Status Code:** `429 Too Many Requests`

**Response Body:**
```json
{
  "statusCode": 429,
  "message": "Too many requests. Please try again later."
}
```

**Headers:**
```
Retry-After: 45
X-RateLimit-Limit: 5
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1735689600
```

## Logging

Rate limit violations are logged with comprehensive information:

```
[CustomThrottlerGuard] WARN: Rate limit exceeded - Tracker: ip:192.168.1.100, Route: POST /auth/login, IP: 192.168.1.100
```

Log includes:
- Tracker (IP or user ID)
- Route (method + path)
- Client IP address

## How to Add Rate Limiting to New Endpoints

### Option 1: Use Global Default (100 req/min)

No action needed - all endpoints are protected by default.

### Option 2: Custom Rate Limit

Add the `@Throttle` decorator:

```typescript
@Post('heavy-operation')
@Throttle({ default: { limit: 10, ttl: 60000 } }) // 10 per minute
async heavyOperation() {
  // ...
}
```

### Option 3: Skip Rate Limiting (Not Recommended)

```typescript
@Post('public-endpoint')
@SkipThrottle() // Use sparingly
async publicEndpoint() {
  // ...
}
```

## Rate Limit Configurations

Common configurations for reference:

| Use Case | Limit | Window | Configuration |
|----------|-------|--------|---------------|
| Very Strict (Auth) | 5 | 15 minutes | `{ limit: 5, ttl: 900000 }` |
| Strict | 10 | 1 minute | `{ limit: 10, ttl: 60000 }` |
| Standard | 30 | 1 minute | `{ limit: 30, ttl: 60000 }` |
| Relaxed (Default) | 100 | 1 minute | `{ limit: 100, ttl: 60000 }` |

## Testing Rate Limits

### Manual Testing

Use curl or Postman to test rate limits:

```bash
# Test login rate limit (should block after 5 attempts)
for i in {1..6}; do
  curl -X POST http://localhost:8001/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"test@example.com","password":"wrong"}' \
    -v
  echo "Attempt $i"
done
```

### Integration Tests

Example test using Jest and Supertest:

```typescript
describe('Rate Limiting', () => {
  it('should block after 5 login attempts', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'test@example.com', password: 'wrong' })
        .expect(401);
    }

    // 6th attempt should be rate limited
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'test@example.com', password: 'wrong' })
      .expect(429);

    expect(response.body.message).toContain('Too many requests');
  });
});
```

## Production Considerations

### Current Implementation
- **Storage:** In-memory (Map)
- **Scope:** Single instance
- **Limitations:** Not suitable for multi-instance deployments

### Recommended for Production
Use Redis-based rate limiting for distributed deployments:

```typescript
import { ThrottlerStorageRedisService } from 'nestjs-throttler-storage-redis';
import Redis from 'ioredis';

ThrottlerModule.forRoot({
  throttlers: [{
    ttl: 60000,
    limit: 100,
  }],
  storage: new ThrottlerStorageRedisService(
    new Redis({
      host: process.env.REDIS_HOST,
      port: Number(process.env.REDIS_PORT),
      password: process.env.REDIS_PASSWORD,
    })
  ),
})
```

## Migration from Legacy Guard

The previous custom `ThrottleGuard` has been replaced with `CustomThrottlerGuard` based on `@nestjs/throttler`.

### Key Differences

| Feature | Legacy | New (@nestjs/throttler) |
|---------|--------|------------------------|
| Package | Custom implementation | `@nestjs/throttler` |
| Decorator | `@RateLimit()` | `@Throttle()` |
| Configuration | `RateLimitPresets` | Direct config object |
| Storage | In-memory Map | In-memory (Redis ready) |
| Testing | Limited | Full NestJS testing support |

### Migration Guide

**Before:**
```typescript
@RateLimit(RateLimitPresets.STRICT)
async login() { }
```

**After:**
```typescript
@Throttle({ default: { limit: 5, ttl: 900000 } })
async login() { }
```

## Security Best Practices

1. **Never disable rate limiting on auth endpoints** - Always protect login, register, and password reset
2. **Log rate limit violations** - Monitor for potential attacks
3. **Use appropriate limits** - Balance security and user experience
4. **Test rate limits** - Include rate limit tests in your test suite
5. **Consider Redis** - Use Redis for production deployments with multiple instances
6. **Monitor metrics** - Track rate limit hits to identify potential issues or attacks

## Troubleshooting

### Issue: Rate limit not working

**Check:**
1. `CustomThrottlerGuard` is registered as `APP_GUARD` in `app.module.ts`
2. `ThrottlerModule` is imported in `app.module.ts`
3. Decorator syntax is correct: `@Throttle({ default: { limit, ttl } })`

### Issue: Rate limit too aggressive

**Solution:**
- Increase the limit or TTL for specific endpoints
- Consider user-based limits vs IP-based limits
- Review logs to understand actual usage patterns

### Issue: Rate limit headers not appearing

**Check:**
- Guard is properly extending `ThrottlerGuard`
- Response headers are not being stripped by middleware

## References

- [NestJS Throttler Documentation](https://docs.nestjs.com/security/rate-limiting)
- [OWASP Rate Limiting Best Practices](https://cheatsheetseries.owasp.org/cheatsheets/Denial_of_Service_Cheat_Sheet.html)
- [HTTP 429 Status Code](https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/429)
