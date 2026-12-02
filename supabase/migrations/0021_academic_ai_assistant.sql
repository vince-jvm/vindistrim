-- VindiStream Academic AI Assistant Database Schema
-- Tertiary Student Assistance with RAG, Expansion, and Citation Tracking

-- ============================================================================
-- Assignments Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS academic_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  course_id UUID,
  title TEXT NOT NULL,
  description TEXT,
  
  -- Document metadata
  original_filename TEXT,
  file_storage_path TEXT,
  file_type TEXT, -- 'pdf', 'docx', 'image', 'txt'
  file_size INTEGER,
  
  -- Assignment details extracted by AI
  questions JSONB, -- Array of extracted questions
  word_count INTEGER,
  referencing_style TEXT, -- 'APA', 'Harvard', 'MLA', 'Chicago'
  required_sections JSONB, -- Extracted section requirements
  deadline TIMESTAMP,
  marks_allocation JSONB, -- Marks per section
  rubric TEXT, -- Full rubric text
  
  -- Processing status
  processing_status TEXT DEFAULT 'pending', -- 'pending', 'processing', 'extracted', 'failed'
  extraction_result JSONB,
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_academic_assignments_user ON academic_assignments(user_id);
CREATE INDEX idx_academic_assignments_course ON academic_assignments(course_id);
CREATE INDEX idx_academic_assignments_status ON academic_assignments(processing_status);

-- ============================================================================
-- Assignment Context Storage
-- ============================================================================

