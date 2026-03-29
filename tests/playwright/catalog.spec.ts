import { test, expect } from '@playwright/test';

test.describe('Catalog search', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to a page with the catalog/search panel visible
    await page.goto('/editor/demo');
    await page.waitForSelector('canvas', { timeout: 15000 });

    // Open catalog panel if it's not already open
    const catalogButton = page.getByRole('button', { name: /catalog|furniture|add item/i });
    if (await catalogButton.isVisible()) {
      await catalogButton.click();
    }
  });

  test('search panel renders with input field', async ({ page }) => {
    const searchInput = page.getByPlaceholder(/search/i);
    await expect(searchInput).toBeVisible();
  });

  test('typing in search shows results', async ({ page }) => {
    const searchInput = page.getByPlaceholder(/search/i);
    await searchInput.fill('sofa');

    // Wait for search results to appear
    const results = page.locator(
      '[data-testid="search-results"], [data-testid="product-grid"]',
    );
    await expect(results).toBeVisible({ timeout: 5000 });

    // Should have at least one result
    const productCards = results.locator(
      '[data-testid="product-card"], [role="listitem"]',
    );
    const count = await productCards.count();
    expect(count).toBeGreaterThan(0);
  });

  test('category filter chips filter results', async ({ page }) => {
    // Find category filter chips
    const filterChips = page.locator(
      '[data-testid="category-chip"], [role="tab"], button[data-category]',
    );
    await expect(filterChips.first()).toBeVisible({ timeout: 5000 });

    // Click on a category chip (e.g., "Seating" or the first available)
    const firstChip = filterChips.first();
    const chipText = await firstChip.textContent();
    await firstChip.click();

    // Results should update - the chip should appear active/selected
    await expect(firstChip).toHaveAttribute('aria-selected', 'true').catch(() => {
      return expect(firstChip).toHaveClass(/active|selected/);
    });

    // Results should be visible
    const results = page.locator(
      '[data-testid="search-results"], [data-testid="product-grid"]',
    );
    await expect(results).toBeVisible();
  });

  test('product cards show name, price, dimensions', async ({ page }) => {
    const searchInput = page.getByPlaceholder(/search/i);
    await searchInput.fill('chair');

    // Wait for results
    const productCards = page.locator(
      '[data-testid="product-card"], [role="listitem"]',
    );
    await expect(productCards.first()).toBeVisible({ timeout: 5000 });

    const firstCard = productCards.first();

    // Product name
    const name = firstCard.locator(
      '[data-testid="product-name"], h3, h4, [class*="name"]',
    );
    await expect(name).toBeVisible();
    const nameText = await name.textContent();
    expect(nameText!.length).toBeGreaterThan(0);

    // Product price
    const price = firstCard.locator(
      '[data-testid="product-price"], [class*="price"]',
    );
    await expect(price).toBeVisible();
    const priceText = await price.textContent();
    expect(priceText).toMatch(/\$[\d,.]+/);

    // Product dimensions
    const dims = firstCard.locator(
      '[data-testid="product-dimensions"], [class*="dimension"]',
    );
    await expect(dims).toBeVisible();
    const dimsText = await dims.textContent();
    // Dimensions typically include numbers with units (e.g. "120 x 80 x 75 cm")
    expect(dimsText).toMatch(/\d+/);
  });
});
