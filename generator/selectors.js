/**
 * generator/selectors.js
 * Resolves semantic Playwright locator expressions from test step and automation_hint.
 * Prefers: getByRole -> getByLabel -> getByPlaceholder -> getByText -> locator('[role="alert"]')
 */

/**
 * Extract semantic selectors from automation_hint text.
 * Looks for Playwright locator patterns and returns them in order of preference.
 * @param {string} hint - The automation_hint prose text from a test case
 * @returns {Array<string>} Array of locator expressions found, in preference order
 */
function extractSelectorsFromHint(hint) {
  if (!hint || typeof hint !== 'string') {
    return [];
  }

  const selectors = [];

  // Pattern 1: getByRole('...', { name: /.../ })
  const roleMatches = hint.match(/page\.getByRole\(['"](\w+)['"],\s*\{\s*name:\s*\/([^/]+)\/[igm]*\s*\}\s*\)/g);
  if (roleMatches) {
    selectors.push(...roleMatches.map(m => m.replace('page.', '')));
  }

  // Pattern 2: getByRole('...') with single argument
  const roleSimpleMatches = hint.match(/page\.getByRole\(['"]([^'"]+)['"]\)/g);
  if (roleSimpleMatches) {
    const newMatches = roleSimpleMatches
      .map(m => m.replace('page.', ''))
      .filter(s => !selectors.some(existing => existing.includes(s)));
    selectors.push(...newMatches);
  }

  // Pattern 3: getByLabel('...')
  const labelMatches = hint.match(/page\.getByLabel\(['"]([^'"]+)['"]\)/g);
  if (labelMatches) {
    selectors.push(...labelMatches.map(m => m.replace('page.', '')));
  }

  // Pattern 4: getByLabel(/.../)
  const labelRegexMatches = hint.match(/page\.getByLabel\(\/([^/]+)\/[igm]*\)/g);
  if (labelRegexMatches) {
    const newMatches = labelRegexMatches
      .map(m => m.replace('page.', ''))
      .filter(s => !selectors.some(existing => existing.includes(s)));
    selectors.push(...newMatches);
  }

  // Pattern 5: getByPlaceholder('...')
  const placeholderMatches = hint.match(/page\.getByPlaceholder\(['"]([^'"]+)['"]\)/g);
  if (placeholderMatches) {
    selectors.push(...placeholderMatches.map(m => m.replace('page.', '')));
  }

  // Pattern 6: getByPlaceholder(/.../)
  const placeholderRegexMatches = hint.match(/page\.getByPlaceholder\(\/([^/]+)\/[igm]*\)/g);
  if (placeholderRegexMatches) {
    const newMatches = placeholderRegexMatches
      .map(m => m.replace('page.', ''))
      .filter(s => !selectors.some(existing => existing.includes(s)));
    selectors.push(...newMatches);
  }

  // Pattern 7: getByText('...')
  const textMatches = hint.match(/page\.getByText\(['"]([^'"]+)['"]\)/g);
  if (textMatches) {
    selectors.push(...textMatches.map(m => m.replace('page.', '')));
  }

  // Pattern 8: getByText(/.../)
  const textRegexMatches = hint.match(/page\.getByText\(\/([^/]+)\/[igm]*\)/g);
  if (textRegexMatches) {
    const newMatches = textRegexMatches
      .map(m => m.replace('page.', ''))
      .filter(s => !selectors.some(existing => existing.includes(s)));
    selectors.push(...newMatches);
  }

  // Pattern 9: locator('[role="alert"]') or other role locators
  const locatorMatches = hint.match(/page\.locator\(['"][^'"]*\['role[^'"]*['"]\)\)/g);
  if (locatorMatches) {
    selectors.push(...locatorMatches.map(m => m.replace('page.', '')));
  }

  return selectors;
}

/**
 * Find relevant selectors for a step based on the action and hint context.
 * Searches for selectors that are mentioned near relevant keywords in the hint.
 * @param {Object} step - The test step object
 * @param {string} hint - The automation_hint text
 * @returns {Array<string>} Filtered selectors relevant to this step
 */
function findRelevantSelectorsForStep(step, hint) {
  if (!step || !hint) {
    return [];
  }

  const action = (step.action || '').toLowerCase();
  const inputData = (step.input_data || '').toLowerCase();

  // Determine what kind of action this is
  const isEnter = action.includes('enter') || action.includes('fill') || action.includes('type');
  const isClick = action.includes('click') || action.includes('submit');
  const isVerify = action.includes('verify') || action.includes('expect') || action.includes('check');

  // For input/enter actions, look for label/placeholder selectors
  if (isEnter) {
    // Build keywords to search for in the hint
    let keywords = [];

    if (action.includes('username') || inputData.includes('username') || action.includes('email')) {
      keywords = ['username', 'email'];
    } else if (action.includes('password')) {
      keywords = ['password'];
    } else {
      // Extract field name from action (e.g., "Enter X in the Y field" -> "Y")
      const fieldMatch = action.match(/(?:in|the)\s+(\w+)\s+field/);
      if (fieldMatch) {
        keywords = [fieldMatch[1]];
      }
    }

    // Find selectors that mention these keywords
    if (keywords.length > 0) {
      const selectors = extractSelectorsFromHint(hint);
      const relevantSelectors = [];

      // For each keyword, find selectors that mention it
      for (const keyword of keywords) {
        for (const selector of selectors) {
          // Check if selector mentions the keyword (e.g., "Username", "Username/i", "username/i")
          const selectorLower = selector.toLowerCase();
          if (selectorLower.includes(keyword)) {
            if (!relevantSelectors.includes(selector)) {
              relevantSelectors.push(selector);
            }
          }
        }
      }

      // If we found selectors matching the keyword, prefer them
      if (relevantSelectors.length > 0) {
        return relevantSelectors;
      }

      // Fallback: look for input-type selectors if we didn't find keyword matches
      const inputSelectors = selectors.filter(s =>
        s.includes('getByLabel') || s.includes('getByPlaceholder')
      );
      if (inputSelectors.length > 0) {
        return inputSelectors;
      }
    }
  }

  // For click/submit actions, prefer button selectors
  if (isClick) {
    const selectors = extractSelectorsFromHint(hint);
    const buttonSelectors = selectors.filter(s => s.includes('button'));
    if (buttonSelectors.length > 0) {
      return buttonSelectors;
    }
  }

  // For verify/check actions, look for error/text selectors
  if (isVerify) {
    const selectors = extractSelectorsFromHint(hint);
    const verifySelectors = selectors.filter(s =>
      s.includes('getByText') || s.includes('alert') || s.includes('navigation')
    );
    if (verifySelectors.length > 0) {
      return verifySelectors;
    }
  }

  // Default: return all extracted selectors
  return extractSelectorsFromHint(hint);
}

/**
 * Generate a fallback selector based on step action and expected result.
 * Used when automation_hint doesn't contain explicit selectors.
 * @param {Object} step - The test step object
 * @returns {string|null} A fallback locator expression or null
 */
function generateFallbackSelector(step) {
  if (!step || typeof step !== 'object') {
    return null;
  }

  const action = (step.action || '').toLowerCase();
  const expectedResult = (step.expected_result || '').toLowerCase();

  // Look for button/submit/click keywords
  if (action.includes('click') || action.includes('submit') || action.includes('button')) {
    if (action.includes('login') || action.includes('sign in')) {
      return "getByRole('button', { name: /login|sign in/i })";
    }
    if (action.includes('create') || action.includes('new')) {
      return "getByRole('button', { name: /create|new/i })";
    }
    if (action.includes('save') || action.includes('submit')) {
      return "getByRole('button', { name: /save|submit/i })";
    }
    if (action.includes('edit') || action.includes('update')) {
      return "getByRole('button', { name: /edit|update/i })";
    }
    if (action.includes('logout') || action.includes('sign out')) {
      return "getByRole('button', { name: /logout|sign out/i })";
    }
    if (action.includes('delete')) {
      return "getByRole('button', { name: /delete|remove/i })";
    }
    // Generic button fallback
    return "getByRole('button')";
  }

  // Look for input/field keywords
  if (action.includes('enter') || action.includes('fill') || action.includes('type')) {
    if (action.includes('username') || action.includes('email')) {
      return "getByLabel(/username|email/i)";
    }
    if (action.includes('password')) {
      return "getByLabel(/password/i)";
    }
    // Generic input fallback
    return "getByRole('textbox')";
  }

  // Look for verification/expected keywords
  if (expectedResult.includes('error') || expectedResult.includes('invalid')) {
    return "getByText(/error|invalid|incorrect/i)";
  }

  if (expectedResult.includes('visible') || expectedResult.includes('displayed')) {
    return "getByText(/./i)"; // Match any visible text as last resort
  }

  return null;
}

/**
 * Resolve a semantic Playwright locator expression for a step/field.
 * Prefers: getByRole -> getByLabel -> getByPlaceholder -> getByText -> locator('[role="alert"]')
 *
 * @param {Object} step - The test step object with properties: action, input_data, expected_result
 * @param {string} automation_hint - The prose automation_hint from the test case
 * @returns {string} A semantic Playwright locator expression (without 'page.' prefix)
 */
function resolveLocator(step, automation_hint) {
  // Find relevant selectors for this specific step from the hint
  const relevantSelectors = findRelevantSelectorsForStep(step, automation_hint);

  // Return the first (most preferred) selector if found
  if (relevantSelectors.length > 0) {
    return relevantSelectors[0];
  }

  // Fall back to generating selector from step content
  const fallbackSelector = generateFallbackSelector(step);
  if (fallbackSelector) {
    return fallbackSelector;
  }

  // Last resort: return a generic text matcher
  return "getByText(/./i)";
}

module.exports = {
  resolveLocator,
  extractSelectorsFromHint,
  generateFallbackSelector,
  findRelevantSelectorsForStep
};