CREATE TABLE IF NOT EXISTS assignment_context (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES academic_assignments(id) ON DELETE CASCADE,
  
  -- Extracted content
  extracted_text TEXT,
  extracted_images JSONB, -- Array of image storage paths
  structured_questions JSONB, -- Structured question objects
  
  -- Analysis
  subject_area TEXT,
  difficulty_level TEXT, -- 'beginner', 'intermediate', 'advanced'
  content_tags JSONB, -- Array of extracted topics
  key_concepts JSONB,
  
  -- Processing metadata
  tokens_used INTEGER,
  processing_time_ms INTEGER,
  
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_assignment_context_assignment ON assignment_context(assignment_id);

-- ============================================================================
-- AI Generations Table (With Version History)
-- ============================================================================

CREATE TABLE IF NOT EXISTS ai_generations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES academic_assignments(id) ON DELETE CASCADE,
  
  -- Section tracking
  section_name TEXT NOT NULL, -- 'introduction', 'literature_review', 'methodology', etc.
  section_order INTEGER,
  
  -- Generated content
  content TEXT NOT NULL,
  content_word_count INTEGER,
  
  -- Generation metadata
  prompt_used TEXT,
  model_used TEXT, -- 'deepseek', 'qwen', 'llama'
  temperature REAL DEFAULT 0.7,
  
  -- Version tracking
  version INTEGER DEFAULT 1,
  parent_generation_id UUID REFERENCES ai_generations(id),
  is_expansion BOOLEAN DEFAULT FALSE,
  expansion_instruction TEXT,
  
  -- User interactions
  user_edits TEXT, -- Track user modifications
  user_satisfied BOOLEAN,
  feedback TEXT,
  
  -- Tracking
  sources_used JSONB, -- References used for this generation
  citations_count INTEGER DEFAULT 0,
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_ai_generations_assignment ON ai_generations(assignment_id);
CREATE INDEX idx_ai_generations_section ON ai_generations(assignment_id, section_name);
CREATE INDEX idx_ai_generations_version ON ai_generations(assignment_id, version);

-- ============================================================================
-- Research Sources Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS research_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES academic_assignments(id) ON DELETE CASCADE,
  generation_id UUID REFERENCES ai_generations(id),
  
  -- Source information
  source_type TEXT NOT NULL, -- 'url', 'journal', 'book', 'lecture_note', 'uploaded_pdf'
  source_url TEXT,
  source_title TEXT,
  source_authors JSONB, -- Array of authors
  publication_year INTEGER,
  
  -- Content
  source_abstract TEXT,
  source_full_text TEXT,
  relevant_excerpt TEXT,
  
  -- Relevance scoring
  relevance_score REAL, -- 0-1
  semantic_relevance REAL, -- 0-1 based on vector similarity
  
  -- Citation metadata
  doi TEXT,
  isbn TEXT,
  issn TEXT,
  citation_count INTEGER,
  
  -- Storage
  local_cache_path TEXT, -- Cached PDF if stored locally
  
  retrieved_by TEXT, -- 'search', 'uploaded', 'indexed'
  search_query TEXT,
  
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_research_sources_assignment ON research_sources(assignment_id);
CREATE INDEX idx_research_sources_generation ON research_sources(generation_id);
CREATE INDEX idx_research_sources_type ON research_sources(source_type);

-- ============================================================================
-- Vector Embeddings Table (For RAG)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS vector_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Source reference
  content_type TEXT NOT NULL, -- 'assignment_context', 'research_source', 'lecture_note'
  source_id UUID NOT NULL, -- ID of the source content
  
  -- Content
  chunk_text TEXT NOT NULL,
  chunk_index INTEGER,
  
  -- Vector embedding
  embedding extensions.vector(384), -- Using 384-dim embeddings (can adjust based on model)
  
  -- Metadata
  metadata JSONB,
  
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_vector_embeddings_source ON vector_embeddings(source_id);
CREATE INDEX idx_vector_embeddings_type ON vector_embeddings(content_type);
-- Vector similarity search index
CREATE INDEX ON vector_embeddings USING ivfflat (embedding extensions.vector_cosine_ops) WITH (lists = 100);

-- ============================================================================
-- Citations & References Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS assignment_citations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES academic_assignments(id) ON DELETE CASCADE,
  generation_id UUID REFERENCES ai_generations(id),
  source_id UUID REFERENCES research_sources(id),
  
  -- Citation format
  citation_format TEXT NOT NULL, -- 'APA', 'Harvard', 'MLA', 'Chicago'
  formatted_citation TEXT NOT NULL,
  in_text_citation TEXT,
  
  -- Usage tracking
  page_number INTEGER,
  usage_context TEXT, -- Where it's used
  usage_count INTEGER DEFAULT 1,
  
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_assignment_citations_assignment ON assignment_citations(assignment_id);
CREATE INDEX idx_assignment_citations_generation ON assignment_citations(generation_id);
CREATE INDEX idx_assignment_citations_source ON assignment_citations(source_id);

-- ============================================================================
-- Session/Conversation History
-- ============================================================================

CREATE TABLE IF NOT EXISTS academic_ai_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assignment_id UUID REFERENCES academic_assignments(id) ON DELETE CASCADE,
  
  -- Session metadata
  session_name TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  
  -- Context preservation
  session_context JSONB, -- Persisted conversation context
  memory_tokens INTEGER DEFAULT 0,
  
  -- Interaction tracking
  total_messages INTEGER DEFAULT 0,
  total_generations INTEGER DEFAULT 0,
  total_expansions INTEGER DEFAULT 0,
  
  started_at TIMESTAMP DEFAULT NOW(),
  last_activity_at TIMESTAMP DEFAULT NOW(),
  ended_at TIMESTAMP
);

CREATE INDEX idx_academic_ai_sessions_user ON academic_ai_sessions(user_id);
CREATE INDEX idx_academic_ai_sessions_assignment ON academic_ai_sessions(assignment_id);

-- ============================================================================
-- Session Messages (Conversation History)
-- ============================================================================

CREATE TABLE IF NOT EXISTS session_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES academic_ai_sessions(id) ON DELETE CASCADE,
  
  -- Message metadata
  role TEXT NOT NULL, -- 'user', 'assistant', 'system'
  message_type TEXT, -- 'text', 'expansion_request', 'feedback'
  
  -- Content
  content TEXT NOT NULL,
  
  -- Generation reference (if assistant message)
  associated_generation_id UUID REFERENCES ai_generations(id),
  
  -- Tracking
  tokens_used INTEGER,
  
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_session_messages_session ON session_messages(session_id);
CREATE INDEX idx_session_messages_role ON session_messages(session_id, role);

-- ============================================================================
-- Streaming Sessions (For Real-time Generation)
-- ============================================================================

