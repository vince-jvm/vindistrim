-- COMPREHENSIVE FIX: Student Registration, Attendance, Online Classes & RLS Security
-- This migration adds:
-- 1. Fix "permission denied" RLS errors for class_material_files
-- 2. Student enrollment and registration system
-- 3. Attendance/register marking
-- 4. Online class management with chat integration

-- =============================================
-- 1. ADD SCHOOL_ID TO CLASS_MATERIAL_FILES FOR SAFER RLS
-- =============================================

ALTER TABLE public.class_material_files 
ADD COLUMN IF NOT EXISTS school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE;

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_class_material_files_school_id 
ON public.class_material_files(school_id);

-- =============================================
-- 2. CREATE STUDENT ENROLLMENT TABLE
-- =============================================

CREATE TABLE IF NOT EXISTS public.class_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  enrolled_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT, -- teacher who enrolled
  status VARCHAR(50) NOT NULL DEFAULT 'active', -- active, inactive, dropped
  enrollment_date TIMESTAMP DEFAULT NOW(),
  dropped_date TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_enrollment UNIQUE(class_id, student_id)
);

CREATE INDEX idx_class_enrollments_class_id ON public.class_enrollments(class_id);
CREATE INDEX idx_class_enrollments_student_id ON public.class_enrollments(student_id);
CREATE INDEX idx_class_enrollments_status ON public.class_enrollments(status);

-- =============================================
-- 3. CREATE ATTENDANCE/REGISTER TABLE
-- =============================================

CREATE TABLE IF NOT EXISTS public.class_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'present', -- present, absent, late, excused
  marked_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT, -- teacher
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_attendance UNIQUE(class_id, student_id, attendance_date)
);

CREATE INDEX idx_class_attendance_class_id ON public.class_attendance(class_id);
CREATE INDEX idx_class_attendance_student_id ON public.class_attendance(student_id);
CREATE INDEX idx_class_attendance_date ON public.class_attendance(attendance_date);

-- =============================================
-- 4. CREATE ONLINE CLASS SESSIONS TABLE
-- =============================================

CREATE TABLE IF NOT EXISTS public.class_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  scheduled_start TIMESTAMP NOT NULL,
  scheduled_end TIMESTAMP NOT NULL,
  actual_start TIMESTAMP,
  actual_end TIMESTAMP,
  status VARCHAR(50) NOT NULL DEFAULT 'scheduled', -- scheduled, live, completed, cancelled
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT, -- teacher
  room_id VARCHAR(255), -- LiveKit room ID or chat room ID
  join_url TEXT,
  recording_url TEXT,
  max_participants INT DEFAULT 50,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_class_sessions_class_id ON public.class_sessions(class_id);
CREATE INDEX idx_class_sessions_status ON public.class_sessions(status);
CREATE INDEX idx_class_sessions_scheduled_start ON public.class_sessions(scheduled_start);

-- =============================================
-- 5. CREATE SESSION PARTICIPANTS TABLE
-- =============================================

CREATE TABLE IF NOT EXISTS public.class_session_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.class_sessions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at TIMESTAMP,
  left_at TIMESTAMP,
  participation_status VARCHAR(50) DEFAULT 'invited', -- invited, joined, left, no-show
  created_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_participant UNIQUE(session_id, student_id)
);

CREATE INDEX idx_session_participants_session_id ON public.class_session_participants(session_id);
CREATE INDEX idx_session_participants_student_id ON public.class_session_participants(student_id);

-- =============================================
-- 6. DISABLE & RECREATE RLS POLICIES (CLEAN SLATE)
-- =============================================

-- Disable RLS on class_material_files
ALTER TABLE public.class_material_files DISABLE ROW LEVEL SECURITY;

-- Drop old problematic policies
DROP POLICY IF EXISTS "class_material_read_teacher" ON public.class_material_files;
DROP POLICY IF EXISTS "class_material_read_student" ON public.class_material_files;
DROP POLICY IF EXISTS "class_material_insert" ON public.class_material_files;
DROP POLICY IF EXISTS "class_material_update" ON public.class_material_files;

-- Re-enable with SAFE policies (using public.profiles, not auth.users)
ALTER TABLE public.class_material_files ENABLE ROW LEVEL SECURITY;

-- SELECT: Teacher can view all materials for their classes
CREATE POLICY "material_read_own_teacher" ON public.class_material_files FOR SELECT
  USING (
    uploaded_by = auth.uid() OR
    class_id IN (
      SELECT c.id FROM public.classes c
      WHERE c.teacher_id = auth.uid()
    )
  );

-- SELECT: Students can view materials for their enrolled classes
CREATE POLICY "material_read_enrolled_student" ON public.class_material_files FOR SELECT
  USING (
    class_id IN (
      SELECT DISTINCT ce.class_id FROM public.class_enrollments ce
      WHERE ce.student_id = auth.uid() AND ce.status = 'active'
    )
  );

