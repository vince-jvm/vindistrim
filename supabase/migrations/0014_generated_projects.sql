-- Create table to store generated student projects and assignments
CREATE TABLE IF NOT EXISTS generated_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  title text,
  content text,
  type text,
  metadata jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_generated_projects_user_id ON generated_projects(user_id);
