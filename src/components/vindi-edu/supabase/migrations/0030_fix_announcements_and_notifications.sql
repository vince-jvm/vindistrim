-- Fix RLS Policies and Add Attendance Notification System
-- Run this in Supabase SQL Editor

-- =============================================
-- 1. ADD school_id TO PROFILES TABLE
-- =============================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS school_id UUID REFERENCES public.schools(id) ON DELETE SET NULL;

-- =============================================
-- 1b. ADD FOREIGN KEY TO ANNOUNCEMENTS_EXTENDED
-- =============================================
-- Ensure posted_by references profiles table
DO $$ 
BEGIN
  BEGIN
    ALTER TABLE public.announcements_extended 
    ADD CONSTRAINT fk_announcements_extended_posted_by 
    FOREIGN KEY (posted_by) REFERENCES public.profiles(id) ON DELETE CASCADE;
  EXCEPTION WHEN duplicate_object THEN
    -- Constraint already exists, that's fine
    NULL;
  END;
END $$;

-- Add school_id column if missing
ALTER TABLE public.announcements_extended ADD COLUMN IF NOT EXISTS school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE;

-- Create index for school_id lookups
CREATE INDEX IF NOT EXISTS idx_announcements_extended_school_id ON public.announcements_extended(school_id);

-- =============================================
-- 2. FIX ANNOUNCEMENTS RLS POLICY
-- =============================================
DROP POLICY IF EXISTS "Announcements are viewable by school members" ON public.announcements_extended;
DROP POLICY IF EXISTS "Only admins can create announcements" ON public.announcements_extended;

CREATE POLICY "Announcements are viewable by school members"
  ON public.announcements_extended FOR SELECT
  USING (
    school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
    school_id IS NOT NULL
  );

CREATE POLICY "Only admins can create announcements"
  ON public.announcements_extended FOR INSERT
  WITH CHECK (
    posted_by = auth.uid() AND 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

CREATE POLICY "Admins can update their announcements"
  ON public.announcements_extended FOR UPDATE
  USING (
    posted_by = auth.uid() AND 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

CREATE POLICY "Admins can delete their announcements"
  ON public.announcements_extended FOR DELETE
  USING (
    posted_by = auth.uid() AND 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- =============================================
-- 3. CREATE ATTENDANCE NOTIFICATIONS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.attendance_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'late', 'excused')),
  sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.attendance_notifications
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS read BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- =============================================
-- 4. ENABLE RLS ON ATTENDANCE NOTIFICATIONS
-- =============================================
ALTER TABLE public.attendance_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parents can view their child's notifications" ON public.attendance_notifications;
DROP POLICY IF EXISTS "System can insert attendance notifications" ON public.attendance_notifications;
DROP POLICY IF EXISTS "Recipients can update read status" ON public.attendance_notifications;

CREATE POLICY "Parents can view their child's notifications"
  ON public.attendance_notifications FOR SELECT
  USING (
    parent_id = auth.uid() OR
    student_id = auth.uid() OR
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

CREATE POLICY "System can insert attendance notifications"
  ON public.attendance_notifications FOR INSERT
  WITH CHECK (TRUE);

CREATE POLICY "Recipients can update read status"
  ON public.attendance_notifications FOR UPDATE
  USING (
    parent_id = auth.uid() OR
    student_id = auth.uid()
  );

-- =============================================
-- 5. CREATE INDEXES
-- =============================================
CREATE INDEX IF NOT EXISTS idx_attendance_notifications_parent ON public.attendance_notifications(parent_id);
CREATE INDEX IF NOT EXISTS idx_attendance_notifications_student ON public.attendance_notifications(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_notifications_class ON public.attendance_notifications(class_id);
CREATE INDEX IF NOT EXISTS idx_attendance_notifications_sent_at ON public.attendance_notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_school_id ON public.profiles(school_id);

-- =============================================
-- 6. UPDATE PROFILES WITH SCHOOL_ID FUNCTION
-- =============================================
-- This function updates profiles with school_id when admin creates school
CREATE OR REPLACE FUNCTION public.update_admin_profile_school_id()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.profiles 
  SET school_id = NEW.id 
  WHERE id = NEW.admin_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_admin_profile_school ON public.schools;
CREATE TRIGGER trigger_update_admin_profile_school
  AFTER INSERT ON public.schools
  FOR EACH ROW
  EXECUTE FUNCTION update_admin_profile_school_id();

-- =============================================
-- 7. UPDATE PROFILES WHEN STUDENTS/TEACHERS JOIN SCHOOL
-- =============================================
CREATE OR REPLACE FUNCTION public.update_profile_school_id_on_enrollment()
RETURNS TRIGGER AS $$
DECLARE
  school_id_val UUID;
BEGIN
  SELECT school_id INTO school_id_val FROM public.classes WHERE id = NEW.class_id;
  
  UPDATE public.profiles 
  SET school_id = school_id_val 
  WHERE id = NEW.student_id AND school_id IS NULL;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_student_school_id ON public.class_enrollments;
CREATE TRIGGER trigger_update_student_school_id
  AFTER INSERT ON public.class_enrollments
  FOR EACH ROW
  EXECUTE FUNCTION update_profile_school_id_on_enrollment();

-- =============================================
-- 8. FUNCTION: CREATE ATTENDANCE NOTIFICATION FOR PARENTS
-- =============================================
CREATE OR REPLACE FUNCTION public.notify_parents_of_attendance()
RETURNS TRIGGER AS $$
DECLARE
  parent_record RECORD;
  class_school_id UUID;
BEGIN
  -- Get school_id from class
  SELECT school_id INTO class_school_id FROM public.classes WHERE id = NEW.class_id;
  
  -- Find all parents linked to this student
  FOR parent_record IN 
    SELECT parent_id FROM public.student_parents 
    WHERE student_id = NEW.student_id AND is_primary_contact = true
  LOOP
    -- Create notification record
    INSERT INTO public.attendance_notifications 
    (school_id, class_id, student_id, parent_id, attendance_date, status)
    VALUES 
    (class_school_id, NEW.class_id, NEW.student_id, parent_record.parent_id, NEW.attendance_date, NEW.status);
  END LOOP;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_notify_parents_attendance ON public.attendance;
CREATE TRIGGER trigger_notify_parents_attendance
  AFTER INSERT OR UPDATE ON public.attendance
  FOR EACH ROW
  EXECUTE FUNCTION notify_parents_of_attendance();

-- Grant necessary permissions
GRANT EXECUTE ON FUNCTION public.update_admin_profile_school_id TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_profile_school_id_on_enrollment TO authenticated;
GRANT EXECUTE ON FUNCTION public.notify_parents_of_attendance TO authenticated;

-- =============================================
-- 9. REFRESH SCHEMA CACHE & VERIFY RELATIONSHIPS
-- =============================================
-- Note: After running this migration, go to Supabase Dashboard:
-- Settings → Database → Schema Cache → Clear Cache (if available)
-- 
-- This ensures Supabase recognizes the new relationships:
-- - announcements_extended.posted_by → profiles.id
-- - announcements_extended.school_id → schools.id
-- - attendance_notifications relationships

-- Verify foreign keys exist:
-- SELECT constraint_name, table_name, column_name
-- FROM information_schema.key_column_usage
-- WHERE table_name IN ('announcements_extended', 'attendance_notifications');

