import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useClassContext } from '@/contexts/ClassContext';
import { useAppContext } from '@/contexts/AppContext';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';
import { bulkOperationsAPI } from '@/services/vindiedu/api';
import { toast } from '@/components/ui/use-toast';
import { useSubscriptionAccess } from '@/hooks/useSubscriptionAccess';
import educationService from '@/lib/educationService';
import {
  Users, User, BookOpen, GraduationCap, Calendar, FileText, Upload,
  MessageSquare, Video, Play, Settings, BarChart3, Award, Clock,
  CheckCircle, AlertCircle, Plus, Search, Filter, Download, Share,
  Target, Brain, Zap, ChevronRight, ChevronDown, Eye, Edit, Trash2,
  Mail, Bell, Star, TrendingUp, Activity, PieChart, UserCheck, UserX,
  X, MessageCircle, MonitorSpeaker, PlusCircle, UserPlus, BookMarked,
  PlayCircle, VideoIcon
} from 'lucide-react';
import TeacherRegistrationForm from './TeacherRegistrationForm';
import TeacherAssignmentUpload from './TeacherAssignmentUpload';
import StudentAssignmentView from './StudentAssignmentView';
import StudentMarks from './StudentMarks';
import TeacherGrading from './TeacherGrading';
import StudentAIAssignment from './StudentAIAssignment';

