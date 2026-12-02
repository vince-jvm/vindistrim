-- Combined pending Supabase migrations for manual execution
-- Order: 0030_fix_announcements_and_notifications.sql
--        0031_digital_library_tv_channels_and_fees.sql
--        0032_fix_rls_announcements_invitations.sql
--        0033_teacher_join_requests_and_channel_assignments.sql
--        0034_fix_school_tv_channels_rls.sql
--        0035_remove_auth_users_access.sql
--        0036_student_enrollment_attendance_classes.sql
--        0037_social_and_store_payments.sql
--        0038_school_fee_payment_details.sql
--        0039_add_admin_id_to_schools.sql

-- =============================================
-- 0030_fix_announcements_and_notifications.sql
-- =============================================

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


-- =============================================
-- 0031_digital_library_tv_channels_and_fees.sql
-- =============================================

-- DIGITAL LIBRARY WITH TV CHANNELS & SCHOOL FEES
-- Run this migration after: 0030_fix_announcements_and_notifications.sql
-- =============================================

-- =============================================
-- 1. CREATE SCHOOL TV CHANNELS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.school_tv_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  channel_name TEXT NOT NULL,
  channel_description TEXT,
  channel_url TEXT NOT NULL UNIQUE,
  thumbnail_url TEXT,
  category TEXT DEFAULT 'general' CHECK (category IN ('general', 'science', 'mathematics', 'languages', 'arts', 'sports', 'assembly', 'other')),
  is_live BOOLEAN DEFAULT FALSE,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_channel_per_school UNIQUE(school_id, channel_name)
);

-- =============================================
-- 2. CREATE SCHOOL FEES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.school_fees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  term TEXT NOT NULL,
  amount_due NUMERIC(10,2) NOT NULL,
  due_date DATE NOT NULL,
  academic_year INTEGER NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_fee_per_term UNIQUE(school_id, term, academic_year)
);

-- =============================================
-- 3. CREATE STUDENT FEE PAYMENTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.student_fee_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  school_fee_id UUID NOT NULL REFERENCES public.school_fees(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount_paid NUMERIC(10,2) NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('bank_transfer', 'mobile_money', 'card', 'cash', 'cheque')),
  transaction_id TEXT UNIQUE,
  payment_reference TEXT,
  payment_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'cancelled')),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- 4. CREATE TV CHANNEL TRACKING TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.tv_channel_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES public.school_tv_channels(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  watch_duration_seconds INTEGER DEFAULT 0
);

