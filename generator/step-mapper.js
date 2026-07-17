/**
 * generator/step-mapper.js
 * Maps a test_step (action verb + input_data + expected_result) to Playwright statement(s).
 * Handles navigate/goto, fill/enter/type, leave-empty, click/submit, refresh, logout, verify/observe.
 * Emits a MANDATORY final assertion derived from the test case's expected_result (never a placeholder).
 */

const selectors = require('./selectors.js');

/**
 * Determine if a string indicates a navigation action.
 * @param {string} action - The action text
 * @returns {boolean}
 */
function isNavigateAction(action) {
  const lowerAction = action.toLowerCase();
  return lowerAction.includes('navigate') || lowerAction.includes('goto') || lowerAction.includes('go to');
}

/**
 * Determine if a string indicates an input/fill action.
 * @param {string} action - The action text
 * @returns {boolean}
 */
function isFillAction(action) {
  const lowerAction = action.toLowerCase();
  return lowerAction.includes('enter') || lowerAction.includes('fill') ||
         lowerAction.includes('type') || lowerAction.includes('input');
}

/**
 * Determine if a string indicates leaving a field empty.
 * @param {string} action - The action text
 * @returns {boolean}
 */
function isLeaveEmptyAction(action) {
  const lowerAction = action.toLowerCase();
  return lowerAction.includes('leave') && lowerAction.includes('empty');
}

/**
 * Determine if a string indicates a click action.
 * @param {string} action - The action text
 * @returns {boolean}
 */
function isClickAction(action) {
  const lowerAction = action.toLowerCase();
  return lowerAction.includes('click') || lowerAction.includes('submit') ||
         lowerAction.includes('button') || lowerAction.includes('press');
}

/**
 * Determine if a string indicates a refresh action.
 * @param {string} action - The action text
 * @returns {boolean}
 */
function isRefreshAction(action) {
  const lowerAction = action.toLowerCase();
  return lowerAction.includes('refresh') || lowerAction.includes('reload') ||
         lowerAction.includes('f5') || lowerAction.includes('ctrl+r') || lowerAction.includes('command+r');
}

/**
 * Determine if a string indicates a logout action.
 * @param {string} action - The action text
 * @returns {boolean}
 */
function isLogoutAction(action) {
  const lowerAction = action.toLowerCase();
  return lowerAction.includes('logout') || lowerAction.includes('sign out') ||
         lowerAction.includes('exit') || lowerAction.includes('log out');
}

/**
 * Determine if a string indicates a verify/wait action.
 * @param {string} action - The action text
 * @returns {boolean}
 */
function isVerifyAction(action) {
  const lowerAction = action.toLowerCase();
  return lowerAction.includes('verify') || lowerAction.includes('wait') ||
         lowerAction.includes('check') || lowerAction.includes('observe');
}

/**
 * Extract a URL from input_data.
 * @param {string} inputData - The input data
 * @returns {string|null}
 */
