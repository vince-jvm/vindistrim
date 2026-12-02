-- Create submission and grading tables for test, assignment, and exam submission portal

-- Assignments/Tests/Exams table (if not exists)
CREATE TABLE IF NOT EXISTS assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL,
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  assignment_type VARCHAR(50) NOT NULL, -- 'assignment', 'test', 'exam'
  subject VARCHAR(100),
  due_date TIMESTAMP WITH TIME ZONE NOT NULL,
  total_marks INT DEFAULT 100,
  instructions TEXT,
  file_url VARCHAR(512), -- URL to assignment document/file
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Student submissions table
CREATE TABLE IF NOT EXISTS submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  submission_text TEXT,
  file_url VARCHAR(512),
  file_name VARCHAR(255),
  submission_time TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status VARCHAR(50) DEFAULT 'submitted', -- 'submitted', 'graded', 'late'
  is_late BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Grading/Marks table
CREATE TABLE IF NOT EXISTS grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  marks_obtained INT,
  total_marks INT,
  percentage DECIMAL(5, 2),
  feedback TEXT,
  graded_at TIMESTAMP WITH TIME ZONE,
  status VARCHAR(50) DEFAULT 'pending', -- 'pending', 'graded', 'reviewed'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  type VARCHAR(50) NOT NULL, -- 'submission', 'graded', 'feedback'
  title VARCHAR(255) NOT NULL,
  message TEXT,
  related_submission_id UUID REFERENCES submissions(id) ON DELETE CASCADE,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add missing columns to existing tables if they don't exist
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS class_id UUID;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS teacher_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS title VARCHAR(255);
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS assignment_type VARCHAR(50);
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS subject VARCHAR(100);
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS due_date TIMESTAMP WITH TIME ZONE;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS total_marks INT DEFAULT 100;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS instructions TEXT;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS file_url VARCHAR(512);
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

ALTER TABLE submissions ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS assignment_id UUID REFERENCES assignments(id) ON DELETE CASCADE;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS student_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS submission_text TEXT;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS file_url VARCHAR(512);
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS file_name VARCHAR(255);
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS submission_time TIMESTAMP WITH TIME ZONE DEFAULT NOW();
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'submitted';
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS is_late BOOLEAN DEFAULT FALSE;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

ALTER TABLE grades ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE grades ADD COLUMN IF NOT EXISTS submission_id UUID REFERENCES submissions(id) ON DELETE CASCADE;
ALTER TABLE grades ADD COLUMN IF NOT EXISTS assignment_id UUID REFERENCES assignments(id) ON DELETE CASCADE;
ALTER TABLE grades ADD COLUMN IF NOT EXISTS student_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE grades ADD COLUMN IF NOT EXISTS teacher_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE grades ADD COLUMN IF NOT EXISTS marks_obtained INT;
ALTER TABLE grades ADD COLUMN IF NOT EXISTS total_marks INT;
ALTER TABLE grades ADD COLUMN IF NOT EXISTS percentage DECIMAL(5, 2);
ALTER TABLE grades ADD COLUMN IF NOT EXISTS feedback TEXT;
ALTER TABLE grades ADD COLUMN IF NOT EXISTS graded_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE grades ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'pending';
ALTER TABLE grades ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
ALTER TABLE grades ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS type VARCHAR(50);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS title VARCHAR(255);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS message TEXT;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS related_submission_id UUID REFERENCES submissions(id) ON DELETE CASCADE;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT FALSE;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_assignments_class_id ON assignments(class_id);
CREATE INDEX IF NOT EXISTS idx_assignments_teacher_id ON assignments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_assignments_due_date ON assignments(due_date);

CREATE INDEX IF NOT EXISTS idx_submissions_assignment_id ON submissions(assignment_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student_id ON submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON submissions(status);

CREATE INDEX IF NOT EXISTS idx_grades_submission_id ON grades(submission_id);
CREATE INDEX IF NOT EXISTS idx_grades_student_id ON grades(student_id);
CREATE INDEX IF NOT EXISTS idx_grades_teacher_id ON grades(teacher_id);
CREATE INDEX IF NOT EXISTS idx_grades_status ON grades(status);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);

