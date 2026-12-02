-- VindiEducation Complete Integration
-- Extends 0027_vindi_education_extensions.sql with School Admin, Parent Portal, and Notifications

-- ============================================================================
-- SCHOOL MANAGEMENT TABLES
-- ============================================================================

-- Schools Table - Extend existing table or create new one
CREATE TABLE IF NOT EXISTS schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(20),
  address TEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  country VARCHAR(100),
  postal_code VARCHAR(20),
  logo_url VARCHAR(500),
  description TEXT,
  established_year INT,
  principal_name VARCHAR(255),
  principal_email VARCHAR(255),
  website VARCHAR(500),
  status VARCHAR(50) DEFAULT 'active',
  subscription_plan VARCHAR(50) DEFAULT 'basic',
  max_students INT DEFAULT 500,
  max_classes INT DEFAULT 50,
  max_teachers INT DEFAULT 100,
  invite_code VARCHAR(50) UNIQUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Add missing columns to existing schools table (from 0020 migration)
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS email VARCHAR(255);
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS city VARCHAR(100);
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS state VARCHAR(100);
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS country VARCHAR(100);
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS postal_code VARCHAR(20);
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS established_year INT;
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS principal_name VARCHAR(255);
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS principal_email VARCHAR(255);
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS subscription_plan VARCHAR(50) DEFAULT 'basic';
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS max_students INT DEFAULT 500;
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS max_classes INT DEFAULT 50;
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS max_teachers INT DEFAULT 100;
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS invite_code VARCHAR(50) UNIQUE;
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'active';
ALTER TABLE IF EXISTS schools ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW();

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_schools_invite_code ON schools(invite_code);
CREATE INDEX IF NOT EXISTS idx_schools_email ON schools(email);
CREATE INDEX IF NOT EXISTS idx_schools_status ON schools(status);

ALTER TABLE IF EXISTS schools
  ADD COLUMN IF NOT EXISTS admin_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- School Admins Table (Super-admins who manage the school)
CREATE TABLE IF NOT EXISTS school_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role VARCHAR(50) NOT NULL DEFAULT 'admin', -- admin, super_admin, principal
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
-- STUDENT-PARENT RELATIONSHIP TABLES
-- ============================================================================

-- Student Profiles Table
CREATE TABLE IF NOT EXISTS student_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  roll_number VARCHAR(50),
  date_of_birth DATE,
  gender VARCHAR(20),
  blood_group VARCHAR(10),
  address TEXT,
  phone VARCHAR(20),
  emergency_contact_name VARCHAR(255),
  emergency_contact_phone VARCHAR(20),
  parent_email VARCHAR(255),
  medical_information TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_student_school UNIQUE(user_id, school_id)
);

-- Parents Table (One or more parents per student)
CREATE TABLE IF NOT EXISTS student_parents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  relationship VARCHAR(50) NOT NULL, -- mother, father, guardian, other
  is_primary_contact BOOLEAN DEFAULT FALSE,
  can_view_attendance BOOLEAN DEFAULT TRUE,
  can_view_results BOOLEAN DEFAULT TRUE,
  can_view_announcements BOOLEAN DEFAULT TRUE,
  can_message_teacher BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_student_parent UNIQUE(student_id, parent_user_id)
);

-- Class Subjects Table
CREATE TABLE IF NOT EXISTS class_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_subject_per_class UNIQUE(class_id, name)
);

CREATE INDEX IF NOT EXISTS idx_class_subjects_class_id ON class_subjects(class_id);
CREATE INDEX IF NOT EXISTS idx_class_subjects_created_by ON class_subjects(created_by);

-- Class Members Table
CREATE TABLE IF NOT EXISTS class_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role VARCHAR(50) DEFAULT 'student',
  joined_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_class_member UNIQUE(class_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_class_members_class_id ON class_members(class_id);
CREATE INDEX IF NOT EXISTS idx_class_members_user_id ON class_members(user_id);

-- ============================================================================
-- ATTENDANCE TRACKING
-- ============================================================================

-- Class Attendance Table
CREATE TABLE IF NOT EXISTS class_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status VARCHAR(50) NOT NULL, -- present, absent, late, excused, half_day
  marked_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  remarks TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_class_attendance UNIQUE(class_id, student_id, attendance_date)
);

