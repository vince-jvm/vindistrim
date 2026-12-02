// VindiEducation API Service Layer
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';
import type {
  School,
  SchoolAdmin,
  StudentProfile,
  StudentParent,
  ClassAttendance,
  AttendanceReport,
  ClassAnnouncement,
  StudentAssessmentResult,
  ReportCard,
  ParentTeacherMessage,
  UserNotification,
  NotificationPreferences,
  CreateSchoolInput,
  CreateStudentProfileInput,
  LinkParentInput,
  MarkAttendanceInput,
  CreateAnnouncementInput,
  PostResultInput,
  CreateReportCardInput,
  SendMessageInput,
  SendNotificationInput,
  UpdateNotificationPreferencesInput,
  PaginatedResponse,
  ApiResponse,
} from '@/types/vindiedu';

// ============================================================================
// SCHOOL MANAGEMENT API
// ============================================================================

export const schoolAPI = {
  // Get all schools
  async getAllSchools(): Promise<School[]> {
    // Force refresh schema cache
    try {
      await supabase.from('schools').select('*').limit(0);
    } catch {}
    
    const { data, error } = await supabase
      .from('schools')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },

  // Get single school
  async getSchoolById(schoolId: string): Promise<School> {
    // Force refresh schema cache
    try {
      await supabase.from('schools').select('*').limit(0);
    } catch {}
    
    const { data, error } = await supabase
      .from('schools')
      .select('*')
      .eq('id', schoolId)
      .single();
    
    if (error) throw error;
    return data;
  },

  // Create school
  async createSchool(schoolData: CreateSchoolInput): Promise<School> {
    // Force refresh schema cache
    try {
      await supabase.from('schools').select('*').limit(0);
    } catch {}
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    const userId = userData?.user?.id;
    if (!userId) throw new Error('Unable to determine current user for school creation');

    // Insert without select to avoid schema cache issues
    const { error: insertError } = await supabase
      .from('schools')
      .insert([{ ...schoolData, admin_id: userId }]);
    
    if (insertError) throw insertError;
    
    // Fetch created record by checking the school name
    const { data, error } = await supabase
      .from('schools')
      .select('*')
      .eq('name', schoolData.name)
      .single();
    
    if (error) throw error;
    return data;
  },

  // Update school
  async updateSchool(schoolId: string, updates: Partial<School>): Promise<School> {
    // Force refresh schema cache
    try {
      await supabase.from('schools').select('*').limit(0);
    } catch {}
    
    const { data, error } = await supabase
      .from('schools')
      .update(updates)
      .eq('id', schoolId)
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },

  // Delete school
  async deleteSchool(schoolId: string): Promise<void> {
    // Force refresh schema cache
    try {
      await supabase.from('schools').select('*').limit(0);
    } catch {}
    
    const { error } = await supabase
      .from('schools')
      .delete()
      .eq('id', schoolId);
    
    if (error) throw error;
  },

  // Get school admin
  async getSchoolAdmin(schoolId: string): Promise<SchoolAdmin[]> {
    const { data, error } = await supabase
      .from('school_admins')
      .select('*')
      .eq('school_id', schoolId);
    
    if (error) throw error;
    return data || [];
  },

  // Add school admin
  async addSchoolAdmin(
    schoolId: string,
    userId: string,
    role: 'admin' | 'super_admin' | 'principal' = 'admin'
  ): Promise<SchoolAdmin> {
    const { data, error } = await supabase
      .from('school_admins')
      .insert([{
        school_id: schoolId,
        user_id: userId,
        role,
        permissions: ['read', 'write', 'delete'],
        is_active: true,
        joined_at: new Date().toISOString(),
      }])
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },

  // Remove school admin
  async removeSchoolAdmin(adminId: string): Promise<void> {
    const { error } = await supabase
      .from('school_admins')
      .delete()
      .eq('id', adminId);
    
    if (error) throw error;
  },
};

// ============================================================================
// STUDENT & PARENT MANAGEMENT API
// ============================================================================

