-- Complete VindiEducation Setup - Create all required tables
-- Safe migration that checks for table existence

-- ============================================================================
-- 1. SCHOOLS TABLE (create if doesn't exist)
-- ============================================================================
CREATE TABLE IF NOT EXISTS schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL UNIQUE,
  email VARCHAR(255) UNIQUE,
  phone VARCHAR(20),
  address TEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  country VARCHAR(100),
  postal_code VARCHAR(20),
  location TEXT,
  logo_url VARCHAR(500),
  rep_name VARCHAR(255),
  rep_contact VARCHAR(255),
  website VARCHAR(500),
  description TEXT,
  established_year INT,
  principal_name VARCHAR(255),
  principal_email VARCHAR(255),
  status VARCHAR(50) DEFAULT 'active',
  subscription_plan VARCHAR(50) DEFAULT 'basic',
  max_students INT DEFAULT 500,
  max_classes INT DEFAULT 50,
  max_teachers INT DEFAULT 100,
  invite_code VARCHAR(50) UNIQUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- 2. SCHOOL_ADMINS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS school_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role VARCHAR(50) NOT NULL DEFAULT 'admin',
  permissions JSONB DEFAULT '["read", "write", "delete"]'::jsonb,
  is_active BOOLEAN DEFAULT TRUE,
  invited_by UUID REFERENCES auth.users(id),
  invitation_token VARCHAR(255) UNIQUE,
  invitation_expires_at TIMESTAMP,
  joined_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_school_admin UNIQUE(school_id, user_id)
);

-- ============================================================================
-- 3. PROFILES TABLE (for all users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(255),
  name VARCHAR(255),
  school_name VARCHAR(255),
  phone VARCHAR(20),
  role VARCHAR(50),
  avatar_url VARCHAR(500),
  occupation VARCHAR(100),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- 4. CLASSES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  teacher_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status VARCHAR(50) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- 5. STUDENT_PROFILES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS student_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  roll_number VARCHAR(50),
  date_of_birth DATE,
  gender VARCHAR(20),
  blood_group VARCHAR(10),
  address TEXT,
  phone VARCHAR(20),
  emergency_contact_name VARCHAR(255),
  emergency_contact_phone VARCHAR(20),
  medical_information TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- 6. STUDENT_PARENTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS student_parents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  relationship VARCHAR(50) NOT NULL,
  is_primary_contact BOOLEAN DEFAULT FALSE,
  can_view_attendance BOOLEAN DEFAULT TRUE,
  can_view_results BOOLEAN DEFAULT TRUE,
  can_view_announcements BOOLEAN DEFAULT TRUE,
  can_message_teacher BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_student_parent UNIQUE(student_id, parent_user_id)
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_schools_name ON schools(name);
CREATE INDEX IF NOT EXISTS idx_schools_email ON schools(email);
CREATE INDEX IF NOT EXISTS idx_schools_status ON schools(status);
CREATE INDEX IF NOT EXISTS idx_schools_invite_code ON schools(invite_code);
CREATE INDEX IF NOT EXISTS idx_school_admins_school_id ON school_admins(school_id);
CREATE INDEX IF NOT EXISTS idx_school_admins_user_id ON school_admins(user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_classes_school_id ON classes(school_id);
CREATE INDEX IF NOT EXISTS idx_student_profiles_user_id ON student_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_student_profiles_school_id ON student_profiles(school_id);
CREATE INDEX IF NOT EXISTS idx_student_parents_student_id ON student_parents(student_id);
CREATE INDEX IF NOT EXISTS idx_student_parents_parent_user_id ON student_parents(parent_user_id);

-- ============================================================================
-- AUTO-CREATE PROFILE TRIGGER
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (new.id, new.email)
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_profile_created ON auth.users;
CREATE TRIGGER on_auth_user_profile_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_profile();

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================

-- Disable RLS on schools (allow public read, authenticated insert)
ALTER TABLE IF EXISTS schools DISABLE ROW LEVEL SECURITY;

-- Disable RLS on profiles temporarily for setup
ALTER TABLE IF EXISTS profiles DISABLE ROW LEVEL SECURITY;

-- Disable RLS on school_admins
ALTER TABLE IF EXISTS school_admins DISABLE ROW LEVEL SECURITY;

-- Disable RLS on classes temporarily
ALTER TABLE IF EXISTS classes DISABLE ROW LEVEL SECURITY;

-- Disable RLS on student_profiles temporarily
ALTER TABLE IF EXISTS student_profiles DISABLE ROW LEVEL SECURITY;

-- Disable RLS on student_parents temporarily
ALTER TABLE IF EXISTS student_parents DISABLE ROW LEVEL SECURITY;

-- ============================================================================
-- VERIFY TABLES CREATED
-- ============================================================================
-- Query to verify all tables:
-- SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('schools', 'school_admins', 'profiles', 'classes', 'student_profiles', 'student_parents');
