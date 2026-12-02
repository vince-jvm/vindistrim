-- VindiEducation Class Registration, Subject, Student Invitation, and File Upload Tables
-- Migration for complete class management system

-- Class Subject Table
CREATE TABLE IF NOT EXISTS class_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT unique_subject_per_class UNIQUE(class_id, name)
);

-- Class Registration Table (for students to register/enroll in classes)
CREATE TABLE IF NOT EXISTS class_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- pending, approved, rejected, withdrawn
  registration_code VARCHAR(50),
  registration_date TIMESTAMP DEFAULT NOW(),
  approved_date TIMESTAMP,
  approved_by UUID REFERENCES auth.users(id),
  rejection_reason TEXT,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_registration UNIQUE(class_id, user_id)
);

-- Student Invitation Table (for teachers to invite specific students)
CREATE TABLE IF NOT EXISTS student_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_email VARCHAR(255) NOT NULL,
  student_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  invited_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- pending, accepted, rejected, expired
  invitation_token VARCHAR(255) UNIQUE,
  expires_at TIMESTAMP NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  accepted_at TIMESTAMP,
  rejected_at TIMESTAMP,
  message TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Class Material File Upload Table
CREATE TABLE IF NOT EXISTS class_material_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES class_subjects(id) ON DELETE SET NULL,
  file_name VARCHAR(255) NOT NULL,
  file_type VARCHAR(50) NOT NULL, -- pdf, doc, docx, ppt, pptx, txt, image, video, etc.
  file_size INT NOT NULL, -- in bytes
  file_url VARCHAR(500),
  storage_path VARCHAR(500),
  uploaded_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  description TEXT,
  visibility VARCHAR(50) NOT NULL DEFAULT 'class', -- class (all students), teacher_only, specific_students
  view_count INT DEFAULT 0,
  download_count INT DEFAULT 0,
  is_assignment BOOLEAN DEFAULT FALSE,
  assignment_due_date TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE class_material_files
  ADD COLUMN IF NOT EXISTS subject_id UUID REFERENCES class_subjects(id) ON DELETE SET NULL;

-- Student File Submission Table (for students submitting completed assignments)
CREATE TABLE IF NOT EXISTS student_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_file_id UUID NOT NULL REFERENCES class_material_files(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name VARCHAR(255) NOT NULL,
  file_url VARCHAR(500),
  storage_path VARCHAR(500),
  status VARCHAR(50) NOT NULL DEFAULT 'submitted', -- submitted, graded, returned
  grade NUMERIC(5, 2),
  feedback TEXT,
  graded_by UUID REFERENCES auth.users(id),
  graded_at TIMESTAMP,
  submitted_at TIMESTAMP DEFAULT NOW(),
  late_submission BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_submission UNIQUE(material_file_id, student_id)
);

ALTER TABLE student_submissions
  ADD COLUMN IF NOT EXISTS status VARCHAR(50) NOT NULL DEFAULT 'submitted';

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_class_subjects_class_id ON class_subjects(class_id);
CREATE INDEX IF NOT EXISTS idx_class_subjects_created_by ON class_subjects(created_by);
CREATE INDEX IF NOT EXISTS idx_class_registrations_class_id ON class_registrations(class_id);
CREATE INDEX IF NOT EXISTS idx_class_registrations_user_id ON class_registrations(user_id);
CREATE INDEX IF NOT EXISTS idx_class_registrations_status ON class_registrations(status);
CREATE INDEX IF NOT EXISTS idx_student_invitations_class_id ON student_invitations(class_id);
CREATE INDEX IF NOT EXISTS idx_student_invitations_student_email ON student_invitations(student_email);
CREATE INDEX IF NOT EXISTS idx_student_invitations_status ON student_invitations(status);
CREATE INDEX IF NOT EXISTS idx_student_invitations_token ON student_invitations(invitation_token);
CREATE INDEX IF NOT EXISTS idx_class_material_files_class_id ON class_material_files(class_id);
CREATE INDEX IF NOT EXISTS idx_class_material_files_subject_id ON class_material_files(subject_id);
CREATE INDEX IF NOT EXISTS idx_class_material_files_uploaded_by ON class_material_files(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_student_submissions_material_id ON student_submissions(material_file_id);
CREATE INDEX IF NOT EXISTS idx_student_submissions_student_id ON student_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_student_submissions_status ON student_submissions(status);

-- Row Level Security Policies

-- Class Subjects RLS
ALTER TABLE class_subjects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "class_subjects_read" ON class_subjects FOR SELECT
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    OR class_id IN (SELECT class_id FROM class_members WHERE user_id = auth.uid()));

CREATE POLICY "class_subjects_insert" ON class_subjects FOR INSERT
  WITH CHECK (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    AND created_by = auth.uid());

CREATE POLICY "class_subjects_update" ON class_subjects FOR UPDATE
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    AND created_by = auth.uid());

CREATE POLICY "class_subjects_delete" ON class_subjects FOR DELETE
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    AND created_by = auth.uid());

-- Class Registrations RLS
ALTER TABLE class_registrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "class_registrations_read_teacher" ON class_registrations FOR SELECT
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid()));

CREATE POLICY "class_registrations_read_student" ON class_registrations FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "class_registrations_insert_own" ON class_registrations FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "class_registrations_update_teacher" ON class_registrations FOR UPDATE
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid()));

-- Student Invitations RLS
ALTER TABLE student_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "student_invitations_read_teacher" ON student_invitations FOR SELECT
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid()));

CREATE POLICY "student_invitations_read_student" ON student_invitations FOR SELECT
  USING (student_id = auth.uid() OR student_email = (SELECT email FROM auth.users WHERE id = auth.uid()));

CREATE POLICY "student_invitations_insert" ON student_invitations FOR INSERT
  WITH CHECK (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    AND invited_by = auth.uid());

-- Class Material Files RLS
ALTER TABLE class_material_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "class_material_read_teacher" ON class_material_files FOR SELECT
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid()));

CREATE POLICY "class_material_read_student" ON class_material_files FOR SELECT
  USING (class_id IN (SELECT class_id FROM class_members WHERE user_id = auth.uid() AND role = 'student'));

CREATE POLICY "class_material_insert" ON class_material_files FOR INSERT
  WITH CHECK (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    AND uploaded_by = auth.uid());

CREATE POLICY "class_material_update" ON class_material_files FOR UPDATE
  USING (class_id IN (SELECT id FROM classes WHERE teacher_id = auth.uid())
    AND uploaded_by = auth.uid());

-- Student Submissions RLS
ALTER TABLE student_submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "student_submissions_read_own" ON student_submissions FOR SELECT
  USING (student_id = auth.uid());

CREATE POLICY "student_submissions_read_teacher" ON student_submissions FOR SELECT
  USING (material_file_id IN (
    SELECT id FROM class_material_files WHERE class_id IN (
      SELECT id FROM classes WHERE teacher_id = auth.uid()
    )
  ));

CREATE POLICY "student_submissions_insert" ON student_submissions FOR INSERT
  WITH CHECK (student_id = auth.uid());

CREATE POLICY "student_submissions_update_teacher" ON student_submissions FOR UPDATE
  USING (material_file_id IN (
    SELECT id FROM class_material_files WHERE class_id IN (
      SELECT id FROM classes WHERE teacher_id = auth.uid()
    )
  ));
