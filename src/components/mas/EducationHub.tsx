import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';
import { 
  BookOpen, Users, GraduationCap, Zap, ArrowRight, 
  Play, Loader2, CheckCircle2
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
      <div className="flex min-h-screen min-h-[100dvh] items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="vindi-edu-hub min-h-screen bg-slate-50 px-3 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-[calc(5rem+env(safe-area-inset-top))] font-sans text-slate-900 sm:px-6 sm:pt-24 md:pt-28 lg:px-8">
      <div className="mx-auto min-w-0 max-w-6xl">
        {/* Header */}
        <section className="vindi-edu-dashboard-hero mb-8" aria-label="VindiEducation Hub">
          <div className="vindi-edu-dashboard-hero-copy">
            <p className="vindi-edu-dashboard-hero-eyebrow">Learn · Teach · Grow</p>
            <h1>VindiEducation Hub</h1>
            <p className="vindi-edu-dashboard-hero-subtitle">Your place to learn, teach, and grow together.</p>
            <span className="vindi-edu-dashboard-hero-accent" />
          </div>
          <div className="vindi-edu-dashboard-hero-art" aria-hidden="true">
            <div className="vindi-edu-dashboard-hero-orbit" />
            <GraduationCap className="vindi-edu-dashboard-hero-icon" strokeWidth={1.4} />
          </div>
        </section>

        {/* Quick Stats */}
        <section aria-label="Education overview" className="mb-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <BookOpen className="h-5 w-5" />
            </div>
            <p className="text-xs font-medium text-slate-500 sm:text-sm">Enrolled Classes</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">{stats.enrolledClasses}</p>
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <Users className="h-5 w-5" />
            </div>
            <p className="text-xs font-medium text-slate-500 sm:text-sm">Teaching Classes</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">{stats.teachingClasses}</p>
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <p className="text-xs font-medium text-slate-500 sm:text-sm">Assignments Done</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">{stats.assignmentsCompleted}</p>
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <Zap className="h-5 w-5" />
            </div>
            <p className="text-xs font-medium text-slate-500 sm:text-sm">Pending Tasks</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">{stats.pendingAssignments}</p>
          </div>
        </section>

        {/* Main Actions */}
        <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2 sm:gap-5">
          {/* Student Section */}
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-200 hover:shadow-md sm:p-7">
            <div>
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                  <BookOpen className="h-5 w-5" />
                </div>
                <h2 className="text-xl font-bold text-slate-900">Student Learning</h2>
              </div>
              <p className="mb-6 text-sm leading-relaxed text-slate-600">
                Join classes, access course materials, and submit assignments
              </p>
              <button
                onClick={() => setCurrentView('education-student')}
                className="group/btn flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <Play className="h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
                Go to Student Dashboard
                <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
              </button>
            </div>
          </div>

          {/* Teacher Section */}
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-200 hover:shadow-md sm:p-7">
            <div>
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                  <Users className="h-5 w-5" />
                </div>
                <h2 className="text-xl font-bold text-slate-900">Teaching</h2>
              </div>
              <p className="mb-6 text-sm leading-relaxed text-slate-600">
                Create classes, manage students, and grade assignments
              </p>
              <button
                onClick={() => setCurrentView('education-teacher')}
                className="group/btn flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <Users className="h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
                Go to Teacher Dashboard
                <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
              </button>
            </div>
          </div>
        </div>

        {/* AI Tools */}
        <section className="mb-8 min-w-0 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 sm:p-7">
          <div>
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-indigo-700 shadow-sm">
                <Zap className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">AI Learning Tools</h2>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-slate-600">
              Leverage artificial intelligence to enhance learning and teaching
            </p>
            <button
              onClick={() => setCurrentView('ai-assistant')}
              className="group/btn inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-center text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 sm:px-5 sm:text-base"
            >
              <Zap className="h-4 w-4 transition-transform group-hover/btn:rotate-12" />
              AI Assignment Assistant
              <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-1" />
            </button>
          </div>
        </section>

        {/* Info Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h3 className="mb-2 text-base font-bold text-slate-900">📚 Interactive Classrooms</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Join live classes with real-time collaboration and engagement tools
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h3 className="mb-2 text-base font-bold text-slate-900">📊 Progress Tracking</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Monitor your learning progress and get personalized recommendations
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h3 className="mb-2 text-base font-bold text-slate-900">🎓 Certification</h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Earn certificates upon completion of courses and assignments
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EducationHub;
