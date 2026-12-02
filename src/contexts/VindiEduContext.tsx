import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  schoolAPI,
  studentAPI,
  attendanceAPI,
  announcementAPI,
  gradesAPI,
  messagingAPI,
  notificationsAPI,
  bulkOperationsAPI,
} from '@/services/vindiedu/api';
import type {
  School,
  SchoolAdmin,
  StudentProfile,
  ClassAttendance,
  ClassAnnouncement,
  StudentAssessmentResult,
  ParentTeacherMessage,
  UserNotification,
  NotificationPreferences,
  AttendanceReport,
  ReportCard,
} from '@/types/vindiedu';

interface VindiEduContextType {
  // School Data
  schools: School[];
  currentSchool: School | null;
  schoolAdmins: SchoolAdmin[];
  loadingSchools: boolean;
  
  // Student Data
  studentProfile: StudentProfile | null;
  studentParents: any[];
  loadingStudent: boolean;
  
  // Attendance Data
  attendance: ClassAttendance[];
  attendanceReports: AttendanceReport[];
  loadingAttendance: boolean;
  
  // Announcements
  announcements: ClassAnnouncement[];
  loadingAnnouncements: boolean;
  
  // Grades & Results
  studentResults: StudentAssessmentResult[];
  reportCards: ReportCard[];
  loadingGrades: boolean;
  
  // Messaging
  messageThreads: any[];
  currentMessages: ParentTeacherMessage[];
  unreadMessageCount: number;
  loadingMessages: boolean;
  
  // Notifications
  notifications: UserNotification[];
  notificationPreferences: NotificationPreferences | null;
  unreadNotificationCount: number;
  loadingNotifications: boolean;
  
  // Actions
  setCurrentSchool: (school: School) => void;
  loadSchools: () => Promise<void>;
  loadSchoolAdmins: (schoolId: string) => Promise<void>;
  loadStudentProfile: (userId: string) => Promise<void>;
  loadAttendance: (classId: string, startDate?: string, endDate?: string) => Promise<void>;
  loadAnnouncements: (classId: string) => Promise<void>;
  loadStudentResults: (studentId: string) => Promise<void>;
  loadReportCards: (studentId: string) => Promise<void>;
  loadMessageThreads: () => Promise<void>;
  loadMessages: (recipientId: string) => Promise<void>;
  loadNotifications: () => Promise<void>;
  loadNotificationPreferences: () => Promise<void>;
  
