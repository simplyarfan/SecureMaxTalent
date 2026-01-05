# API Integration Tests

This directory contains comprehensive integration tests for the SecureMax Talent API.

## Test Coverage

### Critical Path Tests

1. **Authentication (`auth.integration.spec.ts`)**
   - User registration with validation
   - Login with valid/invalid credentials
   - Token refresh flow
   - Password security (bcrypt, 12 rounds)
   - Account status handling
   - Email normalization
   - Rate limiting
   - Security (SQL injection, XSS prevention)

2. **Jobs (`jobs.integration.spec.ts`)**
   - CRUD operations
   - Company isolation (IDOR prevention)
   - Role-based access control (ADMIN, RECRUITER, VIEWER)
   - Salary range validation
   - Job publishing workflow
   - Status transitions
   - Pagination and filtering

3. **Candidates (`candidates.integration.spec.ts`)**
   - CRUD operations
   - Company isolation (IDOR prevention)
   - Role-based access control
   - Email validation and uniqueness per company
   - Pagination and search
   - Data privacy (no sensitive fields exposed)

4. **Applications (`applications.integration.spec.ts`)**
   - Application creation with validation
   - Status transition validation (business rules)
   - Company isolation (IDOR prevention)
   - Role-based access control
   - Notes management (public/private)
   - Application workflow

## Running Tests

### Prerequisites

```bash
# Install dependencies
npm install

# Set up test environment variables
cp .env.example .env.test
```

### Run All Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run in watch mode
npm run test:watch
```

### Run Specific Test Suites

```bash
# Run only auth tests
npm test -- auth.integration.spec.ts

# Run only jobs tests
npm test -- jobs.integration.spec.ts

# Run only candidates tests
npm test -- candidates.integration.spec.ts

# Run only applications tests
npm test -- applications.integration.spec.ts
```

### Run Unit Tests Only

```bash
# Run all spec files (excluding integration)
npm test -- --testPathIgnorePatterns=integration
```

## Test Structure

```
test/
├── helpers/
│   └── test-utils.ts          # Shared test utilities and factories
├── setup.ts                   # Global test setup
└── README.md                  # This file

src/
├── auth/
│   ├── auth.integration.spec.ts       # Auth integration tests
│   ├── auth.controller.spec.ts        # Auth unit tests
│   └── auth.service.spec.ts           # Auth service tests
├── jobs/
│   ├── jobs.integration.spec.ts       # Jobs integration tests
│   ├── jobs.controller.spec.ts        # Jobs unit tests
│   └── jobs.service.spec.ts           # Jobs service tests
├── candidates/
│   ├── candidates.integration.spec.ts # Candidates integration tests
│   ├── candidates.controller.spec.ts  # Candidates unit tests
│   └── candidates.service.spec.ts     # Candidates service tests
└── applications/
    ├── applications.integration.spec.ts # Applications integration tests
    ├── applications.controller.spec.ts  # Applications unit tests
    └── applications.service.spec.ts     # Applications service tests
```

## Test Utilities

The `test/helpers/test-utils.ts` file provides:

- **Mock Data Factories**: Generate test users, jobs, candidates, applications
- **Assertions**: Standard response format, pagination, company isolation
- **Constants**: Error codes, valid/invalid test data
- **Helpers**: JWT decoding, delay, email generation

### Example Usage

```typescript
import {
  createMockUser,
  createMockJob,
  assertStandardResponse,
  assertCompanyIsolation,
  ErrorCodes,
} from '../../test/helpers/test-utils';

// Create test user
const user = createMockUser({
  role: 'ADMIN',
  email: 'admin@example.com',
});

// Create test job
const job = createMockJob({
  title: 'Senior Engineer',
  salaryMin: 120000,
  salaryMax: 180000,
});

// Assert response format
assertStandardResponse(response, true);

// Assert company isolation
assertCompanyIsolation(jobs, 'company-123');

// Use error codes
expect(response.body.code).toBe(ErrorCodes.AUTH_INVALID_CREDENTIALS);
```

## Best Practices

### 1. Test Isolation

Each test should be independent and not rely on state from other tests.

```typescript
describe('Test Suite', () => {
  beforeEach(async () => {
    // Create fresh test data for each test
    testData = await createTestData();
  });

  afterEach(async () => {
    // Clean up test data
    await cleanupTestData(testData);
  });
});
```

### 2. Company Isolation Testing

Always verify that resources cannot be accessed across company boundaries.

```typescript
it('should prevent cross-company access (IDOR)', () => {
  return request(app.getHttpServer())
    .get(`/resource/${otherCompanyResourceId}`)
    .set('Authorization', `Bearer ${company1Token}`)
    .expect(403)
    .expect((res) => {
      expect(res.body.code).toBe('AUTH_COMPANY_MISMATCH');
    });
});
```

### 3. Role-Based Access Control

Test each permission level explicitly.

```typescript
it('should allow ADMIN to perform action', async () => {
  await request(app.getHttpServer())
    .post('/admin-action')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);
});

it('should reject RECRUITER from admin action', async () => {
  await request(app.getHttpServer())
    .post('/admin-action')
    .set('Authorization', `Bearer ${recruiterToken}`)
    .expect(403);
});
```

### 4. Business Logic Testing

Test both valid and invalid state transitions.

```typescript
describe('Status Transitions', () => {
  it('should allow valid transition: NEW -> SCREENING', () => {
    // Test implementation
  });

  it('should reject invalid transition: NEW -> HIRED', () => {
    expect(response.body.code).toBe('BIZ_INVALID_STATUS_TRANSITION');
  });
});
```

### 5. Input Validation

Test both valid and invalid inputs.

```typescript
it('should reject invalid email format', () => {
  return request(app.getHttpServer())
    .post('/endpoint')
    .send({ email: 'not-an-email' })
    .expect(400);
});
```

## Security Testing Checklist

- [x] SQL Injection prevention
- [x] XSS prevention
- [x] IDOR (Insecure Direct Object Reference) prevention
- [x] Company isolation
- [x] Role-based access control
- [x] Password security (bcrypt, 12 rounds)
- [x] No sensitive data in responses
- [x] Email enumeration prevention
- [x] Rate limiting
- [x] Input validation
- [x] JWT security (expiry, claims)

## Coverage Goals

- **Integration Tests**: 80%+ coverage of critical paths
- **Unit Tests**: 90%+ coverage of business logic
- **Overall**: 85%+ total coverage

## Common Issues

### Issue: Tests failing due to database connection

**Solution**: Ensure test database is running and DATABASE_URL is set in .env.test

### Issue: Rate limiting interfering with tests

**Solution**: Tests should mock or disable rate limiting, or use unique identifiers per test

### Issue: JWT expiration during tests

**Solution**: Use short-lived but sufficient token expiry times in test environment

## Contributing

When adding new features:

1. Write integration tests for critical paths
2. Write unit tests for business logic
3. Update this README if adding new test suites
4. Ensure all tests pass before submitting PR

## Resources

- [NestJS Testing Documentation](https://docs.nestjs.com/fundamentals/testing)
- [Jest Documentation](https://jestjs.io/docs/getting-started)
- [Supertest Documentation](https://github.com/visionmedia/supertest)
