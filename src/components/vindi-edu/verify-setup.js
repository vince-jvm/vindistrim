#!/usr/bin/env node

/**
 * Vindi-Edu Setup Verification Script
 * 
 * This script verifies that all setup steps are complete and the system is ready.
 * Run with: node verify-setup.js
 */

const fs = require('fs');
const path = require('path');

const checks = [];

function check(name, condition, details = '') {
  checks.push({
    name,
    passed: condition,
    details,
  });
}

// Color output helpers
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[36m',
  bold: '\x1b[1m',
};

function log(color, text) {
  console.log(`${color}${text}${colors.reset}`);
}

// Start verification
console.log('\n' + colors.blue + '🔍 Vindi-Edu Setup Verification' + colors.reset);
console.log(colors.blue + '═'.repeat(50) + colors.reset + '\n');

// 1. Check Node version
const nodeVersion = process.version;
const nodeMajor = parseInt(nodeVersion.split('.')[0].substring(1));
check(
  'Node.js Version',
  nodeMajor >= 18,
  `Found: ${nodeVersion} (Required: 18+)`
);

// 2. Check .env.local file
const envPath = path.join(__dirname, '.env.local');
const envExists = fs.existsSync(envPath);
check('Environment File (.env.local)', envExists, envExists ? 'Found' : 'Missing');

// 3. Check Supabase configuration in .env.local
let supabaseUrlConfigured = false;
let supabaseKeyConfigured = false;
let openaiKeyConfigured = false;

if (envExists) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  supabaseUrlConfigured = envContent.includes('VITE_SUPABASE_URL=https://rhmnqimurdtzpnhdsymi');
  supabaseKeyConfigured = envContent.includes('VITE_SUPABASE_ANON_KEY=');
  openaiKeyConfigured =
    envContent.includes('VITE_OPENAI_API_KEY=') &&
    !envContent.includes('VITE_OPENAI_API_KEY=your-openai-api-key-here');
}

check('Supabase URL Configured', supabaseUrlConfigured, 'https://rhmnqimurdtzpnhdsymi.supabase.co');
check('Supabase Anon Key Configured', supabaseKeyConfigured, supabaseKeyConfigured ? 'Set' : 'Not set');
check(
  'OpenAI API Key Configured',
  openaiKeyConfigured,
  openaiKeyConfigured
    ? 'Set ✅'
    : '⚠️  Placeholder detected - needs real key from https://platform.openai.com/api-keys'
);

// 4. Check required files
const requiredFiles = [
  'src/lib/supabase.ts',
  'src/lib/openai.ts',
  'src/components/AIPanel.tsx',
  'database.sql',
  'SETUP_GUIDE.md',
  'QUICK_START.md',
  'package.json',
];

requiredFiles.forEach((file) => {
  const filePath = path.join(__dirname, file);
  const exists = fs.existsSync(filePath);
  check(`File: ${file}`, exists);
});

// 5. Check package.json for dependencies
let packageJson = null;
try {
  packageJson = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')
  );
  check('package.json Valid', true);

  const requiredDeps = ['@supabase/supabase-js', 'react', '@types/react'];
  requiredDeps.forEach((dep) => {
    const hasDep =
      packageJson.dependencies && packageJson.dependencies[dep];
    check(`Dependency: ${dep}`, !!hasDep);
  });
} catch (e) {
  check('package.json Valid', false, `Error: ${e.message}`);
}

// 6. Check node_modules
const nodeModulesExists = fs.existsSync(path.join(__dirname, 'node_modules'));
check('Dependencies Installed (node_modules)', nodeModulesExists, nodeModulesExists ? 'Found' : 'Run: npm install');

// 7. Check database.sql has expected tables
let databaseSqlContent = '';
try {
  databaseSqlContent = fs.readFileSync(path.join(__dirname, 'database.sql'), 'utf8');
  const expectedTables = [
    'profiles',
    'schools',
    'classes',
    'attendance',
    'assignments',
    'grades',
    'announcements',
    'events',
    'ai_interactions',
    'library_resources',
  ];

  expectedTables.forEach((table) => {
    const hasTable = databaseSqlContent.includes(`CREATE TABLE IF NOT EXISTS public.${table}`);
    check(`Database Table: ${table}`, hasTable);
  });
} catch (e) {
  check('Database Schema Valid', false, e.message);
}

// 8. Check AIPanel integration
let aiPanelContent = '';
try {
  aiPanelContent = fs.readFileSync(path.join(__dirname, 'src/components/AIPanel.tsx'), 'utf8');
  check('AIPanel Uses OpenAI', aiPanelContent.includes('generateContent'), 'Integrated with OpenAI API');
  check('AIPanel Has Error Handling', aiPanelContent.includes('setError'), 'Error states implemented');
} catch (e) {
  check('AIPanel Check', false, e.message);
}

// Print results
console.log(colors.bold + '\nVerification Results:' + colors.reset);
console.log(colors.blue + '═'.repeat(50) + colors.reset + '\n');

let passed = 0;
let failed = 0;

checks.forEach((check) => {
  const status = check.passed ? colors.green + '✓' : colors.red + '✗';
  const name = check.name.padEnd(35);
  let line = `${status} ${colors.reset}${name}`;

  if (check.details) {
    line += ` ${colors.yellow}(${check.details})${colors.reset}`;
  }

  console.log(line);

  if (check.passed) passed++;
  else failed++;
});

console.log('\n' + colors.blue + '═'.repeat(50) + colors.reset);

// Summary
const total = checks.length;
const percentage = Math.round((passed / total) * 100);

console.log(`\n${colors.bold}Summary:${colors.reset}`);
console.log(`  Passed: ${colors.green}${passed}${colors.reset}`);
console.log(`  Failed: ${colors.red}${failed}${colors.reset}`);
console.log(`  Total:  ${colors.blue}${total}${colors.reset}`);
console.log(`  Status: ${colors.bold}${percentage}%${colors.reset}\n`);

if (failed === 0) {
  log(colors.green + colors.bold, '✅ All checks passed! Setup is complete.');
  log(colors.green, '   Run: npm run dev');
} else if (failed <= 2) {
  log(colors.yellow + colors.bold, '⚠️  Minor issues detected:');
  console.log(colors.yellow + '   • Add OpenAI API key to .env.local' + colors.reset);
  console.log(colors.yellow + '   • Run: npm install' + colors.reset);
  console.log(colors.yellow + '   • Execute database.sql in Supabase' + colors.reset);
} else {
  log(colors.red + colors.bold, '❌ Setup incomplete. Follow these steps:');
  console.log(colors.yellow + '   1. Copy database.sql content' + colors.reset);
  console.log(colors.yellow + '   2. Paste in Supabase SQL Editor' + colors.reset);
  console.log(colors.yellow + '   3. Add OpenAI API key to .env.local' + colors.reset);
  console.log(colors.yellow + '   4. Run: npm install && npm run dev' + colors.reset);
}

console.log(colors.blue + '═'.repeat(50) + colors.reset + '\n');

// Exit with appropriate code
process.exit(failed === 0 ? 0 : 1);
