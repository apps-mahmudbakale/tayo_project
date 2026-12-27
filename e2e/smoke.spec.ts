import { expect, test } from '@playwright/test';

test('renders sign-in screen with registered device code and PIN/Badge tabs', async ({ page }) => {
  await page.goto('/signin');
  await expect(page.getByRole('heading', { name: 'CareHub Pro' })).toBeVisible();
  await expect(page.getByLabel(/Registered Device Code/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Username & PIN' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Badge Scan' })).toBeVisible();
});