-- Parent attendance notifications delivered when a teacher marks the register
CREATE TABLE IF NOT EXISTS attendance_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status VARCHAR(50) NOT NULL,
  read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_attendance_notification UNIQUE(class_id, student_id, parent_id, attendance_date)
);

-- Attendance Reports (Monthly/Semester summaries)
CREATE TABLE IF NOT EXISTS attendance_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  total_days INT DEFAULT 0,
  present_days INT DEFAULT 0,
  absent_days INT DEFAULT 0,
  late_days INT DEFAULT 0,
  excused_days INT DEFAULT 0,
  half_days INT DEFAULT 0,
  attendance_percentage NUMERIC(5, 2) DEFAULT 0.00,
  generated_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- ANNOUNCEMENTS & COMMUNICATIONS
-- ============================================================================

-- Class Announcements
CREATE TABLE IF NOT EXISTS class_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  announcement_type VARCHAR(50) DEFAULT 'general', -- general, urgent, holiday, event, assignment
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  visibility VARCHAR(50) DEFAULT 'all', -- all, teachers_only, parents_only
  attachment_url VARCHAR(500),
  scheduled_for TIMESTAMP,
  expires_at TIMESTAMP,
  is_pinned BOOLEAN DEFAULT FALSE,
  view_count INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Announcement Read Status
CREATE TABLE IF NOT EXISTS announcement_reads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id UUID NOT NULL REFERENCES class_announcements(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_announcement_read UNIQUE(announcement_id, user_id)
);

-- ============================================================================
-- RESULTS & GRADES
-- ============================================================================

-- Grade Levels/Assessments
CREATE TABLE IF NOT EXISTS assessment_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL, -- Quiz, Midterm, Final, Project, Homework, etc.
  weight NUMERIC(5, 2) DEFAULT 0, -- Percentage weight for final grade
  description TEXT,
  grading_scale VARCHAR(50) DEFAULT '100', -- 100, gpa, letter, etc.
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_assessment_per_school UNIQUE(school_id, name)
);

-- Student Assessment Results/Grades
CREATE TABLE IF NOT EXISTS student_assessment_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id UUID NOT NULL REFERENCES assessment_types(id) ON DELETE RESTRICT,
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES class_subjects(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  score NUMERIC(5, 2) NOT NULL,
  max_score NUMERIC(5, 2) DEFAULT 100,
  percentage NUMERIC(5, 2),
  grade VARCHAR(5), -- A+, A, B+, B, C, etc.
  feedback TEXT,
  remarks TEXT,
  graded_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  graded_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_assessment_result UNIQUE(assessment_id, class_id, subject_id, student_id)
);

-- Term/Report Cards
CREATE TABLE IF NOT EXISTS report_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  term_name VARCHAR(100) NOT NULL, -- Term 1, Semester 1, etc.
  term_start DATE NOT NULL,
  term_end DATE NOT NULL,
  overall_grade VARCHAR(5),
  overall_percentage NUMERIC(5, 2),
  subject_grades JSONB, -- Stores grades per subject
  strengths TEXT,
  areas_for_improvement TEXT,
  teacher_comments TEXT,
  principal_signature_date TIMESTAMP,
  published_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_report_card UNIQUE(student_id, class_id, term_name)
);

-- ============================================================================
-- PARENT-TEACHER COMMUNICATION
-- ============================================================================

-- Parent-Teacher Messages
CREATE TABLE IF NOT EXISTS parent_teacher_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  student_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  subject VARCHAR(255),
  message_content TEXT NOT NULL,
  attachment_url VARCHAR(500),
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP,
  message_type VARCHAR(50) DEFAULT 'message', -- message, concern, feedback, inquiry
  priority VARCHAR(50) DEFAULT 'normal', -- normal, high, urgent
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Message Threads (Conversations)
CREATE TABLE IF NOT EXISTS message_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_1_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  participant_2_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  class_id UUID REFERENCES classes(id) ON DELETE CASCADE,
  last_message_id UUID REFERENCES parent_teacher_messages(id) ON DELETE SET NULL,
  last_message_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_thread_participants UNIQUE(participant_1_id, participant_2_id)
);

