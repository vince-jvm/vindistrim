import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useClassContext } from '@/contexts/ClassContext';
import { useAppContext } from '@/contexts/AppContext';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';
import { toast } from '@/components/ui/use-toast';
import TeacherRegistrationForm from './TeacherRegistrationForm';
import {
  GraduationCap, Users, BookOpen, Video, MessageSquare,
  Plus, Mail, Upload, Eye, UserCheck, AlertCircle,
  CheckCircle2, Loader2
} from 'lucide-react';

const EducationTeacher: React.FC = () => {
  const { profile, user } = useAuth();
  const { classes, createClass, fetchClasses } = useClassContext();
  const { setCurrentView } = useAppContext();
  const [isTeacher, setIsTeacher] = useState(false);
  const [showRegistration, setShowRegistration] = useState(false);
  const [loading, setLoading] = useState(true);

  // Class creation state
  const [newClassName, setNewClassName] = useState('');
  const [creatingClass, setCreatingClass] = useState(false);

  // Student management state
  const [selectedClass, setSelectedClass] = useState<any>(null);
  const [enrolledStudents, setEnrolledStudents] = useState<any[]>([]);
  const [inviteEmails, setInviteEmails] = useState('');
  const [invitingStudents, setInvitingStudents] = useState(false);

  // Content management state
  const [materials, setMaterials] = useState<File | null>(null);
  const [uploadingMaterial, setUploadingMaterial] = useState(false);
  const [classMaterials, setClassMaterials] = useState<any[]>([]);
  const [classSubject, setClassSubject] = useState<any>(null);

  // Host class state
  const [showHostModal, setShowHostModal] = useState(false);
  const [availableRooms, setAvailableRooms] = useState<any[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);

  useEffect(() => {
    if (profile) {
      setIsTeacher(profile.role === 'teacher');
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    if (isTeacher && classes.length > 0 && !selectedClass) {
      setSelectedClass(classes[0]);
    }
  }, [isTeacher, classes, selectedClass]);

  useEffect(() => {
    if (selectedClass) {
      fetchEnrolledStudents();
      fetchClassMaterials();
    }
  }, [selectedClass]);

  const fetchEnrolledStudents = async () => {
    if (!selectedClass) return;
    try {
      const { data } = await supabase
        .from('class_members')
        .select(`
          user_id,
          users!inner(name, email)
        `)
        .eq('class_id', selectedClass.id);

      setEnrolledStudents(data || []);
    } catch (err) {
      console.error('Failed to fetch enrolled students:', err);
    }
  };

  const fetchClassMaterials = async () => {
    if (!selectedClass) return;

    try {
      // First get the subject for this class
      const { data: subject } = await supabase
        .from('class_subjects')
        .select('*')
        .eq('class_id', selectedClass.id)
        .limit(1)
        .single();

      if (subject) {
        setClassSubject(subject);

        // Then get materials for this subject
        const { data: materials } = await supabase
          .from('subject_materials')
          .select('*')
          .eq('subject_id', subject.id)
          .order('created_at', { ascending: false });

        setClassMaterials(materials || []);
      } else {
        setClassSubject(null);
        setClassMaterials([]);
      }
    } catch (err) {
      console.error('Failed to fetch class materials:', err);
      setClassSubject(null);
      setClassMaterials([]);
    }
  };

  const handleCreateClass = async () => {
    if (!newClassName.trim()) return;

    setCreatingClass(true);
    try {
      const newClass = await createClass(newClassName);

      if (newClass) {
        // Create a default subject for the class
        const { data: newSubject, error: subjectError } = await supabase
          .from('class_subjects')
          .insert({
            class_id: newClass.id,
            name: `${newClass.name} - General`,
            teacher_id: profile?.id
          })
          .select()
          .single();

        if (subjectError) throw subjectError;

        // Create a live chat room for the class
        const roomCode = `class-${newClass.id}-${Date.now()}`;
      const validHostId = getValidUuidOrNull(profile?.id) ?? getValidUuidOrNull(user?.id);
      await supabase
        .from('classes')
        .update({ room_code: roomCode })
        .eq('id', newClass.id);

      // Create interactive service room
      await supabase
        .from('interactive_service_rooms')
        .insert({
          room_code: roomCode,
          title: `${newClass.name} - Live Class`,
          description: `Live class session for ${newClass.name}`,
          host_id: validHostId,
            host_email: profile?.email || '',
            service_type: 'class',
            is_active: true,
            max_participants: 200
          });

        toast({
          title: 'Class Created Successfully!',
          description: 'Your class has been created with a live chat room ready for online sessions.',
        });

        setNewClassName('');
        await fetchClasses();
        setSelectedClass(newClass);
      }
    } catch (err: any) {
      toast({
        title: 'Failed to Create Class',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setCreatingClass(false);
    }
  };

  const handleInviteStudents = async () => {
    if (!selectedClass || !inviteEmails.trim()) return;

    setInvitingStudents(true);
    try {
      const emails = inviteEmails.split(/[,\n;]/).map(email => email.trim()).filter(Boolean);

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

      toast({
        title: 'Students Invited Successfully!',
        description: `${emails.length} students have been enrolled in ${selectedClass.name}.`,
      });

      setInviteEmails('');
      await fetchEnrolledStudents();
    } catch (err: any) {
      toast({
        title: 'Failed to Invite Students',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setInvitingStudents(false);
    }
  };

  const handleUploadMaterial = async () => {
    if (!selectedClass || !materials || !classSubject) return;

    setUploadingMaterial(true);
    try {
      // Upload file to Supabase storage
      const fileExt = materials.name.split('.').pop();
      const fileName = `${selectedClass.id}/${Date.now()}.${fileExt}`;
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('subject-materials')
        .upload(fileName, materials);

      if (uploadError) throw uploadError;

      // Save material record to database
      const { error: dbError } = await supabase
        .from('subject_materials')
        .insert({
          subject_id: classSubject.id,
          title: materials.name,
          description: `Uploaded material for ${selectedClass.name}`,
          file_path: uploadData.path,
          file_type: fileExt,
          uploaded_by: profile?.id
        });

      if (dbError) throw dbError;

      toast({
        title: 'Material Uploaded Successfully!',
        description: `${materials.name} is now available to all students in ${selectedClass.name}.`,
      });

      setMaterials(null);
      await fetchClassMaterials();
    } catch (err: any) {
      toast({
        title: 'Upload Failed',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setUploadingMaterial(false);
    }
  };

  const handleHostClass = async () => {
    if (!selectedClass) return;

    setCreatingRoom(true);
    try {
      const roomCode = `class-${selectedClass.id}-${Date.now()}`;
      const validHostId = getValidUuidOrNull(profile?.id) ?? getValidUuidOrNull(user?.id);

      await supabase
        .from('interactive_service_rooms')
        .insert({
          room_code: roomCode,
          title: `${selectedClass.name} - Live Session`,
          description: `Live class session for ${selectedClass.name}`,
          host_id: validHostId,
          host_name: profile?.name || '',
          host_email: profile?.email || '',
          service_type: 'class',
          is_active: true,
          max_participants: 200
        });

      sessionStorage.setItem('pending_join_room', roomCode);
      setCurrentView('interactive-service');
    } catch (err: any) {
      toast({
        title: 'Failed to Start Class',
        description: err.message,
        variant: 'destructive',
      });
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleRegistrationSuccess = () => {
    setShowRegistration(false);
    setIsTeacher(true);
    toast({
      title: 'Welcome, Teacher!',
      description: 'Your teacher account has been created. You can now create classes and manage students.',
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="w-8 h-8 animate-spin text-cyan-400 mx-auto" />
          <p className="text-gray-400">Loading teacher dashboard...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center">
        <div className="text-center space-y-4">
          <AlertCircle className="w-16 h-16 text-red-400 mx-auto" />
          <h2 className="text-2xl font-bold text-white">Access Denied</h2>
          <p className="text-gray-400">Please sign in to access teacher tools.</p>
        </div>
      </div>
    );
  }

  if (!isTeacher) {
    if (showRegistration) {
      return <TeacherRegistrationForm onSuccess={handleRegistrationSuccess} onCancel={() => setShowRegistration(false)} />;
    }

    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center px-4">
        <div className="w-full max-w-md text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500/20 to-cyan-600/20 border border-blue-500/30 flex items-center justify-center mx-auto">
            <GraduationCap className="w-8 h-8 text-blue-400" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white">You are not a Teacher</h2>
            <p className="text-gray-400 mt-2">Register as a teacher to create classes, manage students, and host online sessions.</p>
          </div>
          <button
            onClick={() => setShowRegistration(true)}
            className="w-full px-6 py-3 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-medium hover:shadow-lg transition-all"
          >
            Register as Teacher
          </button>
        </div>
      </div>
    );
  }

  // Teacher Dashboard
  return (
    <div className="relative min-h-screen bg-gray-950 overflow-hidden">
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-20 pb-20">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-3xl sm:text-4xl font-bold text-white">Teacher Dashboard</h2>
          <div className="text-sm text-gray-400">
            Welcome back, {profile.name}
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-gray-900/50 rounded-xl border border-gray-800/50 p-4">
            <div className="flex items-center gap-3">
              <BookOpen className="w-8 h-8 text-blue-400" />
              <div>
                <p className="text-2xl font-bold text-white">{classes.length}</p>
                <p className="text-sm text-gray-400">Classes</p>
              </div>
            </div>
          </div>
          <div className="bg-gray-900/50 rounded-xl border border-gray-800/50 p-4">
            <div className="flex items-center gap-3">
              <Users className="w-8 h-8 text-green-400" />
              <div>
                <p className="text-2xl font-bold text-white">{enrolledStudents.length}</p>
                <p className="text-sm text-gray-400">Students</p>
              </div>
            </div>
          </div>
          <div className="bg-gray-900/50 rounded-xl border border-gray-800/50 p-4">
            <div className="flex items-center gap-3">
              <Upload className="w-8 h-8 text-purple-400" />
              <div>
                <p className="text-2xl font-bold text-white">{classMaterials.length}</p>
                <p className="text-sm text-gray-400">Materials</p>
              </div>
            </div>
          </div>
          <div className="bg-gray-900/50 rounded-xl border border-gray-800/50 p-4">
            <div className="flex items-center gap-3">
              <Video className="w-8 h-8 text-red-400" />
              <div>
                <p className="text-2xl font-bold text-white">1</p>
                <p className="text-sm text-gray-400">Active Sessions</p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Create Class */}
          <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
            <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <Plus className="w-5 h-5 text-blue-400" />
              Create New Class
            </h3>
            <div className="space-y-4">
              <input
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="Enter class name"
                className="w-full p-3 bg-gray-800 rounded-lg border border-gray-700 text-white placeholder-gray-500"
              />
              <button
                onClick={handleCreateClass}
                disabled={!newClassName.trim() || creatingClass}
                className="w-full px-4 py-2 rounded-lg bg-gradient-to-r from-blue-500 to-cyan-600 text-white font-medium hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {creatingClass ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                {creatingClass ? 'Creating...' : 'Create Class'}
              </button>
            </div>
          </div>

          {/* Class Selection */}
          <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
            <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-green-400" />
              Select Class
            </h3>
            <select
              value={selectedClass?.id || ''}
              onChange={(e) => {
                const classItem = classes.find(c => c.id === e.target.value);
                setSelectedClass(classItem);
              }}
              className="w-full p-3 bg-gray-800 rounded-lg border border-gray-700 text-white"
            >
              <option value="">-- Select a class --</option>
              {classes.map((classItem) => (
                <option key={classItem.id} value={classItem.id}>
                  {classItem.name}
                </option>
              ))}
            </select>
            {selectedClass && (
              <div className="mt-4 p-3 bg-gray-800/50 rounded-lg">
                <p className="text-sm text-gray-400">Selected: <span className="text-white font-medium">{selectedClass.name}</span></p>
                <p className="text-xs text-gray-500 mt-1">Room Code: {selectedClass.room_code || 'Not set'}</p>
              </div>
            )}
          </div>

          {/* Student Management */}
          {selectedClass && (
            <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
              <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <Users className="w-5 h-5 text-green-400" />
                Student Management
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-2">Enrolled Students ({enrolledStudents.length})</label>
                  <div className="max-h-32 overflow-y-auto space-y-2">
                    {enrolledStudents.length === 0 ? (
                      <p className="text-sm text-gray-500">No students enrolled yet</p>
                    ) : (
                      enrolledStudents.map((student) => (
                        <div key={student.user_id} className="flex items-center justify-between p-2 bg-gray-800/50 rounded">
                          <div className="flex items-center gap-2">
                            <UserCheck className="w-4 h-4 text-green-400" />
                            <span className="text-sm text-white">{student.users.name}</span>
                          </div>
                          <span className="text-xs text-gray-400">{student.users.email}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-2">Invite New Students</label>
                  <textarea
                    value={inviteEmails}
                    onChange={(e) => setInviteEmails(e.target.value)}
                    placeholder="Enter email addresses (one per line or comma-separated)"
                    className="w-full h-20 p-3 bg-gray-800 rounded-lg border border-gray-700 text-white placeholder-gray-500 resize-none"
                  />
                  <button
                    onClick={handleInviteStudents}
                    disabled={!inviteEmails.trim() || invitingStudents}
                    className="w-full mt-3 px-4 py-2 rounded-lg bg-gradient-to-r from-green-500 to-emerald-600 text-white font-medium hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {invitingStudents ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                    {invitingStudents ? 'Inviting...' : 'Invite Students'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Content Management */}
          {selectedClass && (
            <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
              <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <Upload className="w-5 h-5 text-purple-400" />
                Study Materials
              </h3>
              {!classSubject ? (
                <p className="text-sm text-gray-400">Setting up class subject...</p>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm text-gray-400 mb-2">Upload Material</label>
                    <input
                      type="file"
                      onChange={(e) => setMaterials(e.target.files?.[0] || null)}
                      className="w-full text-sm text-gray-300 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-purple-500 file:text-white hover:file:bg-purple-600"
                    />
                    {materials && (
                      <p className="text-sm text-green-400 mt-2">Selected: {materials.name}</p>
                    )}
                    <button
                      onClick={handleUploadMaterial}
                      disabled={!materials || uploadingMaterial}
                      className="w-full mt-3 px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-pink-600 text-white font-medium hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {uploadingMaterial ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                      {uploadingMaterial ? 'Uploading...' : 'Upload Material'}
                    </button>
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-2">Uploaded Materials ({classMaterials.length})</label>
                    <div className="max-h-32 overflow-y-auto space-y-2">
                      {classMaterials.length === 0 ? (
                        <p className="text-sm text-gray-500">No materials uploaded yet</p>
                      ) : (
                        classMaterials.map((material) => (
                          <div key={material.id} className="flex items-center justify-between p-2 bg-gray-800/50 rounded">
                            <div className="flex items-center gap-2">
                              <Eye className="w-4 h-4 text-blue-400" />
                              <span className="text-sm text-white">{material.title}</span>
                            </div>
                            <span className="text-xs text-gray-400">{material.file_type?.toUpperCase()}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Host Live Class */}
          {selectedClass && (
            <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6 lg:col-span-2">
              <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <Video className="w-5 h-5 text-red-400" />
                Host Live Class
              </h3>
              <div className="space-y-4">
                <p className="text-sm text-gray-400">
                  Start a live class session for {selectedClass?.name}. Students will be able to join using the class room code.
                </p>
                <div className="flex items-center gap-4">
                  <button
                    onClick={handleHostClass}
                    disabled={creatingRoom}
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-red-500 to-pink-600 text-white font-medium hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {creatingRoom ? <Loader2 className="w-5 h-5 animate-spin" /> : <Video className="w-5 h-5" />}
                    {creatingRoom ? 'Starting Class...' : 'Start Live Class'}
                  </button>
                  <div className="text-sm text-gray-400">
                    <p>Room Code: <span className="text-white font-mono">{selectedClass?.room_code || 'Not set'}</span></p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default EducationTeacher;
