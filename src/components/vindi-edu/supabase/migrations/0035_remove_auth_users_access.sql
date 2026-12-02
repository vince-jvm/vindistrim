-- CRITICAL FIX: Remove all auth.users access from RLS policies and functions
-- This migration fixes "permission denied for table users" errors
-- Runs after: 0034_fix_school_tv_channels_rls.sql

-- =============================================
-- 1. DROP ALL PROBLEMATIC POLICIES THAT ACCESS auth.users
-- =============================================

-- On school_tv_channels - these were in 0031
DROP POLICY IF EXISTS "View school TV channels" ON public.school_tv_channels;
DROP POLICY IF EXISTS "Admins can create TV channels" ON public.school_tv_channels;
DROP POLICY IF EXISTS "Admins can update TV channels" ON public.school_tv_channels;

-- On school_fees - these were in 0031
DROP POLICY IF EXISTS "Admins can view school fees" ON public.school_fees;
DROP POLICY IF EXISTS "Admins can create school fees" ON public.school_fees;
DROP POLICY IF EXISTS "Admins can update school fees" ON public.school_fees;

-- On student_fee_payments - these were in 0031
DROP POLICY IF EXISTS "Parents can view child fee payments" ON public.student_fee_payments;
DROP POLICY IF EXISTS "Parents can make fee payments" ON public.student_fee_payments;

-- On tv_channel_views - these were in 0031
DROP POLICY IF EXISTS "Students can track TV channel views" ON public.tv_channel_views;
DROP POLICY IF EXISTS "Students can view own channel history" ON public.tv_channel_views;

-- =============================================
-- 2. DISABLE RLS COMPLETELY ON THESE TABLES FOR NOW
-- =============================================
-- This gives a clean slate - we'll rebuild with safe policies

ALTER TABLE IF EXISTS public.school_tv_channels DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.school_fees DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.student_fee_payments DISABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.tv_channel_views DISABLE ROW LEVEL SECURITY;

-- =============================================
-- 3. RE-ENABLE WITH SAFE POLICIES (NO auth.users ACCESS)
-- =============================================

ALTER TABLE public.school_tv_channels ENABLE ROW LEVEL SECURITY;

-- SELECT: School members can view active TV channels
CREATE POLICY "View school TV channels"
  ON public.school_tv_channels FOR SELECT
  USING (
    status = 'active' AND
    school_id IN (
      SELECT DISTINCT school_id FROM public.profiles 
      WHERE id = auth.uid() AND school_id IS NOT NULL
    )
  );

-- INSERT: Only school admins can create TV channels
CREATE POLICY "Admins can create TV channels"
  ON public.school_tv_channels FOR INSERT
  WITH CHECK (
    created_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'admin' AND
    school_id IN (
      SELECT DISTINCT school_id FROM public.profiles 
      WHERE id = auth.uid() AND school_id IS NOT NULL
    )
  );

-- UPDATE: Only school admins can update TV channels
CREATE POLICY "Admins can update TV channels"
  ON public.school_tv_channels FOR UPDATE
  USING (
    school_id IN (
      SELECT DISTINCT school_id FROM public.profiles 
      WHERE id = auth.uid() AND school_id IS NOT NULL
    ) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'admin'
  );

-- DELETE: Only school admins can delete TV channels
CREATE POLICY "Admins can delete TV channels"
  ON public.school_tv_channels FOR DELETE
  USING (
    school_id IN (
      SELECT DISTINCT school_id FROM public.profiles 
      WHERE id = auth.uid() AND school_id IS NOT NULL
    ) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'admin'
  );

-- =============================================
-- 4. SCHOOL FEES POLICIES
-- =============================================

ALTER TABLE public.school_fees ENABLE ROW LEVEL SECURITY;

-- SELECT: Only school admins can view fees
CREATE POLICY "Admins can view school fees"
  ON public.school_fees FOR SELECT
  USING (
    school_id IN (
      SELECT DISTINCT school_id FROM public.profiles 
      WHERE id = auth.uid() AND school_id IS NOT NULL
    ) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'admin'
  );