ALTER TABLE IF EXISTS message_threads
  ADD COLUMN IF NOT EXISTS participant_1_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE IF EXISTS message_threads
  ADD COLUMN IF NOT EXISTS participant_2_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- ============================================================================
-- NOTIFICATIONS SYSTEM
-- ============================================================================

-- Notification Types/Templates
CREATE TABLE IF NOT EXISTS notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  title_template VARCHAR(255),
  message_template TEXT,
  category VARCHAR(50), -- attendance, results, announcement, message, event
  created_at TIMESTAMP DEFAULT NOW()
);

-- User Notifications
CREATE TABLE IF NOT EXISTS user_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  template_id UUID REFERENCES notification_templates(id) ON DELETE SET NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  notification_type VARCHAR(50) NOT NULL, -- attendance, results, announcement, message, system
  related_entity_id UUID, -- ID of related class, announcement, etc.
  related_entity_type VARCHAR(100), -- class, announcement, message, etc.
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP,
  action_url VARCHAR(500),
  priority VARCHAR(50) DEFAULT 'normal', -- normal, high, urgent
  send_email BOOLEAN DEFAULT FALSE,
  send_sms BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP DEFAULT (NOW() + INTERVAL '30 days')
);

-- Notification Preferences
CREATE TABLE IF NOT EXISTS notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  attendance_notifications BOOLEAN DEFAULT TRUE,
  results_notifications BOOLEAN DEFAULT TRUE,
  announcement_notifications BOOLEAN DEFAULT TRUE,
  message_notifications BOOLEAN DEFAULT TRUE,
  event_notifications BOOLEAN DEFAULT TRUE,
  email_notifications BOOLEAN DEFAULT TRUE,
  sms_notifications BOOLEAN DEFAULT FALSE,
  push_notifications BOOLEAN DEFAULT TRUE,
  quiet_hours_start TIME,
  quiet_hours_end TIME,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_schools_status ON schools(status);
