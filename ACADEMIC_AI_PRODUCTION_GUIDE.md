# VindiStream Academic AI System - Production Deployment Guide

## Overview

The Academic AI system is a complete tertiary student assistance platform that provides:
- 📄 Document processing (PDF, DOCX, images, text)
- 🔍 Research source discovery from academic APIs
- ✍️ AI-powered content generation with streaming
- 🔄 Content expansion (not regeneration) for iterative improvement
- 📚 Multi-format citation management (APA, Harvard, MLA, Chicago)
- 💬 Persistent session management with conversation history
- 🎓 Integrity tracking and moderation tools

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Frontend (React + TypeScript)             │
│  - AcademicAssistant.tsx (Main UI)                           │
│  - useAcademicAI.ts (8 Custom Hooks)                         │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                   API Routes (Next.js)                        │
│  - POST /api/academic/upload (Document processing)            │
│  - POST /api/academic/generate (AI generation + streaming)    │
│  - POST /api/academic/expand (Content expansion)              │
│  - POST /api/academic/research (Source discovery)             │
│  - GET/POST /api/academic/citations (Bibliography)            │
│  - GET/POST/DELETE /api/academic/sessions (Session mgmt)      │
│  - POST /api/academic/feedback (User feedback)                │
│  - GET /api/academic/health (Health check)                    │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│              Backend Services (TypeScript)                   │
│  - AcademicSessionManager (Orchestration)                    │
│  - DocumentProcessor (Extract metadata from documents)        │
│  - AcademicRAGService (Multi-source research)                │
│  - AcademicAIGenerator (LLM with streaming + expansion)      │
│  - CitationManager (4 citation formats)                      │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│          External Services & Databases                        │
│  - Supabase PostgreSQL (Primary database)                     │
│  - Supabase Auth (User authentication)                        │
│  - pgvector (Vector embeddings for semantic search)           │
│  - LLM Service (Ollama/DeepSeek/Qwen/Llama)                   │
│  - Research APIs (arXiv, Semantic Scholar, Open Library)      │
│  - Optional: Redis Cache                                      │
│  - Optional: Plagiarism Detection                             │
└─────────────────────────────────────────────────────────────┘
```

## Prerequisites

### System Requirements
- Node.js 18+ or 20+
- npm or yarn
- 4GB RAM minimum (8GB recommended)
- For local LLM: 16GB+ RAM, GPU recommended

### External Services (Choose at least one LLM provider)

#### Option 1: Local LLM (Recommended for MVP)
```bash
# Install Ollama
# macOS: https://ollama.ai/download
# Linux: https://ollama.ai/download
# Windows: https://ollama.ai/download

# Pull models
ollama pull qwen:14b          # 14B model, ~8GB
ollama pull deepseek:14b      # Alternative
ollama pull llama2            # Alternative

# Start Ollama service
ollama serve  # Runs on http://localhost:11434
```

#### Option 2: Cloud LLM Providers
- **DeepSeek**: https://platform.deepseek.com (Sign up, get API key)
- **Qwen (Alibaba)**: https://dashscope.aliyun.com (Sign up, get API key)
- **Custom Endpoint**: Deploy your own LLM API

### Database
- **Supabase** (PostgreSQL + Auth included)
  1. Create account: https://supabase.com
  2. Create new project
  3. Get API keys from project settings

## Setup Instructions

### 1. Environment Configuration

```bash
# Copy the example file
cp .env.local.example .env.local

# Edit .env.local with your values
nano .env.local
```

**Critical environment variables to set:**

```env
# Supabase (Required)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# LLM Provider (Choose ONE)
LLM_PROVIDER=local
LLM_ENDPOINT=http://localhost:11434
LLM_MODEL=qwen

# OR for cloud provider:
# LLM_PROVIDER=cloud
# LLM_ENDPOINT=https://api.deepseek.com/v1/chat/completions
# LLM_API_KEY=sk-...
```

### 2. Database Setup

```bash
# Run Supabase migrations
supabase migration up

# Or run directly in Supabase SQL editor:
# Copy content from: supabase/migrations/0021_academic_ai_assistant.sql
```

#### Verify Database Schema:
```sql
-- Check tables created
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' AND table_name LIKE 'academic_%';

-- Should show:
-- academic_assignments
-- assignment_context
-- ai_generations
-- research_sources
-- vector_embeddings
-- academic_ai_sessions
-- session_messages
-- assignment_citations
```

#### Enable pgvector (for semantic search):
```sql
CREATE EXTENSION IF NOT EXISTS vector;