-- Enable RLS (Row Level Security)
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Teachers can create assignments" ON assignments;
DROP POLICY IF EXISTS "Teachers can update assignments" ON assignments;
DROP POLICY IF EXISTS "Teachers can delete assignments" ON assignments;
DROP POLICY IF EXISTS "Teachers can view all their assignments" ON assignments;
DROP POLICY IF EXISTS "Students can view their own submissions" ON submissions;
DROP POLICY IF EXISTS "Teachers can view all submissions" ON submissions;
DROP POLICY IF EXISTS "Students can create submissions" ON submissions;
DROP POLICY IF EXISTS "Students can update their own submissions before grading" ON submissions;
DROP POLICY IF EXISTS "Students can view their own grades" ON grades;
DROP POLICY IF EXISTS "Teachers can view all grades" ON grades;
DROP POLICY IF EXISTS "Teachers can create grades" ON grades;
DROP POLICY IF EXISTS "Teachers can update grades" ON grades;
DROP POLICY IF EXISTS "Users can view their own notifications" ON notifications;
DROP POLICY IF EXISTS "Users can mark notifications as read" ON notifications;

-- RLS Policies for assignments
CREATE POLICY "Teachers can create assignments"
  ON assignments
  FOR INSERT
  WITH CHECK (auth.uid() = teacher_id);

CREATE POLICY "Teachers can update assignments"
  ON assignments
  FOR UPDATE
  USING (auth.uid() = teacher_id)
  WITH CHECK (auth.uid() = teacher_id);

CREATE POLICY "Teachers can delete assignments"
  ON assignments
  FOR DELETE
  USING (auth.uid() = teacher_id);

CREATE POLICY "Teachers can view all their assignments"
  ON assignments
  FOR SELECT
  USING (auth.uid() = teacher_id);

-- RLS Policies for submissions
CREATE POLICY "Students can view their own submissions"
  ON submissions
  FOR SELECT
  USING (auth.uid() = student_id);

CREATE POLICY "Teachers can view all submissions"
  ON submissions
  FOR SELECT
  USING (auth.uid() IN (
    SELECT teacher_id FROM assignments
  ));

CREATE POLICY "Students can create submissions"
  ON submissions
  FOR INSERT
  WITH CHECK (auth.uid() = student_id);

CREATE POLICY "Students can update their own submissions before grading"
  ON submissions
  FOR UPDATE
  USING (auth.uid() = student_id AND status = 'submitted')
  WITH CHECK (auth.uid() = student_id AND status = 'submitted');

-- RLS Policies for grades
CREATE POLICY "Students can view their own grades"
  ON grades
  FOR SELECT
  USING (auth.uid() = student_id);

CREATE POLICY "Teachers can view all grades"
  ON grades
  FOR SELECT
  USING (auth.uid() IN (
    SELECT teacher_id FROM assignments
  ));

CREATE POLICY "Teachers can create grades"
  ON grades
  FOR INSERT
  WITH CHECK (auth.uid() = teacher_id);

CREATE POLICY "Teachers can update grades"
  ON grades
  FOR UPDATE
  USING (auth.uid() = teacher_id)
  WITH CHECK (auth.uid() = teacher_id);

-- RLS Policies for notifications
CREATE POLICY "Users can view their own notifications"
  ON notifications
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can mark notifications as read"
  ON notifications
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Create function to notify teachers on submission
CREATE OR REPLACE FUNCTION notify_teacher_on_submission()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO notifications (user_id, sender_id, type, title, message, related_submission_id)
  SELECT 
    a.teacher_id,
    NEW.student_id,
    'submission',
    'New Assignment Submission',
    'A student has submitted: ' || a.title,
    NEW.id
  FROM assignments a
  WHERE a.id = NEW.assignment_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for submissions
DROP TRIGGER IF EXISTS trigger_notify_teacher_on_submission ON submissions;
CREATE TRIGGER trigger_notify_teacher_on_submission
AFTER INSERT ON submissions
FOR EACH ROW
EXECUTE FUNCTION notify_teacher_on_submission();

-- Create function to notify student on grading
CREATE OR REPLACE FUNCTION notify_student_on_grading()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO notifications (user_id, sender_id, type, title, message, related_submission_id)
  VALUES (
    NEW.student_id,
    NEW.teacher_id,
    'graded',
    'Assignment Graded',
    'Your assignment has been graded: ' || NEW.marks_obtained || '/' || NEW.total_marks,
    NEW.submission_id
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for grading
DROP TRIGGER IF EXISTS trigger_notify_student_on_grading ON grades;
CREATE TRIGGER trigger_notify_student_on_grading
AFTER INSERT ON grades
FOR EACH ROW
EXECUTE FUNCTION notify_student_on_grading();
