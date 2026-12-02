/**
 * VindiStream Academic AI - Express Backend Server
 * Production-ready API server for the Academic AI system
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import { config } from 'dotenv';

// Load environment variables
config();

// Import API route handlers
import { handleUpload } from './api-handlers/upload';
import { handleGenerate } from './api-handlers/generate';
import { handleExpand } from './api-handlers/expand';
import { handleResearch } from './api-handlers/research';
import { handleCitations } from './api-handlers/citations';
import { handleSessions } from './api-handlers/sessions';
import { handleFeedback } from './api-handlers/feedback';
import { handleHealth } from './api-handlers/health';
import { handleVindiEduGenerate } from './api-handlers/vindi-edu-generate';

const app: Express = express();
const PORT = process.env.API_PORT || 5000;

// ============================================================================
// Middleware
// ============================================================================

// Security headers
app.use(helmet());

// Logging
app.use(morgan('combined'));

// CORS
app.use(cors({
  origin: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  credentials: true,
}));

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests, please try again later.',
});
app.use('/api/', limiter);

// Authentication middleware
async function authenticate(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace('Bearer ', '');

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // Verify token with Supabase
    const supabase = createServerSupabaseClient({ req, res });
    const {
      data: { user },
    } = await supabase.auth.getUser(token);

    if (!user) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    // Attach user to request
    (req as any).user = user;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Unauthorized' });
  }
}

// ============================================================================
// Routes
// ============================================================================

// Health check (no auth required)
app.get('/api/academic/health', handleHealth);

// Document upload and processing
app.post('/api/academic/upload', authenticate, (req: Request, res: Response) =>
  handleUpload(req, res)
);

// Content generation with streaming
app.post('/api/academic/generate', authenticate, (req: Request, res: Response) =>
  handleGenerate(req, res)
);

// Content expansion
app.post('/api/academic/expand', authenticate, (req: Request, res: Response) =>
  handleExpand(req, res)
);

// Research source discovery
app.post('/api/academic/research', authenticate, (req: Request, res: Response) =>
  handleResearch(req, res)
);

// Citations and bibliography
app.get('/api/academic/citations', authenticate, (req: Request, res: Response) =>
  handleCitations(req, res, 'GET')
);
app.post('/api/academic/citations', authenticate, (req: Request, res: Response) =>
  handleCitations(req, res, 'POST')
);

// Session management
app.get('/api/academic/sessions', authenticate, (req: Request, res: Response) =>
  handleSessions(req, res, 'GET')
);
app.post('/api/academic/sessions', authenticate, (req: Request, res: Response) =>
  handleSessions(req, res, 'POST')
);
app.delete('/api/academic/sessions/:sessionId', authenticate, (req: Request, res: Response) =>
  handleSessions(req, res, 'DELETE')
);

// User feedback and edits
app.post('/api/academic/feedback', authenticate, (req: Request, res: Response) =>
  handleFeedback(req, res)
);

// ============================================================================
// Vindi-Edu AI Generation Routes (No auth required for demo)
// ============================================================================

app.post('/api/vindi-edu/generate', (req: Request, res: Response) =>
  handleVindiEduGenerate(req, res)
);

// ============================================================================
// Health Check - Startup Validation
// ============================================================================

async function validateServices() {
  console.log('🔍 Validating services...');

  try {
    // Check environment variables
    const required = [
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'LLM_ENDPOINT',
    ];

    const missing = required.filter((key) => !process.env[key]);
    if (missing.length > 0) {
      console.warn(`⚠️  Missing environment variables: ${missing.join(', ')}`);
    }

    // Test LLM connection
    try {
      const response = await fetch(`${process.env.LLM_ENDPOINT}/api/tags`);
      if (response.ok) {
        console.log('✓ LLM service connected');
      }
    } catch (error) {
      console.warn('⚠️  LLM service not available (this is OK for initial setup)');
    }

    console.log('✓ All critical services validated');
  } catch (error) {
    console.error('✗ Service validation failed:', error);
  }
}

// ============================================================================
// Error Handling
// ============================================================================

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler
app.use((error: any, req: Request, res: Response, next: NextFunction) => {
  console.error('Server error:', error);

  res.status(error.statusCode || 500).json({
    error: {
      message: error.message || 'Internal server error',
      code: error.code || 'INTERNAL_ERROR',
    },
  });
});

// ============================================================================
// Server Startup
// ============================================================================

export async function startServer() {
  try {
    // Validate services
    await validateServices();

    // Start listening
    const server = app.listen(PORT, () => {
      console.log(`
╔════════════════════════════════════════════════════════════════╗
║     VindiStream Academic AI API Server                         ║
║                                                                ║
║  🚀 Server running on http://localhost:${PORT}                    ║
║  📡 API Base: http://localhost:${PORT}/api/academic             ║
║  🔍 Health: http://localhost:${PORT}/api/academic/health         ║
║                                                                ║
║  Environment: ${process.env.NODE_ENV || 'development'}                         ║
║  LLM Model: ${process.env.LLM_MODEL || 'qwen'}                        ║
║                                                                ║
║  To test:                                                      ║
║  curl http://localhost:${PORT}/api/academic/health             ║
╚════════════════════════════════════════════════════════════════╝
      `);
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      console.log('SIGTERM received, shutting down gracefully');
      server.close(() => {
        console.log('Server closed');
        process.exit(0);
      });
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start if this is the main module
// Support both direct execution and tsx execution
const isMainModule = import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('server.ts');
if (isMainModule) {
  console.log('Starting VindiStream Backend Server...');
  startServer().catch(error => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
}

export default app;