export const studentAPI = {
  // Get student profile
  async getStudentProfile(userId: string): Promise<StudentProfile> {
    const { data, error } = await supabase
      .from('student_profiles')
      .select('*')
      .eq('user_id', userId)
      .single();
    
    if (error) throw error;
    return data;
  },

  // Get student profile by ID
  async getStudentProfileById(profileId: string): Promise<StudentProfile> {
    const { data, error } = await supabase
      .from('student_profiles')
      .select('*')
      .eq('id', profileId)
      .single();
    
    if (error) throw error;
    return data;
  },

  // Create student profile
  async createStudentProfile(data: CreateStudentProfileInput): Promise<StudentProfile> {
    const { data: result, error } = await supabase
      .from('student_profiles')
      .insert([data])
      .select()
      .single();
    
    if (error) throw error;
    return result;
  },

  // Update student profile
  async updateStudentProfile(
    profileId: string,
    updates: Partial<StudentProfile>
  ): Promise<StudentProfile> {
    const { data, error } = await supabase
      .from('student_profiles')
      .update(updates)
      .eq('id', profileId)
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },

  // Get parents for student
  async getStudentParents(studentId: string): Promise<StudentParent[]> {
    const { data, error } = await supabase
      .from('student_parents')
      .select('*')
      .eq('student_id', studentId);
    
    if (error) throw error;
    return data || [];
  },

  // Link parent to student
  async linkParentToStudent(input: LinkParentInput): Promise<StudentParent> {
    // First, find parent user by email
    const { data: parentUser } = await supabase
      .from('auth.users')
      .select('id')
      .eq('email', input.parent_email)
      .single();

    if (!parentUser) {
      throw new Error(`Parent with email ${input.parent_email} not found`);
    }

    const { data, error } = await supabase
      .from('student_parents')
      .insert([{
        student_id: input.student_id,
        parent_user_id: parentUser.id,
        relationship: input.relationship,
        is_primary_contact: input.is_primary_contact || false,
        can_view_attendance: true,
        can_view_results: true,
        can_view_announcements: true,
        can_message_teacher: true,
      }])
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },

  // Remove parent from student
  async unlinkParent(studentParentId: string): Promise<void> {
    const { error } = await supabase
      .from('student_parents')
      .delete()
      .eq('id', studentParentId);
    
    if (error) throw error;
  },

  // Get students by school
  async getStudentsBySchool(schoolId: string): Promise<StudentProfile[]> {
    const { data, error } = await supabase
      .from('student_profiles')
      .select('*')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },

  // Get students by class
  async getStudentsByClass(classId: string): Promise<StudentProfile[]> {
    const { data, error } = await supabase
      .from('student_profiles')
      .select('*')
      .in('user_id', (
        await supabase
          .from('class_members')
          .select('user_id')
          .eq('class_id', classId)
      ).data?.map(m => m.user_id) || []);
    
    if (error) throw error;
    return data || [];
  },
};

// ============================================================================
// ATTENDANCE API
// ============================================================================

