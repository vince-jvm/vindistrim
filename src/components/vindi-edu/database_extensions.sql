-- =============================================
-- ANNOUNCEMENTS TABLE EXTENSION
-- =============================================
CREATE TABLE IF NOT EXISTS public.announcements_extended (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  posted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  target_roles TEXT[] DEFAULT ARRAY['student', 'teacher', 'parent']::TEXT[],
  is_urgent BOOLEAN DEFAULT FALSE,
  image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- MESSAGES TABLE (Teacher-Parent Communication)
-- =============================================
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject TEXT,
  body TEXT NOT NULL,
  read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- MESSAGE THREADS TABLE (For conversations)
-- =============================================
CREATE TABLE IF NOT EXISTS public.message_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  initiator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  last_message_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_message_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- THREAD MESSAGES TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.thread_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL REFERENCES public.message_threads(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- INVITATIONS TABLE (Teacher & Parent Invites)
-- =============================================
CREATE TABLE IF NOT EXISTS public.invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('teacher', 'parent')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired')),
  invitation_code TEXT UNIQUE NOT NULL,
  student_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at TIMESTAMP WITH TIME ZONE,
  accepted_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- STUDY MATERIALS TABLE
-- =============================================
CREATE TABLE IF NOT EXISTS public.study_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  subject TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER,
  file_type TEXT,
  material_type TEXT NOT NULL DEFAULT 'document' CHECK (material_type IN ('document', 'video', 'audio', 'image', 'link', 'other')),
  is_published BOOLEAN DEFAULT TRUE,
  download_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =============================================
-- MATERIAL DOWNLOADS TABLE (Track student downloads)
-- =============================================
CREATE TABLE IF NOT EXISTS public.material_downloads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id UUID NOT NULL REFERENCES public.study_materials(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  downloaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_download UNIQUE(material_id, student_id)
);

-- =============================================
-- INDEXES FOR BETTER PERFORMANCE
-- =============================================
CREATE INDEX IF NOT EXISTS idx_announcements_extended_school ON public.announcements_extended(school_id);
CREATE INDEX IF NOT EXISTS idx_announcements_extended_posted_by ON public.announcements_extended(posted_by);
CREATE INDEX IF NOT EXISTS idx_announcements_extended_created_at ON public.announcements_extended(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_school ON public.messages(school_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON public.messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_recipient ON public.messages(recipient_id);
CREATE INDEX IF NOT EXISTS idx_messages_read ON public.messages(read);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON public.messages(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_message_threads_school ON public.message_threads(school_id);
CREATE INDEX IF NOT EXISTS idx_message_threads_initiator ON public.message_threads(initiator_id);
CREATE INDEX IF NOT EXISTS idx_message_threads_recipient ON public.message_threads(recipient_id);

CREATE INDEX IF NOT EXISTS idx_thread_messages_thread ON public.thread_messages(thread_id);
CREATE INDEX IF NOT EXISTS idx_thread_messages_sender ON public.thread_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_thread_messages_read ON public.thread_messages(read);

CREATE INDEX IF NOT EXISTS idx_invitations_school ON public.invitations(school_id);
CREATE INDEX IF NOT EXISTS idx_invitations_email ON public.invitations(email);
CREATE INDEX IF NOT EXISTS idx_invitations_status ON public.invitations(status);
CREATE INDEX IF NOT EXISTS idx_invitations_invitation_code ON public.invitations(invitation_code);

CREATE INDEX IF NOT EXISTS idx_study_materials_class ON public.study_materials(class_id);
CREATE INDEX IF NOT EXISTS idx_study_materials_uploaded_by ON public.study_materials(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_study_materials_subject ON public.study_materials(subject);
CREATE INDEX IF NOT EXISTS idx_study_materials_created_at ON public.study_materials(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_material_downloads_material ON public.material_downloads(material_id);
CREATE INDEX IF NOT EXISTS idx_material_downloads_student ON public.material_downloads(student_id);

-- =============================================
-- RLS POLICIES FOR SECURITY
-- =============================================
ALTER TABLE public.announcements_extended ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.thread_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_downloads ENABLE ROW LEVEL SECURITY;

-- Announcements: Anyone in the school can view, only admin can post
CREATE POLICY "Announcements are viewable by school members"
  ON public.announcements_extended FOR SELECT
  USING (school_id IN (SELECT school_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Only admins can create announcements"
  ON public.announcements_extended FOR INSERT
  WITH CHECK (
    posted_by = auth.uid() AND 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

-- Messages: Users can view their own messages
CREATE POLICY "Users can view their messages"
  ON public.messages FOR SELECT
  USING (sender_id = auth.uid() OR recipient_id = auth.uid());

CREATE POLICY "Users can send messages to their school"
  ON public.messages FOR INSERT
  WITH CHECK (sender_id = auth.uid());

-- Message Threads
CREATE POLICY "Users can view their threads"
  ON public.message_threads FOR SELECT
  USING (initiator_id = auth.uid() OR recipient_id = auth.uid());

CREATE POLICY "Users can create threads"
  ON public.message_threads FOR INSERT
  WITH CHECK (initiator_id = auth.uid());

-- Thread Messages
CREATE POLICY "Users can view messages in their threads"
  ON public.thread_messages FOR SELECT
  USING (
    thread_id IN (
      SELECT id FROM public.message_threads 
      WHERE initiator_id = auth.uid() OR recipient_id = auth.uid()
    )
  );

CREATE POLICY "Users can post in their threads"
  ON public.thread_messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid() AND
    thread_id IN (
      SELECT id FROM public.message_threads 
      WHERE initiator_id = auth.uid() OR recipient_id = auth.uid()
    )
  );

-- Invitations: Only school admins can create, users can view their own
CREATE POLICY "Admins can create invitations"
  ON public.invitations FOR INSERT
  WITH CHECK (
    invited_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' AND
    school_id = (SELECT school_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Users can view invitations sent to them"
  ON public.invitations FOR SELECT
  USING (email = (SELECT email FROM public.profiles WHERE id = auth.uid()));

-- Study Materials: Teachers can upload, students & teachers can view and download
CREATE POLICY "Study materials are viewable by class members"
  ON public.study_materials FOR SELECT
  USING (
    class_id IN (
      SELECT id FROM public.classes 
      WHERE teacher_id = auth.uid()
      UNION
      SELECT class_id FROM public.class_enrollments 
      WHERE student_id = auth.uid()
    )
  );

CREATE POLICY "Teachers can upload study materials"
  ON public.study_materials FOR INSERT
  WITH CHECK (
    uploaded_by = auth.uid() AND
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'teacher' AND
    class_id IN (
      SELECT id FROM public.classes WHERE teacher_id = auth.uid()
    )
  );

-- Material Downloads tracking
CREATE POLICY "Users can view their download history"
  ON public.material_downloads FOR SELECT
  USING (student_id = auth.uid());

CREATE POLICY "Students can track their downloads"
  ON public.material_downloads FOR INSERT
  WITH CHECK (student_id = auth.uid());
