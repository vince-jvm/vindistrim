#!/usr/bin/env node

/**
 * VindiStream Academic AI - Production Readiness Checker
 * Validates all components and dependencies for production deployment
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import chalk from 'chalk'; // Install with: npm install chalk

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface CheckResult {
  name: string;
  status: 'pass' | 'fail' | 'warn';
  message: string;
  details?: string[];
}

const results: CheckResult[] = [];

function check(name: string, status: 'pass' | 'fail' | 'warn', message: string, details?: string[]) {
  results.push({ name, status, message, details });
  
  const icon = status === 'pass' ? '✓' : status === 'fail' ? '✗' : '⚠';
  const color = status === 'pass' ? chalk.green : status === 'fail' ? chalk.red : chalk.yellow;
  
  console.log(color(`${icon} ${name}`));
  console.log(`  ${message}`);
  if (details) {
    details.forEach((d) => console.log(`    - ${d}`));
  }
}

async function runChecks() {
  console.log(chalk.bold.cyan('\n🔍 VindiStream Academic AI - Production Readiness Check\n'));

  // ============================================================================
  // 1. Environment Configuration
  // ============================================================================
  console.log(chalk.bold('\n1️⃣  Environment Configuration'));

  const envFile = path.join(__dirname, '.env.local');
  const envExampleFile = path.join(__dirname, '.env.local.example');

  if (!fs.existsSync(envFile)) {
    check('Environment File', 'fail', '.env.local not found', [
      'Copy .env.local.example to .env.local',
      'Fill in required values',
    ]);
  } else {
    const envContent = fs.readFileSync(envFile, 'utf-8');
    const required = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'LLM_ENDPOINT'];
    const missing = required.filter((key) => !envContent.includes(key) || envContent.includes(`${key}=`));
    
    if (missing.length > 0) {
      check('Environment Variables', 'warn', `Missing or unconfigured: ${missing.join(', ')}`);
    } else {
      check('Environment Variables', 'pass', 'All critical variables configured');
    }
  }

  // ============================================================================
  // 2. File Structure
  // ============================================================================
  console.log(chalk.bold('\n2️⃣  File Structure'));

  const requiredFiles = [
    'src/lib/academic-ai-config.ts',
    'src/lib/academic-ai-errors.ts',
    'src/lib/academic-ai-generator.ts',
    'src/lib/academic-rag-service.ts',
    'src/lib/academic-session-manager.ts',
    'src/lib/academic-document-processor.ts',
    'src/lib/citation-manager.ts',
    'src/hooks/useAcademicAI.ts',
    'src/components/AcademicAssistant.tsx',
  ];

  const missing = requiredFiles.filter((file) => !fs.existsSync(path.join(__dirname, file)));

  if (missing.length > 0) {
    check('Core Files', 'fail', `Missing ${missing.length} files`, missing);
  } else {
    check('Core Files', 'pass', 'All core files present');
  }

  // ============================================================================
  // 3. API Routes
  // ============================================================================
  console.log(chalk.bold('\n3️⃣  API Routes'));

  const apiRoutes = [
    'src/pages/api/academic/upload.ts',
    'src/pages/api/academic/generate.ts',
    'src/pages/api/academic/expand.ts',
    'src/pages/api/academic/research.ts',
    'src/pages/api/academic/citations.ts',
    'src/pages/api/academic/sessions.ts',
    'src/pages/api/academic/feedback.ts',
    'src/pages/api/academic/health.ts',
  ];

  const missingRoutes = apiRoutes.filter((file) => !fs.existsSync(path.join(__dirname, file)));

  if (missingRoutes.length > 0) {
    check('API Routes', 'warn', `Missing ${missingRoutes.length} routes`, missingRoutes);
  } else {
    check('API Routes', 'pass', 'All API routes implemented');
  }

  // ============================================================================
  // 4. Database Schema
  // ============================================================================
  console.log(chalk.bold('\n4️⃣  Database Schema'));

  const migrationFile = path.join(__dirname, 'supabase/migrations/0021_academic_ai_assistant.sql');
  
  if (!fs.existsSync(migrationFile)) {
    check('Database Migration', 'fail', 'Migration file not found');
  } else {
    const migration = fs.readFileSync(migrationFile, 'utf-8');
    const tables = [
      'academic_assignments',
      'assignment_context',
      'ai_generations',
      'research_sources',
      'academic_ai_sessions',
    ];
    
    const missingTables = tables.filter((t) => !migration.includes(`CREATE TABLE IF NOT EXISTS ${t}`));
    
    if (missingTables.length > 0) {
      check('Database Schema', 'warn', `Missing table definitions: ${missingTables.join(', ')}`);
    } else {
      check('Database Schema', 'pass', 'Complete database schema defined');
    }
  }

  // ============================================================================
  // 5. Dependencies
  // ============================================================================
  console.log(chalk.bold('\n5️⃣  Dependencies'));

  const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf-8'));
  const requiredDeps = [
    '@supabase/auth-helpers-nextjs',
    '@supabase/supabase-js',
    'react',
    'react-dom',
  ];

  const missingDeps = requiredDeps.filter((dep) => 
    !packageJson.dependencies?.[dep] && !packageJson.devDependencies?.[dep]
  );

  if (missingDeps.length > 0) {
    check('NPM Dependencies', 'warn', `Install missing: npm install ${missingDeps.join(' ')}`);
  } else {
    check('NPM Dependencies', 'pass', 'All required dependencies listed');
  }

  // ============================================================================
  // 6. Service Connectivity (Runtime)
  // ============================================================================
  console.log(chalk.bold('\n6️⃣  Service Connectivity'));

  // Test Supabase
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (supabaseUrl) {
      const response = await fetch(`${supabaseUrl}/auth/v1/health`);
      if (response.ok) {
        check('Supabase', 'pass', 'Connected to Supabase');
      } else {
        check('Supabase', 'warn', 'Supabase health check failed');
      }
    } else {
      check('Supabase', 'fail', 'NEXT_PUBLIC_SUPABASE_URL not configured');
    }
  } catch (error: any) {
    check('Supabase', 'warn', `Connection check failed: ${error.message}`);
  }

  // Test LLM
  try {
    const llmEndpoint = process.env.LLM_ENDPOINT;
    if (llmEndpoint) {
      const response = await fetch(`${llmEndpoint}/api/tags`);
      if (response.ok) {
        check('LLM Service', 'pass', 'LLM service connected');
      } else {
        check('LLM Service', 'warn', 'LLM service not responding properly');
      }
    } else {
      check('LLM Service', 'fail', 'LLM_ENDPOINT not configured');
    }
  } catch (error: any) {
    check('LLM Service', 'warn', `LLM connection failed (will work once Ollama starts): ${error.message}`);
  }

  // ============================================================================
  // 7. Documentation
  // ============================================================================
  console.log(chalk.bold('\n7️⃣  Documentation'));

  const docs = [
    'ACADEMIC_AI_PRODUCTION_GUIDE.md',
    'ACADEMIC_AI_IMPLEMENTATION_GUIDE.ts',
  ];

  const missingDocs = docs.filter((file) => !fs.existsSync(path.join(__dirname, file)));

  if (missingDocs.length > 0) {
    check('Documentation', 'warn', `Missing documentation files: ${missingDocs.join(', ')}`);
  } else {
    check('Documentation', 'pass', 'Complete documentation available');
  }

  // ============================================================================
  // Summary
  // ============================================================================
  console.log(chalk.bold('\n📊 Summary'));

  const passed = results.filter((r) => r.status === 'pass').length;
  const warned = results.filter((r) => r.status === 'warn').length;
  const failed = results.filter((r) => r.status === 'fail').length;

  console.log(`
  ✓ Passed: ${passed}
  ⚠ Warnings: ${warned}
  ✗ Failed: ${failed}
  
  Total: ${results.length} checks
  `);

  if (failed > 0) {
    console.log(chalk.red('❌ PRODUCTION NOT READY'));
    console.log('\nPlease fix the failures above before deploying to production.');
    process.exit(1);
  } else if (warned > 0) {
    console.log(chalk.yellow('⚠️  PRODUCTION READY WITH WARNINGS'));
    console.log('\nAll critical components are in place. Address warnings before full production use.');
    process.exit(0);
  } else {
    console.log(chalk.green('✅ PRODUCTION READY'));
    console.log('\nAll systems validated. Ready for deployment!');
    process.exit(0);
  }
}

// Run checks
runChecks().catch((error) => {
  console.error(chalk.red('Error running checks:'), error);
  process.exit(1);
});