CREATE INDEX IF NOT EXISTS idx_school_admins_school_id ON school_admins(school_id);
CREATE INDEX IF NOT EXISTS idx_school_admins_user_id ON school_admins(user_id);
CREATE INDEX IF NOT EXISTS idx_student_profiles_school_id ON student_profiles(school_id);
CREATE INDEX IF NOT EXISTS idx_student_profiles_user_id ON student_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_student_parents_student_id ON student_parents(student_id);
CREATE INDEX IF NOT EXISTS idx_student_parents_parent_user_id ON student_parents(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_class_attendance_class_id ON class_attendance(class_id);
CREATE INDEX IF NOT EXISTS idx_class_attendance_student_id ON class_attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_class_attendance_date ON class_attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_notifications_class_id ON attendance_notifications(class_id);
CREATE INDEX IF NOT EXISTS idx_attendance_notifications_parent_id ON attendance_notifications(parent_id);
CREATE INDEX IF NOT EXISTS idx_attendance_notifications_student_id ON attendance_notifications(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_notifications_date ON attendance_notifications(attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_reports_student_id ON attendance_reports(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_reports_class_id ON attendance_reports(class_id);
CREATE INDEX IF NOT EXISTS idx_class_announcements_class_id ON class_announcements(class_id);
CREATE INDEX IF NOT EXISTS idx_class_announcements_created_by ON class_announcements(created_by);
CREATE INDEX IF NOT EXISTS idx_announcement_reads_announcement_id ON announcement_reads(announcement_id);
CREATE INDEX IF NOT EXISTS idx_announcement_reads_user_id ON announcement_reads(user_id);
CREATE INDEX IF NOT EXISTS idx_assessment_types_school_id ON assessment_types(school_id);
CREATE INDEX IF NOT EXISTS idx_student_assessment_results_student_id ON student_assessment_results(student_id);
CREATE INDEX IF NOT EXISTS idx_student_assessment_results_class_id ON student_assessment_results(class_id);
CREATE INDEX IF NOT EXISTS idx_student_assessment_results_assessment_id ON student_assessment_results(assessment_id);
CREATE INDEX IF NOT EXISTS idx_report_cards_student_id ON report_cards(student_id);
CREATE INDEX IF NOT EXISTS idx_report_cards_class_id ON report_cards(class_id);
CREATE INDEX IF NOT EXISTS idx_parent_teacher_messages_sender_id ON parent_teacher_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_parent_teacher_messages_recipient_id ON parent_teacher_messages(recipient_id);
CREATE INDEX IF NOT EXISTS idx_parent_teacher_messages_class_id ON parent_teacher_messages(class_id);
CREATE INDEX IF NOT EXISTS idx_message_threads_participant_1 ON message_threads(participant_1_id);
CREATE INDEX IF NOT EXISTS idx_message_threads_participant_2 ON message_threads(participant_2_id);
CREATE INDEX IF NOT EXISTS idx_user_notifications_user_id ON user_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_user_notifications_type ON user_notifications(notification_type);
CREATE INDEX IF NOT EXISTS idx_user_notifications_is_read ON user_notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_notification_preferences_user_id ON notification_preferences(user_id);

-- ============================================================================
-- ATTENDANCE NOTIFICATION TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION notify_parents_of_class_attendance()
RETURNS TRIGGER AS $$
DECLARE
  student_profile_id UUID;
  parent_user_id UUID;
BEGIN
  SELECT id INTO student_profile_id
  FROM student_profiles
  WHERE user_id = NEW.student_id
  LIMIT 1;

  IF student_profile_id IS NULL THEN
    RETURN NEW;
  END IF;

  FOR parent_user_id IN
    SELECT parent_user_id
    FROM student_parents
    WHERE student_id = student_profile_id
      AND can_view_attendance = TRUE
  LOOP
    INSERT INTO attendance_notifications(class_id, student_id, parent_id, attendance_date, status, read)
    VALUES (NEW.class_id, NEW.student_id, parent_user_id, NEW.attendance_date, NEW.status, FALSE)
    ON CONFLICT (class_id, student_id, parent_id, attendance_date) DO NOTHING;
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_notify_parents_class_attendance ON class_attendance;
CREATE TRIGGER trigger_notify_parents_class_attendance
  AFTER INSERT OR UPDATE ON class_attendance
  FOR EACH ROW
  EXECUTE FUNCTION notify_parents_of_class_attendance();

-- ============================================================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================================================

DO $$
DECLARE
  existing_policy record;
BEGIN
  FOR existing_policy IN
    SELECT policyname, tablename
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (tablename, policyname) IN (
        ('schools', 'schools_read_all'),
        ('schools', 'schools_insert_admin'),
        ('schools', 'schools_update_admin'),
        ('school_admins', 'school_admins_read'),
        ('school_admins', 'school_admins_insert'),
        ('school_admins', 'school_admins_update'),
        ('student_profiles', 'student_profiles_read_self'),
        ('student_profiles', 'student_profiles_read_parent'),
        ('student_profiles', 'student_profiles_read_teacher'),
        ('student_profiles', 'student_profiles_read_admin'),
        ('student_parents', 'student_parents_read'),
        ('student_parents', 'student_parents_insert_admin'),
        ('class_attendance', 'attendance_read_student'),
        ('class_attendance', 'attendance_read_parent'),
        ('class_attendance', 'attendance_read_teacher'),
        ('class_attendance', 'attendance_insert_teacher'),
        ('class_attendance', 'attendance_update_teacher'),
        ('class_announcements', 'announcements_read_class_members'),
        ('class_announcements', 'announcements_read_parents'),
        ('class_announcements', 'announcements_insert_teacher'),
        ('class_announcements', 'announcements_update_teacher'),
        ('student_assessment_results', 'assessment_results_read_student'),
        ('student_assessment_results', 'assessment_results_read_parent'),
        ('student_assessment_results', 'assessment_results_read_teacher'),
        ('student_assessment_results', 'assessment_results_insert_teacher'),
        ('report_cards', 'report_cards_read_student'),
        ('report_cards', 'report_cards_read_parent'),
        ('report_cards', 'report_cards_read_teacher'),
        ('attendance_notifications', 'attendance_notifications_read_parent'),
        ('attendance_notifications', 'attendance_notifications_insert_teacher'),
        ('attendance_notifications', 'attendance_notifications_update_parent'),
        ('parent_teacher_messages', 'messages_read_participants'),
        ('parent_teacher_messages', 'messages_insert_participants'),
        ('message_threads', 'threads_read_participants'),
        ('user_notifications', 'notifications_read_own'),
        ('user_notifications', 'notifications_insert_system'),
        ('user_notifications', 'notifications_update_own'),
        ('notification_preferences', 'preferences_read_own'),
        ('notification_preferences', 'preferences_insert_own'),
        ('notification_preferences', 'preferences_update_own')
      )
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.%I',
      existing_policy.policyname,
      existing_policy.tablename
    );
  END LOOP;
END $$;

-- Schools RLS
ALTER TABLE schools ENABLE ROW LEVEL SECURITY;

CREATE POLICY "schools_read_all" ON schools FOR SELECT
  USING (true);

CREATE POLICY "schools_insert_admin" ON schools FOR INSERT
  WITH CHECK (admin_id = auth.uid());

CREATE POLICY "schools_update_admin" ON schools FOR UPDATE
  USING (id IN (SELECT school_id FROM school_admins WHERE user_id = auth.uid() AND role = 'super_admin'));

-- School Admins RLS
ALTER TABLE school_admins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "school_admins_read" ON school_admins;
CREATE POLICY "school_admins_read" ON school_admins FOR SELECT
  USING (school_id IN (SELECT school_id FROM school_admins WHERE user_id = auth.uid())
    OR user_id = auth.uid());

DROP POLICY IF EXISTS "school_admins_insert" ON school_admins;
CREATE POLICY "school_admins_insert" ON school_admins FOR INSERT
  WITH CHECK (school_id IN (SELECT school_id FROM school_admins WHERE user_id = auth.uid() AND role = 'super_admin'));

DROP POLICY IF EXISTS "school_admins_update" ON school_admins;
CREATE POLICY "school_admins_update" ON school_admins FOR UPDATE
  USING (school_id IN (SELECT school_id FROM school_admins WHERE user_id = auth.uid() AND role = 'super_admin'));

-- Student Profiles RLS
ALTER TABLE student_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "student_profiles_read_self" ON student_profiles FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "student_profiles_read_parent" ON student_profiles FOR SELECT
  USING (id IN (SELECT student_id FROM student_parents WHERE parent_user_id = auth.uid()));

CREATE POLICY "student_profiles_read_teacher" ON student_profiles FOR SELECT
  USING (user_id IN (SELECT user_id FROM class_members WHERE class_id IN (
    SELECT id FROM classes WHERE teacher_id = auth.uid())));

CREATE POLICY "student_profiles_read_admin" ON student_profiles FOR SELECT
  USING (school_id IN (SELECT school_id FROM school_admins WHERE user_id = auth.uid()));

-- Student Parents RLS
ALTER TABLE student_parents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "student_parents_read" ON student_parents FOR SELECT
  USING (parent_user_id = auth.uid()
    OR student_id IN (SELECT id FROM student_profiles WHERE user_id = auth.uid())
    OR student_id IN (SELECT student_id FROM student_parents WHERE parent_user_id = auth.uid()));

CREATE POLICY "student_parents_insert_admin" ON student_parents FOR INSERT
  WITH CHECK (student_id IN (SELECT id FROM student_profiles WHERE school_id IN (
    SELECT school_id FROM school_admins WHERE user_id = auth.uid())));

-- Class Attendance RLS
ALTER TABLE class_attendance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "attendance_read_student" ON class_attendance FOR SELECT
  USING (student_id = auth.uid());

CREATE POLICY "attendance_read_parent" ON class_attendance FOR SELECT
  USING (student_id IN (SELECT student_id FROM student_parents WHERE parent_user_id = auth.uid() AND can_view_attendance = true));

CREATE POLICY "attendance_read_teacher" ON class_attendance FOR SELECT
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid()));

CREATE POLICY "attendance_insert_teacher" ON class_attendance FOR INSERT
  WITH CHECK (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    AND marked_by = auth.uid());

CREATE POLICY "attendance_update_teacher" ON class_attendance FOR UPDATE
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    AND marked_by = auth.uid());