  // Notification actions
  markNotificationAsRead: (notificationId: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  updateNotificationPreferences: (prefs: any) => Promise<void>;
  
  // Message actions
  sendMessage: (recipientId: string, content: string, subject?: string) => Promise<void>;
  markMessageAsRead: (messageId: string) => Promise<void>;
}

const VindiEduContext = createContext<VindiEduContextType | undefined>(undefined);

export const useVindiEdu = () => {
  const context = useContext(VindiEduContext);
  if (!context) {
    throw new Error('useVindiEdu must be used within VindiEduProvider');
  }
  return context;
};

export const VindiEduProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile } = useAuth();
  
  // School State
  const [schools, setSchools] = useState<School[]>([]);
  const [currentSchool, setCurrentSchool] = useState<School | null>(null);
  const [schoolAdmins, setSchoolAdmins] = useState<SchoolAdmin[]>([]);
  const [loadingSchools, setLoadingSchools] = useState(false);
  
  // Student State
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [studentParents, setStudentParents] = useState<any[]>([]);
  const [loadingStudent, setLoadingStudent] = useState(false);
  
  // Attendance State
  const [attendance, setAttendance] = useState<ClassAttendance[]>([]);
  const [attendanceReports, setAttendanceReports] = useState<AttendanceReport[]>([]);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  
  // Announcements State
  const [announcements, setAnnouncements] = useState<ClassAnnouncement[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false);
  
  // Grades State
  const [studentResults, setStudentResults] = useState<StudentAssessmentResult[]>([]);
  const [reportCards, setReportCards] = useState<ReportCard[]>([]);
  const [loadingGrades, setLoadingGrades] = useState(false);
  
  // Messaging State
  const [messageThreads, setMessageThreads] = useState<any[]>([]);
  const [currentMessages, setCurrentMessages] = useState<ParentTeacherMessage[]>([]);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);
  const [loadingMessages, setLoadingMessages] = useState(false);
  
  // Notifications State
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences | null>(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [loadingNotifications, setLoadingNotifications] = useState(false);

  // Load schools
  const loadSchools = useCallback(async () => {
    if (!user) return;
    try {
      setLoadingSchools(true);
      const data = await schoolAPI.getAllSchools();
      setSchools(data);
    } catch (error) {
      console.error('Error loading schools:', error);
    } finally {
      setLoadingSchools(false);
    }
  }, [user]);

  // Load school admins
  const loadSchoolAdmins = useCallback(async (schoolId: string) => {
    if (!user) return;
    try {
      const data = await schoolAPI.getSchoolAdmin(schoolId);
      setSchoolAdmins(data);
    } catch (error) {
      console.error('Error loading school admins:', error);
    }
  }, [user]);

  // Load student profile
  const loadStudentProfile = useCallback(async (userId: string) => {
    try {
      setLoadingStudent(true);
      const data = await studentAPI.getStudentProfile(userId);
      setStudentProfile(data);
    } catch (error) {
      console.error('Error loading student profile:', error);
    } finally {
      setLoadingStudent(false);
    }
  }, []);

  // Load attendance
  const loadAttendance = useCallback(async (classId: string, startDate?: string, endDate?: string) => {
    try {
      setLoadingAttendance(true);
      const data = await attendanceAPI.getClassAttendance(classId, startDate, endDate);
      setAttendance(data);
    } catch (error) {
      console.error('Error loading attendance:', error);
    } finally {
      setLoadingAttendance(false);
    }
  }, []);

  // Load announcements
  const loadAnnouncements = useCallback(async (classId: string) => {
    try {
      setLoadingAnnouncements(true);
      const data = await announcementAPI.getClassAnnouncements(classId);
      setAnnouncements(data);
    } catch (error) {
      console.error('Error loading announcements:', error);
    } finally {
      setLoadingAnnouncements(false);
    }
  }, []);

  // Load student results
  const loadStudentResults = useCallback(async (studentId: string) => {
    try {
      setLoadingGrades(true);
      const data = await gradesAPI.getStudentResults(studentId);
      setStudentResults(data);
    } catch (error) {
      console.error('Error loading student results:', error);
    } finally {
      setLoadingGrades(false);
    }
  }, []);

  // Load report cards
  const loadReportCards = useCallback(async (studentId: string) => {
    try {
      const data = await gradesAPI.getStudentReportCards(studentId);
      setReportCards(data);
    } catch (error) {
      console.error('Error loading report cards:', error);
    }
  }, []);

  // Load message threads
  const loadMessageThreads = useCallback(async () => {
    if (!user) return;
    try {
      setLoadingMessages(true);
      const data = await messagingAPI.getMessageThreads();
      setMessageThreads(data);
    } catch (error) {
      console.error('Error loading message threads:', error);
    } finally {
      setLoadingMessages(false);
    }
  }, [user]);

  // Load messages with specific person
  const loadMessages = useCallback(async (recipientId: string) => {
    if (!user) return;
    try {
      const data = await messagingAPI.getMessages(recipientId);
      setCurrentMessages(data);
    } catch (error) {
      console.error('Error loading messages:', error);
    }
  }, [user]);

  // Load notifications
  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      setLoadingNotifications(true);
      const data = await notificationsAPI.getUserNotifications(user.id, false);
      setNotifications(data);
      const unread = data.filter(n => !n.is_read).length;
      setUnreadNotificationCount(unread);
    } catch (error) {
      console.error('Error loading notifications:', error);
    } finally {
      setLoadingNotifications(false);
    }
  }, [user]);

  // Load notification preferences
  const loadNotificationPreferences = useCallback(async () => {
    if (!user) return;
    try {
      const data = await notificationsAPI.getNotificationPreferences(user.id);
      setNotificationPreferences(data);
    } catch (error) {
      console.error('Error loading notification preferences:', error);
    }
  }, [user]);

  // Mark notification as read
  const markNotificationAsRead = useCallback(async (notificationId: string) => {
    try {
      await notificationsAPI.markNotificationAsRead(notificationId);
      setNotifications(prev =>
        prev.map(n => n.id === notificationId ? { ...n, is_read: true } : n)
      );
      setUnreadNotificationCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  }, []);

  // Mark all notifications as read
  const markAllNotificationsAsRead = useCallback(async () => {
    if (!user) return;
    try {
      await notificationsAPI.markAllNotificationsAsRead(user.id);
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadNotificationCount(0);
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  }, [user]);

  // Update notification preferences
  const updateNotificationPreferences = useCallback(async (prefs: any) => {
    if (!user) return;
    try {
      const data = await notificationsAPI.updateNotificationPreferences(user.id, prefs);
      setNotificationPreferences(data);
    } catch (error) {
      console.error('Error updating notification preferences:', error);
    }
  }, [user]);

  // Send message
  const sendMessage = useCallback(async (recipientId: string, content: string, subject?: string) => {
    if (!user) return;
    try {
      await messagingAPI.sendMessage({
        recipient_id: recipientId,
        message_content: content,
        subject,
      });
      await loadMessageThreads();
    } catch (error) {
      console.error('Error sending message:', error);
    }
  }, [user, loadMessageThreads]);

  // Mark message as read
  const markMessageAsRead = useCallback(async (messageId: string) => {
    try {
      await messagingAPI.markMessageAsRead(messageId);
      setCurrentMessages(prev =>
        prev.map(m => m.id === messageId ? { ...m, is_read: true } : m)
      );
    } catch (error) {
      console.error('Error marking message as read:', error);
    }
  }, []);

  // Load initial data when user changes
  useEffect(() => {
    if (user) {
      loadSchools();
      loadNotifications();
      loadNotificationPreferences();
      loadMessageThreads();
      
      if (profile?.role === 'student') {
        loadStudentProfile(user.id);
      }
    }
  }, [user, profile?.role, loadSchools, loadNotifications, loadNotificationPreferences, loadMessageThreads, loadStudentProfile]);

  const value: VindiEduContextType = {
    // School
    schools,
    currentSchool,
    schoolAdmins,
    loadingSchools,
    
    // Student
    studentProfile,
    studentParents,
    loadingStudent,
    
    // Attendance
    attendance,
    attendanceReports,
    loadingAttendance,
    
    // Announcements
    announcements,
    loadingAnnouncements,
    
    // Grades
    studentResults,
    reportCards,
    loadingGrades,
    
    // Messaging
    messageThreads,
    currentMessages,
    unreadMessageCount,
    loadingMessages,
    
    // Notifications
    notifications,
    notificationPreferences,
    unreadNotificationCount,
    loadingNotifications,
    
    // Actions
    setCurrentSchool,
    loadSchools,
    loadSchoolAdmins,
    loadStudentProfile,
    loadAttendance,
    loadAnnouncements,
    loadStudentResults,
    loadReportCards,
    loadMessageThreads,
    loadMessages,
    loadNotifications,
    loadNotificationPreferences,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    updateNotificationPreferences,
    sendMessage,
    markMessageAsRead,
  };

  return (
    <VindiEduContext.Provider value={value}>
      {children}
    </VindiEduContext.Provider>
  );
};
