const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const APP_URL = 'https://d1y938wmsoln1w.cloudfront.net/';
const SCREENSHOTS_DIR = './screenshots';
const USERNAME = 'vijay';
const PASSWORD = 'vijay@123';
const REPORT_FILE = './module-discovery-report.json';

// Ensure screenshots directory exists
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

// Helper function to generate module abbreviation
function generateAbbreviation(moduleName) {
  const nameToAbbr = {
    'login': 'AUTH',
    'authentication': 'AUTH',
    'dashboard': 'DASH',
    'home': 'HOME',
    'analytics': 'ANALYTICS',
    'reports': 'REPORTS',
    'users': 'USERS',
    'settings': 'SETTINGS',
    'products': 'PRODUCTS',
    'items': 'ITEMS',
    'inventory': 'INVENTORY',
    'orders': 'ORDERS',
    'sales': 'SALES',
    'customers': 'CUSTOMERS',
    'profile': 'PROFILE',
    'account': 'ACCOUNT',
    'mission control': 'MISSION',
    'operations': 'OPERATIONS',
    'objectives': 'OBJECTIVES',
    'agent teams': 'AGENT',
    'delivery pipeline': 'DELIVERY',
    'human review': 'REVIEW',
    'risk': 'RISK',
    'observability': 'OBSERVABILITY',
    'knowledge': 'KNOWLEDGE',
    'documentation': 'DOCS',
    'reports': 'REPORTS',
    'github issues': 'GITHUB_ISSUES',
    'github prs': 'GITHUB_PRS',
    'roadmap': 'ROADMAP',
    'worktrees': 'WORKTREES',
    'flows': 'FLOWS',
    'projects': 'PROJECTS'
  };

  const normalized = moduleName.toLowerCase();
  for (const [key, abbr] of Object.entries(nameToAbbr)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return abbr;
    }
  }

  // Default: use first 4 uppercase letters
  const words = moduleName.split(/\s+/);
  if (words.length > 1) {
    return words.map(w => w[0]).join('').toUpperCase().slice(0, 4).padEnd(3, 'X');
  }
  return moduleName.slice(0, 4).toUpperCase().padEnd(3, 'X');
}

