// VindiEducation Complete Integration - TypeScript Types

// ============================================================================
// SCHOOL MANAGEMENT TYPES
// ============================================================================

export interface School {
  id: string;
  name: string;
  email: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  logo_url?: string;
  description?: string;
  established_year?: number;
  principal_name?: string;
  principal_email?: string;
  website?: string;
  status: 'active' | 'inactive' | 'suspended';
  subscription_plan: 'basic' | 'pro' | 'enterprise';
  max_students: number;
  max_classes: number;
  max_teachers: number;
  created_at: string;
  updated_at: string;
}

export type SchoolAdminRole = 'admin' | 'super_admin' | 'principal';

export interface SchoolAdmin {
  id: string;
  school_id: string;
  user_id: string;
  role: SchoolAdminRole;
  permissions: string[];
  is_active: boolean;
  invited_by?: string;
  invitation_token?: string;
  invitation_expires_at?: string;
  joined_at?: string;
  created_at: string;
  updated_at: string;
}

export interface CreateSchoolInput {
  name: string;
  email: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  principal_name?: string;
  principal_email?: string;
  website?: string;
  description?: string;
  established_year?: number;
}

// ============================================================================
// STUDENT-PARENT TYPES
// ============================================================================

export interface StudentProfile {
  id: string;
  user_id: string;
  school_id: string;
  roll_number?: string;
  date_of_birth?: string;
  gender?: string;
  blood_group?: string;
  address?: string;
  phone?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  medical_information?: string;
  created_at: string;
  updated_at: string;
}

export type StudentParentRelationship = 'mother' | 'father' | 'guardian' | 'other';

export interface StudentParent {
  id: string;
  student_id: string;
  parent_user_id: string;
  relationship: StudentParentRelationship;
  is_primary_contact: boolean;
  can_view_attendance: boolean;
  can_view_results: boolean;
  can_view_announcements: boolean;
  can_message_teacher: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateStudentProfileInput {
  user_id: string;
  school_id: string;
  roll_number?: string;
  date_of_birth?: string;
  gender?: string;
  blood_group?: string;
  address?: string;
  phone?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  medical_information?: string;
}

export interface LinkParentInput {
  student_id: string;
  parent_email: string;
  relationship: StudentParentRelationship;
  is_primary_contact?: boolean;
}

// ============================================================================
// ATTENDANCE TYPES
// ============================================================================

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused' | 'half_day';

export interface ClassAttendance {
  id: string;
  class_id: string;
  student_id: string;
  attendance_date: string;
  status: AttendanceStatus;
  marked_by: string;
  remarks?: string;
  created_at: string;
  updated_at: string;
}

export interface AttendanceReport {
  id: string;
  student_id: string;
  class_id: string;
  period_start: string;
  period_end: string;
  total_days: number;
  present_days: number;
  absent_days: number;
  late_days: number;
  excused_days: number;
  half_days: number;
  attendance_percentage: number;
  generated_at: string;
  created_at: string;
}

export interface MarkAttendanceInput {
  class_id: string;
  attendance_date: string;
  students: Array<{
    student_id: string;
    status: AttendanceStatus;
    remarks?: string;
  }>;
}

// ============================================================================
// ANNOUNCEMENTS TYPES
// ============================================================================

export type AnnouncementType = 'general' | 'urgent' | 'holiday' | 'event' | 'assignment';
export type AnnouncementVisibility = 'all' | 'teachers_only' | 'parents_only';

export interface ClassAnnouncement {
  id: string;
  class_id: string;
  title: string;
  content: string;
  announcement_type: AnnouncementType;
  created_by: string;
  visibility: AnnouncementVisibility;
  attachment_url?: string;
  scheduled_for?: string;
  expires_at?: string;
  is_pinned: boolean;
  view_count: number;
  created_at: string;
  updated_at: string;
}

export interface AnnouncementRead {
  id: string;
  announcement_id: string;
  user_id: string;
  read_at: string;
}

export interface CreateAnnouncementInput {
  class_id: string;
  title: string;
  content: string;
  announcement_type?: AnnouncementType;
  visibility?: AnnouncementVisibility;
  attachment_url?: string;
  scheduled_for?: string;
  expires_at?: string;
  is_pinned?: boolean;
}

// ============================================================================
// ASSESSMENT & GRADES TYPES
// ============================================================================

export interface AssessmentType {
  id: string;
  school_id: string;
  name: string;
  weight: number;
  description?: string;
  grading_scale: string;
  created_at: string;
  updated_at: string;
}

export interface StudentAssessmentResult {
  id: string;
  assessment_id: string;
  class_id: string;
  subject_id: string;
  student_id: string;
  score: number;
  max_score: number;
  percentage: number;
  grade?: string;
  feedback?: string;
  remarks?: string;
  graded_by: string;
  graded_at: string;
  created_at: string;
  updated_at: string;
}

export interface ReportCard {
  id: string;
  student_id: string;
  class_id: string;
  term_name: string;
  term_start: string;
  term_end: string;
  overall_grade?: string;
  overall_percentage?: number;
  subject_grades?: Record<string, any>;
  strengths?: string;
  areas_for_improvement?: string;
  teacher_comments?: string;
  principal_signature_date?: string;
  published_at?: string;
  created_at: string;
  updated_at: string;
}

export interface PostResultInput {
  assessment_id: string;
  class_id: string;
  subject_id: string;
  student_id: string;
  score: number;
  max_score?: number;
  feedback?: string;
  remarks?: string;
}

export interface CreateReportCardInput {
  student_id: string;
  class_id: string;
  term_name: string;
  term_start: string;
  term_end: string;
  overall_grade?: string;
  overall_percentage?: number;
  subject_grades?: Record<string, any>;
  strengths?: string;
  areas_for_improvement?: string;
  teacher_comments?: string;
}

// ============================================================================
// PARENT-TEACHER COMMUNICATION TYPES
// ============================================================================

export type MessageType = 'message' | 'concern' | 'feedback' | 'inquiry';
export type MessagePriority = 'normal' | 'high' | 'urgent';

export interface ParentTeacherMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  class_id?: string;
  student_id?: string;
  subject?: string;
  message_content: string;
  attachment_url?: string;
  is_read: boolean;
  read_at?: string;
  message_type: MessageType;
  priority: MessagePriority;
  created_at: string;
  updated_at: string;
}

