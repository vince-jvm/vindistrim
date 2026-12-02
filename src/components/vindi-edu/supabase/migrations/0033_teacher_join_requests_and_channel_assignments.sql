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
  subjects TEXT, -- JSON array of subjects the teacher teaches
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
