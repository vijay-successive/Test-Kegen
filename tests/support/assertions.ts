import { Page, expect } from '@playwright/test';

/**
 * Assertion helper: Expect visible text on the page
 *
 * Verifies that text matching the given pattern is visible on the page.
 * Uses case-insensitive regex matching.
 *
 * @param page - Playwright page object
 * @param text - Text to find (string or RegExp pattern)
 * @param timeout - Optional timeout in milliseconds (default: 5000ms)
 *
 * @example
 * await expectVisibleText(page, 'Test Mission Control Record');
 * await expectVisibleText(page, /Mission Control/i);
 */
export async function expectVisibleText(
  page: Page,
  text: string | RegExp,
  timeout: number = 5000
): Promise<void> {
  const pattern = typeof text === 'string' ? new RegExp(text, 'i') : text;
  const element = page.getByText(pattern);
  await expect(element).toBeVisible({ timeout });
}

/**
 * Assertion helper: Expect error message on the page
 *
 * Verifies that an error message matching the given pattern is visible.
 * Looks for text in:
 * 1. Elements with role="alert"
 * 2. Elements with class containing "error"
 * 3. General text matching the pattern
 *
 * @param page - Playwright page object
 * @param errorPattern - Error text pattern to find (string or RegExp)
 * @param timeout - Optional timeout in milliseconds (default: 5000ms)
 *
 * @example
 * await expectErrorMessage(page, 'Invalid credentials');
 * await expectErrorMessage(page, /invalid|incorrect/i);
 */
export async function expectErrorMessage(
  page: Page,
  errorPattern: string | RegExp,
  timeout: number = 5000
): Promise<void> {
  const pattern = typeof errorPattern === 'string' ? new RegExp(errorPattern, 'i') : errorPattern;

  // Try to find error in alert role first
  let errorElement = page.locator('[role="alert"]').filter({ hasText: pattern });

  // If not found, try generic error class selector
  if (await errorElement.count() === 0) {
    errorElement = page.locator('[class*="error"]').filter({ hasText: pattern });
  }

  // If still not found, try generic text search
  if (await errorElement.count() === 0) {
    errorElement = page.getByText(pattern);
  }

  await expect(errorElement).toBeVisible({ timeout });
}

/**
 * Assertion helper: Expect to still be on login page
 *
 * Verifies that the login form is visible and the user has not been authenticated.
 * Checks for the presence of username and password input fields.
 *
 * @param page - Playwright page object
 * @param timeout - Optional timeout in milliseconds (default: 5000ms)
 *
 * @example
 * await expectStillOnLogin(page);
 */
export async function expectStillOnLogin(page: Page, timeout: number = 5000): Promise<void> {
  // Check for username field (try multiple selectors)
  const usernameField = page.locator('#username').or(page.getByLabel(/username|email/i));

  // Check for password field
  const passwordField = page.locator('#password').or(page.getByLabel(/password/i));

  // At least one of each should be visible
  const usernameVisible = await usernameField.isVisible();
  const passwordVisible = await passwordField.isVisible();

  if (!usernameVisible || !passwordVisible) {
    throw new Error('Expected to be on login page, but login form is not visible');
  }

  await expect(usernameField).toBeVisible({ timeout });
  await expect(passwordField).toBeVisible({ timeout });
}

/**
 * Assertion helper: Expect navigation to be visible
 *
 * Verifies that a navigation element is present and visible on the page.
 * This indicates the user is authenticated and on an authenticated page.
 *
 * @param page - Playwright page object
 * @param timeout - Optional timeout in milliseconds (default: 5000ms)
 *
 * @example
 * await expectNavigationVisible(page);
 */
export async function expectNavigationVisible(page: Page, timeout: number = 5000): Promise<void> {
  const navigation = page.getByRole('navigation').first();
  await expect(navigation).toBeVisible({ timeout });
}
