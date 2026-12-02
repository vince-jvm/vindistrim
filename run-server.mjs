import tsx from 'tsx/cjs';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

console.log('🚀 VindiStream Backend Server Launcher');
console.log('Starting server...\n');

const serverPath = resolve(__dirname, 'server.ts');

// Use tsx to load and run the server
tsx.run([serverPath]);