export interface MessageThread {
  id: string;
  participant_1_id: string;
  participant_2_id: string;
  class_id?: string;
  last_message_id?: string;
  last_message_at?: string;
  created_at: string;
  updated_at: string;
}

export interface SendMessageInput {
  recipient_id: string;
  class_id?: string;
  student_id?: string;
  subject?: string;
  message_content: string;
  attachment_url?: string;
  message_type?: MessageType;
  priority?: MessagePriority;
}

// ============================================================================
// NOTIFICATIONS TYPES
// ============================================================================

export type NotificationType = 'attendance' | 'results' | 'announcement' | 'message' | 'system' | 'event';
export type NotificationPriority = 'normal' | 'high' | 'urgent';

export interface NotificationTemplate {
  id: string;
  name: string;
  title_template?: string;
  message_template?: string;
  category?: string;
  created_at: string;
}

export interface UserNotification {
  id: string;
  user_id: string;
  template_id?: string;
  title: string;
  message: string;
  notification_type: NotificationType;
  related_entity_id?: string;
  related_entity_type?: string;
  is_read: boolean;
  read_at?: string;
  action_url?: string;
  priority: NotificationPriority;
  send_email: boolean;
  send_sms: boolean;
  created_at: string;
  expires_at?: string;
}

export interface NotificationPreferences {
  id: string;
  user_id: string;
  school_id?: string;
  attendance_notifications: boolean;
  results_notifications: boolean;
  announcement_notifications: boolean;
  message_notifications: boolean;
  event_notifications: boolean;
  email_notifications: boolean;
  sms_notifications: boolean;
  push_notifications: boolean;
  quiet_hours_start?: string;
  quiet_hours_end?: string;
  created_at: string;
  updated_at: string;
}

