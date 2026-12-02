import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';
import { 
  BookOpen, Users, GraduationCap, Zap, ArrowRight, 
  Play, Loader2, AlertCircle, CheckCircle2, User
} from 'lucide-react';

const EducationHub: React.FC = () => {
  const { profile } = useAuth();
  const { setCurrentView } = useAppContext();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    enrolledClasses: 0,
    assignmentsCompleted: 0,
    teachingClasses: 0,
    pendingAssignments: 0
  });

  useEffect(() => {
    fetchEducationStats();
  }, [profile?.id]);

  const fetchEducationStats = async () => {
    if (!profile?.id) {
      setLoading(false);
      return;
    }

    try {
      // Fetch enrolled classes
      const { data: enrolledData } = await supabase
        .from('class_members')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', profile.id)
        .eq('role', 'student');

      let teachingClassCount = 0;

      const teacherSchoolIds = new Set<string>();
      if ((profile as any)?.school_id) teacherSchoolIds.add((profile as any).school_id);

      const teacherEmail = (profile.email || '').trim().replace(/[\u200B-\u200D\uFEFF]/g, '').toLowerCase();
      const { data: schoolTeacherRows, error: schoolTeacherError } = await supabase
        .from('school_teachers')
        .select('id, school_id, email, created_by');

      if (!schoolTeacherError && schoolTeacherRows?.length) {
        const matchingRows = schoolTeacherRows.filter((row: any) =>
          row?.created_by === profile.id || (row?.email && row.email.toLowerCase() === teacherEmail)
        );

        matchingRows.forEach((row: any) => {
          if (row.school_id) teacherSchoolIds.add(row.school_id);
        });
      }

      const schoolIdList = Array.from(teacherSchoolIds).filter(Boolean);
      if (schoolIdList.length) {
        const { data: schoolClasses, error: schoolClassesError } = await supabase
          .from('classes')
          .select('id, teacher_id, school_teacher_id, school_id')
          .in('school_id', schoolIdList);

        if (!schoolClassesError && schoolClasses) {
          teachingClassCount = schoolClasses.filter((cls: any) =>
            cls.teacher_id === profile.id ||
            (cls.school_teacher_id && schoolTeacherRows?.some((row: any) => row.id === cls.school_teacher_id && (row.created_by === profile.id || row.email?.toLowerCase() === teacherEmail)))
          ).length;
        }
      }

      const { data: directTeachingData, error: directTeachingError } = await supabase
        .from('classes')
        .select('id')
        .eq('teacher_id', profile.id);

      if (!directTeachingError && directTeachingData) {
        teachingClassCount = Math.max(teachingClassCount, directTeachingData.length);
      }

      setStats({
        enrolledClasses: enrolledData?.length || 0,
        teachingClasses: teachingClassCount,
        assignmentsCompleted: 0,
        pendingAssignments: 0
      });
    } catch (error) {
      console.error('Error fetching education stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-950">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-slate-900 to-gray-950 p-6 md:p-12 pt-24 md:pt-32">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-12">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-lg">
              <GraduationCap className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-cyan-400 to-blue-500">VindiEducation Hub</h1>
          </div>
          <p className="text-xl text-gray-400">Learn, teach, and grow together</p>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-12">
          <div className="relative overflow-hidden group rounded-lg p-6">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-600/20 via-blue-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
            <div className="absolute inset-0 border border-blue-500/20 group-hover:border-blue-500/50 transition-colors duration-300 rounded-lg"></div>
            <div className="relative z-10 text-white">
              <BookOpen className="w-8 h-8 mb-3 text-blue-400" />
              <p className="text-sm text-gray-300">Enrolled Classes</p>
              <p className="text-3xl font-bold mt-2 text-blue-300">{stats.enrolledClasses}</p>
            </div>
          </div>

          <div className="relative overflow-hidden group rounded-lg p-6">
            <div className="absolute inset-0 bg-gradient-to-br from-emerald-600/20 via-emerald-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
            <div className="absolute inset-0 border border-emerald-500/20 group-hover:border-emerald-500/50 transition-colors duration-300 rounded-lg"></div>
            <div className="relative z-10 text-white">
              <Users className="w-8 h-8 mb-3 text-emerald-400" />
              <p className="text-sm text-gray-300">Teaching Classes</p>
              <p className="text-3xl font-bold mt-2 text-emerald-300">{stats.teachingClasses}</p>
            </div>
          </div>

          <div className="relative overflow-hidden group rounded-lg p-6">
            <div className="absolute inset-0 bg-gradient-to-br from-purple-600/20 via-purple-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
            <div className="absolute inset-0 border border-purple-500/20 group-hover:border-purple-500/50 transition-colors duration-300 rounded-lg"></div>
            <div className="relative z-10 text-white">
              <CheckCircle2 className="w-8 h-8 mb-3 text-purple-400" />
              <p className="text-sm text-gray-300">Assignments Done</p>
              <p className="text-3xl font-bold mt-2 text-purple-300">{stats.assignmentsCompleted}</p>
            </div>
          </div>

          <div className="relative overflow-hidden group rounded-lg p-6">
            <div className="absolute inset-0 bg-gradient-to-br from-amber-600/20 via-amber-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
            <div className="absolute inset-0 border border-amber-500/20 group-hover:border-amber-500/50 transition-colors duration-300 rounded-lg"></div>
            <div className="relative z-10 text-white">
              <Zap className="w-8 h-8 mb-3 text-amber-400" />
              <p className="text-sm text-gray-300">Pending Tasks</p>
              <p className="text-3xl font-bold mt-2 text-amber-300">{stats.pendingAssignments}</p>
            </div>
          </div>
        </div>

        {/* Main Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
          {/* Student Section */}
          <div className="relative overflow-hidden group rounded-lg p-8 border border-gray-700/50 hover:border-blue-500/50 transition-colors duration-300">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-600/10 via-gray-900 to-gray-950 opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
            <div className="relative z-10">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                  <BookOpen className="w-6 h-6 text-blue-400" />
                </div>
                <h2 className="text-2xl font-bold text-white">Student Learning</h2>
              </div>
              <p className="text-gray-400 mb-6">
                Join classes, access course materials, and submit assignments
              </p>
              <button
                onClick={() => setCurrentView('education-student')}
                className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white font-semibold py-3 rounded-lg transition flex items-center justify-center gap-2 group/btn"
              >
                <Play className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
                Go to Student Dashboard
                <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>

          {/* Teacher Section */}
          <div className="relative overflow-hidden group rounded-lg p-8 border border-gray-700/50 hover:border-emerald-500/50 transition-colors duration-300">
            <div className="absolute inset-0 bg-gradient-to-br from-emerald-600/10 via-gray-900 to-gray-950 opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
            <div className="relative z-10">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 rounded-lg">
                  <Users className="w-6 h-6 text-emerald-400" />
                </div>
                <h2 className="text-2xl font-bold text-white">Teaching</h2>
              </div>
              <p className="text-gray-400 mb-6">
                Create classes, manage students, and grade assignments
              </p>
              <button
                onClick={() => setCurrentView('education-teacher')}
                className="w-full bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-semibold py-3 rounded-lg transition flex items-center justify-center gap-2 group/btn"
              >
                <Users className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
                Go to Teacher Dashboard
                <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
        </div>

        {/* AI Tools */}
        <div className="relative overflow-hidden group rounded-lg p-8 border border-gray-700/50 hover:border-purple-500/50 transition-colors duration-300 mb-12">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-600/10 via-gray-900 to-gray-950 opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-purple-500/10 border border-purple-500/30 rounded-lg">
                <Zap className="w-6 h-6 text-purple-400" />
              </div>
              <h2 className="text-2xl font-bold text-white">AI Learning Tools</h2>
            </div>
            <p className="text-gray-400 mb-6">
              Leverage artificial intelligence to enhance learning and teaching
            </p>
            <button
              onClick={() => setCurrentView('ai-assistant')}
              className="bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-500 hover:to-purple-600 text-white font-semibold py-3 px-6 rounded-lg transition flex items-center gap-2 group/btn"
            >
              <Zap className="w-4 h-4 group-hover/btn:rotate-12 transition-transform" />
              AI Assignment Assistant
              <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
            </button>
          </div>
        </div>

        {/* Info Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="relative overflow-hidden group rounded-lg p-6 border border-gray-700/50 hover:border-blue-500/50 transition-colors duration-300">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-600/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
            <div className="relative z-10">
              <h3 className="text-lg font-bold text-blue-300 mb-2">📚 Interactive Classrooms</h3>
              <p className="text-gray-400">
                Join live classes with real-time collaboration and engagement tools
              </p>
            </div>
          </div>

          <div className="relative overflow-hidden group rounded-lg p-6 border border-gray-700/50 hover:border-emerald-500/50 transition-colors duration-300">
            <div className="absolute inset-0 bg-gradient-to-br from-emerald-600/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
            <div className="relative z-10">
              <h3 className="text-lg font-bold text-emerald-300 mb-2">📊 Progress Tracking</h3>
              <p className="text-gray-400">
                Monitor your learning progress and get personalized recommendations
              </p>
            </div>
          </div>

          <div className="relative overflow-hidden group rounded-lg p-6 border border-gray-700/50 hover:border-purple-500/50 transition-colors duration-300">
            <div className="absolute inset-0 bg-gradient-to-br from-purple-600/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
            <div className="relative z-10">
              <h3 className="text-lg font-bold text-purple-300 mb-2">🎓 Certification</h3>
              <p className="text-gray-400">
                Earn certificates upon completion of courses and assignments
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EducationHub;