CREATE TABLE IF NOT EXISTS streaming_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  generation_id UUID NOT NULL REFERENCES ai_generations(id) ON DELETE CASCADE,
  
  -- Stream metadata
  stream_status TEXT DEFAULT 'active', -- 'active', 'completed', 'failed'
  total_tokens INTEGER DEFAULT 0,
  start_time TIMESTAMP DEFAULT NOW(),
  end_time TIMESTAMP,
  
  -- Latest chunk
  last_chunk TEXT,
  last_chunk_at TIMESTAMP
);

CREATE INDEX idx_streaming_sessions_generation ON streaming_sessions(generation_id);

-- ============================================================================
-- Research Projects (Advanced Feature)
-- ============================================================================

CREATE TABLE IF NOT EXISTS research_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  course_id UUID,
  
  -- Project details
  title TEXT NOT NULL,
  description TEXT,
  research_topic TEXT,
  
  -- AI-generated components
  topic_suggestions JSONB,
  problem_statement TEXT,
  research_questions JSONB,
  objectives JSONB,
  proposed_methodology TEXT,
  
  -- Tracking
  status TEXT DEFAULT 'planning', -- 'planning', 'researching', 'writing', 'completed'
  progress INTEGER DEFAULT 0, -- 0-100
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_research_projects_user ON research_projects(user_id);

-- ============================================================================
-- Literature Review References
-- ============================================================================

CREATE TABLE IF NOT EXISTS literature_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES research_projects(id) ON DELETE CASCADE,
  
  -- Review metadata
  review_title TEXT,
  review_focus TEXT,
  
  -- AI-generated content
  thematic_analysis JSONB,
  identified_themes JSONB,
  research_gaps JSONB,
  
  -- Sources
  sources_reviewed INTEGER,
  total_words INTEGER,
  
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_literature_reviews_project ON literature_reviews(project_id);

-- ============================================================================
-- AI Usage Analytics
-- ============================================================================

CREATE TABLE IF NOT EXISTS academic_ai_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  -- Usage metrics
  total_assignments INTEGER DEFAULT 0,
  total_generations INTEGER DEFAULT 0,
  total_expansions INTEGER DEFAULT 0,
  total_sources_researched INTEGER DEFAULT 0,
  total_tokens_used INTEGER DEFAULT 0,
  
  -- Time tracking
  total_time_ms INTEGER DEFAULT 0,
  
  -- Last activity
  last_generation_at TIMESTAMP,
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_academic_ai_usage_user ON academic_ai_usage(user_id);

-- ============================================================================
-- RLS Policies
-- ============================================================================

ALTER TABLE academic_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignment_context ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_generations ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE vector_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignment_citations ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic_ai_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE streaming_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE literature_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic_ai_usage ENABLE ROW LEVEL SECURITY;

-- Users can only access their own assignments
CREATE POLICY "users_own_assignments"
  ON academic_assignments FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can only access context for their assignments
CREATE POLICY "users_own_context"
  ON assignment_context FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM academic_assignments
      WHERE academic_assignments.id = assignment_context.assignment_id
      AND academic_assignments.user_id = auth.uid()
    )
  );

-- Users can only access generations for their assignments
CREATE POLICY "users_own_generations"
  ON ai_generations FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM academic_assignments
      WHERE academic_assignments.id = ai_generations.assignment_id
      AND academic_assignments.user_id = auth.uid()
    )
  );

-- Users can only access research sources for their assignments
CREATE POLICY "users_own_sources"
  ON research_sources FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM academic_assignments
      WHERE academic_assignments.id = research_sources.assignment_id
      AND academic_assignments.user_id = auth.uid()
    )
  );

-- Users can only access their sessions
CREATE POLICY "users_own_sessions"
  ON academic_ai_sessions FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can only access messages in their sessions
CREATE POLICY "users_own_messages"
  ON session_messages FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM academic_ai_sessions
      WHERE academic_ai_sessions.id = session_messages.session_id
      AND academic_ai_sessions.user_id = auth.uid()
    )
  );

-- Users can only access their projects
CREATE POLICY "users_own_projects"
  ON research_projects FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can only access their usage stats
CREATE POLICY "users_own_usage"
  ON academic_ai_usage FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
