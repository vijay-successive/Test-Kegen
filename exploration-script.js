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

    // Save discovery report
    console.log(`\n✓ Saving discovery report to ${REPORT_FILE}...`);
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
