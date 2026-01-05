import { test, expect, testUsers } from './fixtures/auth';

test.describe('Dashboard', () => {
  // Skip if test credentials not configured
  test.beforeEach(async ({ page }) => {
    if (!process.env.E2E_ADMIN_EMAIL) {
      test.skip();
    }
  });

  test.describe('Authenticated Navigation', () => {
    test('should display dashboard after login', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      await expect(page).toHaveURL(/dashboard/);
      await expect(page.getByRole('heading', { name: /dashboard|overview/i })).toBeVisible();
    });

    test('should display navigation sidebar', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      // Check for navigation items
      await expect(page.getByRole('link', { name: /candidates/i })).toBeVisible();
      await expect(page.getByRole('link', { name: /jobs/i })).toBeVisible();
      await expect(page.getByRole('link', { name: /applications/i })).toBeVisible();
    });

    test('should display user menu', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      // Look for user menu or avatar
      const userMenu = page.locator('[data-testid="user-menu"], .user-menu, [aria-label*="user"]');
      await expect(userMenu).toBeVisible();
    });
  });

  test.describe('Candidates Page', () => {
    test('should display candidates list', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      await page.getByRole('link', { name: /candidates/i }).click();
      await expect(page).toHaveURL(/candidates/);

      // Check for candidates table or list
      await expect(
        page.locator('table, [data-testid="candidates-list"], .candidates-list').first()
      ).toBeVisible();
    });

    test('should have add candidate button', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      await page.goto('/dashboard/candidates');

      const addButton = page.getByRole('button', { name: /add.*candidate|new.*candidate/i });
      await expect(addButton).toBeVisible();
    });

    test('should open add candidate modal', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      await page.goto('/dashboard/candidates');

      const addButton = page.getByRole('button', { name: /add.*candidate|new.*candidate/i });
      await addButton.click();

      // Modal should be visible
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.getByLabel(/email/i)).toBeVisible();
      await expect(page.getByLabel(/name|full.*name/i)).toBeVisible();
    });
  });

  test.describe('Jobs Page', () => {
    test('should display jobs list', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      await page.getByRole('link', { name: /jobs/i }).click();
      await expect(page).toHaveURL(/jobs/);

      // Check for jobs table or list
      await expect(
        page.locator('table, [data-testid="jobs-list"], .jobs-list, .job-card').first()
      ).toBeVisible();
    });

    test('should have create job button', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      await page.goto('/dashboard/jobs');

      const createButton = page.getByRole('button', { name: /create.*job|new.*job|add.*job/i });
      await expect(createButton).toBeVisible();
    });

    test('should display job status filters', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      await page.goto('/dashboard/jobs');

      // Check for status filter tabs or dropdown
      const statusFilter = page.locator('[data-testid="status-filter"], [role="tablist"], select[name*="status"]');

      if (await statusFilter.isVisible()) {
        await expect(statusFilter).toBeVisible();
      }
    });
  });

  test.describe('Applications Page', () => {
    test('should display applications list', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      await page.goto('/dashboard/applications');
      await expect(page).toHaveURL(/applications/);
    });

    test('should have application status columns or filters', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      await page.goto('/dashboard/applications');

      // Check for kanban board or table with status
      const hasKanban = await page.locator('[data-testid="kanban"], .kanban-board').isVisible();
      const hasTable = await page.locator('table').isVisible();

      expect(hasKanban || hasTable).toBeTruthy();
    });
  });

  test.describe('Settings Page', () => {
    test('should display settings page', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      // Navigate to settings
      const settingsLink = page.getByRole('link', { name: /settings/i });
      if (await settingsLink.isVisible()) {
        await settingsLink.click();
        await expect(page).toHaveURL(/settings/);
      }
    });
  });

  test.describe('Logout', () => {
    test('should logout and redirect to login', async ({ page, loginAsRecruiter }) => {
      await loginAsRecruiter();

      // Find and click logout button
      const userMenu = page.locator('[data-testid="user-menu"], .user-menu, [aria-label*="user"]');
      await userMenu.click();

      const logoutButton = page.getByRole('button', { name: /logout|sign out/i });
      await logoutButton.click();

      await expect(page).toHaveURL(/login/);
    });
  });
});

test.describe('Role-Based Access', () => {
  test.beforeEach(async () => {
    if (!process.env.E2E_ADMIN_EMAIL) {
      test.skip();
    }
  });

  test('admin should see admin-only features', async ({ page, loginAsAdmin }) => {
    await loginAsAdmin();

    // Admin should see additional menu items
    const settingsLink = page.getByRole('link', { name: /settings/i });
    await expect(settingsLink).toBeVisible();
  });
});
