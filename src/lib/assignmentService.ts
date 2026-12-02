import { schoolSupabase as supabase } from './schoolSupabase';
import { notificationsAPI } from '@/services/vindiedu/api';

export interface Assignment {
  id: string;
  class_id: string;
  teacher_id: string;
  title: string;
  description: string;
  instructions: string;
  assignment_file_path: string;
  file_type: string;
  due_date: string;
  created_at: string;
  updated_at: string;
}

export interface AssignmentSubmission {
  id: string;
  assignment_id: string;
  student_id: string;
  submission_file_path: string;
  file_type: string;
  submitted_at: string;
  updated_at: string;
}

export interface AssignmentGrade {
  id: string;
  submission_id: string;
  teacher_id: string;
  grade: number;
  max_grade: number;
  feedback: string;
  graded_at: string;
  updated_at: string;
}

export interface AcademicHistory {
  id: string;
  student_id: string;
  class_id: string;
  assignment_id: string;
  grade: number;
  max_grade: number;
  submission_id: string;
  grade_date: string;
  created_at: string;
}

class AssignmentService {
  // ─── TEACHER: Create/Upload Assignment ───
  async createAssignment(
    classId: string,
    teacherId: string,
    title: string,
    description: string,
    instructions: string,
    assignmentFilePath: string,
    fileType: string,
    dueDate?: string,
    isPublished: boolean = true,
    publishedAt?: string
  ): Promise<Assignment> {
    const { data, error } = await supabase
      .from('assignments')
      .insert({
        class_id: classId,
        teacher_id: teacherId,
        title,
        description,
        instructions,
        assignment_file_path: assignmentFilePath,
        file_type: fileType,
        due_date: dueDate || null,
        is_published: isPublished,
        published_at: isPublished ? (publishedAt || new Date().toISOString()) : null,
      })
      .select()
      .single();

    if (error) throw error;
    const assignment = data as Assignment;

    // If published, create lightweight notifications for enrolled students
    try {
      if (assignment && assignment.class_id && assignment.is_published !== false) {
        const { data: enrollments } = await supabase
          .from('class_enrollments')
          .select('user_id')
          .eq('class_id', assignment.class_id);

        const studentIds = (enrollments || []).map((r: any) => r.user_id).filter(Boolean);

        // Create notifications in parallel (non-blocking best-effort)
        await Promise.allSettled(
          studentIds.map((uid: string) =>
            notificationsAPI.sendNotification({
              user_id: uid,
              sender_id: assignment.teacher_id,
              title: `New assignment: ${assignment.title}`,
              message: assignment.description || assignment.instructions || `New assignment posted in your class.`,
              notification_type: 'assignment',
              related_entity_id: assignment.id,
              related_entity_type: 'assignment',
              action_url: `/classes/${assignment.class_id}/assignments/${assignment.id}`,
            }).catch((e) => {
              // swallow individual errors to avoid failing the parent operation
              console.error('Notification error for user', uid, e);
            })
          )
        );
      }
    } catch (notifErr) {
      console.error('Error creating assignment notifications:', notifErr);
    }

    return assignment;
  }

