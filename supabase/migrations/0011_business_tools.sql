-- Create todos table for Do List feature (user-specific)
CREATE TABLE IF NOT EXISTS public.todos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT CHECK (priority IN ('low', 'medium', 'high')) DEFAULT 'medium',
  status TEXT CHECK (status IN ('pending', 'completed')) DEFAULT 'pending',
  due_date DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for todos
CREATE INDEX idx_todos_user_id ON public.todos(user_id);
CREATE INDEX idx_todos_status ON public.todos(status);
CREATE INDEX idx_todos_priority ON public.todos(priority);

-- Enable RLS on todos
ALTER TABLE public.todos ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only see their own todos
CREATE POLICY "Users can view their own todos" ON public.todos
  FOR SELECT
  USING (auth.uid() = user_id);

-- RLS Policy: Users can create todos
CREATE POLICY "Users can create todos" ON public.todos
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- RLS Policy: Users can update their own todos
CREATE POLICY "Users can update their own todos" ON public.todos
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- RLS Policy: Users can delete their own todos
CREATE POLICY "Users can delete their own todos" ON public.todos
  FOR DELETE
  USING (auth.uid() = user_id);

-- Create vision_items table for Vision Board feature (user-specific)
CREATE TABLE IF NOT EXISTS public.vision_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  goals TEXT[] DEFAULT '{}',
  action_steps TEXT[] DEFAULT '{}',
  timeline TEXT,
  categories TEXT[] DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for vision_items
CREATE INDEX idx_vision_items_user_id ON public.vision_items(user_id);
CREATE INDEX idx_vision_items_created_at ON public.vision_items(created_at);

-- Enable RLS on vision_items
ALTER TABLE public.vision_items ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only see their own vision items
CREATE POLICY "Users can view their own vision items" ON public.vision_items
  FOR SELECT
  USING (auth.uid() = user_id);

-- RLS Policy: Users can create vision items
CREATE POLICY "Users can create vision items" ON public.vision_items
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- RLS Policy: Users can update their own vision items
CREATE POLICY "Users can update their own vision items" ON public.vision_items
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- RLS Policy: Users can delete their own vision items
CREATE POLICY "Users can delete their own vision items" ON public.vision_items
  FOR DELETE
  USING (auth.uid() = user_id);
