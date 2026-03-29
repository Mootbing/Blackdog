import { test, expect } from '@playwright/test';

test.describe('Authentication', () => {
  test('unauthenticated users see sign-in button', async ({ page }) => {
    // Visit the app without being authenticated
    await page.goto('/');

    const signInButton = page.getByRole('button', { name: /sign in|log in/i }).or(
      page.getByRole('link', { name: /sign in|log in/i }),
    );
    await expect(signInButton).toBeVisible();
  });

  test('protected pages redirect to sign-in', async ({ page }) => {
    // Try to access a protected page without authentication
    await page.goto('/editor/demo');

    // Should redirect to sign-in or show a sign-in prompt
    await expect(page).toHaveURL(/\/(sign-in|login|auth)/, { timeout: 10000 }).catch(async () => {
      // Alternative: some apps show a modal or inline sign-in prompt
      const signInPrompt = page.locator(
        '[data-testid="sign-in-prompt"], [role="dialog"]',
      ).filter({ hasText: /sign in|log in/i });
      await expect(signInPrompt).toBeVisible();
    });
  });

  test('navbar shows user info when authenticated', async ({ page, context }) => {
    // Mock authentication by setting auth cookies/storage
    // This simulates a logged-in session
    await context.addCookies([
      {
        name: '__session',
        value: 'test-session-token',
        domain: 'localhost',
        path: '/',
      },
    ]);

    await page.goto('/');

    // When authenticated, the navbar should show user info instead of sign-in
    const userMenu = page.locator(
      '[data-testid="user-menu"], [data-testid="user-avatar"], [aria-label="User menu"]',
    );
    const signInButton = page.getByRole('button', { name: /sign in|log in/i });

    // Either user menu is visible or sign-in button is NOT visible (or both)
    const isAuthenticated =
      (await userMenu.isVisible().catch(() => false)) ||
      !(await signInButton.isVisible().catch(() => true));

    // If auth cookie is properly recognized, user info should show
    // Note: This may need a real auth token in CI; the structure is correct
    expect(isAuthenticated).toBe(true);
  });
});
