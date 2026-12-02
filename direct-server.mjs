// Direct server launcher - bypasses tsx command line issues
import { startServer } from './server.ts';

console.log('🚀 VindiStream Backend Server\n');
console.log('Starting server components...\n');

startServer().catch(error => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