-- Class Announcements RLS
ALTER TABLE class_announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "announcements_read_class_members" ON class_announcements FOR SELECT
  USING (class_id IN (SELECT class_id FROM class_members WHERE user_id = auth.uid())
    OR class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid()));

CREATE POLICY "announcements_read_parents" ON class_announcements FOR SELECT
  USING (visibility IN ('all', 'parents_only')
    AND class_id IN (SELECT DISTINCT class_id FROM student_parents sp
      INNER JOIN student_profiles st ON sp.student_id = st.id
      INNER JOIN class_members cm ON st.user_id = cm.user_id AND cm.class_id = class_announcements.class_id
      WHERE sp.parent_user_id = auth.uid()));

CREATE POLICY "announcements_insert_teacher" ON class_announcements FOR INSERT
  WITH CHECK (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    AND created_by = auth.uid());

CREATE POLICY "announcements_update_teacher" ON class_announcements FOR UPDATE
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    AND created_by = auth.uid());

-- Student Assessment Results RLS
ALTER TABLE student_assessment_results ENABLE ROW LEVEL SECURITY;

CREATE POLICY "assessment_results_read_student" ON student_assessment_results FOR SELECT
  USING (student_id = auth.uid());

CREATE POLICY "assessment_results_read_parent" ON student_assessment_results FOR SELECT
  USING (student_id IN (SELECT student_id FROM student_parents WHERE parent_user_id = auth.uid() AND can_view_results = true));