-- INSERT: Only teachers can upload materials to their classes
CREATE POLICY "material_insert_teacher" ON public.class_material_files FOR INSERT
  WITH CHECK (
    uploaded_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'teacher' AND
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

-- UPDATE: Only uploader or class teacher can update
CREATE POLICY "material_update_owner" ON public.class_material_files FOR UPDATE
  USING (
    uploaded_by = auth.uid() OR
    class_id IN (SELECT id FROM public.classes WHERE teacher_id = auth.uid())
  );

-- =============================================
-- 7. ENROLLMENT TABLE RLS POLICIES
-- =============================================

ALTER TABLE public.class_enrollments ENABLE ROW LEVEL SECURITY;

-- SELECT: Teacher can see all enrollments for their classes
CREATE POLICY "enrollment_read_teacher" ON public.class_enrollments FOR SELECT
  USING (
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

-- SELECT: Student can see their own enrollments
CREATE POLICY "enrollment_read_student" ON public.class_enrollments FOR SELECT
  USING (student_id = auth.uid());

-- INSERT: Teacher can enroll students
CREATE POLICY "enrollment_insert_teacher" ON public.class_enrollments FOR INSERT
  WITH CHECK (
    enrolled_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'teacher' AND
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

-- UPDATE: Teacher can update enrollments
CREATE POLICY "enrollment_update_teacher" ON public.class_enrollments FOR UPDATE
  USING (
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

-- =============================================
-- 8. ATTENDANCE TABLE RLS POLICIES
-- =============================================

ALTER TABLE public.class_attendance ENABLE ROW LEVEL SECURITY;

-- SELECT: Teacher can view attendance for their classes
CREATE POLICY "attendance_read_teacher" ON public.class_attendance FOR SELECT
  USING (
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

-- SELECT: Student can see their own attendance
CREATE POLICY "attendance_read_student" ON public.class_attendance FOR SELECT
  USING (student_id = auth.uid());

-- INSERT: Teacher can mark attendance
CREATE POLICY "attendance_insert_teacher" ON public.class_attendance FOR INSERT
  WITH CHECK (
    marked_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'teacher' AND
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

-- UPDATE: Teacher can update attendance
CREATE POLICY "attendance_update_teacher" ON public.class_attendance FOR UPDATE
  USING (
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

-- =============================================
-- 9. CLASS SESSIONS TABLE RLS POLICIES
-- =============================================

ALTER TABLE public.class_sessions ENABLE ROW LEVEL SECURITY;

-- SELECT: Teacher can see all sessions for their classes, students see scheduled/live
CREATE POLICY "session_read_teacher" ON public.class_sessions FOR SELECT
  USING (
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY "session_read_student" ON public.class_sessions FOR SELECT
  USING (
    class_id IN (
      SELECT ce.class_id FROM public.class_enrollments ce
      WHERE ce.student_id = auth.uid() AND ce.status = 'active'
    ) AND
    status IN ('scheduled', 'live', 'completed')
  );

-- INSERT: Teacher can create sessions for their classes
CREATE POLICY "session_insert_teacher" ON public.class_sessions FOR INSERT
  WITH CHECK (
    created_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'teacher' AND
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

-- UPDATE: Teacher can update their sessions
CREATE POLICY "session_update_teacher" ON public.class_sessions FOR UPDATE
  USING (
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

-- =============================================
-- 10. SESSION PARTICIPANTS TABLE RLS POLICIES
-- =============================================

ALTER TABLE public.class_session_participants ENABLE ROW LEVEL SECURITY;

-- SELECT: Teacher and participants can see participation
CREATE POLICY "participant_read_teacher" ON public.class_session_participants FOR SELECT
  USING (
    session_id IN (
      SELECT id FROM public.class_sessions cs
      WHERE cs.class_id IN (
        SELECT id FROM public.classes WHERE teacher_id = auth.uid()
      )
    )
  );

CREATE POLICY "participant_read_student" ON public.class_session_participants FOR SELECT
  USING (student_id = auth.uid());

-- INSERT: Students can join sessions, teachers can add participants
CREATE POLICY "participant_insert_self" ON public.class_session_participants FOR INSERT
  WITH CHECK (student_id = auth.uid());

CREATE POLICY "participant_insert_teacher" ON public.class_session_participants FOR INSERT
  WITH CHECK (
    session_id IN (
      SELECT id FROM public.class_sessions cs
      WHERE cs.created_by = auth.uid()
    )
  );

-- =============================================
-- 11. GRANT TABLE PERMISSIONS
-- =============================================

GRANT SELECT, INSERT, UPDATE ON public.class_material_files TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.class_enrollments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.class_attendance TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.class_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.class_session_participants TO authenticated;

-- =============================================
-- 12. POPULATE SCHOOL_ID FOR EXISTING CLASS_MATERIAL_FILES
-- =============================================

UPDATE public.class_material_files cmf
SET school_id = c.school_id
FROM public.classes c
WHERE cmf.class_id = c.id AND cmf.school_id IS NULL;

-- =============================================
-- 13. POST-MIGRATION ACTIONS
-- =============================================

-- Clear Supabase schema cache:
-- Dashboard → Settings → Database → Schema Cache → Clear Cache

-- Verify fixes:
-- 1. Teachers can now upload materials without RLS errors
-- 2. Students appear in class after teacher enrollment
-- 3. Teachers can mark attendance for enrolled students
-- 4. Teachers can create and manage online class sessions
-- 5. All RLS policies use public.profiles (safe from auth.users permission errors)
