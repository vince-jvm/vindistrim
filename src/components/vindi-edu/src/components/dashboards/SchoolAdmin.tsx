import React, { useState, useEffect } from 'react';
import { StatCard, Section, Pill } from '../widgets';
import { Users, GraduationCap, BookOpen, Calendar, AlertCircle, School } from 'lucide-react';
import AnnouncementPanel from '../AnnouncementPanel';
import InvitePanel from '../InvitePanel';
import ClassCreationPanel from '../ClassCreationPanel';
import SchoolCreationPanel from '../SchoolCreationPanel';
import SchoolSettingsPanel from '../SchoolSettingsPanel';
import SchoolTVChannelPanel from '../SchoolTVChannelPanel';
import TeacherManagementPanel from '../TeacherManagementPanel';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { getClassGrade } from '../../lib/classUtils';
import DashboardWelcome from './DashboardWelcome';

export default function SchoolAdmin() {
  const { user, profile, school, loadSchoolForAdmin } = useAuth();
  const [classRefresh, setClassRefresh] = useState(0);
  const [stats, setStats] = useState({
    totalStudents: 0,
    totalTeachers: 0,
    totalClasses: 0,
    avgAttendance: 0,
  });
  const [loading, setLoading] = useState(true);
  const [classesList, setClassesList] = useState<any[]>([]);


  useEffect(() => {
    if (school?.id) {
      loadStats();
      loadClassesList();
    }
  }, [school?.id, classRefresh]);

  const [teachersList, setTeachersList] = useState<any[]>([]);

  const loadTeachersList = async () => {
    if (!school?.id) return;
    try {
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, email, role')
        .eq('school_id', school.id)
        .in('role', ['teacher', 'admin'])
        .order('full_name');
      setTeachersList(data || []);
    } catch (err) {
      console.error('Error loading teachers list:', err);
    }
  };

  useEffect(() => {
    if (school?.id) loadTeachersList();
  }, [school?.id, classRefresh]);

  const loadStats = async () => {
    if (!school?.id) {
      setLoading(false);
      return;
    }

    try {
      // Get classes count
      const { count: classCount } = await supabase
        .from('classes')
        .select('*', { count: 'exact', head: true })
        .eq('school_id', school.id);

      // Get unique students count
      const { data: enrollments } = await supabase
        .from('class_enrollments')
        .select('student_id')
        .in('class_id', (
          await supabase
            .from('classes')
            .select('id')
            .eq('school_id', school.id)
        ).data?.map(c => c.id) || []);

      const uniqueStudents = new Set(enrollments?.map(e => e.student_id) || []).size;

      // Get unique teachers count
      const { data: classes } = await supabase
        .from('classes')
        .select('teacher_id')
        .eq('school_id', school.id);

      const uniqueTeachers = new Set(classes?.map(c => c.teacher_id).filter(Boolean) || []).size;

      setStats({
        totalStudents: uniqueStudents,
        totalTeachers: uniqueTeachers,
        totalClasses: classCount || 0,
        avgAttendance: 94, // TODO: Calculate from attendance records
      });
    } catch (err) {
      console.error('Error loading stats:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadClassesList = async () => {
    if (!school?.id) return;
    try {
      const { data: classes } = await supabase
        .from('classes')
        .select('id, name, description, teacher_id')
        .eq('school_id', school.id)
        .order('name');

      const classArray = classes || [];

      const teacherIds = Array.from(new Set(classArray.map((c: any) => c.teacher_id).filter(Boolean)));
      let teacherMap: Record<string, any> = {};
      if (teacherIds.length > 0) {
        const { data: teachers } = await supabase.from('profiles').select('id, full_name').in('id', teacherIds);
        teacherMap = (teachers || []).reduce((acc: any, t: any) => ({ ...acc, [t.id]: t }), {});
      }

      const formatted = classArray.map((c: any) => ({
        id: c.id,
        name: c.name,
        grade: getClassGrade(c.description),
        teacher: teacherMap[c.teacher_id]?.full_name || 'Unassigned',
      }));

      setClassesList(formatted);
    } catch (err) {
      console.error('Error loading classes list:', err);
    }
  };

  // Show school creation prompt only when the admin does not already have a school name.
  if (!school) {
    if (profile?.role === 'admin' && profile?.school_name) {
      return (
        <div className="vindi-edu-dashboard space-y-6" data-role="school">
          <DashboardWelcome
            role="School"
            name={profile?.school_name || 'Administrator'}
            subtitle="Your school community and learning operations at a glance."
            icon={School}
          />
          <div className="p-6 bg-blue-50 border border-blue-200 rounded-xl">
            <div className="flex items-start gap-4">
              <AlertCircle className="text-blue-600 mt-1" size={24} />
              <div>
                <h2 className="text-lg font-bold text-blue-900 mb-2">Welcome to School Admin Dashboard</h2>
                <p className="text-blue-800 mb-4">
                  Your school "{profile.school_name}" is being located. If you just signed up as a school admin, it will appear here shortly.
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="vindi-edu-dashboard space-y-6" data-role="school">
        <DashboardWelcome
          role="School"
          name={profile?.full_name?.trim().split(/\s+/)[0] || 'Administrator'}
          subtitle="Set up your school to manage classes, teachers, and students."
          icon={School}
        />
        <div className="p-6 bg-blue-50 border border-blue-200 rounded-xl">
          <div className="flex items-start gap-4">
            <AlertCircle className="text-blue-600 mt-1" size={24} />
            <div>
              <h2 className="text-lg font-bold text-blue-900 mb-2">Welcome to School Admin Dashboard</h2>
              <p className="text-blue-800 mb-4">
                No school is associated with your account. Create your school to get started with managing classes, teachers, and students.
              </p>
              <SchoolCreationPanel />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="vindi-edu-dashboard space-y-6" data-role="school">
      <DashboardWelcome
        role="School"
        name={school.name}
        subtitle="Your school community and learning operations at a glance."
        icon={School}
      />
      <div className="px-6 space-y-6">
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <StatCard label="Total Students" value={stats.totalStudents.toString()} icon={Users} color="bg-blue-500" />
          <StatCard label="Teachers" value={stats.totalTeachers.toString()} icon={GraduationCap} color="bg-emerald-500" />
          <StatCard label="Classes" value={stats.totalClasses.toString()} icon={BookOpen} color="bg-purple-500" />
          <StatCard label="Avg Attendance" value={`${stats.avgAttendance}%`} icon={Calendar} color="bg-amber-500" sub="This week" />
        </div>

        <div className="flex flex-wrap gap-3">
          <ClassCreationPanel onClassCreated={() => setClassRefresh(classRefresh + 1)} />
          <TeacherManagementPanel onTeachersChanged={() => setClassRefresh((value) => value + 1)} />
          <InvitePanel role="parent" title="Invite Parent" />
          <AnnouncementPanel mode="button" />
        </div>

        <div className="space-y-6">
          <div className="space-y-6">
            <AnnouncementPanel />
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
          <div className="xl:col-span-2">
            <Section title="Classes" action={<Pill color="bg-blue-100 text-blue-700">{stats.totalClasses} classes</Pill>}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {classesList.length === 0 ? (
                  <p className="text-gray-500">No classes created yet.</p>
                ) : (
                  classesList.map((c) => (
                    <div key={c.id} className="border border-gray-100 rounded-xl p-4 hover:shadow-md transition">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-bold text-gray-900">{c.name}</h4>
                        <span className={`w-3 h-3 rounded-full bg-blue-300`} />
                      </div>
                      <p className="text-sm text-gray-500 mb-3">Teacher: {c.teacher}</p>
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="bg-gray-50 rounded-lg py-2"><p className="font-bold text-gray-900">—</p><p className="text-gray-500">Students</p></div>
                        <div className="bg-gray-50 rounded-lg py-2"><p className="font-bold text-emerald-600">—</p><p className="text-gray-500">Attend.</p></div>
                        <div className="bg-gray-50 rounded-lg py-2"><p className="font-bold text-amber-600">—</p><p className="text-gray-500">Tests</p></div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Section>
          </div>

          <div className="space-y-4">
            <AnnouncementPanel />

            <Section title="Teachers">
              {teachersList.length === 0 ? (
                <p className="text-gray-500">No teachers found.</p>
              ) : (
                <div className="space-y-3">
                  {teachersList.map((t) => (
                    <div key={t.id} className="rounded-lg border border-gray-100 p-3 bg-white">
                      <p className="font-medium text-gray-900">{t.full_name}</p>
                      <p className="text-sm text-gray-500">{t.email} {t.role === 'admin' && <span className="ml-2 text-xs text-amber-600">Admin</span>}</p>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