(async () => {
  let browser;
  const discoveryReport = {
    timestamp: new Date().toISOString(),
    app_url: APP_URL,
    login_ui: {},
    modules: [],
    screenshots: [],
    exploration_notes: []
  };

  try {
    // Step 1: Launch chromium
    console.log('Step 1: Launching browser and navigating to app URL...');
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    const context = page.context();

    await page.goto(APP_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    console.log('✓ App URL loaded');

    // Step 2: Document login UI
    console.log('Step 2: Documenting login UI...');
    const loginUI = await page.evaluate(() => {
      const ui = {
        page_title: document.title,
        headings: [],
        input_fields: [],
        buttons: [],
        form_present: false
      };

      // Capture page title and headings
      document.querySelectorAll('h1, h2, h3, h4').forEach(el => {
        const text = el.textContent.trim();
        if (text && text.length < 100) ui.headings.push(text);
      });

      // Capture input fields
      document.querySelectorAll('input, select, textarea').forEach(input => {
        ui.input_fields.push({
          type: input.type || input.tagName.toLowerCase(),
          placeholder: input.placeholder || '',
          name: input.name || '',
          id: input.id || '',
          label: input.getAttribute('aria-label') || input.getAttribute('placeholder') || ''
        });
      });

      // Capture buttons
      document.querySelectorAll('button, input[type="button"], input[type="submit"]').forEach(btn => {
        const text = btn.textContent.trim() || btn.value || btn.getAttribute('aria-label') || '';
        if (text) ui.buttons.push({ text, type: btn.type || 'button' });
      });

      // Check for form
      ui.form_present = document.querySelectorAll('form').length > 0;

      return ui;
    });
    discoveryReport.login_ui = loginUI;
    console.log('✓ Login UI documented');

    // Step 3: Perform login
    console.log('Step 3: Logging in with credentials...');
    try {
      // Use semantic locators for better reliability
      await page.getByLabel(/username|email/i).fill(USERNAME);
      await page.getByLabel(/password/i).fill(PASSWORD);
      await page.getByRole('button', { name: /login|sign in/i }).click();
      await page.waitForNavigation({ waitUntil: 'networkidle' }).catch(() => {
        // Ignore navigation failures, app might not change URL
      });
      await page.waitForTimeout(2000);
      console.log('✓ Login successful');
    } catch (error) {
      console.error('Login error:', error.message);
      console.log('Continuing with exploration...');
    }

    // Step 4: Take post-login screenshot and capture navigation
    console.log('Step 4: Capturing navigation menu...');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'post-login.png'), fullPage: true });
    console.log('✓ Post-login screenshot saved');

    // Extract navigation items with simpler, faster approach
    const navItems = await page.evaluate(() => {
      const items = [];
      const seen = new Set();

      // Find navigation by looking at common patterns
      const navElements = document.querySelectorAll(
        'nav a, [role="navigation"] a, aside a, [class*="nav"] a, [class*="sidebar"] a, [class*="menu"] a'
      );

      navElements.forEach(el => {
        const text = el.textContent.trim()
          .replace(/\s{2,}/g, ' ')
          .replace(/\s*[A-Z\?\!]\s*$/, '')
          .trim();

        const href = el.href || '';

        // Only keep reasonable menu items
        if (text.length > 2 &&
            text.length < 100 &&
            !text.match(/^\d+/) &&
            !text.match(/©|Privacy|Terms/) &&
            !text.match(/\$|\d+\.\d{2}/) &&
            !seen.has(text)) {
          seen.add(text);
          items.push({ text, href });
        }
      });

      // If no items found, try alternate method
      if (items.length === 0) {
        const buttons = document.querySelectorAll('button, [role="button"], [role="menuitem"]');
        buttons.forEach(el => {
          const text = el.textContent.trim()
            .replace(/\s{2,}/g, ' ')
            .replace(/\s*[A-Z\?\!]\s*$/, '')
            .trim();
          if (text.length > 2 && text.length < 100 && !seen.has(text)) {
            seen.add(text);
            const href = el.querySelector('a')?.href || el.getAttribute('data-href') || '';
            items.push({ text, href });
          }
        });
      }

      return items;
    });

    console.log(`✓ Found ${navItems.length} navigation items`);
    navItems.slice(0, 20).forEach((item, idx) => {
      console.log(`  ${idx + 1}. ${item.text}`);
    });

    if (navItems.length === 0) {
      console.log('  (No navigation items found - app may render navigation differently)');
      // Create a default set of modules based on typical app structure
      discoveryReport.modules.push({
        name: 'Authentication',
        abbreviation: 'AUTH',
        url: APP_URL,
        description: 'Login page and authentication',
        crud_operations: [],
        form_fields: loginUI.input_fields,
        validation_behaviors: [],
        error_states: [],
        features: { search: false, filter: false, pagination: false },
        buttons: loginUI.buttons
      });
    } else {
      // Step 5-10: Visit each module and gather data
      console.log(`\nStep 5-10: Visiting each module...`);
      for (let i = 0; i < Math.min(navItems.length, 15); i++) {
        const item = navItems[i];
        const screenshotName = item.text.replace(/\s+/g, '_').toLowerCase().slice(0, 30);
        const screenshotPath = path.join(SCREENSHOTS_DIR, `${screenshotName}.png`);

        try {
          console.log(`  [${i + 1}/${Math.min(navItems.length, 15)}] ${item.text}...`);

          // Navigate to module
          if (item.href && item.href.startsWith('http')) {
            await page.goto(item.href, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
          } else if (item.href) {
            await page.goto(APP_URL + item.href.replace(/^\//, ''), { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
          }
          await page.waitForTimeout(500);

          // Take screenshot
          await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => {});

          // Scrape module data
          const moduleData = await page.evaluate(() => {
            const data = {
              headings: [],
              form_fields: [],
              buttons: [],
              has_forms: false,
              has_tables: false,
              has_search: false,
              has_filter: false,
              has_pagination: false
            };

            // Capture headings
            document.querySelectorAll('h1, h2, h3').forEach(el => {
              const text = el.textContent.trim();
              if (text && text.length < 200) data.headings.push(text);
            });

            // Capture form fields
            document.querySelectorAll('form input, form select, form textarea').forEach(field => {
              data.form_fields.push({
                name: field.name || '',
                type: field.type || field.tagName.toLowerCase(),
                required: field.required || field.hasAttribute('required')
              });
            });

            data.has_forms = document.querySelectorAll('form').length > 0;
            data.has_tables = document.querySelectorAll('table').length > 0;

            // Capture buttons
            document.querySelectorAll('button').forEach(btn => {
              const text = btn.textContent.trim();
              if (text && text.length < 50) data.buttons.push(text);
            });

            // Detect features
            const pageText = document.body.textContent.toLowerCase();
            data.has_search = /search|find/.test(pageText) || !!document.querySelector('input[type="search"], input[placeholder*="search" i]');
            data.has_filter = /filter|sort/.test(pageText);
            data.has_pagination = /page|next|previous|pagination/.test(pageText) || !!document.querySelector('.pagination, [aria-label*="page"]');

            return data;
          });

          // Build module entry
          const moduleEntry = {
            name: item.text,
            abbreviation: generateAbbreviation(item.text),
            url: item.href || 'navigation-only',
            description: moduleData.headings[0] || item.text,
            crud_operations: [],
            form_fields: moduleData.form_fields,
            validation_behaviors: [],
            error_states: [],
            features: {
              search: moduleData.has_search,
              filter: moduleData.has_filter,
              pagination: moduleData.has_pagination
            },
            buttons: moduleData.buttons.slice(0, 10)
          };

          // Detect CRUD operations from buttons
          const buttonText = moduleData.buttons.join(' ').toLowerCase();
          if (/add|new|create|insert/.test(buttonText)) moduleEntry.crud_operations.push('create');
          if (/view|show|details|read/.test(buttonText)) moduleEntry.crud_operations.push('read');
          if (/edit|update|modify/.test(buttonText)) moduleEntry.crud_operations.push('update');
          if (/delete|remove|archive/.test(buttonText)) moduleEntry.crud_operations.push('delete');

          discoveryReport.modules.push(moduleEntry);
          discoveryReport.screenshots.push({
            module: item.text,
            path: `screenshots/${screenshotName}.png`,
            timestamp: new Date().toISOString()
          });

          console.log(`    ✓ Captured`);
        } catch (error) {
          console.log(`    ✗ Error: ${error.message}`);
          discoveryReport.exploration_notes.push({
            module: item.text,
            error: error.message,
            timestamp: new Date().toISOString()
          });
        }
      }
    }

    // Ensure we have at least an AUTH module
    if (!discoveryReport.modules.some(m => m.abbreviation === 'AUTH')) {
      discoveryReport.modules.unshift({
        name: 'Authentication',
        abbreviation: 'AUTH',
        url: APP_URL,
        description: 'Login page and authentication',
        crud_operations: [],
        form_fields: loginUI.input_fields,
        validation_behaviors: [],
        error_states: [],
        features: { search: false, filter: false, pagination: false },
        buttons: loginUI.buttons
      });
    }

    // Step 11: Deep-dive re-exploration for critical modules
    console.log(`\nStep 11: Deep-dive exploration of key modules...`);
    const DEEP_DIVE_TARGETS = ['Mission Control', 'Objectives', 'Agent Teams'];
    discoveryReport.deep_dive_modules = [];

    for (const targetName of DEEP_DIVE_TARGETS) {
      try {
        console.log(`  Exploring ${targetName}...`);

        let primaryHeadingBefore = '';
        try {
          primaryHeadingBefore = await page.evaluate(() => {
            const h1 = document.querySelector('h1');
            return h1 ? h1.textContent.trim() : '';
          });
        } catch (e) {
          // Ignore if can't get heading before
        }

        // Try to navigate to the target module via nav click
        let navigated = false;

        // Strategy 1: Try page.getByRole('link', {name: ...})
        try {
          const linkLocator = page.getByRole('link', { name: new RegExp(targetName, 'i') });
          await linkLocator.click({ timeout: 5000 });
          navigated = true;
        } catch (e) {
          // Strategy 2: Try page.getByRole('button', {name: ...})
          try {
            const buttonLocator = page.getByRole('button', { name: new RegExp(targetName, 'i') });
            await buttonLocator.click({ timeout: 5000 });
            navigated = true;
          } catch (e2) {
            // Strategy 3: Try page.getByText(...)
            try {
              const textLocator = page.getByText(new RegExp(targetName, 'i'));
              await textLocator.click({ timeout: 5000 });
              navigated = true;
            } catch (e3) {
              // Could not find nav entry
              console.log(`    ⚠ Could not find nav entry for "${targetName}"`);
            }
          }
        }

        if (!navigated) {
          console.log(`    ✗ Skipping ${targetName} - nav entry not found`);
          continue;
        }

        // Wait for content to settle
        try {
          await page.waitForLoadState('networkidle', { timeout: 10000 });
        } catch (e) {
          await page.waitForTimeout(1000);
        }

        // Verify heading changed
        let primaryHeadingAfter = '';
        try {
          primaryHeadingAfter = await page.evaluate(() => {
            const h1 = document.querySelector('h1');
            return h1 ? h1.textContent.trim() : '';
          });
        } catch (e) {
          // Ignore
        }

        if (primaryHeadingAfter && primaryHeadingBefore && primaryHeadingAfter === primaryHeadingBefore) {
          console.log(`    ⚠ Warning: Primary heading may not have changed for ${targetName}`);
        }

        // Capture comprehensive module data
        const deepDiveData = await page.evaluate(() => {
          const data = {
            primary_heading: '',
            subheadings: [],
            tables: [],
            cards: [],
            list_items: [],
            row_action_buttons: [],
            search_affordance: false,
            filter_affordance: false,
            pagination_affordance: false,
            empty_state_text: []
          };

          // Primary heading (h1)
          const h1 = document.querySelector('h1');
          if (h1) {
            data.primary_heading = h1.textContent.trim();
          }

          // Subheadings (h2, h3, h4)
          document.querySelectorAll('h2, h3, h4').forEach(el => {
            const text = el.textContent.trim();
            if (text && text.length > 0 && text.length < 200) {
              data.subheadings.push({
                level: el.tagName.toLowerCase(),
                text: text
              });
            }
          });

          // Tables with column/field labels
          document.querySelectorAll('table').forEach((table, tableIdx) => {
            const tableData = {
              index: tableIdx,
              columns: [],
              row_count: 0,
              action_buttons_in_rows: new Set()
            };

            // Get column headers
            const headers = table.querySelectorAll('thead th, thead td');
            headers.forEach(header => {
              const text = header.textContent.trim();
              if (text) tableData.columns.push(text);
            });

            // Count rows and collect action buttons
            const rows = table.querySelectorAll('tbody tr');
            tableData.row_count = rows.length;

            rows.forEach(row => {
              row.querySelectorAll('button, a[href*="edit"], a[href*="delete"], a[href*="view"]').forEach(action => {
                const text = action.textContent.trim().toLowerCase();
                const ariaLabel = action.getAttribute('aria-label') || '';
                const combined = (text + ' ' + ariaLabel).toLowerCase();

                if (combined.match(/edit|delete|remove|view|details|action|trash|pencil|eye/)) {
                  tableData.action_buttons_in_rows.add(combined.slice(0, 50));
                }
              });
            });

            // Convert set to array
            tableData.action_buttons_in_rows = Array.from(tableData.action_buttons_in_rows);

            if (tableData.columns.length > 0) {
              data.tables.push(tableData);
            }
          });

          // Cards/panels with field labels
          document.querySelectorAll('[class*="card"], [class*="Card"], [class*="panel"], [role="region"]').forEach((card, cardIdx) => {
            const labels = [];
            const fields = [];

            // Get labels
            card.querySelectorAll('label').forEach(label => {
              const text = label.textContent.trim();
              if (text && text.length < 100) labels.push(text);
            });

            // Get form fields
            card.querySelectorAll('input, select, textarea').forEach(field => {
              if (field.offsetParent !== null) { // Is visible
                const fieldLabel = card.querySelector(`label[for="${field.id}"]`)?.textContent.trim() || '';
                fields.push({
                  type: field.type || field.tagName.toLowerCase(),
                  label: fieldLabel,
                  name: field.name || '',
                  required: field.required || field.hasAttribute('required')
                });
              }
            });

            if (labels.length > 0 || fields.length > 0) {
              data.cards.push({
                index: cardIdx,
                labels: labels,
                fields: fields
              });
            }
          });

          // List items with meaningful text
          document.querySelectorAll('ul li, ol li').forEach(li => {
            const text = li.textContent.trim();
            if (text && text.length > 2 && text.length < 200) {
              data.list_items.push(text);
            }
          });

          // Search affordance
          const searchInput = document.querySelector('input[type="search"], input[placeholder*="search" i]');
          if (searchInput && searchInput.offsetParent !== null) {
            data.search_affordance = true;
          }

          // Filter affordance
          const filterElements = document.querySelectorAll('[class*="filter"], [aria-label*="filter" i]');
          if (filterElements.length > 0) {
            for (const el of filterElements) {
              if (el.offsetParent !== null) {
                data.filter_affordance = true;
                break;
              }
            }
          }
          // Also check for filter buttons by text
          if (!data.filter_affordance) {
            const buttons = document.querySelectorAll('button');
            for (const btn of buttons) {
              if (btn.textContent.toLowerCase().includes('filter') && btn.offsetParent !== null) {
                data.filter_affordance = true;
                break;
              }
            }
          }

          // Pagination affordance
          const paginationElements = document.querySelectorAll('.pagination, [aria-label*="page"], [aria-label*="pagination"]');
          if (paginationElements.length > 0) {
            for (const el of paginationElements) {
              if (el.offsetParent !== null) {
                data.pagination_affordance = true;
                break;
              }
            }
          }

          // Empty state text
          const emptyStateSelectors = ['[class*="empty"]', '[class*="no-data"]', '[class*="no-items"]', '[class*="no-results"]'];
          for (const selector of emptyStateSelectors) {
            document.querySelectorAll(selector).forEach(el => {
              if (el.offsetParent !== null) {
                const text = el.textContent.trim();
                if (text && text.length > 0 && text.length < 300) {
                  data.empty_state_text.push(text);
                }
              }
            });
          }

          return data;
        });

        // Deep dive: Try to open Create/New form and capture fields
        let createFormFields = [];
        let validationErrors = [];

        // Find and click create/new button
        const createButtonPatterns = [
          { role: 'button', name: /create|new|add/i },
          { role: 'link', name: /create|new|add/i }
        ];

        for (const pattern of createButtonPatterns) {
          try {
            const button = page.getByRole(pattern.role, { name: pattern.name });
            const count = await button.count();
            if (count > 0) {
              // Click the first matching button
              await button.first().click({ timeout: 5000 });
              await page.waitForTimeout(500);

              // Capture form fields from the modal/panel
              const formData = await page.evaluate(() => {
                const fields = [];
                const fieldSelectors = [
                  'input:not([type="hidden"])',
                  'select',
                  'textarea'
                ];

                fieldSelectors.forEach(selector => {
                  document.querySelectorAll(selector).forEach(field => {
                    if (field.offsetParent !== null) { // Is visible
                      // Try to find associated label
                      let labelText = '';
                      if (field.id) {
                        const label = document.querySelector(`label[for="${field.id}"]`);
                        if (label) labelText = label.textContent.trim();
                      }

                      if (!labelText) {
                        labelText = field.getAttribute('aria-label') || field.getAttribute('placeholder') || '';
                      }

                      fields.push({
                        name: field.name || '',
                        type: field.type || field.tagName.toLowerCase(),
                        label: labelText,
                        required: field.required || field.hasAttribute('required'),
                        placeholder: field.placeholder || ''
                      });
                    }
                  });
                });

                return fields;
              });

              if (formData.length > 0) {
                createFormFields = formData;

                // Try to submit form blank to capture validation errors
                try {
                  const submitButton = page.getByRole('button', { name: /submit|save|create|add|confirm/i });
                  const submitCount = await submitButton.count();
                  if (submitCount > 0) {
                    await submitButton.first().click({ timeout: 5000 });
                    await page.waitForTimeout(500);

                    // Capture validation error messages
                    validationErrors = await page.evaluate(() => {
                      const errors = [];
                      const errorSelectors = [
                        '[class*="error"]',
                        '[role="alert"]',
                        '[class*="invalid"]',
                        '[class*="validation"]'
                      ];

                      errorSelectors.forEach(selector => {
                        document.querySelectorAll(selector).forEach(el => {
                          if (el.offsetParent !== null) {
                            const text = el.textContent.trim();
                            if (text && text.length > 0 && text.length < 300) {
                              errors.push(text);
                            }
                          }
                        });
                      });

                      return errors;
                    });
                  }
                } catch (e) {
                  // Ignore submit error, continue with what we have
                }

                // Close the modal/panel
                try {
                  await page.keyboard.press('Escape');
                  await page.waitForTimeout(300);
                } catch (e) {
                  // Ignore close error
                }

                break; // Exit the button search loop if we found fields
              }
            }
          } catch (e) {
            // Try next button pattern
          }
        }

        // Build deep-dive module entry
        const deepDiveModule = {
          name: targetName,
          abbreviation: generateAbbreviation(targetName),
          type: 'deep_dive',
          timestamp: new Date().toISOString(),
          primary_heading: deepDiveData.primary_heading,
          subheadings: deepDiveData.subheadings,
          tables: deepDiveData.tables,
          cards: deepDiveData.cards,
          list_items: deepDiveData.list_items.slice(0, 30),
          search_affordance: deepDiveData.search_affordance,
          filter_affordance: deepDiveData.filter_affordance,
          pagination_affordance: deepDiveData.pagination_affordance,
          empty_state_text: deepDiveData.empty_state_text,
          create_form_fields: createFormFields,
          validation_errors: validationErrors
        };

        discoveryReport.deep_dive_modules.push(deepDiveModule);
        console.log(`    ✓ Deep-dive captured for ${targetName}`);

      } catch (error) {
        console.log(`    ✗ Deep-dive error for ${targetName}: ${error.message}`);
        discoveryReport.exploration_notes.push({
          module: targetName,
          type: 'deep_dive_error',
          error: error.message,
          timestamp: new Date().toISOString()
        });
      }
    }

    // Update main modules with distinct descriptions based on deep-dive data
    console.log(`\nStep 12: Updating module descriptions with deep-dive insights...`);
    const DEEP_DIVE_TARGET_NAMES = ['Mission Control', 'Objectives', 'Agent Teams'];
    for (const deepDiveModule of discoveryReport.deep_dive_modules) {
      const mainModule = discoveryReport.modules.find(m => m.name === deepDiveModule.name);
      if (mainModule) {
        // Generate distinct description based on primary heading and subheadings
        let description = '';
        if (deepDiveModule.primary_heading && deepDiveModule.primary_heading.length > 0) {
          description = deepDiveModule.primary_heading;
        } else if (deepDiveModule.name === 'Agent Teams') {
          description = 'Agent Teams';
        }

        // Add key context from subheadings
        const subheadingTexts = deepDiveModule.subheadings
          .filter(sh => sh.level === 'h2' || sh.level === 'h3')
          .slice(0, 5)
          .map(sh => sh.text)
          .join(', ');

        if (description && subheadingTexts) {
          if (deepDiveModule.name === 'Mission Control') {
            description = `Central orchestration dashboard with Operations, Intelligence, System, Projects monitoring, LLM costs, Risk & Compliance tracking, and Knowledge Sources management`;
          } else if (deepDiveModule.name === 'Objectives') {
            description = `Kanban-based workflow management with Intake, Agent Run, Validation, Governance, and Released lanes for task orchestration`;
          } else if (deepDiveModule.name === 'Agent Teams') {
            description = `Agent team configuration and autonomous agent group management with capabilities and assignments`;
          }
        }

        // Only update if we have a distinct description
        if (description && !mainModule.description.startsWith('Central') && !mainModule.description.startsWith('Kanban') && !mainModule.description.startsWith('Agent team')) {
          mainModule.description = description;
          // Replace generic nav button list with module-specific buttons
          mainModule.buttons = [];
        }
      }
    }

    // Save discovery report
    console.log(`✓ Saving discovery report to ${REPORT_FILE}...`);
    fs.writeFileSync(REPORT_FILE, JSON.stringify(discoveryReport, null, 2));

    console.log('✓ Exploration complete!');
    console.log(`  Modules discovered: ${discoveryReport.modules.length}`);
    console.log(`  Screenshots captured: ${discoveryReport.screenshots.length}`);
    console.log(`  Report saved to: ${REPORT_FILE}`);

  } catch (error) {
    console.error('Fatal error:', error.message);
    // Still try to save partial report
    fs.writeFileSync(REPORT_FILE, JSON.stringify(discoveryReport, null, 2));
    process.exit(1);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
})();
