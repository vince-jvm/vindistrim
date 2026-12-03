import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { useNetwork } from '@/hooks/useNetwork';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';
import { getCachedValue, getOfflineFile, saveOfflineFile, setCachedValue } from '@/lib/offline/offlineStore';
import { toast } from '@/components/ui/use-toast';
import {
  BookOpen, Users, Video, Eye, Download, AlertCircle,
  Loader2, GraduationCap, FileText, PlayCircle
} from 'lucide-react';

interface EnrolledClass {
  class_id: string;
  classes: {
    id: string;
    name: string;
    room_code: string | null;
    teacher_id: string | null;
    school_teacher_id: string | null;
  };
  users: { teacher_name: string };
}

interface StudyMaterial {
  id: string;
  title: string;
  description: string | null;
  file_path: string;
  file_type: string | null;
  created_at: string;
}

const EducationStudent: React.FC = () => {
  const { profile } = useAuth();
  const { setCurrentView } = useAppContext();
  const { network, preferences } = useNetwork();
  const [loading, setLoading] = useState(true);
  const [enrolledClasses, setEnrolledClasses] = useState<EnrolledClass[]>([]);
  const [selectedClass, setSelectedClass] = useState<EnrolledClass | null>(null);
  const [classMaterials, setClassMaterials] = useState<StudyMaterial[]>([]);
  const [liveSessions, setLiveSessions] = useState<any[]>([]);
  const [offlineMaterialIds, setOfflineMaterialIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (profile) {
      void fetchEnrolledClasses();
    }
  }, [profile?.id, network.internetAvailable]);

  useEffect(() => {
    if (selectedClass) {
      void fetchClassMaterials();
      if (network.internetAvailable !== false) void fetchLiveSessions();
      else setLiveSessions([]);
    }
  }, [selectedClass, network.internetAvailable]);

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

      if (network.internetAvailable === false) {
        const cachedClasses = await getCachedValue<EnrolledClass[]>('education-enrolled-classes', 'list', userId);
        setEnrolledClasses(cachedClasses || []);
        setSelectedClass(cachedClasses?.[0] || null);
        setLoading(false);
        return;
      }

      const { data: memberRows, error: memberError } = await supabase
        .from('class_members')
        .select('class_id, user_id, role');
      if (memberError) throw memberError;

      (memberRows || []).forEach((row: any) => {
        if (row?.class_id && row.user_id === userId && (!row.role || row.role === 'student')) {
          classIds.add(row.class_id);
        }
      });

      const { data: modernEnrollmentRows, error: enrollmentError } = await supabase
        .from('class_enrollments')
        .select('class_id, student_id, status, user_id');
      if (enrollmentError) throw enrollmentError;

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
      const { data: classRows, error: classError } = await supabase
        .from('classes')
        .select('id, name, room_code, teacher_id, school_teacher_id')
        .in('id', classIdList);
      if (classError) throw classError;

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

        if (teacherName === 'Unknown' && classRow.school_teacher_id) {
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
      await setCachedValue('education-enrolled-classes', 'list', mappedClasses, {
        ttlMs: 24 * 60 * 60 * 1000,
        userId,
      }).catch((cacheError) => console.error('Could not cache enrolled classes:', cacheError));
      if (mappedClasses.length > 0 && !selectedClass) {
        setSelectedClass(mappedClasses[0]);
      }
      setLoading(false);
    } catch (err) {
      console.error('Failed to fetch enrolled classes:', err);
      if (profile?.id) {
        try {
          const cachedClasses = await getCachedValue<EnrolledClass[]>('education-enrolled-classes', 'list', profile.id);
          if (cachedClasses) {
            setEnrolledClasses(cachedClasses);
            setSelectedClass(cachedClasses[0] || null);
          }
        } catch (cacheError) {
          console.error('Could not read cached enrolled classes:', cacheError);
        }
      }
      setLoading(false);
    }
  };

  const fetchClassMaterials = async () => {
    if (!selectedClass) return;

    try {
      if (network.internetAvailable === false) {
        const cachedMaterials = await getCachedValue<StudyMaterial[]>(
          'education-class-materials',
          selectedClass.class_id,
          profile?.id || null,
        );
        setClassMaterials(cachedMaterials || []);
        return;
      }
      // Get the subject for this class
      const { data: subject, error: subjectError } = await supabase
        .from('class_subjects')
        .select('id')
        .eq('class_id', selectedClass.class_id)
        .limit(1)
        .single();
      if (subjectError && subjectError.code !== 'PGRST116') throw subjectError;

      if (subject) {
        // Get materials for this subject
        const { data: materials, error: materialsError } = await supabase
          .from('subject_materials')
          .select('*')
          .eq('subject_id', subject.id)
          .order('created_at', { ascending: false });
        if (materialsError) throw materialsError;

        setClassMaterials(materials || []);
        await setCachedValue('education-class-materials', selectedClass.class_id, materials || [], {
          ttlMs: 7 * 24 * 60 * 60 * 1000,
          userId: profile?.id || null,
        }).catch((cacheError) => console.error('Could not cache class materials:', cacheError));
      } else {
        setClassMaterials([]);
      }
    } catch (err) {
      console.error('Failed to fetch class materials:', err);
      try {
        const cachedMaterials = await getCachedValue<StudyMaterial[]>(
          'education-class-materials',
          selectedClass.class_id,
          profile?.id || null,
        );
        setClassMaterials(cachedMaterials || []);
      } catch (cacheError) {
        console.error('Could not read cached class materials:', cacheError);
        setClassMaterials([]);
      }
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

  const handleDownloadMaterial = async (material: StudyMaterial) => {
    try {
      if (!profile?.id) throw new Error('Sign in before saving study material for offline use.');
      const fileKey = `subject-material:${material.id}:${material.file_path}`;
      let fileBlob: Blob;
      let filename = material.title || 'study-material';

      if (network.internetAvailable === false) {
        const offlineFile = await getOfflineFile(profile.id, fileKey);
        if (!offlineFile) {
          throw new Error('This material has not been saved on this device. Download it while online first.');
        }
        fileBlob = offlineFile.blob;
        filename = offlineFile.name;
      } else {
        if (preferences.wifiOnlyDownloads && network.connectionType === 'cellular') {
          throw new Error('This download is limited to Wi-Fi by your data settings.');
        }
        const { data, error } = await supabase.storage
          .from('subject-materials')
          .download(material.file_path);

        if (error) throw error;
        fileBlob = data;
        try {
          await saveOfflineFile(profile.id, fileKey, filename, data);
          setOfflineMaterialIds((current) => new Set(current).add(material.id));
        } catch (storageError) {
          console.error('Study material download could not be cached for offline use:', storageError);
          toast({
            title: 'Downloaded, but not saved offline',
            description: storageError instanceof Error ? storageError.message : 'Offline storage was unavailable.',
          });
        }
      }

      // Create download link
      const url = URL.createObjectURL(fileBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: 'Download Started',
        description: network.internetAvailable === false
          ? `${filename} was opened from this device.`
          : `${filename} is being downloaded and saved for offline study.`,
      });
    } catch (err) {
      toast({
        title: 'Download Failed',
        description: err instanceof Error ? err.message : 'Could not download study material.',
        variant: 'destructive',
      });
    }
  };

  useEffect(() => {
    if (!profile?.id || classMaterials.length === 0) {
      setOfflineMaterialIds(new Set());
      return;
    }
    let active = true;
    void Promise.all(classMaterials.map(async (material) => {
      const key = `subject-material:${material.id}:${material.file_path}`;
      return (await getOfflineFile(profile.id, key)) ? material.id : null;
    })).then((ids) => {
      if (active) setOfflineMaterialIds(new Set(ids.filter((id): id is string => Boolean(id))));
    }).catch((error) => console.error('Could not check offline study materials:', error));
    return () => { active = false; };
  }, [classMaterials, profile?.id]);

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
                                {offlineMaterialIds.has(material.id) && (
                                  <p className="mt-1 text-[11px] font-medium text-emerald-400">Saved for offline study</p>
                                )}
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
