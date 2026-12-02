import { supabase } from './supabase';

/**
 * Migration management utilities for verifying and applying database schema changes
 */

export interface MigrationStatus {
  name: string;
  applied: boolean;
  checkedAt: string;
}

const MIGRATIONS: Record<string, { check: () => Promise<boolean>; description: string }> = {
  'site_visitor_events': {
    description: 'Site visitor analytics table for tracking visitor behavior',
    check: async () => {
      const { data, error } = await supabase
        .from('site_visitor_events')
        .select('count()', { count: 'exact', head: true });
      
      // If we can query it (even if empty), the table exists
      return !error || error.code !== '42P01';
    }
  }
};

/**
 * Check the status of all known migrations
 */
export const checkMigrations = async (): Promise<MigrationStatus[]> => {
  const statuses: MigrationStatus[] = [];
  
  for (const [name, { description }] of Object.entries(MIGRATIONS)) {
    try {
      const applied = await MIGRATIONS[name].check();
      statuses.push({
        name,
        applied,
        checkedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn(`Failed to check migration ${name}:`, err);
      statuses.push({
        name,
        applied: false,
        checkedAt: new Date().toISOString()
      });
    }
  }
  
  return statuses;
};

/**
 * Get a detailed report of migration status
 */
export const getMigrationReport = async (): Promise<string> => {
  const statuses = await checkMigrations();
  
  const lines = [
    '=== Database Migration Status ===',
    new Date().toISOString(),
    ''
  ];
  
  for (const status of statuses) {
    const icon = status.applied ? '✓' : '✗';
    const migration = MIGRATIONS[status.name];
    lines.push(`${icon} ${status.name}`);
    lines.push(`  ${migration.description}`);
    lines.push('');
  }
  
  const allApplied = statuses.every(s => s.applied);
  lines.push(allApplied ? '✓ All migrations applied' : '✗ Some migrations missing');
  
  return lines.join('\n');
};

/**
 * Log migration status to console
 */
export const logMigrationStatus = async () => {
  try {
    const report = await getMigrationReport();
    console.log(report);
  } catch (err) {
    console.error('Failed to check migrations:', err);
  }
};

/**
 * Check migrations on app startup
 */
export const initMigrationCheck = async () => {
  // Only run in development or if explicitly enabled
  if (import.meta.env.DEV || localStorage.getItem('enable-migration-checks')) {
    await logMigrationStatus();
  }
};
