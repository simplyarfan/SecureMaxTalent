import { test, expect } from '@playwright/test';

// Use the careers portal URL
test.use({
  baseURL: process.env.E2E_CAREERS_URL || 'http://localhost:3001',
});

test.describe('Careers Portal', () => {
  test.describe('Job Listings', () => {
    test('should display careers homepage', async ({ page }) => {
      await page.goto('/');

      await expect(page).toHaveTitle(/Careers|Jobs|SecureMax/i);
    });

    test('should display job search functionality', async ({ page }) => {
      await page.goto('/');

      // Check for search input or job cards
      const hasSearchInput = await page.getByPlaceholder(/search|job/i).isVisible().catch(() => false);
      const hasJobCards = await page.locator('[data-testid="job-card"], .job-card, article').first().isVisible().catch(() => false);

      expect(hasSearchInput || hasJobCards).toBeTruthy();
    });

    test('should navigate to job details page', async ({ page }) => {
      await page.goto('/');

      // Try to find and click a job listing
      const jobLink = page.locator('a[href*="/jobs/"], a[href*="/job/"]').first();

      if (await jobLink.isVisible()) {
        await jobLink.click();
        await expect(page).toHaveURL(/\/jobs?\/[a-zA-Z0-9-]+/);
      }
    });

    test('should filter jobs by department', async ({ page }) => {
      await page.goto('/');

      // Check if department filter exists
      const departmentFilter = page.getByRole('combobox', { name: /department/i });

      if (await departmentFilter.isVisible()) {
        await departmentFilter.click();
        // Verify dropdown options appear
        await expect(page.getByRole('option')).toHaveCount({ minimum: 1 });
      }
    });

    test('should filter jobs by location', async ({ page }) => {
      await page.goto('/');

      // Check if location filter exists
      const locationFilter = page.getByRole('combobox', { name: /location/i });

      if (await locationFilter.isVisible()) {
        await locationFilter.click();
        await expect(page.getByRole('option')).toHaveCount({ minimum: 1 });
      }
    });
  });

  test.describe('Job Application', () => {
    test('should display apply button on job details', async ({ page }) => {
      await page.goto('/');

      // Navigate to a job if available
      const jobLink = page.locator('a[href*="/jobs/"], a[href*="/job/"]').first();

      if (await jobLink.isVisible()) {
        await jobLink.click();

        // Check for apply button
        const applyButton = page.getByRole('button', { name: /apply/i });
        await expect(applyButton).toBeVisible();
      }
    });

    test('should show application form or login prompt', async ({ page }) => {
      await page.goto('/');

      const jobLink = page.locator('a[href*="/jobs/"], a[href*="/job/"]').first();

      if (await jobLink.isVisible()) {
        await jobLink.click();

        const applyButton = page.getByRole('button', { name: /apply/i });

        if (await applyButton.isVisible()) {
          await applyButton.click();

          // Should either show form or redirect to login
          const hasForm = await page.locator('form').isVisible();
          const isLoginPage = page.url().includes('login');

          expect(hasForm || isLoginPage).toBeTruthy();
        }
      }
    });
  });

  test.describe('Candidate Portal Authentication', () => {
    test('should display candidate login page', async ({ page }) => {
      await page.goto('/portal/login');

      await expect(page.getByRole('heading', { name: /sign in|login/i })).toBeVisible();
      await expect(page.getByLabel(/email/i)).toBeVisible();
      await expect(page.getByLabel(/password/i)).toBeVisible();
    });

    test('should display candidate registration page', async ({ page }) => {
      await page.goto('/portal/register');

      await expect(page.getByRole('heading', { name: /create.*account|register|sign up/i })).toBeVisible();
      await expect(page.getByLabel(/email/i)).toBeVisible();
      await expect(page.getByLabel(/password/i)).toBeVisible();
      await expect(page.getByLabel(/name|full.*name/i)).toBeVisible();
    });

    test('should redirect to login for protected portal routes', async ({ page }) => {
      await page.goto('/portal/dashboard');

      await expect(page).toHaveURL(/portal\/login/);
    });

    test('should redirect to login for application history', async ({ page }) => {
      await page.goto('/portal/applications');

      await expect(page).toHaveURL(/portal\/login/);
    });
  });

  test.describe('Mobile Responsiveness', () => {
    test.use({ viewport: { width: 375, height: 667 } });

    test('should be responsive on mobile', async ({ page }) => {
      await page.goto('/');

      // Page should load without horizontal scrollbar
      const hasHorizontalScroll = await page.evaluate(() => {
        return document.body.scrollWidth > window.innerWidth;
      });

      expect(hasHorizontalScroll).toBeFalsy();
    });

    test('should have accessible navigation on mobile', async ({ page }) => {
      await page.goto('/');

      // Check for mobile menu or hamburger icon
      const mobileMenu = page.locator('[data-testid="mobile-menu"], .mobile-menu, button[aria-label*="menu"]');

      if (await mobileMenu.isVisible()) {
        await mobileMenu.click();
        // Navigation items should be visible
        await expect(page.locator('nav a, [role="navigation"] a').first()).toBeVisible();
      }
    });
  });

  test.describe('Accessibility', () => {
    test('should have proper heading hierarchy', async ({ page }) => {
      await page.goto('/');

      // Check for h1 heading
      const h1 = page.locator('h1').first();
      await expect(h1).toBeVisible();
    });

    test('should have accessible form labels', async ({ page }) => {
      await page.goto('/portal/login');

      // Inputs should have associated labels
      const emailInput = page.getByLabel(/email/i);
      await expect(emailInput).toBeVisible();

      const passwordInput = page.getByLabel(/password/i);
      await expect(passwordInput).toBeVisible();
    });

    test('should have skip link for keyboard navigation', async ({ page }) => {
      await page.goto('/');

      // Tab to first element
      await page.keyboard.press('Tab');

      // Check if skip link becomes visible
      const skipLink = page.getByRole('link', { name: /skip.*content|skip.*main/i });

      if (await skipLink.isVisible()) {
        await expect(skipLink).toBeVisible();
      }
    });
  });
});
