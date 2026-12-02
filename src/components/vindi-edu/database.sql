-- Vindi-Edu Database Schema Setup
-- Execute this SQL in Supabase Dashboard -> SQL Editor

-- Drop existing objects if they exist (optional - uncomment if needed)
-- DROP TABLE IF EXISTS ai_interactions CASCADE;
-- DROP TABLE IF EXISTS library_resources CASCADE;
-- DROP TABLE IF EXISTS events CASCADE;
-- DROP TABLE IF EXISTS announcements CASCADE;
-- DROP TABLE IF EXISTS grades CASCADE;
-- DROP TABLE IF EXISTS assignment_submissions CASCADE;
-- DROP TABLE IF EXISTS assignments CASCADE;
-- DROP TABLE IF EXISTS attendance CASCADE;
-- DROP TABLE IF EXISTS class_enrollments CASCADE;
-- DROP TABLE IF EXISTS classes CASCADE;
-- DROP TABLE IF EXISTS schools CASCADE;
-- DROP TABLE IF EXISTS profiles CASCADE;

-- =============================================
-- 1. PROFILES TABLE (extends auth.users)
-- =============================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('super', 'admin', 'teacher', 'student', 'parent')),
  school_id UUID,
  school_name TEXT,
  subjects TEXT[] DEFAULT ARRAY[]::TEXT[],
  avatar_url TEXT,
  phone TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- 2. SCHOOLS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  address TEXT,
  phone TEXT,
  email TEXT,
  admin_id UUID,
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
  subscription_plan TEXT DEFAULT 'basic',
  logo_url TEXT,
  founded_year INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.profiles
  ADD CONSTRAINT fk_profiles_school_id
    FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE SET NULL;

ALTER TABLE public.schools
  ADD CONSTRAINT fk_schools_admin_id
    FOREIGN KEY (admin_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- =============================================
-- 3. CLASSES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  grade TEXT NOT NULL,
  teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'graduated')),
  max_students INTEGER DEFAULT 50,
  subjects TEXT[] DEFAULT ARRAY[]::TEXT[],
  classroom_number TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_class_per_school UNIQUE(school_id, name, grade)
);

-- =============================================
-- 4. CLASS ENROLLMENTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.class_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  enrollment_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'graduated')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_enrollment UNIQUE(class_id, student_id)
);

-- =============================================
-- 5. ATTENDANCE TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'late', 'excused')),
  remarks TEXT,
  marked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_attendance UNIQUE(class_id, student_id, attendance_date)
);

-- =============================================
-- 6. ASSIGNMENTS TABLE (Homework)
-- =============================================
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  subject TEXT NOT NULL,
  due_date TIMESTAMP WITH TIME ZONE NOT NULL,
  max_score INTEGER DEFAULT 100,
  attachment_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- 7. ASSIGNMENT SUBMISSIONS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.assignment_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  submission_url TEXT,
  submission_text TEXT,
  submitted_at TIMESTAMP WITH TIME ZONE,
  score DECIMAL(5,2),
  feedback TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_submission UNIQUE(assignment_id, student_id)
);

-- =============================================
-- 8. GRADES TABLE (Exam Results)
-- =============================================
CREATE TABLE IF NOT EXISTS public.grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  score DECIMAL(5,2) NOT NULL,
  grade_letter TEXT,
  grade_percentage DECIMAL(5,2),
  exam_type TEXT DEFAULT 'exam' CHECK (exam_type IN ('exam', 'test', 'quiz', 'assignment', 'midterm', 'final')),
  exam_date TIMESTAMP WITH TIME ZONE,
  remarks TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- 9. ANNOUNCEMENTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pinned BOOLEAN DEFAULT FALSE,
  target_audience TEXT DEFAULT 'all' CHECK (target_audience IN ('all', 'teachers', 'students', 'parents')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- 10. EVENTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  event_date TIMESTAMP WITH TIME ZONE NOT NULL,
  location TEXT,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  likes_count INTEGER DEFAULT 0,
  comments_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- 11. AI INTERACTIONS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.ai_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  interaction_type TEXT NOT NULL CHECK (interaction_type IN ('test', 'homework', 'lesson', 'tutor', 'content_generation')),
  prompt TEXT NOT NULL,
  response TEXT,
  model TEXT DEFAULT 'gpt-3.5-turbo',
  tokens_used INTEGER,
  cost_amount DECIMAL(10,4),
  parent_type TEXT,
  parent_id UUID,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- 12. LIBRARY RESOURCES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.library_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('book', 'video', 'audio', 'notes', 'past_paper', 'worksheet')),
  file_url TEXT,
  grade_level TEXT,
  subject TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  view_count INTEGER DEFAULT 0,
  download_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- INDEXES FOR PERFORMANCE
