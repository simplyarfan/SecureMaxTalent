# Integration Tests - Installation & Setup Guide

## Quick Start

### 1. Install Required Dependencies

The integration tests require `supertest` for HTTP assertions. Install it with:

```bash
cd apps/api
npm install --save-dev supertest@^7.0.0 @types/supertest@^6.0.2
```

### 2. Verify Installation

Check that all test dependencies are installed:

```bash
npm list supertest
npm list @types/supertest
npm list jest
npm list @nestjs/testing
```

### 3. Run Tests

```bash
# Run all tests (unit + integration)
npm test

# Run only integration tests
npm test -- --testPathPattern=integration

# Run specific test suite
npm test -- auth.integration.spec.ts

# Run with coverage report
npm run test:coverage
```

## Expected Output

When tests run successfully, you should see output like:

```
 PASS  src/auth/auth.integration.spec.ts (15.234 s)
  Auth Integration Tests (E2E)
    POST /auth/register
      ✓ should successfully register a new user (234 ms)
      ✓ should reject registration with duplicate email (156 ms)
      ✓ should reject weak passwords (89 ms)
      ...
    POST /auth/login
      ✓ should successfully login with valid credentials (198 ms)
      ✓ should reject login with wrong password (176 ms)
      ...

 PASS  src/jobs/jobs.integration.spec.ts (18.567 s)
 PASS  src/candidates/candidates.integration.spec.ts (16.234 s)
 PASS  src/applications/applications.integration.spec.ts (22.456 s)

Test Suites: 8 passed, 8 total
Tests:       197 passed, 197 total
Snapshots:   0 total
Time:        72.491 s
```

## Troubleshooting

### Issue: `Cannot find module 'supertest'`

**Solution**: Install the dependency:
```bash
npm install --save-dev supertest @types/supertest
```

### Issue: `TypeError: app.getHttpServer is not a function`

**Solution**: This indicates an issue with the test module setup. Ensure all required modules are imported in the test file:
- `ConfigModule.forRoot()`
- `JwtModule.register()`
- `PrismaModule`
- `AuthModule` (or relevant module)

### Issue: Tests timing out

**Solution**: The jest.config.js already sets `testTimeout: 30000` (30 seconds). If tests still timeout:
1. Check database connectivity
2. Ensure environment variables are set
3. Increase timeout in jest.config.js if needed

### Issue: Database connection errors

**Solution**: Integration tests currently use mocked Prisma. If you see database errors:
1. Check that `test/setup.ts` is properly mocking Prisma
2. Verify `setupFilesAfterEnv` in jest.config.js points to the setup file

### Issue: Environment variables not found

**Solution**: Create `.env.test` file with required variables:
```env
NODE_ENV=test
JWT_SECRET=test-jwt-secret-at-least-32-characters-long
PORTAL_JWT_SECRET=test-portal-secret-at-least-32-chars
DATABASE_URL=postgresql://test:test@localhost:5432/test
```

## Running in CI/CD

### GitHub Actions Example

Add to `.github/workflows/test.yml`:

```yaml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'

      - name: Install dependencies
        run: npm ci

      - name: Run tests
        run: npm test
        working-directory: apps/api

      - name: Generate coverage report
        run: npm run test:coverage
        working-directory: apps/api

      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          directory: apps/api/coverage
```

## Manual Package.json Update

If you prefer to manually update package.json, add these entries to the `devDependencies` section:

```json
{
  "devDependencies": {
    "@types/supertest": "^6.0.2",
    "supertest": "^7.0.0"
  }
}
```

Then run:
```bash
npm install
```

## Test Configuration

The tests are configured via `jest.config.js`:

- **Test pattern**: `*.spec.ts` files
- **Coverage threshold**: 50% (configurable)
- **Timeout**: 30 seconds per test
- **Setup file**: `test/setup.ts` (runs before each test file)

## Next Steps After Installation

1. **Run all tests**: `npm test`
2. **Check coverage**: `npm run test:coverage`
3. **Review test output**: Look for any failures
4. **Fix environment issues**: Address any configuration problems
5. **Add to CI/CD**: Integrate with your deployment pipeline

## Test File Locations

```
apps/api/
├── src/
│   ├── auth/
│   │   ├── auth.integration.spec.ts       ← Integration tests
│   │   ├── auth.controller.spec.ts         ← Unit tests
│   │   └── auth.service.spec.ts            ← Unit tests
│   ├── jobs/
│   │   └── jobs.integration.spec.ts
│   ├── candidates/
│   │   └── candidates.integration.spec.ts
│   └── applications/
│       └── applications.integration.spec.ts
└── test/
    ├── helpers/
    │   └── test-utils.ts                   ← Test utilities
    ├── setup.ts                             ← Global test setup
    └── README.md                            ← Test documentation
```

## Coverage Reports

After running `npm run test:coverage`, coverage reports are generated in:

- **Text output**: Terminal
- **HTML report**: `coverage/lcov-report/index.html` (open in browser)
- **LCOV format**: `coverage/lcov.info` (for CI/CD tools)

## Support

For questions or issues:
1. Check `test/README.md` for detailed documentation
2. Review `TEST_IMPLEMENTATION_SUMMARY.md` for test overview
3. Look at existing test files for examples

## Success Criteria

✅ All dependencies installed without errors
✅ Tests run without import errors
✅ 197+ tests pass successfully
✅ Coverage report generated
✅ No TypeScript compilation errors

Once all items are checked, your integration tests are ready to use!