export interface SendNotificationInput {
  user_id: string;
  title: string;
  message: string;
  notification_type: NotificationType;
  related_entity_id?: string;
  related_entity_type?: string;
  action_url?: string;
  priority?: NotificationPriority;
  send_email?: boolean;
  send_sms?: boolean;
}

export interface UpdateNotificationPreferencesInput {
  attendance_notifications?: boolean;
  results_notifications?: boolean;
  announcement_notifications?: boolean;
  message_notifications?: boolean;
  event_notifications?: boolean;
  email_notifications?: boolean;
  sms_notifications?: boolean;
  push_notifications?: boolean;
  quiet_hours_start?: string;
  quiet_hours_end?: string;
}

// ============================================================================
// COMPOSITE/EXTENDED TYPES
// ============================================================================

export interface EnhancedStudentAttendance extends ClassAttendance {
  student_name?: string;
  class_name?: string;
}

export interface AttendanceSummary {
  student_id: string;
  student_name: string;
  class_id: string;
  class_name: string;
  total_days: number;
  present_days: number;
  absent_days: number;
  late_days: number;
  excused_days: number;
  half_days: number;
  attendance_percentage: number;
  trend: 'improving' | 'declining' | 'stable';
}

export interface GradesSummary {
  student_id: string;
  student_name: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  total_assessments: number;
  average_score: number;
  average_percentage: number;
  highest_score: number;
  lowest_score: number;
  trend: 'improving' | 'declining' | 'stable';
}

export interface ParentDashboardData {
  student: StudentProfile;
  recent_attendance: ClassAttendance[];
  attendance_summary: AttendanceSummary;
  recent_results: StudentAssessmentResult[];
  latest_announcements: ClassAnnouncement[];
  unread_messages_count: number;
  unread_notifications_count: number;
}

export interface TeacherDashboardData {
  classes: Array<any>;
  total_students: number;
  announcements_posted: number;
  pending_assignments: number;
  unread_messages_count: number;
  recent_attendance_marked: Date;
  classes_with_low_attendance: Array<any>;
}

export interface SchoolAdminDashboardData {
  total_schools: number;
  active_schools: number;
  total_users: number;
  total_classes: number;
  total_announcements: number;
  system_health: {
    database_status: 'healthy' | 'degraded' | 'down';
    storage_used: number;
    storage_limit: number;
  };
}

// ============================================================================
// API RESPONSE TYPES
// ============================================================================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

// ============================================================================
// ENUMS FOR SELECT OPTIONS
// ============================================================================

export const STUDENT_PARENT_RELATIONSHIPS = [
  { value: 'mother', label: 'Mother' },
  { value: 'father', label: 'Father' },
  { value: 'guardian', label: 'Guardian' },
  { value: 'other', label: 'Other' },
];

export const ATTENDANCE_STATUSES = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'late', label: 'Late' },
  { value: 'excused', label: 'Excused' },
  { value: 'half_day', label: 'Half Day' },
];

export const ANNOUNCEMENT_TYPES = [
  { value: 'general', label: 'General' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'holiday', label: 'Holiday' },
  { value: 'event', label: 'Event' },
  { value: 'assignment', label: 'Assignment' },
];

export const ANNOUNCEMENT_VISIBILITY = [
  { value: 'all', label: 'All' },
  { value: 'teachers_only', label: 'Teachers Only' },
  { value: 'parents_only', label: 'Parents Only' },
];

export const MESSAGE_TYPES = [
  { value: 'message', label: 'Message' },
  { value: 'concern', label: 'Concern' },
  { value: 'feedback', label: 'Feedback' },
  { value: 'inquiry', label: 'Inquiry' },
];

export const MESSAGE_PRIORITIES = [
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

export const SCHOOL_ADMIN_ROLES = [
  { value: 'admin', label: 'Administrator' },
  { value: 'super_admin', label: 'Super Administrator' },
  { value: 'principal', label: 'Principal' },
];

export const SUBSCRIPTION_PLANS = [
  { value: 'basic', label: 'Basic' },
  { value: 'pro', label: 'Professional' },
  { value: 'enterprise', label: 'Enterprise' },
];

export const SCHOOL_STATUS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'suspended', label: 'Suspended' },
];
