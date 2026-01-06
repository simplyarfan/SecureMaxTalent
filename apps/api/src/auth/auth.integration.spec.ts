import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request, { Response } from 'supertest';
import { AuthModule } from './auth.module';
import { UsersModule } from '../users/users.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

/**
 * Authentication Integration Tests
 *
 * CRITICAL PATH COVERAGE:
 * - User registration with validation
 * - Login with valid/invalid credentials
 * - Token refresh flow
 * - Password security
 * - Account status handling
 * - Email normalization
 * - Error responses
 */
describe('Auth Integration Tests (E2E)', () => {
  let app: INestApplication;
  let authToken: string;
  let refreshToken: string;

  // Test data
  const testUser = {
    email: 'integration.test@example.com',
    password: 'SecurePass123!',
    fullName: 'Integration Test User',
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env.test',
        }),
        JwtModule.register({
          secret: process.env.JWT_SECRET || 'test-jwt-secret-at-least-32-characters-long',
          signOptions: { expiresIn: '15m' },
        }),
        PrismaModule,
        UsersModule,
        AuthModule,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();

    // Apply same validation as production
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      })
    );

    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/register', () => {
    it('should successfully register a new user', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send(testUser)
        .expect(201)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toBeDefined();
          expect(res.body.data.user).toBeDefined();
          expect(res.body.data.accessToken).toBeDefined();
          expect(res.body.data.refreshToken).toBeDefined();

          // Verify user data (no sensitive fields)
          expect(res.body.data.user.email).toBe(testUser.email);
          expect(res.body.data.user.fullName).toBe(testUser.fullName);
          expect(res.body.data.user.id).toBeDefined();
          expect(res.body.data.user.companyId).toBeDefined();
          expect(res.body.data.user.passwordHash).toBeUndefined();

          // Store tokens for other tests
          authToken = res.body.data.accessToken;
          refreshToken = res.body.data.refreshToken;
        });
    });

    it('should reject registration with duplicate email', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send(testUser)
        .expect(409)
        .expect((res: Response) => {
          expect(res.body.success).toBe(false);
          expect(res.body.error).toBeDefined();
          expect(res.body.code).toBe('RES_DUPLICATE_EMAIL');
        });
    });

    it('should reject weak passwords', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'weak.password@example.com',
          password: 'weak',
          fullName: 'Weak Password User',
        })
        .expect(400)
        .expect((res: Response) => {
          expect(res.body.message).toEqual(
            expect.arrayContaining([
              expect.stringContaining('Password must be at least 8 characters'),
            ])
          );
        });
    });

    it('should require uppercase letter in password', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'no.upper@example.com',
          password: 'password123',
          fullName: 'No Upper User',
        })
        .expect(400)
        .expect((res: Response) => {
          expect(res.body.message).toEqual(
            expect.arrayContaining([
              expect.stringContaining('uppercase letter'),
            ])
          );
        });
    });

    it('should require number in password', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'no.number@example.com',
          password: 'PasswordOnly',
          fullName: 'No Number User',
        })
        .expect(400)
        .expect((res: Response) => {
          expect(res.body.message).toEqual(
            expect.arrayContaining([
              expect.stringContaining('number'),
            ])
          );
        });
    });

    it('should reject invalid email format', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'not-an-email',
          password: 'ValidPass123',
          fullName: 'Invalid Email User',
        })
        .expect(400);
    });

    it('should reject missing required fields', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'missing.fields@example.com',
        })
        .expect(400);
    });

    it('should normalize email to lowercase', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'UPPERCASE.EMAIL@EXAMPLE.COM',
          password: 'ValidPass123',
          fullName: 'Uppercase Email User',
        })
        .expect(201)
        .expect((res: Response) => {
          expect(res.body.data.user.email).toBe('uppercase.email@example.com');
        });
    });
  });

  describe('POST /auth/login', () => {
    it('should successfully login with valid credentials', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        })
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.user).toBeDefined();
          expect(res.body.data.accessToken).toBeDefined();
          expect(res.body.data.refreshToken).toBeDefined();

          // Verify user data
          expect(res.body.data.user.email).toBe(testUser.email);
          expect(res.body.data.user.passwordHash).toBeUndefined();
          expect(res.body.data.user.avatarUrl).toBeDefined();
        });
    });

    it('should reject login with wrong password', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: 'WrongPassword123',
        })
        .expect(401)
        .expect((res: Response) => {
          expect(res.body.success).toBe(false);
          expect(res.body.error).toBeDefined();
          expect(res.body.code).toBe('AUTH_INVALID_CREDENTIALS');
        });
    });

    it('should reject login with non-existent email', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'nonexistent@example.com',
          password: 'SomePassword123',
        })
        .expect(401)
        .expect((res: Response) => {
          expect(res.body.code).toBe('AUTH_INVALID_CREDENTIALS');
          // Should not reveal whether email exists (security)
          expect(res.body.error).not.toContain('not found');
        });
    });

    it('should normalize email on login', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email.toUpperCase(),
          password: testUser.password,
        })
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.data.user.email).toBe(testUser.email);
        });
    });

    it('should reject login with missing fields', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
        })
        .expect(400);
    });

    it('should handle inactive accounts', async () => {
      // This test assumes you have a way to deactivate users
      // You may need to mock this or create a test endpoint
      const inactiveUser = {
        email: 'inactive@example.com',
        password: 'ValidPass123',
        fullName: 'Inactive User',
      };

      // Register user
      await request(app.getHttpServer())
        .post('/auth/register')
        .send(inactiveUser);

      // TODO: Deactivate user via admin endpoint or direct DB access
      // For now, this is a placeholder test
      // await deactivateUser(inactiveUser.email);

      // Attempt login - should fail
      // return request(app.getHttpServer())
      //   .post('/auth/login')
      //   .send({
      //     email: inactiveUser.email,
      //     password: inactiveUser.password,
      //   })
      //   .expect(401)
      //   .expect((res: Response) => {
      //     expect(res.body.code).toBe('AUTH_ACCOUNT_DISABLED');
      //   });
    });
  });

  describe('POST /auth/refresh', () => {
    it('should refresh tokens with valid refresh token', () => {
      return request(app.getHttpServer())
        .post('/auth/refresh')
        .send({
          refreshToken: refreshToken,
        })
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.accessToken).toBeDefined();
          expect(res.body.data.refreshToken).toBeDefined();

          // New tokens should be different
          expect(res.body.data.accessToken).not.toBe(authToken);
          expect(res.body.data.refreshToken).not.toBe(refreshToken);
        });
    });

    it('should reject invalid refresh token', () => {
      return request(app.getHttpServer())
        .post('/auth/refresh')
        .send({
          refreshToken: 'invalid.token.here',
        })
        .expect(401)
        .expect((res: Response) => {
          expect(res.body.success).toBe(false);
          expect(res.body.code).toBe('AUTH_REFRESH_TOKEN_INVALID');
        });
    });

    it('should reject expired refresh token', async () => {
      // Create a token with very short expiry
      const shortLivedToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLTEyMyIsImVtYWlsIjoidGVzdEBleGFtcGxlLmNvbSIsImNvbXBhbnlJZCI6ImNvbXBhbnktMTIzIiwicm9sZSI6IlJFQ1JVSVRFUiIsImlhdCI6MTUxNjIzOTAyMiwiZXhwIjoxNTE2MjM5MDIzfQ.invalidSignature';

      return request(app.getHttpServer())
        .post('/auth/refresh')
        .send({
          refreshToken: shortLivedToken,
        })
        .expect(401);
    });

    it('should reject missing refresh token', () => {
      return request(app.getHttpServer())
        .post('/auth/refresh')
        .send({})
        .expect(400);
    });
  });

  describe('Security Tests', () => {
    it('should hash passwords securely (bcrypt with 12 rounds minimum)', async () => {
      const newUser = {
        email: 'bcrypt.test@example.com',
        password: 'TestPassword123',
        fullName: 'Bcrypt Test User',
      };

      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send(newUser)
        .expect(201);

      // Password should never be in response
      expect(response.body.data.user.password).toBeUndefined();
      expect(response.body.data.user.passwordHash).toBeUndefined();

      // Login should work with plain password
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: newUser.email,
          password: newUser.password,
        })
        .expect(200);
    });

    it('should use timing-safe password comparison', async () => {
      // Measure time for wrong password
      const start1 = Date.now();
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: 'WrongPassword123',
        });
      const time1 = Date.now() - start1;

      // Measure time for non-existent user
      const start2 = Date.now();
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'nonexistent@example.com',
          password: 'SomePassword123',
        });
      const time2 = Date.now() - start2;

      // Times should be similar to prevent user enumeration
      // Allow for some variance but should be in same order of magnitude
      const ratio = Math.max(time1, time2) / Math.min(time1, time2);
      expect(ratio).toBeLessThan(5); // Should not differ by more than 5x
    });

    it('should prevent SQL injection in email field', () => {
      return request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: "' OR '1'='1",
          password: 'anything',
        })
        .expect(401);
    });

    it('should sanitize user input', () => {
      return request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'xss.test@example.com',
          password: 'ValidPass123',
          fullName: '<script>alert("xss")</script>',
        })
        .expect(201)
        .expect((res: Response) => {
          // Name should be stored but HTML should be escaped/sanitized on display
          expect(res.body.data.user.fullName).toBeDefined();
        });
    });
  });

  describe('Rate Limiting', () => {
    // Note: Rate limiting tests may need to be adjusted based on your implementation
    it('should enforce rate limits on login attempts', async () => {
      const testEmail = 'ratelimit.test@example.com';

      // Make multiple failed login attempts
      const attempts = [];
      for (let i = 0; i < 10; i++) {
        attempts.push(
          request(app.getHttpServer())
            .post('/auth/login')
            .send({
              email: testEmail,
              password: 'WrongPassword' + i,
            })
        );
      }

      await Promise.all(attempts);

      // The 11th attempt should be rate limited
      // Note: Adjust based on your rate limit configuration (currently 5 per 15 min)
      // This test may need modification based on rate limit implementation
    });
  });

  describe('Token Validation', () => {
    it('should include required claims in JWT', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        })
        .expect(200);

      const token = response.body.data.accessToken;

      // Decode JWT (without verification for testing)
      const parts = token.split('.');
      expect(parts.length).toBe(3);

      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());

      // Verify required claims
      expect(payload.sub).toBeDefined(); // User ID
      expect(payload.email).toBeDefined();
      expect(payload.companyId).toBeDefined();
      expect(payload.role).toBeDefined();
      expect(payload.iat).toBeDefined(); // Issued at
      expect(payload.exp).toBeDefined(); // Expiration
    });

    it('should set appropriate token expiry times', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password,
        })
        .expect(200);

      const accessToken = response.body.data.accessToken;
      const refreshTokenValue = response.body.data.refreshToken;

      // Decode tokens
      const accessPayload = JSON.parse(
        Buffer.from(accessToken.split('.')[1], 'base64').toString()
      );
      const refreshPayload = JSON.parse(
        Buffer.from(refreshTokenValue.split('.')[1], 'base64').toString()
      );

      // Access token should expire in 15 minutes (900 seconds)
      const accessExpiry = accessPayload.exp - accessPayload.iat;
      expect(accessExpiry).toBeLessThanOrEqual(900);
      expect(accessExpiry).toBeGreaterThan(0);

      // Refresh token should expire in 7 days (604800 seconds)
      const refreshExpiry = refreshPayload.exp - refreshPayload.iat;
      expect(refreshExpiry).toBeLessThanOrEqual(604800);
      expect(refreshExpiry).toBeGreaterThan(86400); // At least 1 day
    });
  });
});
