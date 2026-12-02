import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, ChevronDown, GraduationCap, LoaderCircle, RefreshCw, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface SchoolRecord {
  id: string;
  name: string;
  email?: string | null;
  status?: string | null;
  subscription_plan?: string | null;
}

interface ProfileRecord {
  id: string;
  full_name?: string | null;
  name?: string | null;
  email?: string | null;
  role?: string | null;
  school_id?: string | null;
}

interface ClassRecord {
  id: string;
  name: string;
  school_id: string;
  teacher_id?: string | null;
  school_teacher_id?: string | null;
  status?: string | null;
}

interface SchoolTeacherRecord {
  id: string;
  school_id: string;
  teacher_id?: string | null;
  name?: string | null;
  email?: string | null;
}

interface EnrollmentRecord {
  class_id: string;
  student_id?: string | null;
  user_id?: string | null;
  status?: string | null;
}

interface StudentProfileRecord {
  id: string;
  user_id?: string | null;
  name?: string | null;
  email?: string | null;
  school_id?: string | null;
}

const normalizeRole = (role?: string | null) => role?.trim().toLowerCase();

const EducationSchoolManagement: React.FC = () => {
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [profiles, setProfiles] = useState<ProfileRecord[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [schoolTeachers, setSchoolTeachers] = useState<SchoolTeacherRecord[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentRecord[]>([]);
  const [studentProfiles, setStudentProfiles] = useState<StudentProfileRecord[]>([]);
  const [expandedSchools, setExpandedSchools] = useState<Set<string>>(new Set());
  const [expandedClasses, setExpandedClasses] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.all([
        supabase.from('schools').select('*').order('name'),
        supabase.from('profiles').select('id, full_name, email, role, school_id'),
        supabase.from('classes').select('id, name, school_id, teacher_id, school_teacher_id, status').order('name'),
        supabase.from('school_teachers').select('id, school_id, teacher_id, name, email'),
        supabase.from('class_enrollments').select('*'),
        supabase.from('student_profiles').select('*'),
      ]);
      const failed = results.filter((result) => result.error);
      if (failed.length) {
        throw new Error(failed.map((result) => result.error?.message).filter(Boolean).join(' | '));
      }

      const [schoolsResult, profilesResult, classesResult, teachersResult, enrollmentsResult, studentsResult] = results;
      setSchools((schoolsResult.data || []) as SchoolRecord[]);
      setProfiles((profilesResult.data || []) as ProfileRecord[]);
      setClasses((classesResult.data || []) as ClassRecord[]);
      setSchoolTeachers((teachersResult.data || []) as SchoolTeacherRecord[]);
      setEnrollments((enrollmentsResult.data || []) as EnrollmentRecord[]);
      setStudentProfiles((studentsResult.data || []) as StudentProfileRecord[]);
    } catch (loadError) {
      console.error('Unable to load VindiEducation school management data:', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load school management data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const profilesById = useMemo(() => new Map(profiles.map((profile) => [profile.id, profile])), [profiles]);
  const studentProfilesById = useMemo(() => new Map(studentProfiles.map((student) => [student.id, student])), [studentProfiles]);
  const teachersById = useMemo(() => new Map(schoolTeachers.map((teacher) => [teacher.id, teacher])), [schoolTeachers]);
  const classesBySchool = useMemo(() => {
    const grouped = new Map<string, ClassRecord[]>();
    classes.forEach((classRecord) => {
      const schoolClasses = grouped.get(classRecord.school_id) || [];
      schoolClasses.push(classRecord);
      grouped.set(classRecord.school_id, schoolClasses);
    });
    return grouped;
  }, [classes]);

  const toggleSchool = (schoolId: string) => {
    setExpandedSchools((current) => {
      const next = new Set(current);
      if (next.has(schoolId)) next.delete(schoolId);
      else next.add(schoolId);
      return next;
    });
  };

  const toggleClass = (classId: string) => {
    setExpandedClasses((current) => {
      const next = new Set(current);
      if (next.has(classId)) next.delete(classId);
      else next.add(classId);
      return next;
    });
  };

  const getTeacherName = (classRecord: ClassRecord) => {
    const profile = classRecord.teacher_id ? profilesById.get(classRecord.teacher_id) : undefined;
    const teacher = classRecord.school_teacher_id
      ? teachersById.get(classRecord.school_teacher_id)
      : schoolTeachers.find((entry) => entry.teacher_id === classRecord.teacher_id);
    return profile?.full_name || profile?.name || teacher?.name || teacher?.email || 'Not assigned';
  };

  const getClassStudents = (classId: string) => enrollments
    .filter((enrollment) => enrollment.class_id === classId)
    .map((enrollment) => {
      const studentId = enrollment.student_id || enrollment.user_id;
      const studentProfile = studentId ? profilesById.get(studentId) : undefined;
      const legacyStudentProfile = studentId ? studentProfilesById.get(studentId) : undefined;
      const linkedProfile = legacyStudentProfile?.user_id
        ? profilesById.get(legacyStudentProfile.user_id)
        : undefined;
      return {
        id: studentId || `${classId}-unknown`,
        name: studentProfile?.full_name || studentProfile?.name || linkedProfile?.full_name || legacyStudentProfile?.name || 'Student profile unavailable',
        email: studentProfile?.email || linkedProfile?.email || legacyStudentProfile?.email || '',
        status: enrollment.status || 'active',
      };
    });

  const teacherCount = profiles.filter((profile) => ['teacher', 'teachers'].includes(normalizeRole(profile.role) || '')).length;
  const studentCount = profiles.filter((profile) => ['student', 'students', 'student_profile'].includes(normalizeRole(profile.role) || '')).length;

  return (
    <section className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">VindiEducation schools</h2>
          <p className="mt-1 text-sm text-gray-400">Expand a school to review its teachers and classes, then open a class to see its students.</p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-gray-200 transition-colors hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Schools', value: schools.length, icon: <Building2 className="h-5 w-5" /> },
          { label: 'Teachers', value: teacherCount, icon: <GraduationCap className="h-5 w-5" /> },
          { label: 'Students', value: studentCount, icon: <Users className="h-5 w-5" /> },
        ].map((stat) => (
          <div key={stat.label} className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-900 p-4">
            <div>
              <p className="text-sm text-gray-400">{stat.label}</p>
              <p className="mt-1 text-2xl font-bold text-white">{loading ? '—' : stat.value}</p>
            </div>
            <span className="text-red-400">{stat.icon}</span>
          </div>
        ))}
      </div>

      {error && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Unable to load VindiEducation data.</p>
            <p className="mt-1 text-red-200/80">{error}</p>
            <p className="mt-2 text-xs text-red-200/70">Check the error above, your database permissions, and that the required education schema migrations are applied.</p>
          </div>
          <button type="button" onClick={() => void loadData()} className="shrink-0 rounded-lg bg-red-500/20 px-3 py-2 font-semibold text-red-100 hover:bg-red-500/30">
            Retry
          </button>
        </div>
      )}

      {loading && schools.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-gray-800 bg-gray-900 p-10 text-sm text-gray-400">
          <LoaderCircle className="h-5 w-5 animate-spin" /> Loading schools and rosters...
        </div>
      ) : schools.length === 0 ? (
        <div className="rounded-xl border border-gray-800 bg-gray-900 p-8 text-center text-sm text-gray-400">
          {error ? 'School data is unavailable until the load error is resolved.' : 'No schools have been registered yet.'}
        </div>
      ) : (
        <div className="space-y-3">
          {schools.map((school) => {
            const schoolClasses = classesBySchool.get(school.id) || [];
            const schoolProfileTeachers = profiles.filter((profile) => profile.school_id === school.id && ['teacher', 'teachers'].includes(normalizeRole(profile.role) || ''));
            const linkedTeachers = schoolTeachers.filter((teacher) => teacher.school_id === school.id);
            const teacherEntries = new Map<string, { name: string; email: string }>();
            schoolProfileTeachers.forEach((teacher) => {
              teacherEntries.set(teacher.id, { name: teacher.full_name || teacher.name || 'Unnamed teacher', email: teacher.email || '' });
            });
            linkedTeachers.forEach((teacher) => {
              const profile = teacher.teacher_id
                ? profilesById.get(teacher.teacher_id)
                : teacher.email
                  ? profiles.find((entry) => entry.email?.trim().toLowerCase() === teacher.email?.trim().toLowerCase())
                  : undefined;
              const key = profile?.id || teacher.teacher_id || teacher.email?.trim().toLowerCase() || teacher.id;
              if (!teacherEntries.has(key)) {
                teacherEntries.set(key, {
                  name: profile?.full_name || profile?.name || teacher.name || 'Unnamed teacher',
                  email: profile?.email || teacher.email || '',
                });
              }
            });
            const isSchoolExpanded = expandedSchools.has(school.id);
            const schoolStatus = school.status || 'active';

            return (
              <article key={school.id} className="overflow-hidden rounded-xl border border-gray-800 bg-gray-900">
                <button
                  type="button"
                  aria-expanded={isSchoolExpanded}
                  onClick={() => toggleSchool(school.id)}
                  className="flex w-full flex-col gap-3 p-4 text-left transition-colors hover:bg-gray-800/60 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-300"><Building2 className="h-5 w-5" /></span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-white">{school.name || 'Unnamed school'}</span>
                      <span className="mt-1 block truncate text-xs text-gray-400">{school.email || 'No contact email'} · {school.subscription_plan || 'basic'} plan</span>
                    </span>
                  </span>
                  <span className="flex items-center gap-3 self-end sm:self-auto">
                    <span className="rounded-full bg-gray-800 px-2.5 py-1 text-xs text-gray-300">{teacherEntries.size} teachers</span>
                    <span className="rounded-full bg-gray-800 px-2.5 py-1 text-xs text-gray-300">{schoolClasses.length} classes</span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${schoolStatus.toLowerCase() === 'active' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300'}`}>{schoolStatus}</span>
                    <ChevronDown className={`h-4 w-4 text-gray-400 transition-transform ${isSchoolExpanded ? 'rotate-180' : ''}`} />
                  </span>
                </button>

                {isSchoolExpanded && (
                  <div className="space-y-5 border-t border-gray-800 p-4">
                    <section>
                      <h3 className="mb-3 text-sm font-semibold text-gray-200">Teachers</h3>
                      {teacherEntries.size === 0 ? (
                        <p className="rounded-lg bg-gray-950/70 p-3 text-sm text-gray-500">No teachers are linked to this school.</p>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {[...teacherEntries.entries()].map(([id, teacher]) => (
                            <div key={id} className="rounded-lg border border-gray-800 bg-gray-950/70 p-3">
                              <p className="text-sm font-medium text-white">{teacher.name}</p>
                              <p className="mt-1 truncate text-xs text-gray-400">{teacher.email || 'No email'}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section>
                      <h3 className="mb-3 text-sm font-semibold text-gray-200">Classes</h3>
                      {schoolClasses.length === 0 ? (
                        <p className="rounded-lg bg-gray-950/70 p-3 text-sm text-gray-500">No classes have been created for this school.</p>
                      ) : (
                        <div className="space-y-2">
                          {schoolClasses.map((classRecord) => {
                            const classStudents = getClassStudents(classRecord.id);
                            const isClassExpanded = expandedClasses.has(classRecord.id);
                            return (
                              <div key={classRecord.id} className="overflow-hidden rounded-lg border border-gray-800 bg-gray-950/70">
                                <button
                                  type="button"
                                  aria-expanded={isClassExpanded}
                                  onClick={() => toggleClass(classRecord.id)}
                                  className="flex w-full flex-col gap-2 p-3 text-left hover:bg-gray-800/50 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <span>
                                    <span className="block text-sm font-medium text-white">{classRecord.name}</span>
                                    <span className="mt-1 block text-xs text-gray-400">Teacher: {getTeacherName(classRecord)}</span>
                                  </span>
                                  <span className="flex items-center gap-2 self-end text-xs text-gray-400 sm:self-auto">
                                    <span>{classStudents.length} students</span>
                                    <ChevronDown className={`h-4 w-4 transition-transform ${isClassExpanded ? 'rotate-180' : ''}`} />
                                  </span>
                                </button>
                                {isClassExpanded && (
                                  <div className="border-t border-gray-800 p-3">
                                    {classStudents.length === 0 ? (
                                      <p className="text-sm text-gray-500">No students are enrolled in this class.</p>
                                    ) : (
                                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                        {classStudents.map((student) => (
                                          <div key={student.id} className="rounded-lg border border-gray-800 bg-gray-900 p-3">
                                            <p className="text-sm font-medium text-white">{student.name}</p>
                                            <p className="mt-1 truncate text-xs text-gray-400">{student.email || 'No email'}</p>
                                            <p className="mt-2 text-[11px] capitalize text-gray-500">{student.status}</p>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default EducationSchoolManagement;