  // ─── TEACHER: Get all assignments for a class ───
  async getClassAssignments(classId: string): Promise<Assignment[]> {
    const { data, error } = await supabase
      .from('assignments')
      .select('*')
      .eq('class_id', classId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as Assignment[];
  }

  // ─── STUDENT: Get assignments for enrolled class ───
  async getStudentAssignments(studentId: string, classId: string): Promise<Assignment[]> {
    const { data, error } = await supabase
      .from('assignments')
      .select('*')
      .eq('class_id', classId)
      .eq('is_published', true)
      .order('due_date', { ascending: true });

    if (error) throw error;
    return (data || []) as Assignment[];
  }

  // ─── STUDENT: Submit assignment ───
  async submitAssignment(
    assignmentId: string,
    studentId: string,
    submissionFilePath: string,
    fileType: string
  ): Promise<AssignmentSubmission> {
    const { data, error } = await supabase
      .from('assignment_submissions')
      .upsert(
        {
          assignment_id: assignmentId,
          student_id: studentId,
          submission_file_path: submissionFilePath,
          file_type: fileType,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'assignment_id,student_id' }
      )
      .select()
      .single();

    if (error) throw error;
    return data as AssignmentSubmission;
  }

  // ─── STUDENT: Get submission for assignment ───
  async getStudentSubmission(
    assignmentId: string,
    studentId: string
  ): Promise<AssignmentSubmission | null> {
    const { data, error } = await supabase
      .from('assignment_submissions')
      .select('*')
      .eq('assignment_id', assignmentId)
      .eq('student_id', studentId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return (data as AssignmentSubmission) || null;
  }

  // ─── TEACHER: Get submissions for assignment ───
  async getAssignmentSubmissions(assignmentId: string): Promise<AssignmentSubmission[]> {
    const { data, error } = await supabase
      .from('assignment_submissions')
      .select('*, users:student_id(name, email)')
      .eq('assignment_id', assignmentId)
      .order('submitted_at', { ascending: false });

    if (error) throw error;
    return (data || []) as AssignmentSubmission[];
  }

  // ─── TEACHER: Grade assignment submission ───
  async gradeSubmission(
    submissionId: string,
    teacherId: string,
    grade: number,
    maxGrade: number = 100,
    feedback: string = ''
  ): Promise<AssignmentGrade> {
    const { data, error } = await supabase
      .from('assignment_grades')
      .upsert(
        {
          submission_id: submissionId,
          teacher_id: teacherId,
          grade,
          max_grade: maxGrade,
          feedback,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'submission_id' }
      )
      .select()
      .single();

    if (error) throw error;

    // Also add to academic history
    const submission = await supabase
      .from('assignment_submissions')
      .select('assignment_id, student_id')
      .eq('id', submissionId)
      .single();

    if (submission.data) {
      await supabase.from('student_academic_history').insert({
        student_id: submission.data.student_id,
        class_id: (await supabase
          .from('assignments')
          .select('class_id')
          .eq('id', submission.data.assignment_id)
          .single()).data?.class_id,
        assignment_id: submission.data.assignment_id,
        submission_id: submissionId,
        grade,
        max_grade: maxGrade,
        grade_date: new Date().toISOString(),
      });
    }

    return data as AssignmentGrade;
  }

  // ─── STUDENT: Get grades for submissions ───
  async getStudentGrades(studentId: string, classId: string): Promise<AssignmentGrade[]> {
    const { data, error } = await supabase
      .from('assignment_grades')
      .select('*, assignment_submissions(assignment_id, assignment:assignment_id(title, due_date))')
      .eq('assignment_submissions.student_id', studentId)
      .order('graded_at', { ascending: false });

    if (error) throw error;
    return (data || []) as AssignmentGrade[];
  }

  // ─── STUDENT: Get academic history ───
  async getAcademicHistory(studentId: string): Promise<AcademicHistory[]> {
    const { data, error } = await supabase
      .from('student_academic_history')
      .select('*, class:class_id(name), assignment:assignment_id(title)')
      .eq('student_id', studentId)
      .order('grade_date', { ascending: false });

    if (error) throw error;
    return (data || []) as AcademicHistory[];
  }

  // ─── AI: Save assignment attempt (for tertiary students) ───
  async saveAIAssignmentAttempt(
    studentId: string,
    assignmentId: string | null,
    title: string,
    description: string,
    content: string,
    aiResponse: string,
    attemptType: 'assignment_writer' | 'project_writer' = 'assignment_writer',
    tokensUsed: number = 0
  ): Promise<any> {
    const { data, error } = await supabase
      .from('ai_assignment_attempts')
      .insert({
        student_id: studentId,
        assignment_id: assignmentId,
        title,
        description,
        content,
        ai_response: aiResponse,
        attempt_type: attemptType,
        tokens_used: tokensUsed,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  // ─── AI: Get AI attempts for student ───
  async getStudentAIAttempts(studentId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('ai_assignment_attempts')
      .select('*')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as any[];
  }

  // ─── UPLOAD: Get signed URL for file upload ───
  async getSignedUploadUrl(bucket: string, path: string, expiresIn: number = 3600): Promise<string> {
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUploadUrl(path);

    if (error) throw error;
    return data?.signedUrl || '';
  }

  // ─── DOWNLOAD: Get signed URL for file download ───
  async getSignedDownloadUrl(bucket: string, path: string, expiresIn: number = 3600): Promise<string> {
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, expiresIn);

    if (error) throw error;
    return data?.signedUrl || '';
  }
}

export default new AssignmentService();
