import { test, expect } from '@playwright/test';

test.describe('Authentication', () => {
  test.describe('Login', () => {
    test('should display login page', async ({ page }) => {
      await page.goto('/login');

      await expect(page).toHaveTitle(/Login|SecureMax/i);
      await expect(page.getByRole('heading', { name: /sign in|login/i })).toBeVisible();
      await expect(page.getByLabel(/email/i)).toBeVisible();
      await expect(page.getByLabel(/password/i)).toBeVisible();
      await expect(page.getByRole('button', { name: /sign in|login/i })).toBeVisible();
    });

    test('should show validation errors for empty form', async ({ page }) => {
      await page.goto('/login');

      await page.getByRole('button', { name: /sign in|login/i }).click();

      await expect(page.getByText(/email.*required|invalid.*email/i)).toBeVisible();
    });

    test('should show error for invalid credentials', async ({ page }) => {
      await page.goto('/login');

      await page.getByLabel(/email/i).fill('invalid@example.com');
      await page.getByLabel(/password/i).fill('wrongpassword');
      await page.getByRole('button', { name: /sign in|login/i }).click();

      await expect(page.getByText(/invalid|incorrect|unauthorized/i)).toBeVisible({ timeout: 10000 });
    });

    test('should have link to forgot password', async ({ page }) => {
      await page.goto('/login');

      const forgotLink = page.getByRole('link', { name: /forgot.*password/i });
      await expect(forgotLink).toBeVisible();
    });

    test('should have link to register', async ({ page }) => {
      await page.goto('/login');

      const registerLink = page.getByRole('link', { name: /sign up|register|create.*account/i });
      await expect(registerLink).toBeVisible();
    });
  });

  test.describe('Registration', () => {
    test('should display registration page', async ({ page }) => {
      await page.goto('/register');

      await expect(page.getByRole('heading', { name: /sign up|register|create.*account/i })).toBeVisible();
      await expect(page.getByLabel(/email/i)).toBeVisible();
      await expect(page.getByLabel(/password/i)).toBeVisible();
      await expect(page.getByLabel(/name|full.*name/i)).toBeVisible();
    });

    test('should show validation for weak password', async ({ page }) => {
      await page.goto('/register');

      await page.getByLabel(/email/i).fill('test@example.com');
      await page.getByLabel(/name|full.*name/i).fill('Test User');

      // Find password field and fill with weak password
      const passwordField = page.getByLabel(/^password$/i);
      await passwordField.fill('weak');

      await page.getByRole('button', { name: /sign up|register|create/i }).click();

      // Should show password requirement error
      await expect(page.getByText(/password.*characters|too.*short|weak/i)).toBeVisible({ timeout: 5000 });
    });
  });

  test.describe('Forgot Password', () => {
    test('should display forgot password page', async ({ page }) => {
      await page.goto('/forgot-password');

      await expect(page.getByRole('heading', { name: /forgot|reset.*password/i })).toBeVisible();
      await expect(page.getByLabel(/email/i)).toBeVisible();
      await expect(page.getByRole('button', { name: /send|reset|submit/i })).toBeVisible();
    });

    test('should show success message after submitting email', async ({ page }) => {
      await page.goto('/forgot-password');

      await page.getByLabel(/email/i).fill('test@example.com');
      await page.getByRole('button', { name: /send|reset|submit/i }).click();

      // Should show success message (to prevent email enumeration)
      await expect(page.getByText(/sent|check.*email|instructions/i)).toBeVisible({ timeout: 10000 });
    });
  });

  test.describe('Protected Routes', () => {
    test('should redirect to login when accessing dashboard without auth', async ({ page }) => {
      await page.goto('/dashboard');

      // Should redirect to login
      await expect(page).toHaveURL(/login/);
    });

    test('should redirect to login when accessing candidates without auth', async ({ page }) => {
      await page.goto('/dashboard/candidates');

      await expect(page).toHaveURL(/login/);
    });

    test('should redirect to login when accessing jobs without auth', async ({ page }) => {
      await page.goto('/dashboard/jobs');

      await expect(page).toHaveURL(/login/);
    });
  });
});