-- =============================================
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_school ON public.profiles(school_name);
CREATE INDEX IF NOT EXISTS idx_classes_school ON public.classes(school_id);
CREATE INDEX IF NOT EXISTS idx_classes_teacher ON public.classes(teacher_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_class ON public.class_enrollments(class_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON public.class_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_class_date ON public.attendance(class_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON public.attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_assignments_class ON public.assignments(class_id);
CREATE INDEX IF NOT EXISTS idx_assignments_teacher ON public.assignments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_assignments_due ON public.assignments(due_date);
CREATE INDEX IF NOT EXISTS idx_submissions_assignment ON public.assignment_submissions(assignment_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student ON public.assignment_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_grades_student ON public.grades(student_id);
CREATE INDEX IF NOT EXISTS idx_grades_class ON public.grades(class_id);
CREATE INDEX IF NOT EXISTS idx_grades_subject ON public.grades(subject);
CREATE INDEX IF NOT EXISTS idx_announcements_school ON public.announcements(school_id);
CREATE INDEX IF NOT EXISTS idx_events_school ON public.events(school_id);
CREATE INDEX IF NOT EXISTS idx_ai_interactions_user ON public.ai_interactions(user_id);
CREATE INDEX IF NOT EXISTS idx_library_resources_school ON public.library_resources(school_id);

-- =============================================
-- ENABLE ROW LEVEL SECURITY
-- =============================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.library_resources ENABLE ROW LEVEL SECURITY;

-- =============================================
-- ROW LEVEL SECURITY POLICIES
-- =============================================

-- Profiles: Users can view and update their own profile
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

-- Allow super admin to view all profiles
DROP POLICY IF EXISTS "Super admin can view all profiles" ON public.profiles;
CREATE POLICY "Super admin can view all profiles"
  ON public.profiles FOR SELECT
  USING (
    (auth.uid() = id) OR
    (auth.uid() IN (SELECT id FROM public.profiles WHERE role = 'super'))
  );

-- Schools: Admins can view their school, teachers can view their school
DROP POLICY IF EXISTS "Users can view their school" ON public.schools;
CREATE POLICY "Users can view their school"
  ON public.schools FOR SELECT
  USING (
    id = (SELECT schools.id FROM public.schools 
          WHERE schools.name = (
            SELECT school_name FROM public.profiles WHERE id = auth.uid()
          )
          LIMIT 1)
    OR admin_id = auth.uid()
  );

DROP POLICY IF EXISTS "Users can create their school" ON public.schools;
CREATE POLICY "Users can create their school"
  ON public.schools FOR INSERT
  WITH CHECK (admin_id = auth.uid());

DROP POLICY IF EXISTS "Users can create their school" ON public.schools;
CREATE POLICY "Users can create their school"
  ON public.schools FOR INSERT
  WITH CHECK (auth.uid() = admin_id);

-- Classes: Teachers and students can view classes
DROP POLICY IF EXISTS "Users can view classes in their school" ON public.classes;
CREATE POLICY "Users can view classes in their school"
  ON public.classes FOR SELECT
  USING (
    (auth.uid() = teacher_id) OR
    (id IN (SELECT class_id FROM public.class_enrollments WHERE student_id = auth.uid()))
  );

-- Attendance: Teachers can view, students can view their own
DROP POLICY IF EXISTS "Teachers can view attendance" ON public.attendance;
CREATE POLICY "Teachers can view attendance"
  ON public.attendance FOR SELECT
  USING (
    (auth.uid() IN (SELECT teacher_id FROM public.classes WHERE id = class_id)) OR
    (auth.uid() = student_id)
  );

DROP POLICY IF EXISTS "Teachers can insert attendance" ON public.attendance;
CREATE POLICY "Teachers can insert attendance"
  ON public.attendance FOR INSERT
  WITH CHECK (auth.uid() IN (SELECT teacher_id FROM public.classes WHERE id = class_id));

-- Assignments: Students and teachers can view
DROP POLICY IF EXISTS "Users can view assignments" ON public.assignments;
CREATE POLICY "Users can view assignments"
  ON public.assignments FOR SELECT
  USING (
    (auth.uid() = teacher_id) OR
    (class_id IN (SELECT class_id FROM public.class_enrollments WHERE student_id = auth.uid()))
  );

DROP POLICY IF EXISTS "Teachers can manage assignments" ON public.assignments;
CREATE POLICY "Teachers can manage assignments"
  ON public.assignments FOR INSERT
  WITH CHECK (auth.uid() = teacher_id);

-- Assignment Submissions: Students can submit, teachers can view
DROP POLICY IF EXISTS "Students can submit assignments" ON public.assignment_submissions;
CREATE POLICY "Students can submit assignments"
  ON public.assignment_submissions FOR INSERT
  WITH CHECK (auth.uid() = student_id);

DROP POLICY IF EXISTS "Users can view submissions" ON public.assignment_submissions;
CREATE POLICY "Users can view submissions"
  ON public.assignment_submissions FOR SELECT
  USING (
    (auth.uid() IN (SELECT teacher_id FROM public.assignments WHERE id = assignment_id)) OR
    (auth.uid() = student_id)
  );

-- Grades: Students can view their own, teachers can view their students
DROP POLICY IF EXISTS "Students can view their grades" ON public.grades;
CREATE POLICY "Students can view their grades"
  ON public.grades FOR SELECT
  USING (auth.uid() = student_id);

DROP POLICY IF EXISTS "Teachers can view grades" ON public.grades;
CREATE POLICY "Teachers can view grades"
  ON public.grades FOR SELECT
  USING (
    auth.uid() IN (
      SELECT teacher_id FROM public.classes WHERE id = class_id
    )
  );

-- Announcements: Everyone can view, admins can create
DROP POLICY IF EXISTS "Everyone can view announcements" ON public.announcements;
CREATE POLICY "Everyone can view announcements"
  ON public.announcements FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Admins can create announcements" ON public.announcements;
CREATE POLICY "Admins can create announcements"
  ON public.announcements FOR INSERT
  WITH CHECK (
    auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('admin', 'super'))
  );

-- Events: Everyone can view, admins can create
DROP POLICY IF EXISTS "Everyone can view events" ON public.events;
CREATE POLICY "Everyone can view events"
  ON public.events FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Admins can create events" ON public.events;
CREATE POLICY "Admins can create events"
  ON public.events FOR INSERT
  WITH CHECK (
    auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('admin', 'super'))
  );

-- AI Interactions: Users can view their own
DROP POLICY IF EXISTS "Users can view their AI interactions" ON public.ai_interactions;
CREATE POLICY "Users can view their AI interactions"
  ON public.ai_interactions FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create AI interactions" ON public.ai_interactions;
CREATE POLICY "Users can create AI interactions"
  ON public.ai_interactions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Library Resources: Everyone can view
DROP POLICY IF EXISTS "Everyone can view library resources" ON public.library_resources;
CREATE POLICY "Everyone can view library resources"
  ON public.library_resources FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Teachers can create library resources" ON public.library_resources;
CREATE POLICY "Teachers can create library resources"
  ON public.library_resources FOR INSERT
  WITH CHECK (
    auth.uid() IN (SELECT id FROM public.profiles WHERE role IN ('teacher', 'admin', 'super'))
  );

-- =============================================
-- TRIGGERS FOR UPDATED_AT TIMESTAMP
-- =============================================

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_profiles_updated_at ON public.profiles;
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_schools_updated_at ON public.schools;
CREATE TRIGGER update_schools_updated_at BEFORE UPDATE ON public.schools
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_classes_updated_at ON public.classes;
CREATE TRIGGER update_classes_updated_at BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_announcements_updated_at ON public.announcements;
CREATE TRIGGER update_announcements_updated_at BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_events_updated_at ON public.events;
CREATE TRIGGER update_events_updated_at BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_assignments_updated_at ON public.assignments;
CREATE TRIGGER update_assignments_updated_at BEFORE UPDATE ON public.assignments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_grades_updated_at ON public.grades;
CREATE TRIGGER update_grades_updated_at BEFORE UPDATE ON public.grades
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_library_resources_updated_at ON public.library_resources;
CREATE TRIGGER update_library_resources_updated_at BEFORE UPDATE ON public.library_resources
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =============================================
-- 13. FILES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('syllabus', 'curriculum', 'textbook', 'notes', 'lesson_plan', 'assignment', 'resource', 'other')),
  file_size INTEGER,
  storage_path TEXT NOT NULL,
  description TEXT,
  subject TEXT,
  grade_level TEXT,
  status TEXT DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'error', 'cancelled')),
  generated_content TEXT,
  generated_summary TEXT,
  key_topics TEXT[],
  processing_error TEXT,
  accessed_by UUID[],
  view_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indices for files table