const SchoolManagement: React.FC = () => {
  const { profile } = useAuth();
  const { classes, createClass, joinClass, fetchClasses } = useClassContext();
  const { setCurrentView } = useAppContext();
  const { canAccessPlan } = useSubscriptionAccess();

  const [activeSection, setActiveSection] = useState<'overview' | 'schools' | 'students' | 'teachers' | 'classes' | 'content' | 'exams' | 'analytics'>('overview');
  const [showCreateClass, setShowCreateClass] = useState(false);
  const [className, setClassName] = useState('');
  const [studentsCsv, setStudentsCsv] = useState('');
  const [materials, setMaterials] = useState<File | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<any>(null);
  const [showUploadMaterial, setShowUploadMaterial] = useState(false);
  const [materialTitle, setMaterialTitle] = useState('');
  const [materialDescription, setMaterialDescription] = useState('');
  const [materialFile, setMaterialFile] = useState<File | null>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>({});
  const [selectedClass, setSelectedClass] = useState<any>(null);
  const [streamSettingsOpen, setStreamSettingsOpen] = useState(false);
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [subjects, setSubjects] = useState<any[]>([]);
  const [showEnrollStudents, setShowEnrollStudents] = useState(false);
  const [enrollEmails, setEnrollEmails] = useState('');
  const [accountVerified, setAccountVerified] = useState(false);
  const [showTeacherRegistration, setShowTeacherRegistration] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [assignmentView, setAssignmentView] = useState<'list' | 'upload' | 'grading' | 'marks'>('list');
  const [selectedAssignment, setSelectedAssignment] = useState<any>(null);
  const [schools, setSchools] = useState<any[]>([]);
  const [schoolName, setSchoolName] = useState('');
  const [schoolLocation, setSchoolLocation] = useState('');
  const [schoolRepName, setSchoolRepName] = useState('');
  const [schoolRepContact, setSchoolRepContact] = useState('');
  const [schoolLogoUrl, setSchoolLogoUrl] = useState('');
  const [schoolDescription, setSchoolDescription] = useState('');
  const [schoolWebsite, setSchoolWebsite] = useState('');
  const [schoolRequestEmail, setSchoolRequestEmail] = useState('');
  const [schoolRequestMessage, setSchoolRequestMessage] = useState('');
  const [schoolRequestSent, setSchoolRequestSent] = useState(false);
  const [selectedSchool, setSelectedSchool] = useState<any>(null);
  const [schoolClasses, setSchoolClasses] = useState<any[]>([]);
  const [schoolTeachersList, setSchoolTeachersList] = useState<any[]>([]);
  const [newTeacherName, setNewTeacherName] = useState('');
  const [newTeacherEmail, setNewTeacherEmail] = useState('');
  const [newTeacherPhone, setNewTeacherPhone] = useState('');
  const [newTeacherSpecialization, setNewTeacherSpecialization] = useState('');
  const [newClassName, setNewClassName] = useState('');
  const [newClassSubject, setNewClassSubject] = useState('');
  const [newClassDescription, setNewClassDescription] = useState('');
  const [newClassTeacherId, setNewClassTeacherId] = useState<string | null>(null);
  const [assignClassId, setAssignClassId] = useState<string | null>(null);
  const [assignTeacherId, setAssignTeacherId] = useState<string | null>(null);

  // Check if user has Pro access for full features
  const hasProAccess = canAccessPlan('pro');

  useEffect(() => {
    loadSchools();
    loadAnalytics();
    if (profile) {
      fetchClasses();
      loadTeachers();
      if (profile.role === 'teacher' || profile.role === 'admin') {
        loadStudents();
      }
    }
  }, [profile, classes]);

  useEffect(() => {
    if (!selectedSchool) return;
    loadSchoolClasses();
    loadSchoolTeachers();
  }, [selectedSchool]);

  useEffect(() => {
    // Check if user has completed account setup
    if (profile) {
      const hasCompleteProfile = profile.name && profile.email && profile.role;
      setAccountVerified(!!hasCompleteProfile);
    }
  }, [profile]);

  const loadStudents = async () => {
    try {
      if (!profile) {
        setStudents([]);
        return;
      }

      if (profile.role === 'admin') {
        const { data } = await supabase
          .from('class_members')
          .select('*, users(*)')
          .eq('role', 'student');
        setStudents(data || []);
        return;
      }

      if (profile.role === 'teacher') {
        const teacherSchoolIds = new Set<string>();
        if ((profile as any)?.school_id) teacherSchoolIds.add((profile as any).school_id);

        const teacherEmail = (profile.email || '').trim().replace(/[\u200B-\u200D\uFEFF]/g, '').toLowerCase();
        const { data: teacherMatches, error: teacherMatchesError } = await supabase
          .from('school_teachers')
          .select('id, school_id, email, created_by');

        if (!teacherMatchesError && teacherMatches) {
          teacherMatches.forEach((row: any) => {
            if (row?.school_id && (row.created_by === profile.id || row.email?.toLowerCase() === teacherEmail)) {
              teacherSchoolIds.add(row.school_id);
            }
          });
        }

        const schoolIdList = Array.from(teacherSchoolIds).filter(Boolean);
        const classIds = new Set<string>();

        if (schoolIdList.length) {
          const { data: schoolClasses, error: schoolClassesError } = await supabase
            .from('classes')
            .select('id, teacher_id, school_teacher_id, school_id')
            .in('school_id', schoolIdList);

          if (!schoolClassesError && schoolClasses) {
            schoolClasses.forEach((cls: any) => {
              const isTeacherOwned = cls.teacher_id === profile.id;
              const isAssignedTeacher = teacherMatches?.some((row: any) => row.id === cls.school_teacher_id && (row.created_by === profile.id || row.email?.toLowerCase() === teacherEmail));
              if (isTeacherOwned || isAssignedTeacher) {
                classIds.add(cls.id);
              }
            });
          }
        }

        if (!classIds.size) {
          setStudents([]);
          return;
        }

        const { data } = await supabase
          .from('class_members')
          .select('*, users(*)')
          .in('class_id', Array.from(classIds))
          .eq('role', 'student');

        setStudents(data || []);
        return;
      }

      setStudents([]);
    } catch (err) {
      console.error('Failed to load students:', err);
    }
  };

  const loadTeachers = async () => {
    try {
      if (!profile) {
        setTeachers([]);
        return;
      }

      if (profile.role === 'admin') {
        const { data } = await supabase
          .from('users')
          .select('*')
          .eq('role', 'teacher');
        setTeachers(data || []);
        return;
      }

      if (profile.role === 'teacher') {
        const { data } = await supabase
          .from('users')
          .select('*')
          .eq('role', 'teacher')
          .eq('id', profile.id);
        setTeachers(data || []);
        return;
      }

      if (profile.role === 'student') {
        const { data: enrollments, error: enrollmentError } = await supabase
          .from('class_members')
          .select('class_id')
          .eq('user_id', profile.id)
          .eq('role', 'student');

        if (enrollmentError) {
          console.error('Failed to load student enrollments:', enrollmentError);
          setTeachers([]);
          return;
        }

        const classIds = (enrollments || []).map((item: any) => item.class_id).filter(Boolean);
        if (!classIds.length) {
          setTeachers([]);
          return;
        }

        const { data: enrolledClasses, error: classError } = await supabase
          .from('classes')
          .select('teacher_id')
          .in('id', classIds);

        if (classError) {
          console.error('Failed to load enrolled classes:', classError);
          setTeachers([]);
          return;
        }

        const teacherIds = Array.from(new Set((enrolledClasses || []).map((cls: any) => cls.teacher_id).filter(Boolean)));
        if (!teacherIds.length) {
          setTeachers([]);
          return;
        }

        const { data } = await supabase
          .from('users')
          .select('*')
          .in('id', teacherIds)
          .eq('role', 'teacher');

        setTeachers(data || []);
        return;
      }

      setTeachers([]);
    } catch (err) {
      console.error('Failed to load teachers:', err);
    }
  };

  const loadAnalytics = async () => {
    try {
      // Mock analytics data - replace with real data
      setAnalytics({
        totalStudents: 45,
        totalTeachers: 8,
        activeClasses: 12,
        completionRate: 78,
        avgGrade: 82,
        totalMaterials: 156,
        recentActivity: [
          { type: 'assignment', message: 'Math homework submitted by 15 students', time: '2 hours ago' },
          { type: 'class', message: 'Physics class completed with 20 attendees', time: '4 hours ago' },
          { type: 'exam', message: 'Chemistry exam graded for Class 10A', time: '1 day ago' }
        ]
      });
    } catch (err) {
      console.error('Failed to load analytics:', err);
    }
  };

  const loadSchools = async () => {
    try {
      const { data, error } = await supabase
        .from('schools')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Could not load schools:', error.message);
        setSchools([]);
        return;
      }

      setSchools(data || []);
    } catch (err) {
      console.error('Failed to load schools:', err);
      setSchools([]);
    }
  };

  const loadSchoolClasses = async () => {
    if (!selectedSchool) {
      setSchoolClasses([]);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('classes')
        .select('*')
        .eq('school_id', selectedSchool.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Could not load school classes:', error.message);
        setSchoolClasses([]);
        return;
      }

      setSchoolClasses(data || []);
    } catch (err) {
      console.error('Failed to load school classes:', err);
      setSchoolClasses([]);
    }
  };

  const loadSchoolTeachers = async () => {
    if (!selectedSchool) {
      setSchoolTeachersList([]);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('school_teachers')
        .select('*')
        .eq('school_id', selectedSchool.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Could not load school teachers:', error.message);
        setSchoolTeachersList([]);
        return;
      }

      setSchoolTeachersList(data || []);
    } catch (err) {
      console.error('Failed to load school teachers:', err);
      setSchoolTeachersList([]);
    }
  };

  const handleRegisterTeacher = async () => {
    if (!selectedSchool || !newTeacherName.trim() || !newTeacherEmail.trim()) {
      toast({ title: 'Missing teacher info', description: 'Please complete name and email for the teacher.', variant: 'destructive' });
      return;
    }

    try {
      const normalizedEmail = newTeacherEmail.trim().toLowerCase();
      
      // Always upsert profile with school_id to ensure teacher is linked to school
      // This works whether or not the teacher has an auth account yet
      const { data: upsertedProfiles, error: upsertError } = await supabase
        .from('profiles')
        .upsert({
          email: normalizedEmail,
          full_name: newTeacherName.trim(),
          phone: newTeacherPhone.trim() || null,
          role: 'teacher',
          school_id: selectedSchool.id,
        }, { onConflict: 'email' })
        .select('id')
        .single();

      if (upsertError) {
        console.error('Profile upsert error:', upsertError);
        throw upsertError;
      }

      const finalTeacherId = upsertedProfiles?.id || null;

      const { data, error } = await supabase
        .from('school_teachers')
        .insert([{ 
          school_id: selectedSchool.id, 
          name: newTeacherName.trim(), 
          email: normalizedEmail, 
          phone: newTeacherPhone.trim() || null, 
          specialization: newTeacherSpecialization.trim() || null, 
          status: 'active', 
          created_by: profile?.id || null, 
          teacher_id: finalTeacherId 
        }])
        .select()
        .single();

      if (error) throw error;

      if (data) {
        setSchoolTeachersList(prev => [data, ...prev]);
        setNewTeacherName('');
        setNewTeacherEmail('');
        setNewTeacherPhone('');
        setNewTeacherSpecialization('');
        toast({ title: 'Teacher registered', description: `${data.name} has been added to ${selectedSchool.name}.` });
      }
    } catch (err: any) {
      console.error('Error registering teacher:', err);
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const resolveTeacherUserIdBySchoolTeacher = async (schoolTeacherId: string) => {
    try {
      const { data: teacherRow, error: teacherRowError } = await supabase
        .from('school_teachers')
        .select('email')
        .eq('id', schoolTeacherId)
        .maybeSingle();

      if (teacherRowError || !teacherRow?.email) {
        return null;
      }

      const normalizedEmail = teacherRow.email.trim().toLowerCase();
      const { data: profileRow, error: profileError } = await supabase
        .from('profiles')
        .select('id, email')
        .ilike('email', normalizedEmail)
        .maybeSingle();

      if (profileError || !profileRow?.id) {
        return null;
      }

      return profileRow.id as string;
    } catch {
      return null;
    }
  };

  const handleCreateClassInSchool = async () => {
    if (!selectedSchool || !newClassName.trim()) {
      toast({ title: 'Missing class info', description: 'Please provide the class name before saving.', variant: 'destructive' });
      return;
    }

    try {
      const teacherUserId = newClassTeacherId ? await resolveTeacherUserIdBySchoolTeacher(newClassTeacherId) : null;

      const { data, error } = await supabase
        .from('classes')
        .insert([{ name: newClassName.trim(), description: newClassDescription.trim(), subject: newClassSubject.trim(), school_id: selectedSchool.id, school_teacher_id: newClassTeacherId, teacher_id: teacherUserId || null }])
        .select()
        .single();

      if (error) throw error;

      setSchoolClasses(prev => [data, ...prev]);
      setNewClassName('');
      setNewClassSubject('');
      setNewClassDescription('');
      setNewClassTeacherId(null);
      toast({ title: 'Class registered', description: `${data.name} was created for ${selectedSchool.name}.` });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const handleAssignTeacherToClass = async () => {
    if (!assignClassId || !assignTeacherId) {
      toast({ title: 'Incomplete assignment', description: 'Select both a class and a teacher to assign.', variant: 'destructive' });
      return;
    }

    try {
      const teacherUserId = await resolveTeacherUserIdBySchoolTeacher(assignTeacherId);
      const { error } = await supabase
        .from('classes')
        .update({ school_teacher_id: assignTeacherId, teacher_id: teacherUserId || null })
        .eq('id', assignClassId);

      if (error) throw error;

      toast({ title: 'Teacher assigned', description: 'The class has been updated with the selected teacher.' });
      setAssignClassId(null);
      setAssignTeacherId(null);
      loadSchoolClasses();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const handleCreateSchool = async () => {
    if (!schoolName.trim() || !schoolLocation.trim() || !schoolRepName.trim() || !schoolRepContact.trim()) {
      toast({ title: 'Missing information', description: 'Please complete all required fields to onboard the school.', variant: 'destructive' });
      return;
    }

    try {
      const schoolPayload: Record<string, unknown> = {
        name: schoolName.trim(),
        location: schoolLocation.trim(),
        rep_name: schoolRepName.trim(),
        rep_contact: schoolRepContact.trim(),
        logo_url: schoolLogoUrl.trim(),
        website: schoolWebsite.trim(),
        description: schoolDescription.trim(),
        owner_user_id: profile?.id || null,
        admin_id: profile?.id || null,
        status: 'pending',
      };

      const { data, error } = await supabase
        .from('schools')
        .insert([schoolPayload])
        .select()
        .single();

      if (error) throw error;

      setSchools(prev => [data, ...prev]);
      setSchoolName('');
      setSchoolLocation('');
      setSchoolRepName('');
      setSchoolRepContact('');
      setSchoolLogoUrl('');
      setSchoolWebsite('');
      setSchoolDescription('');
      toast({ title: 'School onboarded', description: 'School onboarding request submitted successfully.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const handleRequestJoinSchool = async (school: any) => {
    if (!schoolRequestEmail.trim()) {
      toast({ title: 'Enter email', description: 'Please provide your email to request to join this school.', variant: 'destructive' });
      return;
    }

    try {
      await supabase.from('school_join_requests').insert([{ school_id: school.id, user_id: profile?.id || null, email: schoolRequestEmail.trim(), message: schoolRequestMessage.trim(), status: 'pending' }]);
      setSchoolRequestSent(true);
      setSchoolRequestEmail('');
      setSchoolRequestMessage('');
      toast({ title: 'Request Sent', description: `Your request to join ${school.name} has been submitted.` });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const handleAddSubject = async () => {
    if (!subjectName.trim() || !selectedClass) return;
    try {
      const { data, error } = await supabase
        .from('class_subjects')
        .insert({
          class_id: selectedClass.id,
          name: subjectName,
          teacher_id: profile.id
        })
        .select()
        .single();

      if (error) throw error;

      setSubjects([...subjects, data]);
      setSubjectName('');
      setShowAddSubject(false);
      setSaved('Subject added successfully!');
      setTimeout(() => setSaved(null), 3000);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const handleUploadMaterial = async () => {
    if (!selectedSubject || !materialFile || !materialTitle) return;

    try {
      // Upload file to Supabase storage
      const fileExt = materialFile.name.split('.').pop();
      const fileName = `${selectedSubject.id}/${Date.now()}.${fileExt}`;
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('subject-materials')
        .upload(fileName, materialFile);

      if (uploadError) throw uploadError;

      // Save material record to database
      const { error: dbError } = await supabase
        .from('subject_materials')
        .insert({
          subject_id: selectedSubject.id,
          title: materialTitle,
          description: materialDescription,
          file_path: uploadData.path,
          file_type: fileExt,
          uploaded_by: profile.id
        });

      if (dbError) throw dbError;

      toast({
        title: "Success",
        description: "Material uploaded successfully",
      });

      setShowUploadMaterial(false);
      setMaterialTitle('');
      setMaterialDescription('');
      setMaterialFile(null);
      setSelectedSubject(null);
    } catch (error) {
      console.error('Error uploading material:', error);
      toast({
        title: "Error",
        description: "Failed to upload material",
        variant: "destructive",
      });
    }
  };

  const handleEnrollStudents = async () => {
    if (!enrollEmails.trim() || !selectedClass) return;
    try {
      const emails = enrollEmails.split('\n').map(email => email.trim()).filter(email => email);

      // First, get or create user accounts for these emails
      for (const email of emails) {
        // Check if user exists
        const { data: existingUser } = await supabase
          .from('users')
          .select('id')
          .eq('email', email)
          .single();

        let userId = existingUser?.id;

        if (!userId) {
          // Create user account if it doesn't exist
          const { data: newUser, error: userError } = await supabase
            .from('users')
            .insert({
              email: email,
              role: 'student',
              subscription: 'free'
            })
            .select('id')
            .single();

          if (userError) throw userError;
          userId = newUser.id;
        }

        // Enroll student in class
        const { error: enrollError } = await supabase
          .from('class_members')
          .insert({
            class_id: selectedClass.id,
            user_id: userId,
            role: 'student'
          });

        if (enrollError && !enrollError.message.includes('duplicate key')) {
          throw enrollError;
        }
      }

      setEnrollEmails('');
      setShowEnrollStudents(false);
      setSaved('Students enrolled successfully!');
      setTimeout(() => setSaved(null), 3000);
      loadStudents(); // Refresh student list
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const handleStartOnlineClass = async (classData: any) => {
    try {
      // Create a room code for the online class
      const roomCode = `class-${classData.id}-${Date.now()}`;

      // Update class with room code
      await supabase
        .from('classes')
        .update({ room_code: roomCode })
        .eq('id', classData.id);

      // Notify all enrolled students that the online class is live
      await bulkOperationsAPI.sendClassNotification(classData.id, {
        title: 'Online Class Started',
        message: `${classData.name} is now live. Join the class room to participate in today\'s session.`,
        notification_type: 'event',
        related_entity_id: classData.id,
        related_entity_type: 'class',
        action_url: `/join/${roomCode}`,
        priority: 'normal',
        send_email: false,
        send_sms: false,
      });

      // Navigate to interactive service with the room code
      setCurrentView('interactive-service');
      // The room code will be handled by the InteractiveService component

      setSaved('Online class started! Students have been notified.');
      setTimeout(() => setSaved(null), 3000);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const handleCreateClass = async () => {
    if (!className.trim()) return;
    try {
      const newClass = await createClass(className);

      // Automatically create a live chat room for the class
      const roomCode = `class-${newClass.id}-${Date.now()}`;

      // Update class with room code for live chat
      await supabase
        .from('classes')
        .update({ room_code: roomCode })
        .eq('id', newClass.id);

      setClassName('');
      setShowCreateClass(false);
      setSaved('Class created successfully with live chat room!');
      setTimeout(() => setSaved(null), 3000);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const handleInviteStudents = async () => {
    if (!studentsCsv.trim()) return;
    try {
      const emails = studentsCsv.split('\n').map(email => email.trim()).filter(email => email);
      await educationService.inviteStudentsByEmail(emails, classes[0]?.id);
      setStudentsCsv('');
      setSaved('Invitations sent successfully!');
      setTimeout(() => setSaved(null), 3000);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const handleUploadContentMaterial = async () => {
    if (!materials) return;
    try {
      await educationService.uploadMaterial(materials, 'materials');
      setMaterials(null);
      setSaved('Material uploaded successfully!');
      setTimeout(() => setSaved(null), 3000);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const userRole = profile?.role || 'visitor';
  const isVisitor = !profile;

  // Check if user has access to school management - now accessible to all users
  const canAccessSchoolManagement = true;

  // Check if user can create classes (must have complete account)
  const canCreateClasses = accountVerified && (profile?.role === 'admin' || profile?.role === 'teacher');

  // Check if teacher needs to complete registration
  const needsTeacherRegistration = profile?.role === 'teacher' && !accountVerified;

  if (needsTeacherRegistration) {
    return <TeacherRegistrationForm onSuccess={() => window.location.reload()} />;
  }

  // Show account setup warning if signed in but account is incomplete
  if (profile && !accountVerified) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center px-4">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center mx-auto">
            <User className="w-8 h-8 text-blue-400" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white mb-2">Complete Your Account</h2>
            <p className="text-gray-400">
              Please complete your account setup before creating classes and managing students.
            </p>
          </div>
          <button
            onClick={() => setCurrentView('account-settings')}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-semibold hover:shadow-lg hover:shadow-blue-500/25 transition-all"
          >
            Complete Account Setup
          </button>
        </div>
      </div>
    );
  }

  const navigation = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" />, roles: ['admin', 'teacher', 'student', 'visitor'] },
    { id: 'schools', label: 'Schools', icon: <Users className="w-4 h-4" />, roles: ['admin', 'teacher', 'student', 'visitor'] },
    { id: 'students', label: 'Students', icon: <Users className="w-4 h-4" />, roles: ['admin', 'teacher'] },
    { id: 'teachers', label: 'Teachers', icon: <User className="w-4 h-4" />, roles: ['admin'] },
    { id: 'classes', label: 'Classes', icon: <BookOpen className="w-4 h-4" />, roles: ['admin', 'teacher'] },
    { id: 'content', label: 'Content', icon: <FileText className="w-4 h-4" />, roles: ['admin', 'teacher'] },
    { id: 'exams', label: 'Exams & Assignments', icon: <Target className="w-4 h-4" />, roles: ['admin', 'teacher', 'student'] },
    { id: 'analytics', label: 'Analytics', icon: <TrendingUp className="w-4 h-4" />, roles: ['admin', 'teacher'] },
  ];

  const filteredNavigation = navigation.filter(item => {
    if (!profile) return ['overview', 'schools'].includes(item.id as string);
    // Teachers can access more sections
    if (profile.role === 'teacher') return item.roles.includes('teacher') || item.roles.includes('admin') || item.roles.includes('student');
    // Admins can access all sections
    if (profile.role === 'admin') return true;
    // Students can access overview, exams, schools, and teachers sections
    if (profile.role === 'student') return ['overview', 'exams', 'teachers', 'schools'].includes(item.id as string);
    // Other users can access limited sections
    return ['overview', 'teachers', 'schools'].includes(item.id as string);
  });

  return (
    <div className="min-h-screen bg-gray-950">
      {/* Header */}
      <div className="bg-gray-900/50 border-b border-gray-800/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-white">School Management</h1>
              <p className="text-gray-400 mt-1">
                {profile?.role === 'admin' && 'Manage your entire school system'}
                {profile?.role === 'teacher' && 'Manage your classes and students'}
                {profile?.role === 'student' && 'Access your learning materials and assignments'}
                {!profile && 'Browse public schools, request to join, or register a new school if you are an admin.'}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30">
                <span className="text-sm font-medium text-cyan-400 capitalize">{profile?.role || 'visitor'}</span>
              </div>
              {!hasProAccess && (
                <button
                  onClick={() => setCurrentView('subscription')}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 text-white text-sm font-medium hover:shadow-lg transition-all"
                >
                  Upgrade to Pro
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col lg:flex-row gap-4 lg:gap-8">
          {/* Mobile Menu Button */}
          <div className="lg:hidden flex items-center justify-between mb-4">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="px-4 py-2 rounded-lg bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25 transition-colors"
            >
              {mobileMenuOpen ? 'Hide Menu' : 'Show Menu'}
            </button>
          </div>

          {/* Sidebar Navigation */}
          <div className={`w-full lg:w-64 flex-shrink-0 ${mobileMenuOpen ? 'block' : 'hidden'} lg:block`}>
            <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 overflow-hidden">
              <nav className="p-4 space-y-2">
                {filteredNavigation.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setActiveSection(item.id as any)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all ${
                      activeSection === item.id
                        ? 'bg-cyan-500/15 border border-cyan-500/30 text-cyan-400'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {item.icon}
                    <span className="font-medium">{item.label}</span>
                  </button>
                ))}
              </nav>
            </div>

            {/* Quick Actions */}
            {(profile?.role === 'admin' || profile?.role === 'teacher') && (
              <div className="mt-6 bg-gray-900/50 rounded-2xl border border-gray-800/50 p-4">
                <h3 className="text-sm font-semibold text-white mb-3">Quick Actions</h3>
                <div className="space-y-2">
                  {canCreateClasses && (
                    <button
                      onClick={() => setShowCreateClass(true)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 transition-colors text-sm"
                    >
                      <Plus className="w-4 h-4" />
                      Create Class
                    </button>
                  )}

                  {!accountVerified && (
                    <button
                      onClick={() => setCurrentView('account-settings')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 transition-colors text-sm"
                    >
                      <User className="w-4 h-4" />
                      Complete Account Setup
                    </button>
                  )}

                  <button
                    onClick={() => setActiveSection('students')}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5 text-gray-400 hover:text-white hover:bg-white/10 transition-colors text-sm"
                  >
                    <Users className="w-4 h-4" />
                    Manage Students
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Main Content */}
          <div className="flex-1 min-h-[500px]">
            {activeSection === 'overview' && (
              <div className="space-y-6">
                {/* Stats Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
                        <Users className="w-5 h-5 text-blue-400" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-white">{analytics.totalStudents || 0}</p>
                        <p className="text-sm text-gray-400">Total Students</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-green-500/20 flex items-center justify-center">
                        <User className="w-5 h-5 text-green-400" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-white">{analytics.totalTeachers || 0}</p>
                        <p className="text-sm text-gray-400">Teachers</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center">
                        <BookOpen className="w-5 h-5 text-purple-400" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-white">{analytics.activeClasses || 0}</p>
                        <p className="text-sm text-gray-400">Active Classes</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
                        <Award className="w-5 h-5 text-amber-400" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-white">{analytics.completionRate || 0}%</p>
                        <p className="text-sm text-gray-400">Completion Rate</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Recent Activity */}
                <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">Recent Activity</h3>
                  <div className="space-y-3">
                    {analytics.recentActivity?.map((activity: any, index: number) => (
                      <div key={index} className="flex items-center gap-3 p-3 rounded-lg bg-gray-800/30">
                        <div className="w-8 h-8 rounded-lg bg-cyan-500/20 flex items-center justify-center">
                          <Activity className="w-4 h-4 text-cyan-400" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm text-white">{activity.message}</p>
                          <p className="text-xs text-gray-400">{activity.time}</p>
                        </div>
                      </div>
                    )) || (
                      <p className="text-gray-400 text-sm">No recent activity</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'schools' && (
              <div className="space-y-6">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-white">Schools</h2>
                    <p className="text-gray-400 mt-1">Browse school partners, request to join, or onboard a new school.</p>
                  </div>
                  <div className="flex flex-wrap gap-3 items-center">
                    {profile && (profile.role === 'admin' || profile.role === 'teacher') ? (
                      <button
                        onClick={() => setActiveSection('schools')}
                        className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-medium hover:shadow-lg transition-all"
                      >
                        Onboard a School
                      </button>
                    ) : (
                      <button
                        onClick={() => setCurrentView('account-settings')}
                        className="px-4 py-2 rounded-lg bg-white/5 text-gray-300 hover:bg-white/10 transition-all"
                      >
                        Sign in to Request Join
                      </button>
                    )}
                  </div>
                </div>

                {profile && (profile.role === 'admin' || profile.role === 'teacher') && (
                  <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-lg font-semibold text-white">Onboard a New School</h3>
                        <p className="text-sm text-gray-400">Collect school name, location, representative contact, and logo.</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm text-gray-400 mb-2">School Name</label>
                        <input value={schoolName} onChange={(e) => setSchoolName(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="Starlight Academy" />
                      </div>
                      <div>
                        <label className="block text-sm text-gray-400 mb-2">Location</label>
                        <input value={schoolLocation} onChange={(e) => setSchoolLocation(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="Nairobi, Kenya" />
                      </div>
                      <div>
                        <label className="block text-sm text-gray-400 mb-2">School Rep Name</label>
                        <input value={schoolRepName} onChange={(e) => setSchoolRepName(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="Jane Doe" />
                      </div>
                      <div>
                        <label className="block text-sm text-gray-400 mb-2">Rep Contact</label>
                        <input value={schoolRepContact} onChange={(e) => setSchoolRepContact(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="jane@example.com | +254 700 000 000" />
                      </div>
                      <div>
                        <label className="block text-sm text-gray-400 mb-2">School Website</label>
                        <input value={schoolWebsite} onChange={(e) => setSchoolWebsite(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="https://example.edu" />
                      </div>
                      <div>
                        <label className="block text-sm text-gray-400 mb-2">Logo URL</label>
                        <input value={schoolLogoUrl} onChange={(e) => setSchoolLogoUrl(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="https://.../logo.png" />
                      </div>
                      <div className="lg:col-span-2">
                        <label className="block text-sm text-gray-400 mb-2">School Description</label>
                        <textarea value={schoolDescription} onChange={(e) => setSchoolDescription(e.target.value)} rows={4} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="A community-focused school with strong STEM and sports programs." />
                      </div>
                    </div>
                    <div className="mt-4 text-right">
                      <button onClick={handleCreateSchool} className="px-6 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold hover:shadow-lg transition-all">
                        Submit School Onboarding
                      </button>
                    </div>
                  </div>
                )}

                <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold text-white">Available Schools</h3>
                    <span className="text-sm text-gray-400">{schools.length} schools listed</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {schools.length > 0 ? schools.map((school) => (
                      <div key={school.id} className="bg-gray-800/70 rounded-3xl p-5 border border-gray-700">
                        <div className="flex items-start gap-4">
                          <div className="w-16 h-16 rounded-3xl bg-gray-900 flex items-center justify-center overflow-hidden">
                            {school.logo_url ? (
                              <img src={school.logo_url} alt={school.name} className="w-full h-full object-cover" />
                            ) : (
                              <div className="text-white text-lg font-bold">{school.name?.charAt(0) || 'S'}</div>
                            )}
                          </div>
                          <div className="flex-1">
                            <h4 className="text-xl font-semibold text-white">{school.name}</h4>
                            <p className="text-sm text-gray-400">{school.location}</p>
                            <p className="text-sm text-gray-400 mt-2">{school.description || 'No description available.'}</p>
                            <div className="mt-3 flex flex-wrap gap-2 text-xs text-gray-500">
                              <span className="px-2 py-1 rounded-full bg-white/5">Rep: {school.rep_name}</span>
                              <span className="px-2 py-1 rounded-full bg-white/5">Contact: {school.rep_contact}</span>
                              {school.website && <a href={school.website} target="_blank" rel="noreferrer" className="px-2 py-1 rounded-full bg-white/5 hover:bg-white/10">Visit site</a>}
                            </div>
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-3">
                          <button
                            onClick={() => setSelectedSchool(school)}
                            className="px-4 py-2 rounded-xl bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25 transition-all"
                          >
                            {profile && (profile.role === 'admin' || profile.role === 'teacher') ? 'Manage School' : 'Request to Join'}
                          </button>
                          {profile && profile.role === 'admin' && (
                            <button className="px-4 py-2 rounded-xl bg-gray-800 text-gray-300 hover:bg-gray-700 transition-all">
                              View Requests
                            </button>
                          )}
                        </div>
                      </div>
                    )) : (
                      <div className="col-span-1 md:col-span-2 p-6 rounded-3xl bg-gray-800/50 border border-gray-700 text-gray-400">
                        No schools have been onboarded yet. Add a school or refresh to load the latest school network.
                      </div>
                    )}
                  </div>
                </div>

                {selectedSchool && (
                  <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6 space-y-6">
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                      <div>
                        <h3 className="text-lg font-semibold text-white">{selectedSchool.name}</h3>
                        <p className="text-sm text-gray-400">{selectedSchool.location} · Managed by {selectedSchool.rep_name}</p>
                        <p className="text-sm text-gray-400 mt-2">{selectedSchool.description || 'No school description available yet.'}</p>
                      </div>
                      <button onClick={() => setSelectedSchool(null)} className="px-4 py-2 rounded-lg bg-white/5 text-gray-300 hover:bg-white/10 transition-all">
                        Close
                      </button>
                    </div>

                    {profile && (profile.role === 'admin' || profile.role === 'teacher') ? (
                      <div className="grid gap-6">
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                          <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                            <h4 className="text-lg font-semibold text-white mb-4">Register a Teacher</h4>
                            <div className="space-y-4">
                              <div>
                                <label className="block text-sm text-gray-400 mb-2">Full Name</label>
                                <input value={newTeacherName} onChange={(e) => setNewTeacherName(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="Teacher Name" />
                              </div>
                              <div>
                                <label className="block text-sm text-gray-400 mb-2">Email</label>
                                <input value={newTeacherEmail} onChange={(e) => setNewTeacherEmail(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="teacher@example.com" />
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-sm text-gray-400 mb-2">Phone</label>
                                  <input value={newTeacherPhone} onChange={(e) => setNewTeacherPhone(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="+254 700 000 000" />
                                </div>
                                <div>
                                  <label className="block text-sm text-gray-400 mb-2">Subject / Specialization</label>
                                  <input value={newTeacherSpecialization} onChange={(e) => setNewTeacherSpecialization(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="Mathematics" />
                                </div>
                              </div>
                              <div className="text-right">
                                <button onClick={handleRegisterTeacher} className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold hover:shadow-lg transition-all">
                                  Register Teacher
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                            <h4 className="text-lg font-semibold text-white mb-4">Register a Class</h4>
                            <div className="space-y-4">
                              <div>
                                <label className="block text-sm text-gray-400 mb-2">Class Name</label>
                                <input value={newClassName} onChange={(e) => setNewClassName(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="Grade 10A" />
                              </div>
                              <div>
                                <label className="block text-sm text-gray-400 mb-2">Subject</label>
                                <input value={newClassSubject} onChange={(e) => setNewClassSubject(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="Mathematics" />
                              </div>
                              <div>
                                <label className="block text-sm text-gray-400 mb-2">Description</label>
                                <textarea value={newClassDescription} onChange={(e) => setNewClassDescription(e.target.value)} rows={3} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="A core science class for the upcoming term." />
                              </div>
                              <div>
                                <label className="block text-sm text-gray-400 mb-2">Assign Teacher</label>
                                <select value={newClassTeacherId || ''} onChange={(e) => setNewClassTeacherId(e.target.value || null)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white">
                                  <option value="">Select a teacher</option>
                                  {schoolTeachersList.map((teacher) => (
                                    <option key={teacher.id} value={teacher.id}>{teacher.name} ({teacher.specialization || 'Teacher'})</option>
                                  ))}
                                </select>
                              </div>
                              <div className="text-right">
                                <button onClick={handleCreateClassInSchool} className="px-6 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold hover:shadow-lg transition-all">
                                  Create Class
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="grid gap-6 lg:grid-cols-2">
                          <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                            <h4 className="text-lg font-semibold text-white mb-4">School Teachers</h4>
                            <div className="space-y-3">
                              {schoolTeachersList.length > 0 ? schoolTeachersList.map((teacher) => (
                                <div key={teacher.id} className="rounded-2xl bg-gray-800/70 p-4 border border-gray-700">
                                  <div className="flex items-center justify-between gap-4">
                                    <div>
                                      <p className="text-white font-semibold">{teacher.name}</p>
                                      <p className="text-sm text-gray-400">{teacher.email}</p>
                                      <p className="text-xs text-gray-500 mt-1">{teacher.specialization || 'General teacher'}</p>
                                    </div>
                                    <span className="px-2 py-1 rounded-full bg-white/5 text-xs text-gray-300">{teacher.status}</span>
                                  </div>
                                </div>
                              )) : (
                                <p className="text-gray-400 text-sm">No teachers registered yet for this school.</p>
                              )}
                            </div>
                          </div>

                          <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                            <h4 className="text-lg font-semibold text-white mb-4">School Classes</h4>
                            <div className="space-y-3">
                              {schoolClasses.length > 0 ? schoolClasses.map((cls) => (
                                <div key={cls.id} className="rounded-2xl bg-gray-800/70 p-4 border border-gray-700">
                                  <div className="flex items-center justify-between gap-4">
                                    <div>
                                      <p className="text-white font-semibold">{cls.name}</p>
                                      <p className="text-sm text-gray-400">{cls.subject || 'No subject set'}</p>
                                    </div>
                                    <span className="text-sm text-gray-400">{(schoolTeachersList.find(t => t.id === cls.school_teacher_id)?.name) || 'Unassigned'}</span>
                                  </div>
                                </div>
                              )) : (
                                <p className="text-gray-400 text-sm">No classes created yet for this school.</p>
                              )}
                            </div>
                            <div className="mt-6 border-t border-gray-800 pt-4">
                              <h5 className="text-sm font-semibold text-white mb-3">Assign a Teacher to Class</h5>
                              <div className="space-y-4">
                                <div>
                                  <label className="block text-sm text-gray-400 mb-2">Class</label>
                                  <select value={assignClassId || ''} onChange={(e) => setAssignClassId(e.target.value || null)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white">
                                    <option value="">Select class</option>
                                    {schoolClasses.map((cls) => (
                                      <option key={cls.id} value={cls.id}>{cls.name}</option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-sm text-gray-400 mb-2">Teacher</label>
                                  <select value={assignTeacherId || ''} onChange={(e) => setAssignTeacherId(e.target.value || null)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white">
                                    <option value="">Select teacher</option>
                                    {schoolTeachersList.map((teacher) => (
                                      <option key={teacher.id} value={teacher.id}>{teacher.name}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="text-right">
                                  <button onClick={handleAssignTeacherToClass} className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold hover:shadow-lg transition-all">
                                    Assign Teacher
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                        <div className="flex items-center justify-between mb-4">
                          <div>
                            <h3 className="text-lg font-semibold text-white">Request to Join {selectedSchool.name}</h3>
                            <p className="text-sm text-gray-400">Enter your email and a note so the school admin can review your request.</p>
                          </div>
                          <button onClick={() => setSelectedSchool(null)} className="text-gray-400 hover:text-white">Cancel</button>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm text-gray-400 mb-2">Email</label>
                            <input value={schoolRequestEmail} onChange={(e) => setSchoolRequestEmail(e.target.value)} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="your@email.com" />
                          </div>
                          <div>
                            <label className="block text-sm text-gray-400 mb-2">Request Message</label>
                            <textarea value={schoolRequestMessage} onChange={(e) => setSchoolRequestMessage(e.target.value)} rows={4} className="w-full p-3 rounded-xl bg-gray-800 border border-gray-700 text-white" placeholder="I would like to join as a student at this school." />
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-3 items-center">
                          <button onClick={() => handleRequestJoinSchool(selectedSchool)} className="px-6 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold hover:shadow-lg transition-all">
                            Submit Join Request
                          </button>
                          {schoolRequestSent && <span className="text-sm text-green-400">Join request submitted successfully.</span>}
                          {isVisitor && (
                            <button onClick={() => setCurrentView('account-settings')} className="px-6 py-3 rounded-xl bg-white/5 text-gray-300 hover:bg-white/10 transition-all">
                              Sign in or Register to complete your request
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeSection === 'teachers' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-bold text-white">Teacher Management</h2>
                  {(profile.role === 'admin' || profile.role === 'teacher') && (
                    <button
                      onClick={() => setShowTeacherRegistration(true)}
                      className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-medium hover:shadow-lg transition-all"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Register Teacher
                    </button>
                  )}
                </div>

                {teachers.length === 0 ? (
                  <div className="text-center py-12">
                    <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-500/20 to-cyan-600/20 border border-blue-500/30 flex items-center justify-center mx-auto mb-4">
                      <User className="w-10 h-10 text-blue-400" />
                    </div>
                    <h3 className="text-xl font-semibold text-white mb-2">No Teachers Yet</h3>
                    <p className="text-gray-400 mb-6">
                      {profile.role === 'admin' || profile.role === 'teacher'
                        ? "Register your first teacher to start managing classes and students."
                        : "No teachers have been registered yet. Contact an administrator to register as a teacher."}
                    </p>
                    {(profile.role === 'admin' || profile.role === 'teacher') && (
                      <button
                        onClick={() => setShowTeacherRegistration(true)}
                        className="px-6 py-3 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-semibold hover:shadow-lg transition-all"
                      >
                        Register First Teacher
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {teachers.map((teacher) => (
                      <div key={teacher.id} className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-cyan-600 flex items-center justify-center">
                            <span className="text-white font-bold">{teacher.name?.charAt(0)?.toUpperCase() || 'T'}</span>
                          </div>
                          <div className="flex-1">
                            <h3 className="text-lg font-semibold text-white">{teacher.name || 'Unknown'}</h3>
                            <p className="text-sm text-gray-400">{teacher.specialization || 'Teacher'}</p>
                          </div>
                        </div>

                        <div className="space-y-2 mb-4 text-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-gray-400">Email:</span>
                            <span className="text-white">{teacher.email}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-gray-400">Experience:</span>
                            <span className="text-white">{teacher.experience_years || 0} years</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-gray-400">Status:</span>
                            <span className="px-2 py-1 rounded-full bg-green-500/20 text-green-400 text-xs">Active</span>
                          </div>
                        </div>

                        {teacher.qualifications && (
                          <div className="mb-4 p-3 bg-gray-800/30 rounded-lg">
                            <p className="text-xs text-gray-400">Qualifications:</p>
                            <p className="text-sm text-white">{teacher.qualifications}</p>
                          </div>
                        )}

                        <div className="flex gap-2">
                          <button className="flex-1 px-3 py-2 rounded-lg bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25 transition-colors text-sm">
                            View Profile
                          </button>
                          {profile.role === 'admin' && (
                            <button className="flex-1 px-3 py-2 rounded-lg bg-gray-800 text-gray-400 hover:text-red-400 transition-colors text-sm">
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeSection === 'students' && (profile.role === 'admin' || profile.role === 'teacher') && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-bold text-white">Student Management</h2>
                  <button
                    onClick={() => setActiveSection('students')}
                    className="px-4 py-2 rounded-lg bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25 transition-colors"
                  >
                    Invite Students
                  </button>
                </div>

                <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">Invite Students</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm text-gray-400 mb-2">Student Emails (one per line)</label>
                      <textarea
                        value={studentsCsv}
                        onChange={(e) => setStudentsCsv(e.target.value)}
                        placeholder="student1@example.com&#10;student2@example.com"
                        className="w-full h-32 p-3 bg-gray-800 rounded-lg border border-gray-700 text-white placeholder-gray-500"
                      />
                    </div>
                    <button
                      onClick={handleInviteStudents}
                      className="px-6 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-medium hover:shadow-lg transition-all"
                    >
                      Send Invitations
                    </button>
                  </div>
                </div>

                <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">Enrolled Students</h3>
                  <div className="space-y-3">
                    {students.map((student) => (
                      <div key={student.id} className="flex items-center justify-between p-4 rounded-lg bg-gray-800/30">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gray-700 flex items-center justify-center">
                            <span className="text-sm font-medium text-white">
                              {student.users?.name?.charAt(0)?.toUpperCase() || 'S'}
                            </span>
                          </div>
                          <div>
                            <p className="text-white font-medium">{student.users?.name || 'Unknown Student'}</p>
                            <p className="text-gray-400 text-sm">{student.users?.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-1 rounded-full bg-green-500/20 text-green-400 text-xs">Active</span>
                        </div>
                      </div>
                    ))}
                    {students.length === 0 && (
                      <p className="text-gray-400 text-center py-8">No students enrolled yet</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'classes' && (profile.role === 'admin' || profile.role === 'teacher') && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-bold text-white">Class Management</h2>
                  {canCreateClasses && (
                    <button
                      onClick={() => setShowCreateClass(true)}
                      className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-medium hover:shadow-lg transition-all"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Create Class
                    </button>
                  )}
                </div>

                {!canCreateClasses && (
                  <div className="bg-amber-500/10 border border-amber-500/25 rounded-lg p-4">
                    <div className="flex items-center gap-3">
                      <AlertCircle className="w-5 h-5 text-amber-400" />
                      <p className="text-amber-400 text-sm">
                        Complete your account setup to create classes and manage students.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {classes.map((cls) => (
                    <div key={cls.id} className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-semibold text-white">{cls.name}</h3>
                        <div className="w-8 h-8 rounded-lg bg-cyan-500/20 flex items-center justify-center">
                          <BookOpen className="w-4 h-4 text-cyan-400" />
                        </div>
                      </div>

                      <div className="space-y-3 mb-4">
                        <div className="flex items-center gap-4 text-sm">
                          <span className="text-gray-400">Students: <span className="text-white">12</span></span>
                          <span className="text-gray-400">Subjects: <span className="text-white">{subjects.filter(s => s.class_id === cls.id).length}</span></span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MessageCircle className="w-4 h-4 text-green-400" />
                          <span className="text-green-400 text-sm">Live Chat Active</span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <button
                          onClick={() => {
                            setSelectedClass(cls);
                            loadSubjects(cls.id);
                            setActiveSection('classes');
                          }}
                          className="w-full px-3 py-2 rounded-lg bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25 transition-colors text-sm"
                        >
                          View Details
                        </button>

                        <div className="flex gap-2">
                          <button
                            onClick={() => {
                              setSelectedClass(cls);
                              setShowAddSubject(true);
                            }}
                            className="flex-1 px-3 py-2 rounded-lg bg-purple-500/15 text-purple-400 hover:bg-purple-500/25 transition-colors text-sm"
                          >
                            <BookMarked className="w-4 h-4 mr-1" />
                            Add Subject
                          </button>

                          <button
                            onClick={() => {
                              setSelectedClass(cls);
                              setShowEnrollStudents(true);
                            }}
                            className="flex-1 px-3 py-2 rounded-lg bg-green-500/15 text-green-400 hover:bg-green-500/25 transition-colors text-sm"
                          >
                            <UserPlus className="w-4 h-4 mr-1" />
                            Enroll Students
                          </button>
                        </div>

                        <button
                          onClick={() => handleStartOnlineClass(cls)}
                          className="w-full px-3 py-2 rounded-lg bg-gradient-to-r from-red-500 to-pink-600 text-white hover:shadow-lg transition-all text-sm"
                        >
                          <PlayCircle className="w-4 h-4 mr-1" />
                          Start Online Class
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {classes.length === 0 && (
                  <div className="text-center py-12">
                    <BookOpen className="w-16 h-16 text-gray-600 mx-auto mb-4" />
                    <h3 className="text-xl font-semibold text-white mb-2">No Classes Yet</h3>
                    <p className="text-gray-400 mb-6">
                      {canCreateClasses
                        ? "Create your first class to get started with online learning."
                        : "Complete your account setup to create classes."
                      }
                    </p>
                    {canCreateClasses && (
                      <button
                        onClick={() => setShowCreateClass(true)}
                        className="px-6 py-3 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-medium hover:shadow-lg transition-all"
                      >
                        Create Your First Class
                      </button>
                    )}
                  </div>
                )}

                {/* Class Details Modal */}
                {selectedClass && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                    <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto p-6 rounded-2xl bg-gray-900 border border-gray-800">
                      <div className="flex items-center justify-between mb-6">
                        <h3 className="text-2xl font-semibold text-white">{selectedClass.name}</h3>
                        <button
                          onClick={() => setSelectedClass(null)}
                          className="text-gray-400 hover:text-white"
                        >
                          <X className="w-6 h-6" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div>
                          <h4 className="text-lg font-semibold text-white mb-4">Subjects</h4>
                          <div className="space-y-2">
                            {subjects.filter(s => s.class_id === selectedClass.id).map((subject) => (
                              <div key={subject.id} className="flex items-center justify-between p-3 rounded-lg bg-gray-800/30">
                                <span className="text-white">{subject.name}</span>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => {
                                      setSelectedSubject(subject);
                                      setShowUploadMaterial(true);
                                    }}
                                    className="text-gray-400 hover:text-blue-400"
                                    title="Upload Material"
                                  >
                                    <Upload className="w-4 h-4" />
                                  </button>
                                  <button className="text-gray-400 hover:text-red-400">
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ))}
                            {subjects.filter(s => s.class_id === selectedClass.id).length === 0 && (
                              <p className="text-gray-400 text-sm">No subjects added yet</p>
                            )}
                          </div>
                        </div>

                        <div>
                          <h4 className="text-lg font-semibold text-white mb-4">Class Features</h4>
                          <div className="space-y-3">
                            <div className="flex items-center gap-3 p-3 rounded-lg bg-green-500/10 border border-green-500/25">
                              <MessageCircle className="w-5 h-5 text-green-400" />
                              <div>
                                <p className="text-white font-medium">Live Chat Room</p>
                                <p className="text-gray-400 text-sm">Automatically created with class</p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 p-3 rounded-lg bg-blue-500/10 border border-blue-500/25">
                              <VideoIcon className="w-5 h-5 text-blue-400" />
                              <div>
                                <p className="text-white font-medium">Online Classes</p>
                                <p className="text-gray-400 text-sm">Start live sessions anytime</p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 p-3 rounded-lg bg-purple-500/10 border border-purple-500/25">
                              <BookMarked className="w-5 h-5 text-purple-400" />
                              <div>
                                <p className="text-white font-medium">Subject Management</p>
                                <p className="text-gray-400 text-sm">Add and organize subjects</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeSection === 'content' && (profile.role === 'admin' || profile.role === 'teacher') && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-2xl font-bold text-white">Content Management</h2>
                  <button className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-medium hover:shadow-lg transition-all">
                    <Upload className="w-4 h-4 mr-2" />
                    Upload Material
                  </button>
                </div>

                <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">Upload Study Materials</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm text-gray-400 mb-2">Select File</label>
                      <input
                        type="file"
                        onChange={(e) => setMaterials(e.target.files?.[0] || null)}
                        className="w-full p-3 bg-gray-800 rounded-lg border border-gray-700 text-white"
                      />
                    </div>
                    {materials && (
                      <div className="p-3 bg-gray-800/50 rounded-lg">
                        <p className="text-sm text-white">Selected: {materials.name}</p>
                        <p className="text-xs text-gray-400">Size: {(materials.size / 1024 / 1024).toFixed(2)} MB</p>
                      </div>
                    )}
                    <button
                      onClick={handleUploadContentMaterial}
                      disabled={!materials}
                      className="px-6 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-medium hover:shadow-lg transition-all disabled:opacity-50"
                    >
                      Upload Material
                    </button>
                  </div>
                </div>

                <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">Recent Materials</h3>
                  <div className="space-y-3">
                    {/* Mock materials list */}
                    <div className="flex items-center justify-between p-4 rounded-lg bg-gray-800/30">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-500/20 flex items-center justify-center">
                          <FileText className="w-5 h-5 text-blue-400" />
                        </div>
                        <div>
                          <p className="text-white font-medium">Mathematics Textbook.pdf</p>
                          <p className="text-gray-400 text-sm">Uploaded 2 days ago • 15.2 MB</p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button className="px-3 py-1 rounded bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25 text-sm">
                          Download
                        </button>
                        <button className="px-3 py-1 rounded bg-gray-800 text-gray-400 hover:text-white text-sm">
                          Share
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'exams' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold text-white">Assignments & Grading</h2>
                  {(profile?.role === 'admin' || profile?.role === 'teacher') && (
                    <div className="flex gap-2">
                      <button 
                        onClick={() => setAssignmentView('upload')}
                        className={`px-4 py-2 rounded-lg font-medium transition-all ${
                          assignmentView === 'upload'
                            ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white'
                            : 'bg-slate-800 text-gray-300 hover:bg-slate-700'
                        }`}
                      >
                        <Plus className="w-4 h-4 inline mr-2" />
                        Upload
                      </button>
                      {profile?.role === 'teacher' && (
                        <button 
                          onClick={() => setAssignmentView('grading')}
                          className={`px-4 py-2 rounded-lg font-medium transition-all ${
                            assignmentView === 'grading'
                              ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white'
                              : 'bg-slate-800 text-gray-300 hover:bg-slate-700'
                          }`}
                        >
                          <Award className="w-4 h-4 inline mr-2" />
                          Grade
                        </button>
                      )}
                    </div>
                  )}
                  {profile?.role === 'student' && (
                    <button 
                      onClick={() => setAssignmentView('marks')}
                      className={`px-4 py-2 rounded-lg font-medium transition-all ${
                        assignmentView === 'marks'
                          ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white'
                          : 'bg-slate-800 text-gray-300 hover:bg-slate-700'
                      }`}
                    >
                      <TrendingUp className="w-4 h-4 inline mr-2" />
                      My Marks
                    </button>
                  )}
                </div>

                {/* Teacher: Upload Assignments */}
                {assignmentView === 'upload' && (profile?.role === 'admin' || profile?.role === 'teacher') && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {classes.map((cls) => (
                        <div key={cls.id} className="cursor-pointer" onClick={() => setSelectedClass(cls)}>
                          <TeacherAssignmentUpload
                            classId={cls.id}
                            teacherId={profile?.id || ''}
                            onAssignmentCreated={() => {
                              setSaved('Assignment uploaded successfully!');
                              setTimeout(() => setSaved(null), 3000);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Teacher: Grade Assignments */}
                {assignmentView === 'grading' && profile?.role === 'teacher' && selectedClass && (
                  <div>
                    <div className="mb-4 flex gap-2">
                      <button 
                        onClick={() => setSelectedClass(null)}
                        className="px-4 py-2 rounded-lg bg-slate-800 text-gray-300 hover:bg-slate-700"
                      >
                        Back
                      </button>
                      <span className="px-4 py-2 text-gray-400">Select class to grade:</span>
                      <select 
                        value={selectedClass?.id || ''}
                        onChange={(e) => setSelectedClass(classes.find(c => c.id === e.target.value))}
                        className="px-4 py-2 rounded-lg bg-slate-800 text-white border border-slate-700"
                      >
                        <option value="">Choose a class...</option>
                        {classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>{cls.name}</option>
                        ))}
                      </select>
                    </div>
                    {selectedClass && selectedAssignment ? (
                      <TeacherGrading
                        classId={selectedClass.id}
                        assignment={selectedAssignment}
                        onGradingComplete={() => {
                          setSaved('Grades saved successfully!');
                          setTimeout(() => setSaved(null), 3000);
                        }}
                      />
                    ) : (
                      <div className="text-center text-gray-400">Select an assignment to grade</div>
                    )}
                  </div>
                )}

                {/* Student: View Assignments */}
                {(assignmentView === 'list' || !assignmentView) && profile?.role === 'student' && selectedClass && (
                  <StudentAssignmentView
                    classId={selectedClass.id}
                    studentId={profile?.id || ''}
                  />
                )}

                {/* Student: View Marks */}
                {assignmentView === 'marks' && profile?.role === 'student' && (
                  <StudentMarks
                    studentId={profile?.id || ''}
                    classId={selectedClass?.id}
                  />
                )}

                {/* Class Selection for Student */}
                {profile?.role === 'student' && !selectedClass && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {classes.map((cls) => (
                      <div
                        key={cls.id}
                        onClick={() => setSelectedClass(cls)}
                        className="p-4 rounded-lg bg-slate-900 border border-slate-700 cursor-pointer hover:border-slate-600 hover:bg-slate-800 transition"
                      >
                        <h3 className="font-semibold text-white">{cls.name}</h3>
                        <p className="text-sm text-gray-400">{cls.subject}</p>
                      </div>
                    ))}
                  </div>
                )}

                {saved && (
                  <div className="p-4 rounded-lg bg-green-900/20 border border-green-800 text-green-300 flex items-center gap-2">
                    <CheckCircle className="w-5 h-5" />
                    {saved}
                  </div>
                )}
              </div>
            )}

            {activeSection === 'analytics' && (profile.role === 'admin' || profile.role === 'teacher') && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-white">School Analytics</h2>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                    <h3 className="text-lg font-semibold text-white mb-4">Student Performance</h3>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Average Grade</span>
                        <span className="text-white font-bold">{analytics.avgGrade || 0}%</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Completion Rate</span>
                        <span className="text-white font-bold">{analytics.completionRate || 0}%</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Active Students</span>
                        <span className="text-white font-bold">{analytics.totalStudents || 0}</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                    <h3 className="text-lg font-semibold text-white mb-4">Class Statistics</h3>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Total Classes</span>
                        <span className="text-white font-bold">{analytics.activeClasses || 0}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Avg Class Size</span>
                        <span className="text-white font-bold">{analytics.totalStudents && analytics.activeClasses ? Math.round(analytics.totalStudents / analytics.activeClasses) : 0}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Materials Shared</span>
                        <span className="text-white font-bold">{analytics.totalMaterials || 0}</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                    <h3 className="text-lg font-semibold text-white mb-4">Engagement Metrics</h3>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Daily Logins</span>
                        <span className="text-white font-bold">85%</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Assignment Submissions</span>
                        <span className="text-white font-bold">92%</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Live Class Attendance</span>
                        <span className="text-white font-bold">78%</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Success Message */}
            {saved && (
              <div className="fixed bottom-6 right-6 bg-green-500/90 border border-green-500/50 rounded-lg p-4 shadow-lg">
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-5 h-5 text-white" />
                  <span className="text-white font-medium">{saved}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Create Class Modal */}
      {showCreateClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md p-6 rounded-2xl bg-gray-900 border border-gray-800">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">Create New Class</h3>
              <button
                onClick={() => setShowCreateClass(false)}
                className="text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">Class Name</label>
                <input
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="e.g. Mathematics 101"
                  className="w-full p-3 bg-gray-800 rounded-lg border border-gray-700 text-white placeholder-gray-500"
                />
              </div>
              <div className="bg-blue-500/10 border border-blue-500/25 rounded-lg p-3">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle className="w-4 h-4 text-blue-400" />
                  <span className="text-blue-400 text-sm font-medium">Class Features</span>
                </div>
                <ul className="text-xs text-gray-300 space-y-1">
                  <li>• Live chat room (automatically created)</li>
                  <li>• Online class hosting capability</li>
                  <li>• Subject management</li>
                  <li>• Student enrollment</li>
                </ul>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowCreateClass(false)}
                  className="flex-1 px-4 py-2 rounded-lg bg-gray-800 text-gray-300 hover:bg-gray-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateClass}
                  className="flex-1 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-medium hover:shadow-lg transition-all"
                >
                  Create Class
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Subject Modal */}
      {showAddSubject && selectedClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md p-6 rounded-2xl bg-gray-900 border border-gray-800">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">Add Subject to {selectedClass.name}</h3>
              <button
                onClick={() => setShowAddSubject(false)}
                className="text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">Subject Name</label>
                <input
                  type="text"
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="e.g. Algebra, Physics, Chemistry"
                  className="w-full p-3 bg-gray-800 rounded-lg border border-gray-700 text-white placeholder-gray-500"
                />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowAddSubject(false)}
                  className="flex-1 px-4 py-2 rounded-lg bg-gray-800 text-gray-300 hover:bg-gray-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddSubject}
                  className="flex-1 px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-pink-600 text-white font-medium hover:shadow-lg transition-all"
                >
                  Add Subject
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Enroll Students Modal */}
      {showEnrollStudents && selectedClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md p-6 rounded-2xl bg-gray-900 border border-gray-800">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">Enroll Students in {selectedClass.name}</h3>
              <button
                onClick={() => setShowEnrollStudents(false)}
                className="text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">Student Emails (one per line)</label>
                <textarea
                  value={enrollEmails}
                  onChange={(e) => setEnrollEmails(e.target.value)}
                  placeholder="student1@example.com&#10;student2@example.com"
                  className="w-full h-32 p-3 bg-gray-800 rounded-lg border border-gray-700 text-white placeholder-gray-500"
                />
              </div>
              <div className="bg-green-500/10 border border-green-500/25 rounded-lg p-3">
                <div className="flex items-center gap-2 mb-2">
                  <UserPlus className="w-4 h-4 text-green-400" />
                  <span className="text-green-400 text-sm font-medium">Enrollment Process</span>
                </div>
                <ul className="text-xs text-gray-300 space-y-1">
                  <li>• Student accounts will be created automatically</li>
                  <li>• Students will be enrolled in this class</li>
                  <li>• Students can access class materials immediately</li>
                </ul>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowEnrollStudents(false)}
                  className="flex-1 px-4 py-2 rounded-lg bg-gray-800 text-gray-300 hover:bg-gray-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleEnrollStudents}
                  className="flex-1 px-4 py-2 rounded-lg bg-gradient-to-r from-green-500 to-emerald-600 text-white font-medium hover:shadow-lg transition-all"
                >
                  Enroll Students
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upload Material Modal */}
      {showUploadMaterial && selectedSubject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md p-6 rounded-2xl bg-gray-900 border border-gray-800">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">Upload Material to {selectedSubject.name}</h3>
              <button
                onClick={() => setShowUploadMaterial(false)}
                className="text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">Material Title</label>
                <input
                  type="text"
                  value={materialTitle}
                  onChange={(e) => setMaterialTitle(e.target.value)}
                  placeholder="e.g., Chapter 1 Notes"
                  className="w-full p-3 bg-gray-800 rounded-lg border border-gray-700 text-white placeholder-gray-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-2">Description (Optional)</label>
                <textarea
                  value={materialDescription}
                  onChange={(e) => setMaterialDescription(e.target.value)}
                  placeholder="Brief description of the material"
                  rows={3}
                  className="w-full p-3 bg-gray-800 rounded-lg border border-gray-700 text-white placeholder-gray-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-2">File</label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.gif"
                  onChange={(e) => setMaterialFile(e.target.files?.[0] || null)}
                  className="w-full p-3 bg-gray-800 rounded-lg border border-gray-700 text-white file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-cyan-500 file:text-white hover:file:bg-cyan-600"
                />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowUploadMaterial(false)}
                  className="flex-1 px-4 py-2 rounded-lg bg-gray-800 text-gray-300 hover:bg-gray-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUploadMaterial}
                  disabled={!materialTitle || !materialFile}
                  className="flex-1 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-medium hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Upload Material
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Teacher Registration Modal */}
      {showTeacherRegistration && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto p-6 rounded-2xl bg-gray-900 border border-gray-800">
            <TeacherRegistrationForm
              onSuccess={() => {
                setShowTeacherRegistration(false);
                loadTeachers();
              }}
              onCancel={() => setShowTeacherRegistration(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default SchoolManagement;