import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';
import { useAuth } from '@/contexts/AuthContext';

export interface ClassRow {
  id: string;
  name: string;
  teacher_id: string;
  created_at: string;
}

interface ClassContextType {
  classes: ClassRow[];
  createClass: (name: string) => Promise<ClassRow | null>;
  joinClass: (classId: string, userId: string) => Promise<boolean>;
  fetchClasses: () => Promise<void>;
}

const ClassContext = createContext<ClassContextType>({} as ClassContextType);

const normalizeEmail = (email?: string | null) =>
  (email || '').trim().replace(/[\u200B-\u200D\uFEFF]/g, '').toLowerCase();

export const useClassContext = () => useContext(ClassContext);

export const ClassProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile } = useAuth();
  const [classes, setClasses] = useState<ClassRow[]>([]);

  const fetchClasses = useCallback(async () => {
    try {
      if (!user || !profile) {
        setClasses([]);
        return;
      }

      let data: ClassRow[] | null = [];

      if (profile.role === 'admin') {
        const { data: allClasses, error } = await supabase
          .from('classes')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200);
        if (!error && allClasses) data = allClasses as ClassRow[];
      } else if (profile.role === 'teacher') {
        const teacherEmail = normalizeEmail(profile.email);
        const { data: matchingSchoolTeacherRows, error: teacherMatchError } = await supabase
          .from('school_teachers')
          .select('id, school_id, email, created_by, teacher_id')
          .or(
            teacherEmail
              ? `created_by.eq.${user.id},teacher_id.eq.${user.id},email.eq.${teacherEmail}`
              : `created_by.eq.${user.id},teacher_id.eq.${user.id}`
          );

        const teacherAssignmentIds = new Set<string>();
        const teacherSchoolIds = new Set<string>();
        if (profile.school_id) teacherSchoolIds.add(profile.school_id);

        if (!teacherMatchError && matchingSchoolTeacherRows?.length) {
          matchingSchoolTeacherRows.forEach((row: any) => {
            if (row.id) teacherAssignmentIds.add(row.id);
            if (row.school_id) teacherSchoolIds.add(row.school_id);
          });
        }

        if (teacherAssignmentIds.size === 0 && profile.school_id) {
          const { data: schoolAssignments, error: schoolAssignmentsError } = await supabase
            .from('school_teachers')
            .select('id, school_id, email, created_by, teacher_id')
            .eq('school_id', profile.school_id);

          if (!schoolAssignmentsError && schoolAssignments?.length) {
            schoolAssignments.forEach((row: any) => {
              const matches = row.created_by === user.id || row.teacher_id === user.id || normalizeEmail(row.email) === teacherEmail;
              if (matches && row.id) teacherAssignmentIds.add(row.id);
              if (row.school_id) teacherSchoolIds.add(row.school_id);
            });
          }
        }

        const directTeacherClasses: ClassRow[] = [];
        const { data: directClasses, error: directClassesError } = await supabase
          .from('classes')
          .select('*')
          .eq('teacher_id', user.id)
          .order('created_at', { ascending: false })
          .limit(200);

        if (!directClassesError && directClasses) {
          directTeacherClasses.push(...(directClasses as ClassRow[]));
        }

        let assignedTeacherClasses: ClassRow[] = [];
        if (teacherSchoolIds.size > 0) {
          const schoolIdList = Array.from(teacherSchoolIds).filter(Boolean);
          const { data: schoolClasses, error: schoolClassesError } = await supabase
            .from('classes')
            .select('*')
            .in('school_id', schoolIdList)
            .order('created_at', { ascending: false })
            .limit(200);

          if (!schoolClassesError && schoolClasses) {
            assignedTeacherClasses = (schoolClasses as ClassRow[]).filter((cls: any) =>
              !!cls.school_teacher_id && teacherAssignmentIds.has(cls.school_teacher_id)
            );
          }
        }

        const mergedClasses = [...directTeacherClasses, ...assignedTeacherClasses];
        const uniqueClasses = mergedClasses.filter((cls, index, arr) => {
          if (!cls?.id) return false;
          return arr.findIndex(item => item.id === cls.id) === index;
        });

        if (uniqueClasses.length === 0 && profile.school_id) {
          const { data: fallbackSchoolClasses, error: fallbackSchoolError } = await supabase
            .from('classes')
            .select('*')
            .eq('school_id', profile.school_id)
            .order('created_at', { ascending: false })
            .limit(200);

          if (!fallbackSchoolError && fallbackSchoolClasses) {
            data = fallbackSchoolClasses as ClassRow[];
          } else {
            data = uniqueClasses as ClassRow[];
          }
        } else {
          data = uniqueClasses as ClassRow[];
        }
      } else {
        const { data: enrollmentData, error: enrollmentError } = await supabase
          .from('class_members')
          .select('class_id')
          .eq('user_id', user.id)
          .eq('role', 'student');

        if (enrollmentError) {
          console.error('Failed to fetch student enrollments:', enrollmentError);
          setClasses([]);
          return;
        }

        const classIds = (enrollmentData || []).map((enrollment: any) => enrollment.class_id).filter(Boolean);
        if (!classIds.length) {
          setClasses([]);
          return;
        }

        const { data: enrolledClasses, error: enrolledClassesError } = await supabase
          .from('classes')
          .select('*')
          .in('id', classIds)
          .order('created_at', { ascending: false })
          .limit(200);

        if (!enrolledClassesError && enrolledClasses) data = enrolledClasses as ClassRow[];
      }

      setClasses(data || []);
    } catch (err) {
      console.error('Failed to fetch classes:', err);
      setClasses([]);
    }
  }, [user, profile]);

  useEffect(() => {
    fetchClasses();
  }, [fetchClasses, profile]);

  const createClass = async (name: string) => {
    if (!user?.id) return null;

    let schoolId = profile?.school_id ?? null;
    let schoolTeacherId = null as string | null;

    if (profile?.email) {
      const teacherEmail = normalizeEmail(profile.email);
      const { data: teacherMatchRows, error: teacherMatchError } = await supabase
        .from('school_teachers')
        .select('id, school_id, email, created_by')
        .or(`created_by.eq.${user.id},email.eq.${teacherEmail}`);

      if (!teacherMatchError && teacherMatchRows?.length) {
        const matchedTeacher = teacherMatchRows.find((row: any) =>
          row.created_by === user.id || normalizeEmail(row.email) === teacherEmail
        ) || teacherMatchRows[0];

        if (matchedTeacher) {
          schoolTeacherId = matchedTeacher.id || null;
          schoolId = matchedTeacher.school_id || schoolId;
        }
      }
    }

    const insertPayload: Record<string, unknown> = { name, teacher_id: user.id };
    if (schoolId) insertPayload.school_id = schoolId;
    if (schoolTeacherId) insertPayload.school_teacher_id = schoolTeacherId;

    const { data, error } = await supabase.from('classes').insert(insertPayload).select().single();
    if (error || !data) return null;
    await fetchClasses();
    return data as ClassRow;
  };

  const joinClass = async (classId: string, userId: string) => {
    try {
      const { error } = await supabase.from('class_members').upsert({ class_id: classId, user_id: userId, role: 'student' });
      if (error) return false;
      return true;
    } catch { return false; }
  };

  return (
    <ClassContext.Provider value={{ classes, createClass, joinClass, fetchClasses }}>
      {children}
    </ClassContext.Provider>
  );
};

export default ClassContext;