-- Create index for performance
CREATE INDEX ON vector_embeddings USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
```

### 3. Install Dependencies

```bash
# Install npm packages
npm install

# Install optional packages for document processing
npm install formidable node-fetch
```

### 4. Build and Test

```bash
# Build the project
npm run build

# Run health check
curl http://localhost:3000/api/academic/health

# Start dev server
npm run dev
```

## API Endpoints Reference

### Authentication
All endpoints require authenticated user (Supabase session) except `/api/academic/health`

### 1. Document Upload & Processing
```bash
POST /api/academic/upload

Request:
{
  "assignmentId": "uuid",
  "file": File (PDF, DOCX, image, or text)
}

Response:
{
  "success": true,
  "extraction": {
    "metadata": {
      "questions": ["Q1", "Q2"],
      "wordCount": 2000,
      "referencingStyle": "APA",
      "requiredSections": ["Introduction", "Literature Review"]
    },
    "text": "Extracted text content"
  }
}
```

### 2. Generate Content
```bash
POST /api/academic/generate

Request:
{
  "assignmentId": "uuid",
  "sectionName": "introduction",
  "prompt": "Write an introduction about machine learning",
  "model": "qwen",        // or "deepseek", "llama"
  "streaming": true
}

Response (streaming):
data: {"chunk": "The...", "isDone": false}
data: {"chunk": " role", "isDone": false}
data: {"isDone": true}
```

### 3. Expand Content
```bash
POST /api/academic/expand

Request:
{
  "assignmentId": "uuid",
  "generationId": "gen-123",
  "instruction": "Add more academic depth and recent citations",
  "streaming": true
}

Response (streaming):
data: {"chunk": "Additional...", "isDone": false}
```

### 4. Search Research Sources
```bash
POST /api/academic/research

Request:
{
  "assignmentId": "uuid",
  "query": "machine learning applications",
  "maxSources": 5,
  "searchScope": "all"  // or "open_access", "uploaded_only"
}

Response:
{
  "success": true,
  "sources": [
    {
      "title": "...",
      "authors": ["Author 1"],
      "relevance": 0.95,
      "url": "..."
    }
  ]
}
```

### 5. Get/Generate Citations
```bash
# Get existing citations
GET /api/academic/citations?assignmentId=uuid&format=APA

# Generate bibliography
POST /api/academic/citations?assignmentId=uuid&format=APA

Response:
{
  "success": true,
  "format": "APA",
  "bibliography": "Smith, J. (2023). Title. Publisher.\n..."
}
```

### 6. Session Management
```bash
# Get all sessions
GET /api/academic/sessions

# Get specific assignment sessions
GET /api/academic/sessions?assignmentId=uuid

# End session
POST /api/academic/sessions
{
  "action": "end",
  "sessionId": "uuid"
}

# Delete session
DELETE /api/academic/sessions?sessionId=uuid
```

### 7. User Feedback & Edits
```bash
POST /api/academic/feedback

Request:
{
  "assignmentId": "uuid",
  "generationId": "gen-123",
  "action": "edit",        // or "feedback", "version"
  "content": "Edited content...",
  "satisfied": true,
  "message": "Great content"
}
```

### 8. Health Check
```bash
GET /api/academic/health

Response:
{
  "status": "healthy",        // or "degraded", "unhealthy"
  "services": {
    "database": true,
    "llm": true,
    "embedding": true,
    "rag": true,
    "cache": true
  },
  "details": {
    "database": { "status": "connected" },
    "llm": { "model": "qwen", "provider": "local" },
    ...
  }
}
```

## Testing the System

### 1. Quick Health Check
```bash
curl http://localhost:3000/api/academic/health
```

Expected: Status 200 with healthy services

### 2. Test Upload
```bash
curl -X POST http://localhost:3000/api/academic/upload \
  -F "file=@sample.pdf" \
  -F "assignmentId=test-123" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### 3. Test Generation
```bash
curl -X POST http://localhost:3000/api/academic/generate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "assignmentId": "test-123",
    "sectionName": "introduction",
    "prompt": "Write a brief introduction"
  }'
```

### 4. Test React Component
```tsx
import { AcademicAssistant } from '@/components/AcademicAssistant';

export default function TestPage() {
  return (
    <AcademicAssistant
      assignmentId="test-123"
      userId="your-user-id"
    />
  );
}
```

