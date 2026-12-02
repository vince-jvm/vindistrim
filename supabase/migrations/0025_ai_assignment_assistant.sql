-- AI Assignment Assistant Tables
-- Supports document uploads, AI-generated content, and expansion history

-- Table for storing uploaded assignment documents
CREATE TABLE IF NOT EXISTS public.ai_assignment_documents (
  id TEXT PRIMARY KEY DEFAULT 'doc_' || to_char(now(), 'YYYYMMDDHHmmssms'),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  original_file TEXT NOT NULL, -- Path in storage bucket
  file_type TEXT NOT NULL, -- 'pdf' or 'doc'
  generated_content TEXT, -- AI-generated assignment content
  status TEXT NOT NULL DEFAULT 'analyzing', -- 'analyzing', 'ready', 'error'
  free_generation BOOLEAN DEFAULT FALSE,
  uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_status CHECK (status IN ('analyzing', 'ready', 'error')),
  CONSTRAINT valid_file_type CHECK (file_type IN ('pdf', 'doc'))
);

-- Table for tracking AI generations (for limiting free uses)
CREATE TABLE IF NOT EXISTS public.ai_generations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES public.ai_assignment_documents(id) ON DELETE CASCADE,
  free_generation BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- The academic assistant migration may have created this table first with an
-- assignment_id-based schema. Add the assistant-specific columns in that case.
ALTER TABLE public.ai_generations
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.ai_generations
  ADD COLUMN IF NOT EXISTS document_id TEXT REFERENCES public.ai_assignment_documents(id) ON DELETE CASCADE;
ALTER TABLE public.ai_generations
  ADD COLUMN IF NOT EXISTS free_generation BOOLEAN DEFAULT FALSE;

-- Table for expansion history (track content modifications)
CREATE TABLE IF NOT EXISTS public.ai_expansion_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id TEXT NOT NULL REFERENCES public.ai_assignment_documents(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  content TEXT NOT NULL,
  expansion_prompt TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_ai_assignments_user_id ON public.ai_assignment_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_assignments_status ON public.ai_assignment_documents(status);
CREATE INDEX IF NOT EXISTS idx_ai_assignments_created_at ON public.ai_assignment_documents(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_generations_user_id ON public.ai_generations(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_generations_document_id ON public.ai_generations(document_id);
CREATE INDEX IF NOT EXISTS idx_ai_generations_free ON public.ai_generations(free_generation);

CREATE INDEX IF NOT EXISTS idx_ai_expansion_document_id ON public.ai_expansion_history(document_id);
CREATE INDEX IF NOT EXISTS idx_ai_expansion_version ON public.ai_expansion_history(version DESC);

-- Storage bucket for assignment documents (run this separately if needed)
-- INSERT INTO storage.buckets (id, name, public) VALUES ('assignment-documents', 'assignment-documents', false);

-- RLS Policies
ALTER TABLE public.ai_assignment_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_generations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_expansion_history ENABLE ROW LEVEL SECURITY;

-- Users can only see their own documents
CREATE POLICY "Users can view own documents" 
  ON public.ai_assignment_documents FOR SELECT 
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own documents" 
  ON public.ai_assignment_documents FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own documents" 
  ON public.ai_assignment_documents FOR UPDATE 
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own documents" 
  ON public.ai_assignment_documents FOR DELETE 
  USING (auth.uid() = user_id);

-- Generations tracking
CREATE POLICY "Users can view own generations" 
  ON public.ai_generations FOR SELECT 
  USING (auth.uid() = user_id);

CREATE POLICY "Users can track own generations" 
  ON public.ai_generations FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

-- Expansion history
CREATE POLICY "Users can view own expansion history" 
  ON public.ai_expansion_history FOR SELECT 
  USING (EXISTS(
    SELECT 1 FROM public.ai_assignment_documents 
    WHERE id = document_id AND user_id = auth.uid()
  ));

CREATE POLICY "Users can insert expansion history" 
  ON public.ai_expansion_history FOR INSERT 
  WITH CHECK (EXISTS(
    SELECT 1 FROM public.ai_assignment_documents 
    WHERE id = document_id AND user_id = auth.uid()
  ));
