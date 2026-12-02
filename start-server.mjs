#!/usr/bin/env node
// Simple launcher script to start the TypeScript backend server

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

// First, ensure tsx is installed
const checkTsx = spawn('npm', ['ls', 'tsx'], { 
  cwd: __dirname,
  stdio: 'pipe'
});

checkTsx.on('close', (code) => {
  if (code !== 0) {
    console.log('📦 Installing tsx...');
    const install = spawn('npm', ['install', '--save-dev', 'tsx'], { 
      cwd: __dirname,
      stdio: 'inherit'
    });
    
    install.on('close', (installCode) => {
      if (installCode === 0) {
        startServer();
      } else {
        console.error('❌ Failed to install tsx');
        process.exit(1);
      }
    });
  } else {
    startServer();
  }
});

function startServer() {
  console.log('🚀 Starting VindiStream Backend Server...');
  
  const child = spawn('node', ['node_modules/.bin/tsx', 'server.ts'], {
    cwd: __dirname,
    stdio: 'inherit'
  });
  
  child.on('error', (err) => {
    console.error('❌ Error starting server:', err);
    process.exit(1);
  });
  
  child.on('close', (code) => {
    console.log(`Server exited with code ${code}`);
    process.exit(code);
  });
}
