const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local' });

const url = process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error('Missing Supabase env');
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

(async () => {
  try {
    const [teachersRes, schoolTeachersRes, classesRes] = await Promise.all([
      supabase.from('profiles').select('id,email,full_name,role,school_id').eq('role', 'teacher'),
      supabase.from('school_teachers').select('id,school_id,name,email,teacher_id,created_by'),
      supabase.from('classes').select('id,name,school_id,teacher_id,school_teacher_id,status,created_at')
    ]);

    if (teachersRes.error) throw teachersRes.error;
    if (schoolTeachersRes.error) throw schoolTeachersRes.error;
    if (classesRes.error) throw classesRes.error;

    const teachers = teachersRes.data || [];
    const schoolTeachers = schoolTeachersRes.data || [];
    const classes = classesRes.data || [];

    const teacherMap = new Map(teachers.map((t) => [t.id, t]));
    const schoolTeacherMap = new Map(schoolTeachers.map((t) => [t.id, t]));

    const matches = classes.map((cls) => {
      const teacherProfile = teacherMap.get(cls.teacher_id);
      const schoolTeacher = schoolTeacherMap.get(cls.school_teacher_id);
      const schoolTeacherMatches = schoolTeachers.filter((row) => {
        if (!row) return false;
        const sameTeacher = row.created_by === cls.teacher_id || row.teacher_id === cls.teacher_id;
        const sameEmail = !!row.email && !!teacherProfile?.email && row.email.toLowerCase() === teacherProfile.email.toLowerCase();
        return sameTeacher || sameEmail || row.id === cls.school_teacher_id;
      });

      return {
        class_id: cls.id,
        class_name: cls.name,
        school_id: cls.school_id,
        teacher_id: cls.teacher_id,
        school_teacher_id: cls.school_teacher_id,
        teacher_profile_match: !!teacherProfile,
        teacher_email: teacherProfile?.email || null,
        school_teacher_match: !!schoolTeacher,
        school_teacher_email: schoolTeacher?.email || null,
        linked_school_teacher_rows: schoolTeacherMatches.map((r) => ({
          id: r.id,
          school_id: r.school_id,
          email: r.email,
          teacher_id: r.teacher_id,
          created_by: r.created_by
        }))
      };
    }).filter((x) => x.teacher_profile_match || x.school_teacher_match || x.linked_school_teacher_rows.length > 0);

    const summary = {
      teacher_count: teachers.length,
      school_teacher_count: schoolTeachers.length,
      class_count: classes.length,
      matched_class_count: matches.length,
      teachers: teachers.slice(0, 10).map((t) => ({ id: t.id, email: t.email, full_name: t.full_name, role: t.role, school_id: t.school_id })),
      school_teachers: schoolTeachers.slice(0, 10).map((t) => ({ id: t.id, name: t.name, email: t.email, school_id: t.school_id, teacher_id: t.teacher_id, created_by: t.created_by })),
      classes: classes.slice(0, 10).map((c) => ({ id: c.id, name: c.name, school_id: c.school_id, teacher_id: c.teacher_id, school_teacher_id: c.school_teacher_id, status: c.status })),
      matches: matches.slice(0, 20)
    };

    require('fs').writeFileSync('live_teacher_class_validation.json', JSON.stringify(summary, null, 2));
    console.log(JSON.stringify({
      teacher_count: summary.teacher_count,
      school_teacher_count: summary.school_teacher_count,
      class_count: summary.class_count,
      matched_class_count: summary.matched_class_count,
      output_file: 'live_teacher_class_validation.json'
    }, null, 2));
  } catch (err) {
    console.error(err && err.message ? err.message : err);
    process.exit(1);
  }
})();
