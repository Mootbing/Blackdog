import { test, expect } from '@playwright/test';

test.describe('Cart and checkout', () => {
  test('cart page loads', async ({ page }) => {
    await page.goto('/cart');

    // Cart page should have a heading or identifiable element
    const heading = page.getByRole('heading', { name: /cart|shopping/i });
    await expect(heading).toBeVisible();
  });

  test('empty cart shows empty state message', async ({ page }) => {
    // Visit cart with no items (clear state or use fresh session)
    await page.goto('/cart');

    const emptyMessage = page.locator('text=/empty|no items|nothing here/i');
    await expect(emptyMessage).toBeVisible();
  });

  test('cart items show quantity controls', async ({ page }) => {
    // This test assumes items are in the cart. We can seed via localStorage
    // or API call before navigating.
    await page.goto('/cart');

    // If cart is empty, add an item first via the API or navigate through the flow
    const cartItems = page.locator('[data-testid="cart-item"]');
    const itemCount = await cartItems.count();

    if (itemCount === 0) {
      // Navigate to catalog and add an item
      await page.goto('/editor/demo');
      await page.waitForSelector('canvas', { timeout: 15000 });

      const catalogButton = page.getByRole('button', { name: /catalog|furniture|add item/i });
      if (await catalogButton.isVisible()) {
        await catalogButton.click();
      }

      const searchInput = page.getByPlaceholder(/search/i);
      if (await searchInput.isVisible()) {
        await searchInput.fill('chair');
        const addButton = page.getByRole('button', { name: /add to cart/i }).first();
        if (await addButton.isVisible({ timeout: 5000 }).catch(() => false)) {
          await addButton.click();
        }
      }

      await page.goto('/cart');
    }

    // Check for quantity controls on cart items
    const quantityControls = page.locator(
      '[data-testid="quantity-control"], [data-testid="cart-item"] button',
    );

    // Each item should have increment/decrement or a quantity input
    const incrementButton = page.getByRole('button', { name: /\+|increase|increment/i }).first();
    const decrementButton = page.getByRole('button', { name: /-|decrease|decrement/i }).first();

    // At least one form of quantity control should exist
    const hasControls =
      (await incrementButton.isVisible().catch(() => false)) ||
      (await decrementButton.isVisible().catch(() => false)) ||
      (await page.locator('input[type="number"]').first().isVisible().catch(() => false));

    expect(hasControls).toBe(true);
  });

  test('checkout button is present', async ({ page }) => {
    await page.goto('/cart');

    const checkoutButton = page.getByRole('button', { name: /checkout|proceed|purchase/i });
    // Checkout button should exist even if cart is empty (may be disabled)
    await expect(checkoutButton).toBeVisible().catch(async () => {
      // Some designs show checkout link instead of button
      const checkoutLink = page.getByRole('link', { name: /checkout|proceed|purchase/i });
      await expect(checkoutLink).toBeVisible();
    });
  });
});