export const attendanceAPI = {
  // Mark attendance
  async markAttendance(input: MarkAttendanceInput): Promise<ClassAttendance[]> {
    const userId = (await supabase.auth.getUser()).data.user?.id;
    
    const attendanceRecords = input.students.map(student => ({
      class_id: input.class_id,
      student_id: student.student_id,
      attendance_date: input.attendance_date,
      status: student.status,
      remarks: student.remarks,
      marked_by: userId,
    }));

    const { data, error } = await supabase
      .from('class_attendance')
      .upsert(attendanceRecords, {
        onConflict: 'class_id,student_id,attendance_date',
      })
      .select();
    
    if (error) throw error;
    return data || [];
  },

  // Get attendance for class
  async getClassAttendance(
    classId: string,
    startDate?: string,
    endDate?: string
  ): Promise<ClassAttendance[]> {
    let query = supabase
      .from('class_attendance')
      .select('*')
      .eq('class_id', classId);

    if (startDate) {
      query = query.gte('attendance_date', startDate);
    }
    if (endDate) {
      query = query.lte('attendance_date', endDate);
    }

    const { data, error } = await query.order('attendance_date', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },

  // Get student attendance
  async getStudentAttendance(
    studentId: string,
    classId?: string
  ): Promise<ClassAttendance[]> {
    let query = supabase
      .from('class_attendance')
      .select('*')
      .eq('student_id', studentId);

    if (classId) {
      query = query.eq('class_id', classId);
    }

    const { data, error } = await query.order('attendance_date', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },

  // Generate attendance report
  async generateAttendanceReport(
    studentId: string,
    classId: string,
    periodStart: string,
    periodEnd: string
  ): Promise<AttendanceReport> {
    const { data: attendance } = await supabase
      .from('class_attendance')
      .select('status')
      .eq('student_id', studentId)
      .eq('class_id', classId)
      .gte('attendance_date', periodStart)
      .lte('attendance_date', periodEnd);

    const attendanceRecords = attendance || [];
    const total_days = attendanceRecords.length;
    const present_days = attendanceRecords.filter(a => a.status === 'present').length;
    const absent_days = attendanceRecords.filter(a => a.status === 'absent').length;
    const late_days = attendanceRecords.filter(a => a.status === 'late').length;
    const excused_days = attendanceRecords.filter(a => a.status === 'excused').length;
    const half_days = attendanceRecords.filter(a => a.status === 'half_day').length;
    const attendance_percentage = total_days > 0 
      ? ((present_days + half_days * 0.5) / total_days) * 100 
      : 0;

    const { data, error } = await supabase
      .from('attendance_reports')
      .insert([{
        student_id: studentId,
        class_id: classId,
        period_start: periodStart,
        period_end: periodEnd,
        total_days,
        present_days,
        absent_days,
        late_days,
        excused_days,
        half_days,
        attendance_percentage: Math.round(attendance_percentage * 100) / 100,
      }])
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },

  // Get attendance reports for student
  async getStudentAttendanceReports(studentId: string): Promise<AttendanceReport[]> {
    const { data, error } = await supabase
      .from('attendance_reports')
      .select('*')
      .eq('student_id', studentId)
      .order('period_end', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },
};

// ============================================================================
// ANNOUNCEMENTS API
// ============================================================================

export const announcementAPI = {
  // Get class announcements
  async getClassAnnouncements(classId: string): Promise<ClassAnnouncement[]> {
    const { data, error } = await supabase
      .from('class_announcements')
      .select('*')
      .eq('class_id', classId)
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },

  // Get single announcement
  async getAnnouncement(announcementId: string): Promise<ClassAnnouncement> {
    const { data, error } = await supabase
      .from('class_announcements')
      .select('*')
      .eq('id', announcementId)
      .single();
    
    if (error) throw error;
    return data;
  },

  // Create announcement
  async createAnnouncement(input: CreateAnnouncementInput): Promise<ClassAnnouncement> {
    const userId = (await supabase.auth.getUser()).data.user?.id;
    
    const { data, error } = await supabase
      .from('class_announcements')
      .insert([{
        ...input,
        created_by: userId,
      }])
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },

  // Update announcement
  async updateAnnouncement(
    announcementId: string,
    updates: Partial<ClassAnnouncement>
  ): Promise<ClassAnnouncement> {
    const { data, error } = await supabase
      .from('class_announcements')
      .update(updates)
      .eq('id', announcementId)
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },

  // Delete announcement
  async deleteAnnouncement(announcementId: string): Promise<void> {
    const { error } = await supabase
      .from('class_announcements')
      .delete()
      .eq('id', announcementId);
    
    if (error) throw error;
  },

  // Mark announcement as read
  async markAnnouncementAsRead(announcementId: string): Promise<void> {
    const userId = (await supabase.auth.getUser()).data.user?.id;
    
    await supabase
      .from('announcement_reads')
      .insert([{
        announcement_id: announcementId,
        user_id: userId,
      }])
      .select();
  },

  // Get read count for announcement
  async getAnnouncementReadCount(announcementId: string): Promise<number> {
    const { data, error } = await supabase
      .from('announcement_reads')
      .select('id', { count: 'exact', head: true })
      .eq('announcement_id', announcementId);
    
    if (error) throw error;
    return data?.length || 0;
  },
};

// ============================================================================
// ASSESSMENT & GRADES API
// ============================================================================

export const gradesAPI = {
  // Post student result
  async postResult(input: PostResultInput): Promise<StudentAssessmentResult> {
    const userId = (await supabase.auth.getUser()).data.user?.id;
    const percentage = (input.score / (input.max_score || 100)) * 100;

    const { data, error } = await supabase
      .from('student_assessment_results')
      .upsert([{
        assessment_id: input.assessment_id,
        class_id: input.class_id,
        subject_id: input.subject_id,
        student_id: input.student_id,
        score: input.score,
        max_score: input.max_score || 100,
        percentage: Math.round(percentage * 100) / 100,
        feedback: input.feedback,
        remarks: input.remarks,
        graded_by: userId,
        graded_at: new Date().toISOString(),
      }], {
        onConflict: 'assessment_id,class_id,subject_id,student_id',
      })
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },

  // Get student results
  async getStudentResults(studentId: string): Promise<StudentAssessmentResult[]> {
    const { data, error } = await supabase
      .from('student_assessment_results')
      .select('*')
      .eq('student_id', studentId)
      .order('graded_at', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },

  // Get class results
  async getClassResults(classId: string): Promise<StudentAssessmentResult[]> {
    const { data, error } = await supabase
      .from('student_assessment_results')
      .select('*')
      .eq('class_id', classId)
      .order('graded_at', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },

  // Create report card
  async createReportCard(input: CreateReportCardInput): Promise<ReportCard> {
    const { data, error } = await supabase
      .from('report_cards')
      .insert([input])
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },

  // Get student report cards
  async getStudentReportCards(studentId: string): Promise<ReportCard[]> {
    const { data, error } = await supabase
      .from('report_cards')
      .select('*')
      .eq('student_id', studentId)
      .order('term_end', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },

  // Get single report card
  async getReportCard(reportCardId: string): Promise<ReportCard> {
    const { data, error } = await supabase
      .from('report_cards')
      .select('*')
      .eq('id', reportCardId)
      .single();
    
    if (error) throw error;
    return data;
  },

  // Publish report card
  async publishReportCard(reportCardId: string): Promise<ReportCard> {
    const { data, error } = await supabase
      .from('report_cards')
      .update({ published_at: new Date().toISOString() })
      .eq('id', reportCardId)
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },
};

// ============================================================================
// MESSAGING API
// ============================================================================

export const messagingAPI = {
  // Send message
  async sendMessage(input: SendMessageInput): Promise<ParentTeacherMessage> {
    const userId = (await supabase.auth.getUser()).data.user?.id;
    
    const { data, error } = await supabase
      .from('parent_teacher_messages')
      .insert([{
        sender_id: userId,
        ...input,
      }])
      .select()
      .single();
    
    if (error) throw error;
    
    // Create or update thread
    await supabase
      .from('message_threads')
      .upsert({
        participant_1_id: userId,
        participant_2_id: input.recipient_id,
        last_message_id: data.id,
        last_message_at: data.created_at,
      }, {
        onConflict: 'participant_1_id,participant_2_id',
      });

    return data;
  },

  // Get messages between two users
  async getMessages(recipientId: string): Promise<ParentTeacherMessage[]> {
    const userId = (await supabase.auth.getUser()).data.user?.id;
    
    const { data, error } = await supabase
      .from('parent_teacher_messages')
      .select('*')
      .or(`and(sender_id.eq.${userId},recipient_id.eq.${recipientId}),and(sender_id.eq.${recipientId},recipient_id.eq.${userId})`)
      .order('created_at', { ascending: true });
    
    if (error) throw error;
    return data || [];
  },

  // Get message threads
  async getMessageThreads(): Promise<any[]> {
    const userId = (await supabase.auth.getUser()).data.user?.id;
    
    const { data, error } = await supabase
      .from('message_threads')
      .select(`
        *,
        last_message:parent_teacher_messages(*)
      `)
      .or(`participant_1_id.eq.${userId},participant_2_id.eq.${userId}`)
      .order('last_message_at', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },

  // Mark message as read
  async markMessageAsRead(messageId: string): Promise<void> {
    const { error } = await supabase
      .from('parent_teacher_messages')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', messageId);
    
    if (error) throw error;
  },
};

// ============================================================================
// NOTIFICATIONS API
// ============================================================================

export const notificationsAPI = {
  // Send notification
  async sendNotification(input: SendNotificationInput): Promise<UserNotification> {
    const { data, error } = await supabase
      .from('user_notifications')
      .insert([{
        ...input,
        created_at: new Date().toISOString(),
      }])
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },

  // Get user notifications
  async getUserNotifications(
    userId: string,
    unreadOnly: boolean = false
  ): Promise<UserNotification[]> {
    let query = supabase
      .from('user_notifications')
      .select('*')
      .eq('user_id', userId);

    if (unreadOnly) {
      query = query.eq('is_read', false);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },

  // Mark notification as read
  async markNotificationAsRead(notificationId: string): Promise<void> {
    const { error } = await supabase
      .from('user_notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', notificationId);
    
    if (error) throw error;
  },

  // Mark all notifications as read
  async markAllNotificationsAsRead(userId: string): Promise<void> {
    const { error } = await supabase
      .from('user_notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('is_read', false);
    
    if (error) throw error;
  },

  // Get notification preferences
  async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    const { data, error } = await supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .single();
    
    if (error && error.code !== 'PGRST116') throw error;
    
    return data || {
      id: '',
      user_id: userId,
      attendance_notifications: true,
      results_notifications: true,
      announcement_notifications: true,
      message_notifications: true,
      event_notifications: true,
      email_notifications: true,
      sms_notifications: false,
      push_notifications: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  },

  // Update notification preferences
  async updateNotificationPreferences(
    userId: string,
    updates: UpdateNotificationPreferencesInput
  ): Promise<NotificationPreferences> {
    const { data, error } = await supabase
      .from('notification_preferences')
      .upsert({
        user_id: userId,
        ...updates,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id',
      })
      .select()
      .single();
    
    if (error) throw error;
    return data;
  },
};

// ============================================================================
// BULK OPERATIONS
// ============================================================================

export const bulkOperationsAPI = {
  // Send notification to class
  async sendClassNotification(
    classId: string,
    notification: Omit<SendNotificationInput, 'user_id'>
  ): Promise<UserNotification[]> {
    // Get all class members
    const { data: members } = await supabase
      .from('class_members')
      .select('user_id')
      .eq('class_id', classId);

    if (!members || members.length === 0) return [];

    // Send notification to each member
    const notifications = await Promise.all(
      members.map(member =>
        notificationsAPI.sendNotification({
          ...notification,
          user_id: member.user_id,
        })
      )
    );

    return notifications;
  },

  // Send notification to parents of class
  async sendParentNotification(
    classId: string,
    notification: Omit<SendNotificationInput, 'user_id'>
  ): Promise<UserNotification[]> {
    // Get all students in class
    const { data: classMembers } = await supabase
      .from('class_members')
      .select('user_id')
      .eq('class_id', classId);

    if (!classMembers || classMembers.length === 0) return [];

    // Get parents for each student
    const { data: parentLinks } = await supabase
      .from('student_parents')
      .select('parent_user_id')
      .in('student_id', 
        (await Promise.all(
          classMembers.map(async cm => {
            const { data } = await supabase
              .from('student_profiles')
              .select('id')
              .eq('user_id', cm.user_id)
              .single();
            return data?.id;
          })
        )).filter(Boolean)
      );

    if (!parentLinks || parentLinks.length === 0) return [];

    // Send notification to each parent
    const notifications = await Promise.all(
      parentLinks.map(parent =>
        notificationsAPI.sendNotification({
          ...notification,
          user_id: parent.parent_user_id,
        })
      )
    );

    return notifications;
  },
};