CREATE POLICY "assessment_results_read_teacher" ON student_assessment_results FOR SELECT
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid()));

CREATE POLICY "assessment_results_insert_teacher" ON student_assessment_results FOR INSERT
  WITH CHECK (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    AND graded_by = auth.uid());

-- Report Cards RLS
ALTER TABLE report_cards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "report_cards_read_student" ON report_cards FOR SELECT
  USING (student_id = auth.uid());

CREATE POLICY "report_cards_read_parent" ON report_cards FOR SELECT
  USING (student_id IN (SELECT student_id FROM student_parents WHERE parent_user_id = auth.uid() AND can_view_results = true));

CREATE POLICY "report_cards_read_teacher" ON report_cards FOR SELECT
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid()));

-- Attendance Notifications RLS
ALTER TABLE attendance_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "attendance_notifications_read_parent" ON attendance_notifications FOR SELECT
  USING (parent_id = auth.uid());

CREATE POLICY "attendance_notifications_insert_teacher" ON attendance_notifications FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "attendance_notifications_update_parent" ON attendance_notifications FOR UPDATE
  USING (parent_id = auth.uid());

-- Parent-Teacher Messages RLS
ALTER TABLE parent_teacher_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "messages_read_participants" ON parent_teacher_messages FOR SELECT
  USING (sender_id = auth.uid() OR recipient_id = auth.uid());

CREATE POLICY "messages_insert_participants" ON parent_teacher_messages FOR INSERT
  WITH CHECK (sender_id = auth.uid()
    AND (recipient_id IN (SELECT id FROM auth.users) OR TRUE));

-- Message Threads RLS
ALTER TABLE message_threads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "threads_read_participants" ON message_threads;

CREATE POLICY "threads_read_participants" ON message_threads FOR SELECT
  USING (participant_1_id = auth.uid() OR participant_2_id = auth.uid());

-- User Notifications RLS
ALTER TABLE user_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "notifications_read_own" ON user_notifications FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "notifications_insert_system" ON user_notifications FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "notifications_update_own" ON user_notifications FOR UPDATE
  USING (user_id = auth.uid());

-- Notification Preferences RLS
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "preferences_read_own" ON notification_preferences FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "preferences_insert_own" ON notification_preferences FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "preferences_update_own" ON notification_preferences FOR UPDATE
  USING (user_id = auth.uid());
