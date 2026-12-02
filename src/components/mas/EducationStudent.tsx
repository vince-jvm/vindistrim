import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';
import { toast } from '@/components/ui/use-toast';
import {
  BookOpen, Users, Video, Eye, Download, AlertCircle,
  Loader2, GraduationCap, FileText, PlayCircle
} from 'lucide-react';

const EducationStudent: React.FC = () => {
  const { profile } = useAuth();
  const { setCurrentView } = useAppContext();
  const [loading, setLoading] = useState(true);
  const [enrolledClasses, setEnrolledClasses] = useState<any[]>([]);
  const [selectedClass, setSelectedClass] = useState<any>(null);
  const [classMaterials, setClassMaterials] = useState<any[]>([]);
  const [liveSessions, setLiveSessions] = useState<any[]>([]);

  useEffect(() => {
    if (profile) {
      fetchEnrolledClasses();
    }
  }, [profile]);

  useEffect(() => {
    if (selectedClass) {
      fetchClassMaterials();
      fetchLiveSessions();
    }
  }, [selectedClass]);

  const fetchEnrolledClasses = async () => {
    try {
      const classIds = new Set<string>();
      const userId = profile?.id;

      if (!userId) {
        setEnrolledClasses([]);
        setSelectedClass(null);
        setLoading(false);
        return;
      }

      const { data: memberRows } = await supabase
        .from('class_members')
        .select('class_id, user_id, role');

      (memberRows || []).forEach((row: any) => {
        if (row?.class_id && row.user_id === userId && (!row.role || row.role === 'student')) {
          classIds.add(row.class_id);
        }
      });

      const { data: modernEnrollmentRows } = await supabase
        .from('class_enrollments')
        .select('class_id, student_id, status, user_id');

      (modernEnrollmentRows || []).forEach((row: any) => {
        const isStudentMatch = row.student_id === userId || row.user_id === userId;
        const isActive = !row.status || row.status === 'active';
        if (row?.class_id && isStudentMatch && isActive) {
          classIds.add(row.class_id);
        }
      });

      if (!classIds.size) {
        setEnrolledClasses([]);
        setSelectedClass(null);
        setLoading(false);
        return;
      }

      const classIdList = Array.from(classIds);
      const { data: classRows } = await supabase
        .from('classes')
        .select('id, name, room_code, teacher_id, school_teacher_id')
        .in('id', classIdList);

      const mappedClasses = await Promise.all((classRows || []).map(async (classRow: any) => {
        let teacherName = 'Unknown';

        if (classRow.teacher_id) {
          const { data: teacherProfile } = await supabase
            .from('users')
            .select('name')
            .eq('id', classRow.teacher_id)
            .maybeSingle();

          teacherName = teacherProfile?.name || teacherName;
        }

        if (!teacherProfile && classRow.school_teacher_id) {
          const { data: schoolTeacher } = await supabase
            .from('school_teachers')
            .select('name')
            .eq('id', classRow.school_teacher_id)
            .maybeSingle();

          teacherName = schoolTeacher?.name || teacherName;
        }

        return {
          class_id: classRow.id,
          classes: {
            id: classRow.id,
            name: classRow.name,
            room_code: classRow.room_code,
            teacher_id: classRow.teacher_id,
            school_teacher_id: classRow.school_teacher_id,
          },
          users: {
            teacher_name: teacherName,
          },
        };
      }));

      setEnrolledClasses(mappedClasses);
      if (mappedClasses.length > 0 && !selectedClass) {
        setSelectedClass(mappedClasses[0]);
      }
      setLoading(false);
    } catch (err) {
      console.error('Failed to fetch enrolled classes:', err);
      setLoading(false);
    }
  };

  const fetchClassMaterials = async () => {
    if (!selectedClass) return;

    try {
      // Get the subject for this class
      const { data: subject } = await supabase
        .from('class_subjects')
        .select('id')
        .eq('class_id', selectedClass.class_id)
        .limit(1)
        .single();

      if (subject) {
        // Get materials for this subject
        const { data: materials } = await supabase
          .from('subject_materials')
          .select('*')
          .eq('subject_id', subject.id)
          .order('created_at', { ascending: false });

        setClassMaterials(materials || []);
      } else {
        setClassMaterials([]);
      }
    } catch (err) {
      console.error('Failed to fetch class materials:', err);
      setClassMaterials([]);
    }
  };

  const fetchLiveSessions = async () => {
    if (!selectedClass) return;

    try {
      const { data } = await supabase
        .from('interactive_service_rooms')
        .select('*')
        .eq('room_code', selectedClass.classes.room_code)
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      setLiveSessions(data || []);
    } catch (err) {
      console.error('Failed to fetch live sessions:', err);
      setLiveSessions([]);
    }
  };

  const handleJoinLiveSession = (roomCode: string) => {
    sessionStorage.setItem('pending_join_room', roomCode);
    setCurrentView('interactive-service');
  };

  const handleDownloadMaterial = async (material: any) => {
    try {
      const { data, error } = await supabase.storage
        .from('subject-materials')
        .download(material.file_path);

      if (error) throw error;

      // Create download link
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = material.title;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: 'Download Started',
        description: `${material.title} is being downloaded.`,
      });
    } catch (err: any) {
      toast({
        title: 'Download Failed',
        description: err.message,
        variant: 'destructive',
      });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="w-8 h-8 animate-spin text-cyan-400 mx-auto" />
          <p className="text-gray-400">Loading your classes...</p>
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
          <p className="text-gray-400">Please sign in to access student tools.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-gray-950 overflow-hidden">
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-20 pb-20">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-3xl sm:text-4xl font-bold text-white">My Classes</h2>
          <div className="text-sm text-gray-400">
            Welcome, {profile.name}
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="bg-gray-900/50 rounded-xl border border-gray-800/50 p-4">
            <div className="flex items-center gap-3">
              <BookOpen className="w-8 h-8 text-blue-400" />
              <div>
                <p className="text-2xl font-bold text-white">{enrolledClasses.length}</p>
                <p className="text-sm text-gray-400">Enrolled Classes</p>
              </div>
            </div>
          </div>
          <div className="bg-gray-900/50 rounded-xl border border-gray-800/50 p-4">
            <div className="flex items-center gap-3">
              <FileText className="w-8 h-8 text-green-400" />
              <div>
                <p className="text-2xl font-bold text-white">{classMaterials.length}</p>
                <p className="text-sm text-gray-400">Study Materials</p>
              </div>
            </div>
          </div>
          <div className="bg-gray-900/50 rounded-xl border border-gray-800/50 p-4">
            <div className="flex items-center gap-3">
              <Video className="w-8 h-8 text-red-400" />
              <div>
                <p className="text-2xl font-bold text-white">{liveSessions.length}</p>
                <p className="text-sm text-gray-400">Active Sessions</p>
              </div>
            </div>
          </div>
        </div>

        {enrolledClasses.length === 0 ? (
          <div className="text-center py-12">
            <GraduationCap className="w-16 h-16 text-gray-600 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-white mb-2">No Classes Yet</h3>
            <p className="text-gray-400">You haven't been enrolled in any classes yet. Contact your teacher for enrollment.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Class Selection */}
            <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
              <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-400" />
                My Classes
              </h3>
              <div className="space-y-3">
                {enrolledClasses.map((enrollment) => (
                  <div
                    key={enrollment.class_id}
                    onClick={() => setSelectedClass(enrollment)}
                    className={`p-3 rounded-lg cursor-pointer transition-all ${
                      selectedClass?.class_id === enrollment.class_id
                        ? 'bg-blue-500/20 border border-blue-500/50'
                        : 'bg-gray-800/50 hover:bg-gray-800/70'
                    }`}
                  >
                    <h4 className="font-medium text-white">{enrollment.classes.name}</h4>
                    <p className="text-sm text-gray-400">Teacher: {enrollment.users?.teacher_name || 'Unknown'}</p>
                    <p className="text-xs text-gray-500">Room: {enrollment.classes.room_code || 'Not set'}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Class Content */}
            <div className="lg:col-span-2 space-y-6">
              {selectedClass && (
                <>
                  {/* Live Sessions */}
                  {liveSessions.length > 0 && (
                    <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                      <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                        <Video className="w-5 h-5 text-red-400" />
                        Live Sessions
                      </h3>
                      <div className="space-y-3">
                        {liveSessions.map((session) => (
                          <div key={session.id} className="flex items-center justify-between p-3 bg-gray-800/50 rounded-lg">
                            <div>
                              <h4 className="font-medium text-white">{session.title}</h4>
                              <p className="text-sm text-gray-400">{session.description}</p>
                            </div>
                            <button
                              onClick={() => handleJoinLiveSession(session.room_code)}
                              className="px-4 py-2 rounded-lg bg-gradient-to-r from-red-500 to-pink-600 text-white font-medium hover:shadow-lg transition-all flex items-center gap-2"
                            >
                              <PlayCircle className="w-4 h-4" />
                              Join Live
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Study Materials */}
                  <div className="bg-gray-900/50 rounded-2xl border border-gray-800/50 p-6">
                    <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                      <FileText className="w-5 h-5 text-green-400" />
                      Study Materials ({classMaterials.length})
                    </h3>
                    {classMaterials.length === 0 ? (
                      <p className="text-gray-400">No materials available for this class yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {classMaterials.map((material) => (
                          <div key={material.id} className="flex items-center justify-between p-3 bg-gray-800/50 rounded-lg">
                            <div className="flex items-center gap-3">
                              <Eye className="w-5 h-5 text-blue-400" />
                              <div>
                                <h4 className="font-medium text-white">{material.title}</h4>
                                <p className="text-sm text-gray-400">{material.description}</p>
                                <p className="text-xs text-gray-500">
                                  {material.file_type?.toUpperCase()} • {new Date(material.created_at).toLocaleDateString()}
                                </p>
                              </div>
                            </div>
                            <button
                              onClick={() => handleDownloadMaterial(material)}
                              className="px-3 py-2 rounded-lg bg-gradient-to-r from-green-500 to-emerald-600 text-white font-medium hover:shadow-lg transition-all flex items-center gap-2"
                            >
                              <Download className="w-4 h-4" />
                              Download
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default EducationStudent;
