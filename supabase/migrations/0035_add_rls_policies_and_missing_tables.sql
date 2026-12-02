-- Add RLS Policies and Missing Tables for VindiEducation
-- This migration adds security policies and required tables for class management

-- ============================================================================
-- STEP 1: CREATE MISSING TABLES
-- ============================================================================

-- CLASS_ENROLLMENTS TABLE (tracks students in classes)
CREATE TABLE IF NOT EXISTS class_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMP DEFAULT NOW(),
  status VARCHAR(50) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_enrollment UNIQUE(class_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_class_enrollments_class_id ON class_enrollments(class_id);
CREATE INDEX IF NOT EXISTS idx_class_enrollments_student_id ON class_enrollments(student_id);

-- ATTENDANCE TABLE (attendance records)
CREATE TABLE IF NOT EXISTS attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status VARCHAR(20) DEFAULT 'present',
  remarks TEXT,
  marked_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_attendance UNIQUE(class_id, student_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_class_id ON attendance(class_id);
CREATE INDEX IF NOT EXISTS idx_attendance_student_id ON attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(attendance_date);

-- CLASS_MATERIALS TABLE (study materials for classes)
CREATE TABLE IF NOT EXISTS class_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  material_type VARCHAR(50),
  file_url VARCHAR(500),
  uploaded_by UUID REFERENCES auth.users(id),
  uploaded_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_class_materials_class_id ON class_materials(class_id);

-- ============================================================================
-- STEP 2: DISABLE ALL ROW LEVEL SECURITY INITIALLY
-- ============================================================================
ALTER TABLE IF EXISTS class_enrollments DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS attendance DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS class_materials DISABLE ROW LEVEL SECURITY;

-- ============================================================================
-- STEP 3: ADD MISSING COLUMNS TO EXISTING TABLES
-- ============================================================================

-- Add school_name and school_id to profiles if missing
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS school_name VARCHAR(255);

ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS school_id UUID REFERENCES schools(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_school_name ON profiles(school_name);
CREATE INDEX IF NOT EXISTS idx_profiles_school_id ON profiles(school_id);

-- ============================================================================
-- STEP 4: GRANT PERMISSIONS
-- ============================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON class_enrollments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON attendance TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON class_materials TO authenticated;

-- ============================================================================
-- STEP 5: ENABLE RLS POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_parents ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- STEP 6: CREATE RLS POLICIES FOR PROFILES
-- ============================================================================

-- Allow authenticated users to select their own profile
DROP POLICY IF EXISTS profile_select_own ON profiles;
CREATE POLICY profile_select_own ON profiles
  FOR SELECT
  USING (auth.uid() = id);

-- Allow authenticated users to select teachers at their school
DROP POLICY IF EXISTS profile_select_school_teachers ON profiles;
CREATE POLICY profile_select_school_teachers ON profiles
  FOR SELECT
  USING (
    role = 'teacher' AND
    school_id IN (
      SELECT school_id FROM school_admins WHERE user_id = auth.uid()
    )
  );

-- Allow authenticated users to select all teachers (for display)
DROP POLICY IF EXISTS profile_select_teachers_public ON profiles;
CREATE POLICY profile_select_teachers_public ON profiles
  FOR SELECT
  USING (role = 'teacher');

-- Allow authenticated users to insert/update their own profile
DROP POLICY IF EXISTS profile_insert_own ON profiles;
CREATE POLICY profile_insert_own ON profiles
  FOR INSERT
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS profile_update_own ON profiles;
CREATE POLICY profile_update_own ON profiles
  FOR UPDATE
  USING (auth.uid() = id);

-- ============================================================================
-- STEP 7: CREATE RLS POLICIES FOR SCHOOLS
-- ============================================================================

-- Allow all authenticated users to select schools
DROP POLICY IF EXISTS schools_select_all ON schools;
CREATE POLICY schools_select_all ON schools
  FOR SELECT
  USING (true);

-- Allow authenticated users to insert schools they administer
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'schools' AND column_name = 'admin_id'
  ) THEN
    DROP POLICY IF EXISTS schools_insert_own ON schools;
    CREATE POLICY schools_insert_own ON schools
      FOR INSERT
      WITH CHECK (admin_id = auth.uid());
  END IF;
END;
$$;

-- Allow school admins to update their school
DROP POLICY IF EXISTS schools_update_own ON schools;
CREATE POLICY schools_update_own ON schools
  FOR UPDATE
  USING (
    id IN (SELECT school_id FROM school_admins WHERE user_id = auth.uid())
  );

-- ============================================================================
-- STEP 8: CREATE RLS POLICIES FOR SCHOOL_ADMINS
-- ============================================================================

-- Allow authenticated users to select school admins
DROP POLICY IF EXISTS school_admins_select_all ON school_admins;
CREATE POLICY school_admins_select_all ON school_admins
  FOR SELECT
  USING (true);

-- ============================================================================
-- STEP 9: CREATE RLS POLICIES FOR CLASSES
-- ============================================================================

-- Allow teachers to select their own classes
DROP POLICY IF EXISTS classes_select_own ON classes;
CREATE POLICY classes_select_own ON classes
  FOR SELECT
  USING (teacher_id = auth.uid());

-- Allow teachers to insert classes where they are the teacher (avoids subquery recursion)
DROP POLICY IF EXISTS classes_insert_teacher ON classes;
CREATE POLICY classes_insert_teacher ON classes
  FOR INSERT
  WITH CHECK (teacher_id = auth.uid());

-- Allow school admins to select classes at their school
DROP POLICY IF EXISTS classes_select_admin ON classes;
CREATE POLICY classes_select_admin ON classes
  FOR SELECT
  USING (
    school_id IN (SELECT school_id FROM school_admins WHERE user_id = auth.uid())
  );

-- Allow school admins to insert classes at their school
DROP POLICY IF EXISTS classes_insert_admin ON classes;
CREATE POLICY classes_insert_admin ON classes
  FOR INSERT
  WITH CHECK (
    school_id IN (SELECT school_id FROM school_admins WHERE user_id = auth.uid())
  );

-- Allow school admins to update classes at their school
DROP POLICY IF EXISTS classes_update_admin ON classes;
CREATE POLICY classes_update_admin ON classes
  FOR UPDATE
  USING (
    school_id IN (SELECT school_id FROM school_admins WHERE user_id = auth.uid())
  );

-- ============================================================================
-- STEP 10: CREATE RLS POLICIES FOR CLASS_ENROLLMENTS
-- ============================================================================

-- Allow teachers to select enrollments for their classes
DROP POLICY IF EXISTS enrollments_select_teacher ON class_enrollments;
CREATE POLICY enrollments_select_teacher ON class_enrollments
  FOR SELECT
  USING (
    class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
  );

-- Allow school admins to select enrollments
DROP POLICY IF EXISTS enrollments_select_admin ON class_enrollments;
CREATE POLICY enrollments_select_admin ON class_enrollments
  FOR SELECT
  USING (
    class_id IN (
      SELECT id FROM classes 
      WHERE school_id IN (SELECT school_id FROM school_admins WHERE user_id = auth.uid())
    )
  );

-- Allow students to select their own enrollments
DROP POLICY IF EXISTS enrollments_select_student ON class_enrollments;
CREATE POLICY enrollments_select_student ON class_enrollments
  FOR SELECT
  USING (student_id = auth.uid());

-- Allow teachers to insert enrollments for their classes
DROP POLICY IF EXISTS enrollments_insert_teacher ON class_enrollments;
CREATE POLICY enrollments_insert_teacher ON class_enrollments
  FOR INSERT
  WITH CHECK (
    class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
  );

-- ============================================================================
-- STEP 11: CREATE RLS POLICIES FOR ATTENDANCE
-- ============================================================================

-- Allow teachers to select attendance for their classes
DROP POLICY IF EXISTS attendance_select_teacher ON attendance;
CREATE POLICY attendance_select_teacher ON attendance
  FOR SELECT
  USING (
    class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
  );

-- Allow school admins to select attendance
DROP POLICY IF EXISTS attendance_select_admin ON attendance;
CREATE POLICY attendance_select_admin ON attendance
  FOR SELECT
  USING (
    class_id IN (
      SELECT id FROM classes 
      WHERE school_id IN (SELECT school_id FROM school_admins WHERE user_id = auth.uid())
    )
  );

-- Allow teachers to insert attendance records
DROP POLICY IF EXISTS attendance_insert_teacher ON attendance;
CREATE POLICY attendance_insert_teacher ON attendance
  FOR INSERT
  WITH CHECK (
    class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
  );

-- Allow teachers to update attendance records for their classes
DROP POLICY IF EXISTS attendance_update_teacher ON attendance;
CREATE POLICY attendance_update_teacher ON attendance
  FOR UPDATE
  USING (
    class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
  );

-- ============================================================================
-- STEP 12: CREATE RLS POLICIES FOR CLASS_MATERIALS
-- ============================================================================

-- Allow teachers to select materials for their classes
DROP POLICY IF EXISTS materials_select_teacher ON class_materials;
CREATE POLICY materials_select_teacher ON class_materials
  FOR SELECT
  USING (
    class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
  );

-- Allow teachers to insert materials for their classes
DROP POLICY IF EXISTS materials_insert_teacher ON class_materials;
CREATE POLICY materials_insert_teacher ON class_materials
  FOR INSERT
  WITH CHECK (
    class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
  );

-- ============================================================================
-- STEP 13: GRANT PUBLIC PERMISSIONS (for development)
-- ============================================================================
-- Note: In production, restrict these permissions to authenticated users only

-- For now, allow anon to read public tables
GRANT SELECT ON profiles TO anon;
GRANT SELECT ON schools TO anon;
GRANT SELECT ON classes TO anon;

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================
-- Run these queries to verify setup:

-- Check RLS policies:
-- SELECT tablename, policyname FROM pg_policies WHERE tablename IN ('profiles', 'classes', 'class_enrollments', 'attendance', 'class_materials');

-- Check tables exist:
-- SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('class_enrollments', 'attendance', 'class_materials');

-- Check indexes:
-- SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename IN ('class_enrollments', 'attendance', 'class_materials');
