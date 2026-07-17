import { test as setup } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const AUTH_FILE = path.join(__dirname, '..', '.auth', 'user.json');

setup('authenticate user', async ({ page, context }) => {
  // Create .auth directory if it doesn't exist
  const authDir = path.dirname(AUTH_FILE);
  if (!fs.existsSync(authDir)) {
    fs.mkdirSync(authDir, { recursive: true });
  }

  // Navigate to the application
  await page.goto('/');

  // Wait for the page to be stable
  await page.waitForLoadState('domcontentloaded');

  // Fill in credentials using robust selectors
  // Try multiple selector strategies for maximum compatibility
  const usernameField = page.locator('#username').or(page.getByLabel(/username|email/i));
  const passwordField = page.locator('#password').or(page.getByLabel(/password/i));
  const signInButton = page.getByRole('button', { name: /sign in|login/i });

  // Fill username field
  await usernameField.fill('vijay');

  // Fill password field
  await passwordField.fill('vijay@123');

  // Click sign in button
  await signInButton.click();

  // Wait for the app to fully load after authentication
  await page.waitForLoadState('networkidle');

  // Assert that user is authenticated by checking for navigation element
  // The navigation should be visible on authenticated pages
  // Use first() to handle multiple navigation elements on the page
  const navigation = page.getByRole('navigation').first();
  await navigation.waitFor({ state: 'visible', timeout: 5000 });

  // Verify login form is NOT visible (secondary assertion)
  // Check that username/password input fields are not on the page
  const loginInputs = page.locator('#username, #password');
  const count = await loginInputs.count();

  if (count > 0) {
    throw new Error('Still on login page - authentication failed');
  }

  // Save the authentication state
  const storageState = await context.storageState();
  fs.writeFileSync(AUTH_FILE, JSON.stringify(storageState, null, 2));

  console.log('✓ Authentication setup complete. Storage state saved to .auth/user.json');
});
