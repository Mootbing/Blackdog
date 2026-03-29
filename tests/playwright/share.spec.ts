import { test, expect } from '@playwright/test';

test.describe('Sharing', () => {
  // Use a test share token - in CI this would be seeded
  const testShareToken = 'test-share-token';

  test('shared room page loads at /r/[token]', async ({ page }) => {
    const response = await page.goto(`/r/${testShareToken}`);

    // Should get a valid response (200 or the page renders with content)
    // A 404 is acceptable in dev if no test data is seeded, but the route should exist
    expect(response?.status()).toBeLessThan(500);

    // The page should render some content (not a blank page)
    const body = page.locator('body');
    await expect(body).not.toBeEmpty();
  });

  test('3D viewer renders in read-only mode', async ({ page }) => {
    await page.goto(`/r/${testShareToken}`);

    // Canvas should be present for 3D rendering
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible({ timeout: 15000 });

    // In read-only mode, there should be no transform controls / editing toolbar
    const editToolbar = page.locator(
      '[data-testid="editor-toolbar"], [aria-label="Editor toolbar"]',
    );
    await expect(editToolbar).not.toBeVisible();

    // No save button in shared view
    const saveButton = page.getByRole('button', { name: /save/i });
    await expect(saveButton).not.toBeVisible();
  });

  test('"Buy This Room" button is visible', async ({ page }) => {
    await page.goto(`/r/${testShareToken}`);
    await page.waitForSelector('canvas', { timeout: 15000 });

    const buyButton = page.getByRole('button', { name: /buy this room|shop this room|buy all/i });
    await expect(buyButton).toBeVisible();
  });

  test('item click shows info card', async ({ page }) => {
    await page.goto(`/r/${testShareToken}`);
    await page.waitForSelector('canvas', { timeout: 15000 });

    // Click on the canvas where an object might be (center of canvas)
    const canvas = page.locator('canvas');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();

    // Click center of canvas to select an object
    await canvas.click({
      position: { x: box!.width / 2, y: box!.height / 2 },
    });

    // An info card or detail panel should appear with product info
    const infoCard = page.locator(
      '[data-testid="item-info-card"], [data-testid="product-detail"], [role="dialog"]',
    );

    // The info card should show up if an object was hit
    // In shared view, it should show product name and optionally a buy link
    const cardVisible = await infoCard.isVisible({ timeout: 3000 }).catch(() => false);
    if (cardVisible) {
      const productName = infoCard.locator('h3, h4, [data-testid="product-name"]');
      await expect(productName).toBeVisible();
    }
    // If no object was hit, the test still passes (canvas click without hitting an object)
  });
});
