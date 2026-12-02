-- Migration: Create tables for Video Analyzer feature

-- Videos table (records uploaded or linked videos)
CREATE TABLE IF NOT EXISTS public.videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  stream_id uuid REFERENCES public.streams(id) ON DELETE SET NULL,
  source_type TEXT NOT NULL, -- 'gdrive','youtube','facebook','url','upload'
  source_url TEXT NOT NULL,
  title TEXT,
  duration_seconds integer,
  metadata jsonb,
  created_at timestamptz DEFAULT now()
);

-- Queue of analysis jobs
CREATE TABLE IF NOT EXISTS public.video_analysis_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid REFERENCES public.videos(id) ON DELETE CASCADE,
  video_source TEXT NOT NULL,
  source_type TEXT NOT NULL,
  mode TEXT NOT NULL, -- 'analysis' | 'transcription'
  status TEXT NOT NULL DEFAULT 'queued', -- queued | processing | done | failed
  progress integer DEFAULT 0,
  error_text TEXT,
  result_id uuid, -- references to report or transcript id (optional)
  stream_id uuid REFERENCES public.streams(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Analysis reports (structured JSON report)
CREATE TABLE IF NOT EXISTS public.video_analysis_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid REFERENCES public.videos(id) ON DELETE CASCADE,
  generated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  report jsonb NOT NULL,
  summary TEXT,
  created_at timestamptz DEFAULT now()
);

-- Transcripts
CREATE TABLE IF NOT EXISTS public.video_transcripts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid REFERENCES public.videos(id) ON DELETE CASCADE,
  generated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  transcript TEXT NOT NULL,
  language TEXT DEFAULT 'en',
  created_at timestamptz DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_videos_stream_id ON public.videos(stream_id);
CREATE INDEX IF NOT EXISTS idx_video_jobs_status ON public.video_analysis_jobs(status);
CREATE INDEX IF NOT EXISTS idx_video_reports_video_id ON public.video_analysis_reports(video_id);
CREATE INDEX IF NOT EXISTS idx_video_transcripts_video_id ON public.video_transcripts(video_id);
