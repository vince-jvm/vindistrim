-- Create assignment_history table for storing student AI-generated projects
-- This table stores all AI-generated assignments with follow-ups and history

CREATE TABLE IF NOT EXISTS assignment_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(500) NOT NULL,
  assignment_type VARCHAR(100) NOT NULL,
  subject VARCHAR(100) NOT NULL,
  content TEXT NOT NULL,
  follow_ups TEXT[] DEFAULT '{}',
  is_deleted BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_assignment_history_student_id 
ON assignment_history(student_id, is_deleted, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_assignment_history_created_at 
ON assignment_history(created_at DESC);

-- Enable RLS (Row Level Security)
ALTER TABLE assignment_history ENABLE ROW LEVEL SECURITY;

-- Create policy for students to read their own assignments
DROP POLICY IF EXISTS "Students can read their own assignments" ON assignment_history;
CREATE POLICY "Students can read their own assignments"
  ON assignment_history
  FOR SELECT
  USING (auth.uid() = student_id);

-- Create policy for students to insert their own assignments
DROP POLICY IF EXISTS "Students can insert their own assignments" ON assignment_history;
CREATE POLICY "Students can insert their own assignments"
  ON assignment_history
  FOR INSERT
  WITH CHECK (auth.uid() = student_id);

-- Create policy for students to update their own assignments
DROP POLICY IF EXISTS "Students can update their own assignments" ON assignment_history;
CREATE POLICY "Students can update their own assignments"
  ON assignment_history
  FOR UPDATE
  USING (auth.uid() = student_id)
  WITH CHECK (auth.uid() = student_id);

-- Create policy for students to delete their own assignments
DROP POLICY IF EXISTS "Students can delete their own assignments" ON assignment_history;
CREATE POLICY "Students can delete their own assignments"
  ON assignment_history
  FOR DELETE
  USING (auth.uid() = student_id);

-- Create class_enrollments table if not exists
CREATE TABLE IF NOT EXISTS class_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  class_id UUID NOT NULL,
  enrolled_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_class_enrollments_student_id 
ON class_enrollments(student_id);

CREATE INDEX IF NOT EXISTS idx_class_enrollments_class_id 
ON class_enrollments(class_id);

-- Enable RLS for class_enrollments
ALTER TABLE class_enrollments ENABLE ROW LEVEL SECURITY;

-- Create policy for students to read their enrollments
DROP POLICY IF EXISTS "Students can read their enrollments" ON class_enrollments;
CREATE POLICY "Students can read their enrollments"
  ON class_enrollments
  FOR SELECT
  USING (auth.uid() = student_id);

-- Create policy for students to insert enrollments
DROP POLICY IF EXISTS "Students can enroll in classes" ON class_enrollments;
CREATE POLICY "Students can enroll in classes"
  ON class_enrollments
  FOR INSERT
  WITH CHECK (auth.uid() = student_id);

-- Create policy for students to delete enrollments
DROP POLICY IF EXISTS "Students can unenroll from classes" ON class_enrollments;
CREATE POLICY "Students can unenroll from classes"
  ON class_enrollments
  FOR DELETE
  USING (auth.uid() = student_id);
