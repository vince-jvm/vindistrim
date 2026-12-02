import React, { useEffect, useMemo, useState } from 'react';
import { StatCard, Section, Pill } from '../widgets';
import { Building2, Users, DollarSign, Cpu, CheckCircle2, Clock, GraduationCap } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import BillingWorkspace from '../BillingWorkspace';

interface SchoolRecord {
  id: string;
  name: string;
  status?: string | null;
  subscription_plan?: string | null;
  email?: string | null;
  owner_user_id?: string | null;
}

interface MemberRecord {
  id: string;
  full_name?: string | null;
  email?: string | null;
  role?: string | null;
  school_id?: string | null;
}

interface StudentRecord {
  id: string;
  user_id?: string | null;
  school_id?: string | null;
  name?: string | null;
  email?: string | null;
  status?: string | null;
}

export default function SuperAdmin() {
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);

    const [schoolsResult, profilesResult] = await Promise.all([
      supabase.from('schools').select('*').order('name'),
      supabase.from('profiles').select('id, full_name, email, role, school_id').order('full_name'),
    ]);

    const errors = [schoolsResult.error, profilesResult.error].filter(Boolean);
    if (errors.length > 0) {
      const message = errors.map((error) => error?.message).filter(Boolean).join(' | ');
      console.error('Unable to load super-admin dashboard data:', message);
      setLoadError(message || 'Unable to load schools and members.');
    }

    setSchools((schoolsResult.data || []) as SchoolRecord[]);
    const profileMembers = ((profilesResult.data || []) as MemberRecord[]).map((member) => ({
      ...member,
      role: member.role?.trim().toLowerCase(),
    }));
    const studentMembers = profileMembers.filter((member) => ['student', 'students', 'student_profile'].includes(member.role || ''));
    setStudents(studentMembers.map((student) => ({
      id: student.id,
      name: student.full_name,
      email: student.email,
    })));
    setMembers(profileMembers);
    setLoading(false);
  };

  useEffect(() => {
    loadData().catch((err) => {
      console.error('Unable to load super-admin dashboard data:', err);
      setLoadError(err instanceof Error ? err.message : 'Unable to load schools and members.');
      setLoading(false);
    });
  }, []);

  const schoolStats = useMemo(() => {
    const totals = {
      schools: schools.length,
      students: students.length,
      teachers: members.filter((m) => ['teacher', 'teachers'].includes(m.role || '')).length,
      parents: members.filter((m) => ['parent', 'parents'].includes(m.role || '')).length,
    };

    return totals;
  }, [schools, members]);

  const teachers = members.filter((member) => ['teacher', 'teachers'].includes(member.role || ''));
  const parents = members.filter((member) => ['parent', 'parents'].includes(member.role || ''));

  return (
    <div className="space-y-6">
      {loadError && (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <span>Could not load the registered schools and members: {loadError}</span>
          <button onClick={loadData} className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700">
            Retry
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <StatCard label="Registered Schools" value={loading ? '—' : schoolStats.schools.toString()} icon={Building2} color="bg-purple-500" sub="Live from the database" />
        <StatCard label="Students" value={loading ? '—' : schoolStats.students.toString()} icon={Users} color="bg-blue-500" sub="Managed across schools" />
        <StatCard label="Teachers" value={loading ? '—' : schoolStats.teachers.toString()} icon={GraduationCap} color="bg-emerald-500" sub="School-level access" />
        <StatCard label="Parents" value={loading ? '—' : schoolStats.parents.toString()} icon={Users} color="bg-amber-500" sub="Linked to students" />
      </div>

      <BillingWorkspace />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        <div className="xl:col-span-2">
          <Section title="Schools & Account Management" action={<Pill color="bg-amber-100 text-amber-700">{schools.length} schools</Pill>}>
            <div className="space-y-3">
              {schools.length === 0 ? (
                <p className="text-sm text-gray-500">No schools found yet.</p>
              ) : schools.map((school) => (
                <div key={school.id} className="flex flex-col gap-3 rounded-xl border border-gray-100 p-3 hover:bg-gray-50 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-purple-500 to-indigo-500 font-bold text-white">
                      {school.name?.[0] || 'S'}
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">{school.name}</p>
                      <p className="text-xs text-gray-500">{school.email || 'No contact email'} · {school.subscription_plan || 'basic'} plan</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Pill color="bg-emerald-100 text-emerald-700">
                      <CheckCircle2 className="mr-1 inline h-3 w-3" />{school.status || 'active'}
                    </Pill>
                    <button className="rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-700">
                      Manage
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Students">
            <div className="space-y-2 text-sm">
              {students.length === 0 ? (
                <p className="text-gray-500">No student profiles found.</p>
              ) : students.map((student) => (
                <div key={student.id} className="rounded-lg border border-gray-100 p-3">
                  <p className="font-semibold text-gray-900">{student.name || 'Unnamed student'}</p>
                  <p className="text-xs text-gray-500">{student.email || 'No email'}</p>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Teachers">
            <div className="space-y-2 text-sm">
              {teachers.length === 0 ? (
                <p className="text-gray-500">No teacher profiles found.</p>
              ) : teachers.map((teacher) => (
                <div key={teacher.id} className="rounded-lg border border-gray-100 p-3">
                  <p className="font-semibold text-gray-900">{teacher.full_name || 'Unnamed teacher'}</p>
                  <p className="text-xs text-gray-500">{teacher.email || 'No email'}</p>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Parents">
            <div className="space-y-2 text-sm">
              {parents.length === 0 ? (
                <p className="text-gray-500">No parent profiles found.</p>
              ) : parents.map((parent) => (
                <div key={parent.id} className="rounded-lg border border-gray-100 p-3">
                  <p className="font-semibold text-gray-900">{parent.full_name || 'Unnamed parent'}</p>
                  <p className="text-xs text-gray-500">{parent.email || 'No email'}</p>
                </div>
              ))}
            </div>
          </Section>

          <Section title="Platform Health">
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-emerald-600"><CheckCircle2 className="w-4 h-4" /> All systems operational</div>
              <div className="flex items-center gap-2 text-gray-600"><Clock className="w-4 h-4" /> Real-time school visibility enabled</div>
              <div className="flex items-center gap-2 text-gray-600"><Cpu className="w-4 h-4" /> Super-admin access spans schools, teachers, students, and parents</div>
            </div>
          </Section>

          <Section title="Recent Platform Members">
            <div className="space-y-3 text-sm">
              {members.slice(0, 6).map((m) => (
                <div key={m.id} className="rounded-lg border border-gray-100 p-3">
                  <p className="font-semibold text-gray-900">{m.full_name || 'Unnamed member'}</p>
                  <p className="text-xs text-gray-500">{m.email || 'No email'} · {m.role || 'member'}</p>
                </div>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
