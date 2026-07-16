import { Page, expect } from '@playwright/test';

/**
 * Module name to display name mapping for navigation
 * Maps module identifiers to their display names as they appear in navigation
 */
const MODULE_NAME_MAP: Record<string, string> = {
  // Full names
  'Mission Control': 'Mission Control',
  'Objectives': 'Objectives',
  'Agent Teams': 'Agent Teams',
  'Delivery Pipeline': 'Delivery Pipeline',
  'Human Review': 'Human Review',
  'Risk': 'Risk',
  'Observability': 'Observability',
  'Knowledge': 'Knowledge',
  'Documentation Hub': 'Documentation Hub',
  'Reports': 'Reports',
  'Flows': 'Flows',
  'GitHub Issues': 'GitHub Issues',
  'GitHub PRs': 'GitHub PRs',
  'Roadmap': 'Roadmap',
  'Worktrees': 'Worktrees',
  'Authentication': 'Authentication',

  // Slugs to full names
  'mission-control': 'Mission Control',
  'agent-teams': 'Agent Teams',
  'delivery-pipeline': 'Delivery Pipeline',
  'human-review': 'Human Review',
  'documentation-hub': 'Documentation Hub',
  'github-issues': 'GitHub Issues',
  'github-prs': 'GitHub PRs',

  // Abbreviations to full names
  'auth': 'Authentication',
  'authentication': 'Authentication',
  'mission': 'Mission Control',
  'agent': 'Agent Teams',
  'delivery': 'Delivery Pipeline',
  'review': 'Human Review',
  'docs': 'Documentation Hub',
  'issues': 'GitHub Issues',
  'prs': 'GitHub PRs',
};

/**
 * Navigate to a module by clicking its navigation entry
 *
 * @param page - Playwright page object
 * @param moduleNameOrSlug - Module name (e.g., "Mission Control"), slug (e.g., "mission-control"), or abbreviation (e.g., "mission")
 *
 * @example
 * await navigateToModule(page, 'Mission Control');
 * await navigateToModule(page, 'mission-control');
 * await navigateToModule(page, 'mission');
 */
export async function navigateToModule(page: Page, moduleNameOrSlug: string): Promise<void> {
  // Resolve the module name
  const displayName = MODULE_NAME_MAP[moduleNameOrSlug.toLowerCase()] || moduleNameOrSlug;

  // Try to find the navigation item by different selectors
  // First, try exact role-based selector for link or button
  let navItem = page.getByRole('link', { name: new RegExp(displayName, 'i') }).or(
    page.getByRole('button', { name: new RegExp(displayName, 'i') })
  );

  // If not found, try getByText (useful for custom navigation elements)
  if (await navItem.count() === 0) {
    navItem = page.getByText(new RegExp(displayName, 'i'));
  }

  // Verify the element exists and click it
  await expect(navItem).toBeVisible({ timeout: 5000 });
  await navItem.click();

  // Wait for the SPA to load the new module (client-side navigation)
  await page.waitForLoadState('networkidle');
}