-- INSERT: Only school admins can create fees
CREATE POLICY "Admins can create school fees"
  ON public.school_fees FOR INSERT
  WITH CHECK (
    school_id IN (
      SELECT DISTINCT school_id FROM public.profiles 
      WHERE id = auth.uid() AND school_id IS NOT NULL
    ) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'admin'
  );

-- UPDATE: Only school admins can update fees
CREATE POLICY "Admins can update school fees"
  ON public.school_fees FOR UPDATE
  USING (
    school_id IN (
      SELECT DISTINCT school_id FROM public.profiles 
      WHERE id = auth.uid() AND school_id IS NOT NULL
    ) AND
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'admin'
  );

-- =============================================
-- 5. STUDENT FEE PAYMENTS POLICIES
-- =============================================

ALTER TABLE public.student_fee_payments ENABLE ROW LEVEL SECURITY;

-- SELECT: Parents, students, and admins can view payments
CREATE POLICY "Users can view payments"
  ON public.student_fee_payments FOR SELECT
  USING (
    parent_id = auth.uid() OR
    student_id = auth.uid() OR
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'admin'
  );

-- INSERT: Parents and students can create payment records
CREATE POLICY "Users can make payments"
  ON public.student_fee_payments FOR INSERT
  WITH CHECK (
    parent_id = auth.uid() OR
    student_id = auth.uid()
  );

-- =============================================
-- 6. TV CHANNEL VIEWS POLICIES
-- =============================================

ALTER TABLE public.tv_channel_views ENABLE ROW LEVEL SECURITY;

-- INSERT: Students can log their own views
CREATE POLICY "Users can track views"
  ON public.tv_channel_views FOR INSERT
  WITH CHECK (student_id = auth.uid());

-- SELECT: Students can view own history, admins can view all
CREATE POLICY "Users can view history"
  ON public.tv_channel_views FOR SELECT
  USING (
    student_id = auth.uid() OR
    (SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1) = 'admin'
  );

-- =============================================
-- 7. CRITICAL: GRANT TABLE PERMISSIONS
-- =============================================

GRANT SELECT ON public.school_tv_channels TO authenticated;
GRANT INSERT ON public.school_tv_channels TO authenticated;
GRANT UPDATE ON public.school_tv_channels TO authenticated;
GRANT DELETE ON public.school_tv_channels TO authenticated;

GRANT SELECT ON public.school_fees TO authenticated;
GRANT INSERT ON public.school_fees TO authenticated;
GRANT UPDATE ON public.school_fees TO authenticated;

GRANT SELECT ON public.student_fee_payments TO authenticated;
GRANT INSERT ON public.student_fee_payments TO authenticated;
GRANT UPDATE ON public.student_fee_payments TO authenticated;

GRANT SELECT ON public.tv_channel_views TO authenticated;
GRANT INSERT ON public.tv_channel_views TO authenticated;

-- =============================================
-- 8. IMMEDIATE ACTIONS REQUIRED
-- =============================================
-- IMPORTANT: After applying this migration:
-- 1. Clear Supabase Schema Cache immediately:
--    Dashboard → Settings → Database → Schema Cache → Clear Cache
-- 2. Log out and log back in to refresh auth context
-- 3. Test by navigating to SchoolAdmin dashboard
-- 4. If still seeing errors, check:
--    - Browser console for specific error details
--    - Check if profile.school_id is set: 
--      SELECT id, email, role, school_id FROM public.profiles WHERE id = '<your_uuid>'
-- 5. If profile.school_id is NULL:
--    - Manual fix: UPDATE public.profiles SET school_id = (SELECT id FROM public.schools LIMIT 1) WHERE role = 'admin' LIMIT 1;
--    - Or log in again to trigger AuthContext.loadSchoolForAdmin()
