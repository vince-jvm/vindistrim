#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { Client } from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(projectRoot, '.env.local') });
dotenv.config({ path: path.join(projectRoot, 'src/components/vindi-edu/.env.local'), override: true });

const supabaseUrl = (
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.VITE_VINDI_EDU_SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  ''
).trim();
const serviceRoleKey = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_VINDI_EDU_SUPABASE_SERVICE_ROLE_KEY ||
  ''
).trim();
const databaseUrl = (process.env.SUPABASE_DB_URL || process.env.DATABASE_URL || '').trim();

const migrationsDir = path.join(projectRoot, 'src/components/vindi-edu/supabase/migrations');
const files = fs.readdirSync(migrationsDir)
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) => path.join(migrationsDir, name));

if (!files.length) {
  console.error(`No SQL migration files found in ${migrationsDir}`);
  process.exit(1);
}

async function runSqlViaDatabase(sql, fileName) {
  const client = new Client({ connectionString: databaseUrl });
  try {
    await client.connect();
    await client.query(sql);
    console.log(`Applied ${fileName} via direct Postgres connection.`);
  } finally {
    await client.end();
  }
}

async function runSqlViaSupabaseRest(sql, fileName) {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing Supabase connection details. Set SUPABASE_URL/NEXT_PUBLIC_SUPABASE_URL or VITE_SUPABASE_URL plus SUPABASE_SERVICE_ROLE_KEY.');
  }

  const response = await fetch(`${supabaseUrl}/rest/v1/sql`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'apikey': serviceRoleKey,
      'Authorization': `Bearer ${serviceRoleKey}`,
      'Prefer': 'return=representation',
    },
    body: JSON.stringify({ query: sql }),
  });

  const text = await response.text();
  let payload = null;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = text;
  }

  if (!response.ok) {
    throw new Error(`Failed ${fileName}: ${response.status} ${response.statusText}\n${typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2)}`);
  }

  return payload;
}

async function runSql(sql, fileName) {
  if (databaseUrl) {
    await runSqlViaDatabase(sql, fileName);
    return;
  }

  try {
    await runSqlViaSupabaseRest(sql, fileName);
  } catch (error) {
    const cliPath = path.join(projectRoot, 'node_modules', 'supabase', 'dist', 'supabase.js');
    if (fs.existsSync(cliPath)) {
      try {
        execFileSync(process.execPath, [cliPath, 'db', 'push', '--workdir', projectRoot, '--linked', '--include-all', '--yes'], {
          cwd: projectRoot,
          stdio: 'inherit',
        });
        return;
      } catch {
        // fall through to a clearer error below
      }
    }

    throw new Error(`Unable to apply ${fileName} with the available Supabase credentials. Set SUPABASE_DB_URL or DATABASE_URL for direct execution, or run the migrations through the Supabase dashboard/CLI with a linked project.\nOriginal error: ${error.message}`);
  }
}

(async () => {
  console.log(`Deploying ${files.length} Vindi-Edu migration(s) to ${supabaseUrl || 'the configured database'}`);

  for (const file of files) {
    const fileName = path.basename(file);
    const sql = fs.readFileSync(file, 'utf8');
    console.log(`Applying ${fileName}...`);
    await runSql(sql, fileName);
    console.log(`Applied ${fileName}`);
  }

  console.log('Vindi-Edu migrations deployed successfully.');
})().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
