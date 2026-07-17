#!/usr/bin/env node

/**
 * generate-tests.js
 * CLI to generate executable Playwright spec files from structured test cases.
 * Reads test-cases/TC-*.json files and writes tests/generated/*.spec.ts
 * Idempotent: regenerates all specs cleanly on each run.
 */

const fs = require('fs');
const path = require('path');
const renderSpec = require('./generator/render-spec.js');

/**
 * Get all TC-*.json test case files from test-cases directory.
 * @returns {Array<string>} Array of file paths sorted by module name
 */
function getTestCaseFiles() {
  const testCasesDir = './test-cases';
  const files = fs.readdirSync(testCasesDir)
    .filter(f => f.startsWith('TC-') && f.endsWith('.json'))
    .map(f => path.join(testCasesDir, f))
    .sort();

  return files;
}

/**
 * Load a test case file and parse its JSON.
 * @param {string} filePath - Path to the TC-*.json file
 * @returns {Object} Parsed test case data
 */
function loadTestCaseFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(content);
}

/**
 * Load the index.json metadata file.
 * @returns {Object} Parsed index metadata
 */
function loadIndexMetadata() {
  const indexPath = './test-cases/index.json';
  const content = fs.readFileSync(indexPath, 'utf8');
  return JSON.parse(content);
}

/**
 * Find module metadata from index.json by file path or module name.
 * @param {Object} indexData - The parsed index.json
 * @param {string} fileName - The test case file name (e.g., 'TC-AUTH-authentication.json')
 * @param {string} moduleName - The module name from test case file
 * @returns {Object|null} The module metadata object or null
 */
function findModuleMetadata(indexData, fileName, moduleName) {
  if (!indexData || !indexData.modules) {
    return null;
  }

  // Try to find by file_path first
  for (const module of indexData.modules) {
    if (module.file_path === fileName) {
      return module;
    }
  }

  // Try to find by module name
  for (const module of indexData.modules) {
    if (module.name === moduleName) {
      return module;
    }
  }

  return null;
}

/**
 * Ensure the tests/generated directory exists.
 */
function ensureGeneratedDir() {
  const generatedDir = './tests/generated';
  if (!fs.existsSync(generatedDir)) {
    fs.mkdirSync(generatedDir, { recursive: true });
  }
}

/**
 * Write a spec file to tests/generated/<slug>.spec.ts.
 * @param {string} slug - The module slug (e.g., 'authentication')
 * @param {string} specContent - The complete spec file source code
 * @returns {string} The output file path
 */
function writeSpecFile(slug, specContent) {
  const outputPath = path.join('./tests/generated', `${slug}.spec.ts`);
  fs.writeFileSync(outputPath, specContent, 'utf8');
  return outputPath;
}

/**
 * Main generator function.
 * Iterates all test case files, generates specs, and reports results.
 */
function generateAll() {
  console.log('Generating Playwright spec files from test cases...');
  console.log('');

  try {
    // Ensure output directory exists
    ensureGeneratedDir();

    // Load metadata
    const indexData = loadIndexMetadata();
    const testCaseFiles = getTestCaseFiles();

    if (testCaseFiles.length === 0) {
      console.warn('No test case files found in test-cases/');
      process.exit(1);
    }

    // Statistics
    let totalTestCases = 0;
    let filesGenerated = 0;
    const summary = [];

    // Process each test case file
    for (const filePath of testCaseFiles) {
      const fileName = path.basename(filePath);

      try {
        // Load test case data
        const testCaseData = loadTestCaseFile(filePath);

        if (!testCaseData.module_info || !testCaseData.test_cases) {
          console.warn(`⚠️  Skipping ${fileName}: missing module_info or test_cases`);
          continue;
        }

        const moduleInfo = testCaseData.module_info;

        // Support both naming conventions: module_name/module_abbreviation or name/abbreviation
        const moduleName = moduleInfo.module_name || moduleInfo.name;
        const abbreviation = moduleInfo.module_abbreviation || moduleInfo.abbreviation;

        const moduleMetadata = findModuleMetadata(indexData, fileName, moduleName);

        // Determine the slug
        let slug = null;
        if (moduleMetadata && moduleMetadata.slug) {
          slug = moduleMetadata.slug;
        } else {
          // Fallback: generate slug from module name
          slug = (moduleName || 'unknown')
            .toLowerCase()
            .replace(/\s+/g, '-')
            .replace(/[^\w-]/g, '');
        }

        // Render spec - pass normalized module_name and module_abbreviation to renderSpec
        const normalizedModuleData = {
          ...testCaseData,
          module_info: {
            ...moduleInfo,
            module_name: moduleName,
            module_abbreviation: abbreviation
          }
        };

        const specContent = renderSpec.renderSpec(normalizedModuleData);

        // Write spec file
        const outputPath = writeSpecFile(slug, specContent);

        const testCount = testCaseData.test_cases.length;
        totalTestCases += testCount;
        filesGenerated++;

        // Add to summary
        summary.push({
          module: moduleName,
          abbreviation: abbreviation,
          slug: slug,
          testCount: testCount,
          filePath: outputPath
        });

        console.log(`✓ ${(abbreviation || 'UNKNOWN').padEnd(12)} (${testCount} tests) → ${slug}.spec.ts`);
      } catch (err) {
        console.error(`✗ Error processing ${fileName}:`, err.message);
        process.exit(1);
      }
    }

    // Print summary
    console.log('');
    console.log(`Generated ${filesGenerated} spec file(s) with ${totalTestCases} test case(s)`);
    console.log(`Output directory: tests/generated/`);

    // Verify output
    const generatedFiles = fs.readdirSync('./tests/generated')
      .filter(f => f.endsWith('.spec.ts'))
      .length;

    if (generatedFiles !== filesGenerated) {
      console.warn(`⚠️  Expected ${filesGenerated} files but found ${generatedFiles}`);
    }

    console.log(`Verified: ${generatedFiles} spec files on disk`);
  } catch (err) {
    console.error('Fatal error during generation:', err.message);
    process.exit(1);
  }
}

// Run the generator
if (require.main === module) {
  generateAll();
}

module.exports = {
  generateAll,
  getTestCaseFiles,
  loadTestCaseFile,
  findModuleMetadata,
  writeSpecFile
};
