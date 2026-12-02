-- Create table to log AI usage for rate limiting and tracking
CREATE TABLE IF NOT EXISTS ai_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  model text,
  prompt_summary text,
  prompt_tokens int,
  completion_tokens int,
  total_tokens int,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_user_created_at ON ai_usage(user_id, created_at DESC);