## Production Deployment

### Performance Optimizations

1. **Database Optimization**
```sql
-- Create indexes for common queries
CREATE INDEX idx_ai_generations_assignment ON ai_generations(assignment_id);
CREATE INDEX idx_ai_generations_section ON ai_generations(section_name);
CREATE INDEX idx_session_messages_session ON session_messages(session_id);
CREATE INDEX idx_research_sources_relevance ON research_sources(relevance_score);
```

2. **Caching Strategy**
```env
# Enable Redis for caching
REDIS_URL=redis://your-redis-instance:6379

# Reduces database queries for frequently accessed data
```

3. **Rate Limiting**
```env
RATE_LIMIT_GENERATE_PER_HOUR=20
RATE_LIMIT_EXPAND_PER_HOUR=30
RATE_LIMIT_RESEARCH_PER_HOUR=50
```

4. **LLM Optimization**
- Use smaller models (7B-14B) for faster inference
- Implement token limits to control costs
- Use batch processing for multiple requests

### Monitoring

Monitor these endpoints in production:
- `/api/academic/health` - System health
- Database connection pool
- LLM API response times
- Token usage and costs
- Error rates and types

### Security Checklist

- [ ] Supabase RLS policies enabled
- [ ] API rate limiting configured
- [ ] Input validation on all endpoints
- [ ] CORS properly configured
- [ ] Environment variables never hardcoded
- [ ] Database backups enabled
- [ ] Error messages don't expose sensitive data
- [ ] User data encrypted in transit (HTTPS)
- [ ] Plagiarism detection enabled (optional)
- [ ] AI usage tracking and moderation enabled

## Troubleshooting

### LLM Service Not Responding
```bash
# Check if Ollama is running
curl http://localhost:11434/api/tags

# If not, start it:
ollama serve

# If using cloud provider, verify API key:
echo $LLM_API_KEY  # Should show your key
```

### Database Connection Issues
```bash
# Test Supabase connection
supabase db test

# Verify connection string
echo $DATABASE_URL  # Should not be empty

# Check migrations ran
supabase migration list
```

### Document Processing Failures
```bash
# Verify file type is supported
file sample.pdf

# Check file size doesn't exceed limit
ls -lh sample.pdf  # Should be < 10MB

# Test extraction directly
npm run test:upload
```

### Streaming Not Working
- Check browser supports EventSource
- Verify API returns correct Content-Type: text/event-stream
- Check for proxy issues blocking streaming
- Test with curl to see raw response

## File Structure

```
src/
├── lib/
│   ├── academic-ai-config.ts          # Configuration
│   ├── academic-ai-errors.ts           # Error handling
│   ├── academic-ai-generator.ts        # LLM generation
│   ├── academic-ai-implementation-guide.ts
│   ├── academic-rag-service.ts         # Research retrieval
│   ├── academic-session-manager.ts     # Orchestration
│   ├── academic-document-processor.ts  # Document extraction
│   └── citation-manager.ts             # Citation formatting
├── hooks/
│   └── useAcademicAI.ts               # 8 React hooks
├── components/
│   └── AcademicAssistant.tsx          # Main UI component
└── pages/api/academic/
    ├── upload.ts                       # Document upload
    ├── generate.ts                     # Content generation
    ├── expand.ts                       # Content expansion
    ├── research.ts                     # Research search
    ├── citations.ts                    # Citation management
    ├── sessions.ts                     # Session management
    ├── feedback.ts                     # Feedback & edits
    └── health.ts                       # Health check
```

## Support & Documentation

- Full API examples: See `ACADEMIC_AI_IMPLEMENTATION_GUIDE.ts`
- Backend services: See individual TypeScript files
- React component: See `AcademicAssistant.tsx`
- Database schema: See `supabase/migrations/0021_academic_ai_assistant.sql`

## Next Steps

1. ✅ Verify all services are healthy (`/api/academic/health`)
2. ✅ Test document upload with sample PDF
3. ✅ Test generation with local Ollama
4. ✅ Test research source discovery
5. ✅ Test citation generation
6. ✅ Deploy to production environment
7. ✅ Enable monitoring and logging
8. ✅ Set up user feedback system
9. ✅ Monitor costs and adjust rate limits
10. ✅ Gather user feedback and iterate

## License

Part of VindiStream platform. All rights reserved.
