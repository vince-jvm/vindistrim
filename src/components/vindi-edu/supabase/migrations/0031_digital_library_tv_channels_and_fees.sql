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
-- 12. SAMPLE DATA (Optional - for testing)
-- =============================================
-- Note: Uncomment below to add sample TV channels for testing
-- INSERT INTO public.school_tv_channels (school_id, channel_name, channel_description, channel_url, category, created_by)
-- VALUES (
--   (SELECT id FROM public.schools LIMIT 1),
--   'School Assembly',
--   'Weekly school assembly and announcements',
--   'https://www.youtube.com/embed/example1',
--   'assembly',
--   (SELECT admin_id FROM public.schools LIMIT 1)
-- );

-- =============================================
-- 13. REFRESH SCHEMA CACHE
-- =============================================
-- Go to Supabase Dashboard → Settings → Database → Schema Cache → Clear Cache
