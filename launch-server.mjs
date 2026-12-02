import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import fs from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const process_cwd = __dirname;

async function main() {
  console.log('🚀 VindiStream Backend Server Launcher\n');
  
  // Check if node_modules exists
  if (!fs.existsSync(`${process_cwd}/node_modules`)) {
    console.log('📦 Installing dependencies...');
    try {
      execSync('npm install', { 
        cwd: process_cwd, 
        stdio: 'inherit',
        shell: true
      });
      console.log('✅ Dependencies installed\n');
    } catch (err) {
      console.error('❌ Failed to install dependencies');
      process.exit(1);
    }
  }
  
  console.log('🚀 Starting backend server...\n');
  
  try {
    // Use tsx through node's require (CommonJS compat)
    const { spawn } = await import('child_process');
    const child = spawn('node', [
      '-r', 'tsx/cjs',
      'server.ts'
    ], {
      cwd: process_cwd,
      stdio: 'inherit',
      shell: true
    });
    
    child.on('error', (err) => {
      console.error('❌ Failed to start server:', err.message);
      process.exit(1);
    });
    
    child.on('exit', (code) => {
      process.exit(code || 0);
    });
  } catch (err) {
    console.error('❌ Server error:', err.message);
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