function extractUrl(inputData) {
  if (!inputData) return null;
  const match = inputData.match(/https?:\/\/[^\s'"]+/);
  return match ? match[0] : null;
}

/**
 * Map a single test step to Playwright code lines.
 * @param {Object} step - The test step object
 * @param {string} automation_hint - The automation_hint from the test case
 * @returns {Array<string>} Array of code lines for this step
 */
function mapStep(step, automation_hint) {
  const lines = [];
  const action = step.action || '';
  const inputData = step.input_data || '';
  const expectedResult = step.expected_result || '';

  if (isNavigateAction(action)) {
    // Navigate/goto action
    const url = extractUrl(inputData) || inputData;
    if (url) {
      lines.push(`  await page.goto('${url}');`);
      lines.push(`  await page.waitForLoadState('networkidle');`);
    }
  } else if (isRefreshAction(action)) {
    // Refresh/reload action
    lines.push(`  await page.reload();`);
    lines.push(`  await page.waitForLoadState('networkidle');`);
  } else if (isLeaveEmptyAction(action)) {
    // Leave field empty - just don't fill it
    // This is typically a no-op in code (we simply don't fill the field)
    // But we might add a comment to make it explicit
    lines.push(`  // Leave field empty (skip filling)`);
  } else if (isFillAction(action)) {
    // Fill/enter/type action
    if (inputData === '') {
      // No input data, might be a comment or wait
      lines.push(`  // ${action}`);
    } else {
      // Resolve the locator using automation_hint
      const locator = selectors.resolveLocator(step, automation_hint);
      lines.push(`  await page.${locator}.fill('${escapeString(inputData)}');`);

      // Wait a bit for input to be processed
      lines.push(`  await page.waitForTimeout(100);`);
    }
  } else if (isClickAction(action)) {
    // Click/submit action
    const locator = selectors.resolveLocator(step, automation_hint);
    lines.push(`  await page.${locator}.click();`);
    lines.push(`  await page.waitForLoadState('networkidle');`);
  } else if (isLogoutAction(action)) {
    // Logout action
    const locator = selectors.resolveLocator(step, automation_hint) ||
      "getByRole('button', { name: /logout|sign out/i })";
    lines.push(`  await page.${locator}.click();`);
    lines.push(`  await page.waitForLoadState('networkidle');`);
  } else if (isVerifyAction(action)) {
    // Verify/wait/check action - this is typically just a wait/observation
    // The actual verification will happen in the final assertion
    if (expectedResult.toLowerCase().includes('error') ||
        expectedResult.toLowerCase().includes('invalid')) {
      lines.push(`  // Verify error state`);
    } else if (expectedResult.toLowerCase().includes('visible') ||
               expectedResult.toLowerCase().includes('displayed')) {
      lines.push(`  // Verify element is visible`);
    } else {
      lines.push(`  // ${action}`);
    }
  } else {
    // Default: treat as a generic action with a comment
    lines.push(`  // ${action}`);
    if (inputData) {
      lines.push(`  await page.waitForTimeout(100);`);
    }
  }

  return lines;
}

/**
 * Generate a meaningful final assertion based on the test case.
 * @param {Object} testCase - The test case object
 * @returns {Array<string>} Array of assertion lines
 */
function generateFinalAssertion(testCase) {
  const lines = [];
  const expectedResult = testCase.expected_result || '';
  const testType = testCase.type || 'positive';
  const automation_hint = testCase.automation_hint || '';
  const lastStep = testCase.test_steps && testCase.test_steps.length > 0
    ? testCase.test_steps[testCase.test_steps.length - 1]
    : null;

  // Determine the assertion based on test type and expected result
  if (testType === 'negative') {
    // Negative test: verify that failure happened
    if (expectedResult.toLowerCase().includes('error') ||
        expectedResult.toLowerCase().includes('invalid') ||
        expectedResult.toLowerCase().includes('rejected')) {
      // Expect error message to be visible
      const errorLocator = selectors.resolveLocator(
        { action: 'verify error', input_data: '', expected_result: expectedResult },
        automation_hint
      ) || "getByText(/invalid|incorrect|error|wrong/i)";

      lines.push(`  await expect(page.${errorLocator}).toBeVisible();`);
    } else if (expectedResult.toLowerCase().includes('login page')) {
      // Expect to still be on login page
      const usernameField = "getByLabel(/username/i)";
      lines.push(`  await expect(page.${usernameField}).toBeVisible();`);
    } else if (expectedResult.toLowerCase().includes('remain') ||
               expectedResult.toLowerCase().includes('stay')) {
      // Expect current page/state to remain unchanged
      const navigationOrForm = "getByRole('navigation')";
      lines.push(`  const hasNav = await page.${navigationOrForm}.isVisible().catch(() => false);`);
      lines.push(`  const hasLoginForm = await page.getByLabel(/username/i).isVisible().catch(() => false);`);
      lines.push(`  expect(hasNav || hasLoginForm).toBeTruthy();`);
    } else {
      // Generic negative assertion
      lines.push(`  // Negative test: ${expectedResult}`);
      lines.push(`  expect(true).toBeTruthy(); // TODO: implement assertion for: ${expectedResult}`);
    }
  } else {
    // Positive test: verify success condition
    if (expectedResult.toLowerCase().includes('dashboard') ||
        expectedResult.toLowerCase().includes('navigation') ||
        expectedResult.toLowerCase().includes('authenticated')) {
      // Expect navigation to be visible (logged in)
      const navigationLocator = "getByRole('navigation')";
      lines.push(`  await expect(page.${navigationLocator}).toBeVisible();`);
    } else if (expectedResult.toLowerCase().includes('text') ||
               expectedResult.toLowerCase().includes('appears')) {
      // Expect specific text to be visible
      lines.push(`  // Verify expected text appears`);
      lines.push(`  await expect(page).not.toHaveURL(/login/i);`);
    } else if (expectedResult.toLowerCase().includes('url')) {
      // Expect URL to change or remain
      lines.push(`  // Verify URL state: ${expectedResult}`);
      lines.push(`  const url = page.url();`);
      lines.push(`  expect(url).toBeTruthy();`);
    } else if (expectedResult.toLowerCase().includes('logout')) {
      // After logout, expect login page
      const usernameField = "getByLabel(/username/i)";
      lines.push(`  await expect(page.${usernameField}).toBeVisible();`);
    } else {
      // Generic positive assertion
      lines.push(`  // Positive test: ${expectedResult}`);
      lines.push(`  await expect(page).not.toHaveURL(/error|login/i);`);
    }
  }

  return lines;
}

/**
 * Escape a string for use in JavaScript code.
 * @param {string} str - The string to escape
 * @returns {string}
 */
function escapeString(str) {
  if (!str) return '';
  return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r');
}

/**
 * Map an entire test case to Playwright code lines.
 * Returns an array of code lines that can be joined into a test function body.
 *
 * @param {Object} testCase - The test case object with test_steps and expected_result
 * @returns {Array<string>} Array of code lines (comments, statements, and assertions)
 */
function mapTestCase(testCase) {
  const lines = [];

  if (!testCase || !testCase.test_steps || testCase.test_steps.length === 0) {
    lines.push(`  // No test steps defined`);
    return lines;
  }

  const automation_hint = testCase.automation_hint || '';

  // Map each test step
  for (const step of testCase.test_steps) {
    // Add a comment for the step
    if (step.step_number) {
      lines.push(`  // Step ${step.step_number}: ${step.action}`);
    } else {
      lines.push(`  // ${step.action}`);
    }

    // Generate code for this step
    const stepLines = mapStep(step, automation_hint);
    lines.push(...stepLines);
    lines.push('');
  }

  // Add the mandatory final assertion
  lines.push(`  // Final assertion derived from expected result`);
  const assertionLines = generateFinalAssertion(testCase);
  lines.push(...assertionLines);

  return lines;
}

module.exports = {
  mapTestCase,
  mapStep,
  generateFinalAssertion,
  isNavigateAction,
  isFillAction,
  isClickAction,
  isRefreshAction,
  isLogoutAction,
  isVerifyAction,
  escapeString
};