CREATE INDEX IF NOT EXISTS idx_files_school ON public.files(school_id);
CREATE INDEX IF NOT EXISTS idx_files_uploaded_by ON public.files(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_files_status ON public.files(status);
CREATE INDEX IF NOT EXISTS idx_files_subject ON public.files(subject);
CREATE INDEX IF NOT EXISTS idx_files_created ON public.files(created_at);

-- Enable RLS on files
ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;

-- Files RLS Policy: Admins and uploaders can view their school files
DROP POLICY IF EXISTS "Users can view files from their school" ON public.files;
CREATE POLICY "Users can view files from their school"
  ON public.files FOR SELECT
  USING (
    school_id = (SELECT schools.id FROM public.schools 
                 WHERE schools.name = (
                   SELECT school_name FROM public.profiles WHERE id = auth.uid()
                 ) LIMIT 1)
  );

-- Files RLS Policy: Teachers and admins can upload files
DROP POLICY IF EXISTS "Teachers and admins can upload files" ON public.files;
CREATE POLICY "Teachers and admins can upload files"
  ON public.files FOR INSERT
  WITH CHECK (
    auth.uid() = uploaded_by AND
    auth.uid() IN (
      SELECT id FROM public.profiles 
      WHERE role IN ('teacher', 'admin', 'super')
    )
  );

-- =============================================
-- PROFILE CREATION TRIGGER
-- =============================================
-- This trigger automatically creates a profile when a user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'User'),
    COALESCE(NEW.raw_user_meta_data->>'role', 'student')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================
-- All tables are now ready!
-- =============================================
