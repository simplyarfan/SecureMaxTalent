import { test as base, expect } from '@playwright/test';

// Test user credentials (use test database values)
export const testUsers = {
  admin: {
    email: process.env.E2E_ADMIN_EMAIL || 'admin@example.com',
    password: process.env.E2E_ADMIN_PASSWORD || 'TestPassword123!',
  },
  recruiter: {
    email: process.env.E2E_RECRUITER_EMAIL || 'recruiter@example.com',
    password: process.env.E2E_RECRUITER_PASSWORD || 'TestPassword123!',
  },
  candidate: {
    email: process.env.E2E_CANDIDATE_EMAIL || 'candidate@example.com',
    password: process.env.E2E_CANDIDATE_PASSWORD || 'TestPassword123!',
  },
};

/**
 * Extended test fixture with authentication helpers
 */
export const test = base.extend<{
  loginAsAdmin: () => Promise<void>;
  loginAsRecruiter: () => Promise<void>;
  loginAsCandidate: () => Promise<void>;
}>({
  loginAsAdmin: async ({ page }, use) => {
    const login = async () => {
      await page.goto('/login');
      await page.getByLabel(/email/i).fill(testUsers.admin.email);
      await page.getByLabel(/password/i).fill(testUsers.admin.password);
      await page.getByRole('button', { name: /sign in|login/i }).click();
      await page.waitForURL(/dashboard/);
    };
    await use(login);
  },

  loginAsRecruiter: async ({ page }, use) => {
    const login = async () => {
      await page.goto('/login');
      await page.getByLabel(/email/i).fill(testUsers.recruiter.email);
      await page.getByLabel(/password/i).fill(testUsers.recruiter.password);
      await page.getByRole('button', { name: /sign in|login/i }).click();
      await page.waitForURL(/dashboard/);
    };
    await use(login);
  },

  loginAsCandidate: async ({ page, baseURL }, use) => {
    const careersUrl = process.env.E2E_CAREERS_URL || 'http://localhost:3001';
    const login = async () => {
      await page.goto(`${careersUrl}/portal/login`);
      await page.getByLabel(/email/i).fill(testUsers.candidate.email);
      await page.getByLabel(/password/i).fill(testUsers.candidate.password);
      await page.getByRole('button', { name: /sign in|login/i }).click();
      await page.waitForURL(/portal\/dashboard/);
    };
    await use(login);
  },
});

export { expect };