-- =============================================
-- 5. CREATE INDEXES FOR PERFORMANCE
-- =============================================
CREATE INDEX IF NOT EXISTS idx_school_tv_channels_school_id ON public.school_tv_channels(school_id);
CREATE INDEX IF NOT EXISTS idx_school_tv_channels_status ON public.school_tv_channels(school_id, status);
CREATE INDEX IF NOT EXISTS idx_school_fees_school_id ON public.school_fees(school_id);
CREATE INDEX IF NOT EXISTS idx_school_fees_term ON public.school_fees(school_id, academic_year);
CREATE INDEX IF NOT EXISTS idx_student_fee_payments_student_id ON public.student_fee_payments(student_id);
CREATE INDEX IF NOT EXISTS idx_student_fee_payments_parent_id ON public.student_fee_payments(parent_id);
CREATE INDEX IF NOT EXISTS idx_student_fee_payments_payment_date ON public.student_fee_payments(payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_tv_channel_views_channel_id ON public.tv_channel_views(channel_id);
CREATE INDEX IF NOT EXISTS idx_tv_channel_views_student_id ON public.tv_channel_views(student_id);

-- =============================================
-- 6. ENABLE RLS POLICIES
-- =============================================
ALTER TABLE public.school_tv_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_fees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_fee_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tv_channel_views ENABLE ROW LEVEL SECURITY;

-- =============================================
-- 7. TV CHANNELS RLS POLICIES
-- =============================================
DROP POLICY IF EXISTS "View school TV channels" ON public.school_tv_channels;
DROP POLICY IF EXISTS "Admins can create TV channels" ON public.school_tv_channels;
DROP POLICY IF EXISTS "Admins can update TV channels" ON public.school_tv_channels;

-- Anyone in school can view active TV channels
CREATE POLICY "View school TV channels"
  ON public.school_tv_channels FOR SELECT
  USING (
    school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
    status = 'active'
  );

-- Only admin can create TV channels
CREATE POLICY "Admins can create TV channels"
  ON public.school_tv_channels FOR INSERT
  WITH CHECK (
    school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' AND
    created_by = auth.uid()
  );

-- Only admin can update TV channels
CREATE POLICY "Admins can update TV channels"
  ON public.school_tv_channels FOR UPDATE
  USING (
    school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' AND
    created_by = auth.uid()
  );

-- =============================================
-- 8. SCHOOL FEES RLS POLICIES
-- =============================================
DROP POLICY IF EXISTS "Admins can view school fees" ON public.school_fees;
DROP POLICY IF EXISTS "Admins can create school fees" ON public.school_fees;
DROP POLICY IF EXISTS "Admins can update school fees" ON public.school_fees;

-- Admin can view all fees
CREATE POLICY "Admins can view school fees"
  ON public.school_fees FOR SELECT
  USING (
    school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- Only admin can create fees
CREATE POLICY "Admins can create school fees"
  ON public.school_fees FOR INSERT
  WITH CHECK (
    school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- Only admin can update fees
CREATE POLICY "Admins can update school fees"
  ON public.school_fees FOR UPDATE
  USING (
    school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- =============================================
-- 9. STUDENT FEE PAYMENTS RLS POLICIES
-- =============================================
DROP POLICY IF EXISTS "Parents can view child fee payments" ON public.student_fee_payments;
DROP POLICY IF EXISTS "Parents can make fee payments" ON public.student_fee_payments;

-- Parents can view their child's payments
CREATE POLICY "Parents can view child fee payments"
  ON public.student_fee_payments FOR SELECT
  USING (
    parent_id = auth.uid() OR
    student_id = auth.uid() OR
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- Parents can create payment records
CREATE POLICY "Parents can make fee payments"
  ON public.student_fee_payments FOR INSERT
  WITH CHECK (
    parent_id = auth.uid() OR
    student_id = auth.uid()
  );

-- =============================================
-- 10. TV CHANNEL VIEWS RLS POLICIES
-- =============================================
DROP POLICY IF EXISTS "Students can track TV channel views" ON public.tv_channel_views;
DROP POLICY IF EXISTS "Students can view own channel history" ON public.tv_channel_views;

-- Students can log their own views
CREATE POLICY "Students can track TV channel views"
  ON public.tv_channel_views FOR INSERT
  WITH CHECK (
    student_id = auth.uid()
  );

-- Students can view their own view history
CREATE POLICY "Students can view own channel history"
  ON public.tv_channel_views FOR SELECT
  USING (
    student_id = auth.uid() OR
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- =============================================
-- 11. HELPER FUNCTIONS
-- =============================================

-- Get student's fee balance
CREATE OR REPLACE FUNCTION public.get_student_fee_balance(
  p_student_id UUID,
  p_school_fee_id UUID
)
RETURNS NUMERIC AS $$
DECLARE
  v_fee_amount NUMERIC;
  v_paid_amount NUMERIC;
BEGIN
  -- Get fee amount
  SELECT amount_due INTO v_fee_amount
  FROM public.school_fees
  WHERE id = p_school_fee_id;
  
  -- Get total paid
  SELECT COALESCE(SUM(amount_paid), 0) INTO v_paid_amount
  FROM public.student_fee_payments
  WHERE student_id = p_student_id 
    AND school_fee_id = p_school_fee_id
    AND status = 'completed';
  
  RETURN v_fee_amount - v_paid_amount;
END;
$$ LANGUAGE plpgsql;

-- Get all active school fees for a school
CREATE OR REPLACE FUNCTION public.get_active_school_fees(p_school_id UUID)
RETURNS TABLE (
  id UUID,
  term TEXT,
  amount_due NUMERIC,
  due_date DATE,
  academic_year INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    sf.id,
    sf.term,
    sf.amount_due,
    sf.due_date,
    sf.academic_year
  FROM public.school_fees sf
  WHERE sf.school_id = p_school_id
    AND sf.status = 'active'
    AND sf.academic_year = EXTRACT(YEAR FROM NOW())::INTEGER
  ORDER BY sf.due_date;
END;
$$ LANGUAGE plpgsql;

-- Grant function permissions
GRANT EXECUTE ON FUNCTION public.get_student_fee_balance TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_active_school_fees TO authenticated;

-- =============================================
-- 0032_fix_rls_announcements_invitations.sql
-- =============================================

-- Fix RLS Policies for Announcements and Invitations
-- This migration cleans up conflicting policies and ensures proper access

-- =============================================
-- 1. FIX ANNOUNCEMENTS_EXTENDED RLS POLICIES
-- =============================================
-- Drop all existing policies to avoid conflicts
DROP POLICY IF EXISTS "Announcements are viewable by school members" ON public.announcements_extended;
DROP POLICY IF EXISTS "Only admins can create announcements" ON public.announcements_extended;
DROP POLICY IF EXISTS "Admins can update their announcements" ON public.announcements_extended;
DROP POLICY IF EXISTS "Admins can delete their announcements" ON public.announcements_extended;
DROP POLICY IF EXISTS "announcements_select_by_school_members" ON public.announcements_extended;
DROP POLICY IF EXISTS "announcements_insert_by_admin" ON public.announcements_extended;
DROP POLICY IF EXISTS "announcements_update_by_poster" ON public.announcements_extended;
DROP POLICY IF EXISTS "announcements_delete_by_poster" ON public.announcements_extended;

-- Recreate with clear, working policies
-- SELECT: School members can view announcements in their school
CREATE POLICY "announcements_select_by_school_members"
  ON public.announcements_extended FOR SELECT
  USING (
    school_id IN (SELECT school_id FROM public.profiles WHERE id = auth.uid() AND school_id IS NOT NULL)
  );

-- INSERT: Only school admins can create announcements
CREATE POLICY "announcements_insert_by_admin"
  ON public.announcements_extended FOR INSERT
  WITH CHECK (
    posted_by = auth.uid() AND
    school_id = (SELECT COALESCE(school_id, NULL) FROM public.profiles WHERE id = auth.uid()) AND
    school_id IS NOT NULL AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- UPDATE: Only the poster (admin) can update their announcements
CREATE POLICY "announcements_update_by_poster"
  ON public.announcements_extended FOR UPDATE
  USING (
    posted_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- DELETE: Only the poster (admin) can delete their announcements
CREATE POLICY "announcements_delete_by_poster"
  ON public.announcements_extended FOR DELETE
  USING (
    posted_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- =============================================
-- 2. FIX INVITATIONS RLS POLICIES
-- =============================================
DO $$
BEGIN
  IF to_regclass('public.invitations') IS NOT NULL THEN
    -- Drop all existing policies
    DROP POLICY IF EXISTS "Admins can create invitations" ON public.invitations;
    DROP POLICY IF EXISTS "Users can view invitations sent to them" ON public.invitations;

    -- Recreate with clear, working policies
    -- SELECT: Users can view invitations sent to them, Admins can view all invitations in their school
    CREATE POLICY "invitations_select_for_recipient"
      ON public.invitations FOR SELECT
      USING (
        email = (SELECT email FROM public.profiles WHERE id = auth.uid()) OR
        (
          school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
          (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' AND
          (SELECT school_id FROM public.profiles WHERE id = auth.uid()) IS NOT NULL
        )
      );

    -- INSERT: Only school admins can create invitations
    CREATE POLICY "invitations_insert_by_admin"
      ON public.invitations FOR INSERT
      WITH CHECK (
        invited_by = auth.uid() AND
        school_id = (SELECT COALESCE(school_id, NULL) FROM public.profiles WHERE id = auth.uid()) AND
        school_id IS NOT NULL AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );

    -- UPDATE: Admins can update invitations in their school
    CREATE POLICY "invitations_update_by_admin"
      ON public.invitations FOR UPDATE
      USING (
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );
  END IF;
END $$;

-- =============================================
-- 3. VERIFY SCHOOL_ID IS SET ON PROFILES
-- =============================================
-- This function ensures admin users have school_id set when they log in
-- (This is also handled by AuthContext, but having it in DB adds safety)
CREATE OR REPLACE FUNCTION public.ensure_admin_school_id()
RETURNS TRIGGER AS $$
BEGIN
  -- If this is an admin profile and school_id is null, try to set it
  IF NEW.role = 'admin' AND NEW.school_id IS NULL THEN
    SELECT id INTO NEW.school_id FROM public.schools WHERE admin_id = NEW.id LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_ensure_admin_school_id ON public.profiles;
CREATE TRIGGER trigger_ensure_admin_school_id
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION ensure_admin_school_id();

GRANT EXECUTE ON FUNCTION public.ensure_admin_school_id TO authenticated;

-- =============================================
-- 4. NOTES FOR IMPLEMENTATION
-- =============================================
-- After running this migration in Supabase:
-- 1. Go to Settings → Database → Schema Cache → Clear Cache (if available)
-- 2. Test creating an announcement - should now work for admins
-- 3. Test inviting a teacher/parent - should now work for admins
-- 4. If still getting errors, verify that the admin's profile has school_id set
--    by running: SELECT id, email, role, school_id FROM public.profiles 
--                WHERE role = 'admin' LIMIT 1;


-- =============================================
-- 0033_teacher_join_requests_and_channel_assignments.sql
-- =============================================

-- Teacher Join Request System & Channel Assignment
-- Run this in Supabase SQL Editor

-- =============================================
-- 1. CREATE TEACHER JOIN REQUESTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.teacher_join_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  teacher_email VARCHAR(255) NOT NULL,
  teacher_name VARCHAR(255) NOT NULL,
  subjects TEXT,
  bio TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMP WITH TIME ZONE,
  rejected_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(school_id, teacher_email)
);

-- =============================================
-- 2. CREATE CHANNEL CLASS ASSIGNMENTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.channel_class_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES public.school_tv_channels(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  assigned_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(channel_id, class_id)
);

-- =============================================
-- 3. ENABLE RLS ON BOTH TABLES
-- =============================================
ALTER TABLE public.teacher_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_class_assignments ENABLE ROW LEVEL SECURITY;

-- =============================================
-- 4. RLS POLICIES FOR TEACHER JOIN REQUESTS
-- =============================================

-- Admins can view all join requests for their school
CREATE POLICY "Admin view join requests"
  ON public.teacher_join_requests FOR SELECT
  USING (
    school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- Teachers can view their own request
CREATE POLICY "Teacher view own request"
  ON public.teacher_join_requests FOR SELECT
  USING (
    teacher_email = (SELECT email FROM public.profiles WHERE id = auth.uid())
  );

-- Any user can create a join request
CREATE POLICY "Anyone can create join request"
  ON public.teacher_join_requests FOR INSERT
  WITH CHECK (TRUE);

-- Admins can update requests (approve/reject)
CREATE POLICY "Admin update join requests"
  ON public.teacher_join_requests FOR UPDATE
  USING (
    school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- Admins can delete rejected requests
CREATE POLICY "Admin delete join requests"
  ON public.teacher_join_requests FOR DELETE
  USING (
    school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- =============================================
-- 5. RLS POLICIES FOR CHANNEL CLASS ASSIGNMENTS
-- =============================================

-- Admins can manage assignments
CREATE POLICY "Admin manage assignments"
  ON public.channel_class_assignments FOR ALL
  USING (
    (SELECT school_id FROM public.school_tv_channels WHERE id = channel_id) =
    (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- Teachers can view assignments for their classes
CREATE POLICY "Teacher view assignments"
  ON public.channel_class_assignments FOR SELECT
  USING (
    class_id IN (
      SELECT id FROM public.classes 
      WHERE teacher_id = auth.uid()
    )
  );

-- =============================================
-- 6. CREATE INDEXES FOR PERFORMANCE
-- =============================================
CREATE INDEX IF NOT EXISTS idx_teacher_join_requests_school_id ON public.teacher_join_requests(school_id);
CREATE INDEX IF NOT EXISTS idx_teacher_join_requests_status ON public.teacher_join_requests(status);
CREATE INDEX IF NOT EXISTS idx_teacher_join_requests_email ON public.teacher_join_requests(teacher_email);
CREATE INDEX IF NOT EXISTS idx_channel_class_assignments_channel_id ON public.channel_class_assignments(channel_id);
CREATE INDEX IF NOT EXISTS idx_channel_class_assignments_class_id ON public.channel_class_assignments(class_id);

-- =============================================
-- 7. FUNCTION TO AUTO-PROMOTE TEACHER ON APPROVAL
-- =============================================
CREATE OR REPLACE FUNCTION public.approve_teacher_join_request()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'approved' AND OLD.status = 'pending' THEN
    -- Check if teacher profile exists
    IF EXISTS (SELECT 1 FROM public.profiles WHERE email = NEW.teacher_email) THEN
      -- Update existing profile to teacher role
      UPDATE public.profiles 
      SET role = 'teacher', school_id = NEW.school_id 
      WHERE email = NEW.teacher_email;
    ELSE
      -- A new profile will be created when the teacher signs up with invitation
      -- For now, just log the approval
      NULL;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_approve_teacher_join ON public.teacher_join_requests;
CREATE TRIGGER trigger_approve_teacher_join
  AFTER UPDATE ON public.teacher_join_requests
  FOR EACH ROW
  EXECUTE FUNCTION approve_teacher_join_request();

-- =============================================
-- 8. GRANT PERMISSIONS
-- =============================================
GRANT SELECT ON public.teacher_join_requests TO authenticated;
GRANT INSERT ON public.teacher_join_requests TO authenticated;
GRANT UPDATE ON public.teacher_join_requests TO authenticated;
GRANT DELETE ON public.teacher_join_requests TO authenticated;
GRANT SELECT ON public.channel_class_assignments TO authenticated;
GRANT INSERT ON public.channel_class_assignments TO authenticated;
GRANT UPDATE ON public.channel_class_assignments TO authenticated;
GRANT DELETE ON public.channel_class_assignments TO authenticated;

-- =============================================
-- 9. NOTES FOR IMPLEMENTATION
-- =============================================
-- After running this migration:
-- 1. Go to Supabase Dashboard → Settings → Database → Schema Cache → Clear Cache
-- 2. Teacher Signup: Display school selection dropdown, capture subjects/bio
-- 3. Create join request with status 'pending'
-- 4. School Admin Dashboard: Show pending join requests
-- 5. Admin clicks "Approve" → Status changes to 'approved'
-- 6. Teacher can now access classes for that school
-- 7. Admin can assign channels to classes
-- 8. Teachers automatically see channels for their classes


-- =============================================
-- 0034_fix_school_tv_channels_rls.sql
-- =============================================

-- Fix RLS Policies for school_tv_channels and school_fees
-- Ensures NULL-safe comparisons for profile.school_id

-- =============================================
-- 1. FIX SCHOOL_TV_CHANNELS RLS POLICIES
-- =============================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'school_tv_channels'
  ) THEN
    -- Drop existing policies
    DROP POLICY IF EXISTS "View school TV channels" ON public.school_tv_channels;
    DROP POLICY IF EXISTS "Admins can create TV channels" ON public.school_tv_channels;
    DROP POLICY IF EXISTS "Admins can update TV channels" ON public.school_tv_channels;

    -- Recreate with NULL-safe policies
    -- SELECT: School members can view active TV channels
    CREATE POLICY "View school TV channels"
      ON public.school_tv_channels FOR SELECT
      USING (
        school_id IS NOT NULL AND
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        status = 'active'
      );

    -- INSERT: Only school admins can create TV channels
    CREATE POLICY "Admins can create TV channels"
      ON public.school_tv_channels FOR INSERT
      WITH CHECK (
        school_id IS NOT NULL AND
        school_id = (SELECT COALESCE(school_id, NULL) FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' AND
        created_by = auth.uid()
      );

    -- UPDATE: Only school admins can update TV channels
    CREATE POLICY "Admins can update TV channels"
      ON public.school_tv_channels FOR UPDATE
      USING (
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );

    -- DELETE: Only school admins can delete TV channels
    CREATE POLICY "Admins can delete TV channels"
      ON public.school_tv_channels FOR DELETE
      USING (
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );
  END IF;
END;
$$;

-- =============================================
-- 2. FIX SCHOOL_FEES RLS POLICIES
-- =============================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'school_fees'
  ) THEN
    -- Drop existing policies
    DROP POLICY IF EXISTS "Admins can view school fees" ON public.school_fees;
    DROP POLICY IF EXISTS "Admins can create school fees" ON public.school_fees;
    DROP POLICY IF EXISTS "Admins can update school fees" ON public.school_fees;

    -- Recreate with NULL-safe policies
    -- SELECT: Only school admins can view fees
    CREATE POLICY "Admins can view school fees"
      ON public.school_fees FOR SELECT
      USING (
        school_id IS NOT NULL AND
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );

    -- INSERT: Only school admins can create fees
    CREATE POLICY "Admins can create school fees"
      ON public.school_fees FOR INSERT
      WITH CHECK (
        school_id IS NOT NULL AND
        school_id = (SELECT COALESCE(school_id, NULL) FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );

    -- UPDATE: Only school admins can update fees
    CREATE POLICY "Admins can update school fees"
      ON public.school_fees FOR UPDATE
      USING (
        school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid()) AND
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );
  END IF;
END;
$$;

-- =============================================
-- 3. ENSURE PROFILE SCHOOL_ID IS SET FOR ADMINS
-- =============================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'school_id'
  ) THEN
    -- Create or replace function to ensure admin has school_id
    CREATE OR REPLACE FUNCTION public.ensure_admin_school_id()
    RETURNS TRIGGER AS $ensure_admin$
    BEGIN
      -- If this is an admin profile and school_id is null, try to find their school
      IF NEW.role = 'admin' AND NEW.school_id IS NULL THEN
        SELECT id INTO NEW.school_id FROM public.schools WHERE admin_id = NEW.id LIMIT 1;
      END IF;
      RETURN NEW;
    END;
    $ensure_admin$ LANGUAGE plpgsql;

    -- Drop existing trigger if it exists
    DROP TRIGGER IF EXISTS trigger_ensure_admin_school_id ON public.profiles;

    -- Create trigger to auto-set school_id on profile update
    CREATE TRIGGER trigger_ensure_admin_school_id
      BEFORE UPDATE ON public.profiles
      FOR EACH ROW
      WHEN (NEW.role = 'admin' AND NEW.school_id IS NULL)
      EXECUTE FUNCTION ensure_admin_school_id();
  END IF;
END;
$$;

-- =============================================
-- 4. FIX ANY PROBLEMATIC TRIGGERS
-- =============================================

-- Drop any triggers that might be accessing auth.users directly
DROP TRIGGER IF EXISTS on_auth_user_profile_created ON auth.users CASCADE;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;
DROP FUNCTION IF EXISTS public.handle_new_profile() CASCADE;

-- =============================================
-- 5. DROP CONFLICTING POLICIES IF THEY EXIST
-- =============================================

-- These policies might exist from earlier migrations and could be problematic
DROP POLICY IF EXISTS "Users can register profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view school profiles" ON public.profiles;

-- =============================================
-- 6. CREATE SAFE PROFILE RLS POLICIES
-- =============================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view school profiles" ON public.profiles;

-- Users can view their own profile
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (id = auth.uid());

-- Users can update their own profile
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid());

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'school_id'
  ) THEN
    -- Admins can view all profiles in their school
    DROP POLICY IF EXISTS "Admins can view school profiles" ON public.profiles;
    CREATE POLICY "Admins can view school profiles"
      ON public.profiles FOR SELECT
      USING (
        school_id IN (SELECT school_id FROM public.profiles WHERE id = auth.uid()) OR
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
      );
  END IF;
END;
$$;

-- =============================================
-- 7. ENSURE PROFILE EXISTS ON INSERT (without accessing auth.users)
-- =============================================

-- Create a safe function that creates profile from JWT claims instead of auth.users
CREATE OR REPLACE FUNCTION public.create_profile_from_jwt()
RETURNS void AS $$
DECLARE
  v_user_id UUID;
  v_email TEXT;
BEGIN
  v_user_id := auth.uid();
  v_email := auth.jwt()->>'email';
  
  IF v_user_id IS NOT NULL AND v_email IS NOT NULL THEN
    INSERT INTO public.profiles (id, email, role)
    VALUES (v_user_id, v_email, 'student')
    ON CONFLICT (id) DO NOTHING;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.create_profile_from_jwt TO authenticated;

-- =============================================
-- 8. NOTES
-- =============================================
-- After running this migration:
-- 1. Go to Supabase Dashboard → Settings → Database → Schema Cache → Clear Cache
-- 2. If you still see "permission denied" errors:
--    - Check browser console for specific error message


-- =============================================
-- 0036_student_enrollment_attendance_classes.sql
-- =============================================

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
  enrolled_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  status VARCHAR(50) NOT NULL DEFAULT 'active',
  enrollment_date TIMESTAMP DEFAULT NOW(),
  dropped_date TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_enrollment UNIQUE(class_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_class_enrollments_class_id ON public.class_enrollments(class_id);
CREATE INDEX IF NOT EXISTS idx_class_enrollments_student_id ON public.class_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_class_enrollments_status ON public.class_enrollments(status);

-- Ensure class_enrollments has the expected enrolled_by column before RLS policies
ALTER TABLE IF EXISTS public.class_enrollments
  ADD COLUMN IF NOT EXISTS enrolled_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT;

-- =============================================
-- 3. CREATE ATTENDANCE/REGISTER TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.class_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'present',
  marked_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_attendance UNIQUE(class_id, student_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_class_attendance_class_id ON public.class_attendance(class_id);
CREATE INDEX IF NOT EXISTS idx_class_attendance_student_id ON public.class_attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_class_attendance_date ON public.class_attendance(attendance_date);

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
  status VARCHAR(50) NOT NULL DEFAULT 'scheduled',
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  room_id VARCHAR(255),
  join_url TEXT,
  recording_url TEXT,
  max_participants INT DEFAULT 50,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_class_sessions_class_id ON public.class_sessions(class_id);
CREATE INDEX IF NOT EXISTS idx_class_sessions_status ON public.class_sessions(status);
CREATE INDEX IF NOT EXISTS idx_class_sessions_scheduled_start ON public.class_sessions(scheduled_start);

-- =============================================
-- 5. CREATE SESSION PARTICIPANTS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.class_session_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.class_sessions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at TIMESTAMP,
  left_at TIMESTAMP,
  participation_status VARCHAR(50) DEFAULT 'invited',
  created_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_participant UNIQUE(session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_session_participants_session_id ON public.class_session_participants(session_id);
CREATE INDEX IF NOT EXISTS idx_session_participants_student_id ON public.class_session_participants(student_id);

-- =============================================
-- 6. DISABLE & RECREATE RLS POLICIES (CLEAN SLATE)
-- =============================================

ALTER TABLE IF EXISTS public.class_material_files DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "class_material_read_teacher" ON public.class_material_files;
DROP POLICY IF EXISTS "class_material_read_student" ON public.class_material_files;
DROP POLICY IF EXISTS "class_material_insert" ON public.class_material_files;
DROP POLICY IF EXISTS "class_material_update" ON public.class_material_files;

ALTER TABLE IF EXISTS public.class_material_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "material_read_own_teacher" ON public.class_material_files FOR SELECT
  USING (
    uploaded_by = auth.uid() OR
    class_id IN (
      SELECT c.id FROM public.classes c
      WHERE c.teacher_id = auth.uid()
    )
  );

CREATE POLICY "material_read_enrolled_student" ON public.class_material_files FOR SELECT
  USING (
    class_id IN (
      SELECT DISTINCT ce.class_id FROM public.class_enrollments ce
      WHERE ce.student_id = auth.uid() AND ce.status = 'active'
    )
  );

CREATE POLICY "material_insert_teacher" ON public.class_material_files FOR INSERT
  WITH CHECK (
    uploaded_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'teacher' AND
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY "material_update_owner" ON public.class_material_files FOR UPDATE
  USING (
    uploaded_by = auth.uid() OR
    class_id IN (SELECT id FROM public.classes WHERE teacher_id = auth.uid())
  );

ALTER TABLE IF EXISTS public.class_enrollments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "enrollment_read_teacher" ON public.class_enrollments;
DROP POLICY IF EXISTS "enrollment_read_student" ON public.class_enrollments;
DROP POLICY IF EXISTS "enrollment_insert_teacher" ON public.class_enrollments;
DROP POLICY IF EXISTS "enrollment_update_teacher" ON public.class_enrollments;

CREATE POLICY "enrollment_read_teacher" ON public.class_enrollments FOR SELECT
  USING (
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY "enrollment_read_student" ON public.class_enrollments FOR SELECT
  USING (student_id = auth.uid());

CREATE POLICY "enrollment_insert_teacher" ON public.class_enrollments FOR INSERT
  WITH CHECK (
    enrolled_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'teacher' AND
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY "enrollment_update_teacher" ON public.class_enrollments FOR UPDATE
  USING (
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

ALTER TABLE public.class_attendance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "attendance_read_teacher" ON public.class_attendance;
DROP POLICY IF EXISTS "attendance_read_student" ON public.class_attendance;
DROP POLICY IF EXISTS "attendance_insert_teacher" ON public.class_attendance;
DROP POLICY IF EXISTS "attendance_update_teacher" ON public.class_attendance;

CREATE POLICY "attendance_read_teacher" ON public.class_attendance FOR SELECT
  USING (
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY "attendance_read_student" ON public.class_attendance FOR SELECT
  USING (student_id = auth.uid());

CREATE POLICY "attendance_insert_teacher" ON public.class_attendance FOR INSERT
  WITH CHECK (
    marked_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'teacher' AND
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY "attendance_update_teacher" ON public.class_attendance FOR UPDATE
  USING (
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

ALTER TABLE public.class_sessions ENABLE ROW LEVEL SECURITY;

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

CREATE POLICY "session_insert_teacher" ON public.class_sessions FOR INSERT
  WITH CHECK (
    created_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'teacher' AND
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

CREATE POLICY "session_update_teacher" ON public.class_sessions FOR UPDATE
  USING (
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

ALTER TABLE public.class_session_participants ENABLE ROW LEVEL SECURITY;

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

CREATE POLICY "participant_insert_self" ON public.class_session_participants FOR INSERT
  WITH CHECK (student_id = auth.uid());

CREATE POLICY "participant_insert_teacher" ON public.class_session_participants FOR INSERT
  WITH CHECK (
    session_id IN (
      SELECT id FROM public.class_sessions cs
      WHERE cs.created_by = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE ON public.class_material_files TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.class_enrollments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.class_attendance TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.class_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.class_session_participants TO authenticated;

UPDATE public.class_material_files cmf
SET school_id = c.school_id
FROM public.classes c
WHERE cmf.class_id = c.id AND cmf.school_id IS NULL;

-- =============================================
-- 0037_social_and_store_payments.sql
-- =============================================

-- Migration: Add social posts, extend schools/profiles/invitations for e-store and payments
-- 1) social_posts table for school social feed
-- 2) extensions to schools, profiles, invitations
-- 3) store payout / accounts tables for payments

-- 1. Create social posts table
CREATE TABLE IF NOT EXISTS public.social_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  content TEXT,
  media_url TEXT,
  visibility TEXT DEFAULT 'public',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_social_posts_school_id ON public.social_posts(school_id);
CREATE INDEX IF NOT EXISTS idx_social_posts_author_id ON public.social_posts(author_id);

-- 2. Extend schools table for e-store settings and payment routing
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS primary_color TEXT,
  ADD COLUMN IF NOT EXISTS estore_enabled BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS estore_name TEXT;

-- 3. Extend profiles to include teacher subjects and assigned classes
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS subjects TEXT[],
  ADD COLUMN IF NOT EXISTS assigned_classes UUID[];

-- 4. Extend invitations to persist subjects/assigned_classes where available
ALTER TABLE IF EXISTS public.invitations
  ADD COLUMN IF NOT EXISTS subjects TEXT[],
  ADD COLUMN IF NOT EXISTS assigned_classes UUID[];

-- 5. Create store_accounts table to store payout/payment destination info
CREATE TABLE IF NOT EXISTS public.store_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  provider TEXT,
  provider_account_id TEXT,
  account_data JSONB,
  is_primary BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_accounts_owner ON public.store_accounts(owner_profile_id);
CREATE INDEX IF NOT EXISTS idx_store_accounts_school ON public.store_accounts(school_id);

-- 5b. Add e-store default account column to schools once store_accounts exists
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS estore_default_account UUID;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'schools' AND column_name = 'estore_default_account'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_schema = 'public'
      AND table_name = 'schools'
      AND constraint_name = 'fk_schools_estore_default_account'
  ) THEN
    ALTER TABLE public.schools
      ADD CONSTRAINT fk_schools_estore_default_account
      FOREIGN KEY (estore_default_account) REFERENCES public.store_accounts(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 6. Create store_payouts table to record payouts / orders
CREATE TABLE IF NOT EXISTS public.store_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES public.schools(id) ON DELETE CASCADE,
  store_account_id UUID REFERENCES public.store_accounts(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL,
  currency TEXT DEFAULT 'USD',
  reference TEXT,
  status TEXT DEFAULT 'pending',
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_payouts_school ON public.store_payouts(school_id);

-- 7. RLS / Grant basics: allow authenticated to insert/select social_posts and their own store_accounts
GRANT SELECT, INSERT, UPDATE ON public.social_posts TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.store_accounts TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.store_payouts TO authenticated;

-- 8. Optional: create simple policies allowing users to manage their own store_accounts
ALTER TABLE public.store_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "store_accounts_owner_manage" ON public.store_accounts FOR ALL
  USING (owner_profile_id = (SELECT id FROM public.profiles WHERE id = auth.uid()))
  WITH CHECK (owner_profile_id = (SELECT id FROM public.profiles WHERE id = auth.uid()));

-- 9. Social posts RLS: school members can insert/select posts
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "social_posts_insert_authenticated" ON public.social_posts FOR INSERT
  WITH CHECK (
    author_id = auth.uid() AND
    school_id IS NOT NULL
  );

CREATE POLICY "social_posts_select_school" ON public.social_posts FOR SELECT
  USING (
    school_id IN (
      SELECT school_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- 10. Ensure announcements_extended.image_url exists (safe create)
ALTER TABLE IF EXISTS public.announcements_extended
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 11. Final notes
-- After running this migration, clear schema cache in Supabase dashboard if needed.


-- =============================================
-- 0038_school_fee_payment_details.sql
-- =============================================

-- Migration: Add school payment details for fee payments
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS payment_details JSONB;

COMMENT ON COLUMN public.schools.payment_details IS 'Stores school bank/mobile-money payment details for parent fee payments';


-- =============================================
-- 0039_add_admin_id_to_schools.sql
-- =============================================

-- Migration: Add admin_id to schools to satisfy RLS checks
-- Run this in Supabase SQL Editor or as part of your migration batch

-- 1) Add admin_id column if missing (safe to rerun)
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS admin_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 2) Add index for admin lookup
CREATE INDEX IF NOT EXISTS idx_schools_admin_id ON public.schools(admin_id);

-- 3) Optional: if you have a known mapping of school owners, you can set admin_id here.
-- Uncomment and modify the below only if you are confident about mappings.
-- UPDATE public.schools s
-- SET admin_id = p.id
-- FROM public.profiles p
-- WHERE p.role = 'admin' AND p.email = s.contact_email -- adjust join condition as appropriate
--   AND s.admin_id IS NULL;

-- 4) Notes:
-- If an existing RLS policy requires admin_id in the INSERT check, ensure the client includes admin_id when creating a school OR adjust that RLS policy safely to accept cases where admin_id may be set later.
-- After running, clear Supabase schema cache: Settings → Database → Schema Cache → Clear Cache (if available).
