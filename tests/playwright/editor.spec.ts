import { test, expect } from '@playwright/test';

test.describe('Editor E2E', () => {
  test.describe('Project creation', () => {
    test('create new project with name and address', async ({ page }) => {
      await page.goto('/');

      // Open new project dialog
      const newProjectButton = page.getByRole('button', { name: /new project/i });
      await newProjectButton.click();

      // Fill in project details
      const nameInput = page.getByLabel(/project name/i);
      await nameInput.fill('Test Living Room');

      const addressInput = page.getByLabel(/address/i);
      await addressInput.fill('123 Test Street, New York, NY 10001');

      // Submit
      const createButton = page.getByRole('button', { name: /create/i });
      await createButton.click();

      // Should navigate to the editor
      await expect(page).toHaveURL(/\/editor\/.+/);
    });
  });

  test.describe('Editor page', () => {
    test.beforeEach(async ({ page }) => {
      // Navigate to an editor page (assumes a project exists or a demo route)
      await page.goto('/editor/demo');
      // Wait for the canvas to be ready
      await page.waitForSelector('canvas', { timeout: 15000 });
    });

    test('editor page loads with 3D canvas visible', async ({ page }) => {
      const canvas = page.locator('canvas');
      await expect(canvas).toBeVisible();

      // Verify the canvas has non-zero dimensions (actually rendered)
      const box = await canvas.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThan(100);
      expect(box!.height).toBeGreaterThan(100);
    });

    test('toolbar buttons are present (save, undo, redo, transform modes)', async ({ page }) => {
      // Save button
      const saveButton = page.getByRole('button', { name: /save/i });
      await expect(saveButton).toBeVisible();

      // Undo / Redo
      const undoButton = page.getByRole('button', { name: /undo/i });
      await expect(undoButton).toBeVisible();

      const redoButton = page.getByRole('button', { name: /redo/i });
      await expect(redoButton).toBeVisible();

      // Transform mode buttons (translate, rotate, scale)
      const translateButton = page.getByRole('button', { name: /move|translate/i });
      await expect(translateButton).toBeVisible();

      const rotateButton = page.getByRole('button', { name: /rotate/i });
      await expect(rotateButton).toBeVisible();

      const scaleButton = page.getByRole('button', { name: /scale/i });
      await expect(scaleButton).toBeVisible();
    });

    test('can toggle measurement tool', async ({ page }) => {
      const measureButton = page.getByRole('button', { name: /measure/i });
      await expect(measureButton).toBeVisible();

      // Click to activate
      await measureButton.click();

      // Measurement tool should be active (button shows active state or
      // measurement UI becomes visible)
      await expect(measureButton).toHaveAttribute('aria-pressed', 'true').catch(() => {
        // Fallback: check if a measurement overlay/panel appeared
        return expect(page.locator('[data-testid="measurement-overlay"]')).toBeVisible();
      });

      // Click again to deactivate
      await measureButton.click();
    });

    test('save button triggers save with success feedback', async ({ page }) => {
      const saveButton = page.getByRole('button', { name: /save/i });
      await saveButton.click();

      // Expect a success toast or feedback message
      const toast = page.locator('[role="status"], [data-testid="toast"]').filter({
        hasText: /saved|success/i,
      });
      await expect(toast).toBeVisible({ timeout: 5000 });
    });

    test('room list sidebar shows rooms', async ({ page }) => {
      // The room list panel/sidebar should be visible
      const roomList = page.locator(
        '[data-testid="room-list"], [aria-label="Room list"]',
      );
      await expect(roomList).toBeVisible();

      // Should contain at least one room item
      const roomItems = roomList.locator('[data-testid="room-item"], li');
      await expect(roomItems.first()).toBeVisible();
    });
  });
});
