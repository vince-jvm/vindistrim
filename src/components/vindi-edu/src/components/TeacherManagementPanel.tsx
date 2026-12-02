import React, { useState, useEffect } from 'react';
import { supabase, supabaseProvisioning } from '@vindi-edu/lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Users, Plus, AlertCircle, CheckCircle2, Trash2, X, GraduationCap, BookOpen, ClipboardList, Edit2, Save } from 'lucide-react';
import BulkTeacherUpload from './BulkTeacherUpload';
import { useToast } from '../hooks/use-toast';
import { getClassGrade } from '../lib/classUtils';

interface Teacher {
  id: string;
  full_name: string;
  email: string;
  phone?: string;
  subjects?: string[] | null;
  role?: string;
}

interface SchoolClass {
  id: string;
  name: string;
  grade?: string;
  teacher_id?: string;
}

interface ClassStudent {
  id: string;
  student_id: string;
  full_name: string;
  email: string;
  status: string;
}

interface StudentResultSummary {
  reportCount: number;
  assessmentCount: number;
  latestGrade: string;
  latestPercentage: number | null;
}

interface NewTeacherRow {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  password: string;
  is_admin: boolean;
  subjects: string;
  assigned_classes: string[];
}

interface EditTeacherForm {
  full_name: string;
  phone: string;
  subjects: string;
  assigned_classes: string[];
}

interface TeacherManagementPanelProps {
  onClose?: () => void;
  onTeachersChanged?: () => void | Promise<void>;
}

const createEmptyTeacherRow = (): NewTeacherRow => ({
  id: `row-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  email: '',
  full_name: '',
  phone: '',
  password: '',
  is_admin: false,
  subjects: '',
  assigned_classes: [],
});

const createEmptyEditTeacherForm = (): EditTeacherForm => ({
  full_name: '',
  phone: '',
  subjects: '',
  assigned_classes: [],
});

export default function TeacherManagementPanel({ onClose, onTeachersChanged }: TeacherManagementPanelProps) {
  const { user, profile, school } = useAuth();
  const [isOpen, setIsOpen] = useState(onClose ? true : false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [teacherRows, setTeacherRows] = useState<NewTeacherRow[]>([createEmptyTeacherRow()]);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [editTeacherForm, setEditTeacherForm] = useState<EditTeacherForm>(createEmptyEditTeacherForm());

  const [schoolClasses, setSchoolClasses] = useState<SchoolClass[]>([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
  const [teacherClasses, setTeacherClasses] = useState<SchoolClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [classStudents, setClassStudents] = useState<ClassStudent[]>([]);
  const [studentResults, setStudentResults] = useState<Record<string, StudentResultSummary>>({});

  const canManageTeachers = Boolean(user && ['admin', 'school_admin', 'super_admin'].includes(profile?.role || ''));

  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (isOpen) {
      loadTeachers();
      loadSchoolClasses();
    }
  }, [isOpen]);

  // Early return after all hooks are defined
  if (!user || !canManageTeachers || !school) return null;

  const loadSchoolClasses = async () => {
    if (!school?.id) return;
    try {
      const { data } = await supabase.from('classes').select('id, name, description, teacher_id').eq('school_id', school.id);
      setSchoolClasses((data || []).map((cls: any) => ({
        ...cls,
        grade: getClassGrade(cls.description),
      })));
    } catch (err) {
      console.error('Error loading school classes:', err);
    }
  };

  const loadTeachers = async () => {
    if (!school?.id) return;
    try {
      const { data, error: err } = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, subjects, role')
        .eq('school_id', school.id)
        .in('role', ['teacher', 'admin']);

      if (err) throw err;

      const teacherList = (data || []).map((t: any) => ({
        id: t.id,
        full_name: t.full_name || 'Unknown',
        email: t.email || '',
        phone: t.phone,
        role: t.role,
      }));

      setTeachers(teacherList);
      if (!selectedTeacherId && teacherList.length > 0) {
        setSelectedTeacherId(teacherList[0].id);
        await loadTeacherClasses(teacherList[0].id);
      }
    } catch (err) {
      console.error('Error loading teachers:', err);
    }
  };

  const loadTeacherClasses = async (teacherId: string) => {
    if (!school?.id) return;
    try {
      const { data, error } = await supabase
        .from('classes')
        .select('id, name, description, teacher_id')
        .eq('school_id', school.id)
        .eq('teacher_id', teacherId);

      if (error) throw error;
      setTeacherClasses((data || []).map((cls: any) => ({
        ...cls,
        grade: getClassGrade(cls.description),
      })));
      setSelectedClassId(null);
      setClassStudents([]);
      setStudentResults({});
    } catch (err) {
      console.error('Error loading teacher classes:', err);
    }
  };

  const handleTeacherRowChange = (id: string, field: keyof Omit<NewTeacherRow, 'id'>, value: any) => {
    setTeacherRows((prev) => prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  };

  const handleAddTeacherRow = () => {
    setTeacherRows((prev) => [...prev, createEmptyTeacherRow()]);
  };

  const handleRemoveTeacherRow = (id: string) => {
    setTeacherRows((prev) => prev.filter((row) => row.id !== id));
  };

  const loadClassStudents = async (classId: string) => {
    try {
      const { data, error } = await supabase
        .from('class_enrollments')
        .select(`
          id,
          student_id,
          status,
          profiles:student_id(id, full_name, email)
        `)
        .eq('class_id', classId)
        .eq('status', 'active');

      if (error) throw error;

      const students = (data || []).map((entry: any) => ({
        id: entry.id,
        student_id: entry.student_id,
        full_name: entry.profiles?.full_name || 'Unknown',
        email: entry.profiles?.email || 'Unknown',
        status: entry.status,
      }));

      setClassStudents(students);
      setSelectedClassId(classId);

      if (students.length > 0) {
        const studentIds = students.map((student) => student.student_id);
        const [{ data: reportCards }, { data: assessments }] = await Promise.all([
          supabase
            .from('report_cards')
            .select('student_id, term_name, overall_grade, overall_percentage')
            .eq('class_id', classId)
            .in('student_id', studentIds),
          supabase
            .from('student_assessment_results')
            .select('student_id, grade, percentage, feedback')
            .eq('class_id', classId)
            .in('student_id', studentIds),
        ]);

        const resultMap: Record<string, StudentResultSummary> = {};
        students.forEach((student) => {
          const studentReports = (reportCards || []).filter((item: any) => item.student_id === student.student_id);
          const studentAssessments = (assessments || []).filter((item: any) => item.student_id === student.student_id);
          const latestAssessment = studentAssessments[studentAssessments.length - 1];

          resultMap[student.student_id] = {
            reportCount: studentReports.length,
            assessmentCount: studentAssessments.length,
            latestGrade: latestAssessment?.grade || studentReports[0]?.overall_grade || '—',
            latestPercentage: latestAssessment?.percentage ?? studentReports[0]?.overall_percentage ?? null,
          };
        });

        setStudentResults(resultMap);
      } else {
        setStudentResults({});
      }
    } catch (err) {
      console.error('Error loading class students:', err);
    }
  };

  const upsertTeacherSchoolLink = async ({
    teacherUserId,
    email,
    fullName,
    phone,
    schoolId,
    subjects,
    assignedClasses,
    replaceAssignments = false,
  }: {
    teacherUserId?: string | null;
    email: string;
    fullName: string;
    phone?: string;
    schoolId?: string | null;
    subjects?: string[] | null;
    assignedClasses?: string[];
    replaceAssignments?: boolean;
  }) => {
      if (!schoolId || !teacherUserId) throw new Error('A school and registered teacher account are required.');

      const { error: saveError } = await supabase.rpc('admin_upsert_school_teacher', {
        p_school_id: schoolId,
        p_teacher_id: teacherUserId,
        p_full_name: fullName.trim(),
        p_email: email.trim().toLowerCase(),
        p_phone: phone?.trim() || null,
        p_subjects: subjects || null,
        p_class_ids: assignedClasses || [],
        p_replace_assignments: replaceAssignments,
    });
      if (saveError) throw saveError;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (teacherRows.length === 0) {
        setError('Add at least one teacher to create.');
        setLoading(false);
        return;
      }

      const validationErrors: string[] = [];
      teacherRows.forEach((row, index) => {
        const rowNumber = index + 1;
        if (!row.full_name.trim()) validationErrors.push(`Row ${rowNumber}: name is required.`);
        if (!row.email.trim()) validationErrors.push(`Row ${rowNumber}: email is required.`);
        if (!row.password.trim()) validationErrors.push(`Row ${rowNumber}: password is required.`);
        if (row.password && row.password.length < 6) validationErrors.push(`Row ${rowNumber}: password must be at least 6 characters.`);
      });

      if (validationErrors.length > 0) {
        setError(validationErrors.join(' '));
        setLoading(false);
        return;
      }

      const results: string[] = [];
      let createdCount = 0;

      for (const row of teacherRows) {
        const email = row.email.trim().toLowerCase();
        // School-admin created accounts must always become teachers for the current school.
        const role = 'teacher';
        const subjects = row.subjects ? row.subjects.split(',').map((s) => s.trim()).filter(Boolean) : null;

        try {
          const { data: existingTeacherId, error: teacherLookupError } = await supabase.rpc('lookup_school_teacher_by_email', {
            p_school_id: school.id,
            p_email: email,
          });
          if (teacherLookupError) throw teacherLookupError;

          if (existingTeacherId) {
            await upsertTeacherSchoolLink({
              teacherUserId: existingTeacherId,
              email,
              fullName: row.full_name,
              phone: row.phone,
              schoolId: school?.id,
              subjects,
              assignedClasses: row.assigned_classes,
              replaceAssignments: row.assigned_classes.length > 0,
            });

            results.push(`Updated teacher profile for ${email}.`);
            continue;
          }

          // Small pause before invoking auth signUp to avoid synchronous auth state
          // switches during render that can trigger "rendered fewer hooks" errors.
          await new Promise((r) => setTimeout(r, 50));

          const { data: authData, error: authError } = await supabaseProvisioning.auth.signUp({
            email,
            password: row.password,
            options: {
              data: {
                full_name: row.full_name,
                role,
                school_id: school?.id,
              },
            },
          });

          if (authError) throw authError;

          const teacherUserId = authData.user?.id;
          if (!teacherUserId) throw new Error('The teacher account could not be confirmed. No teacher profile was saved.');

          await upsertTeacherSchoolLink({
            teacherUserId,
            email,
            fullName: row.full_name,
            phone: row.phone,
            schoolId: school?.id,
            subjects,
            assignedClasses: row.assigned_classes,
            replaceAssignments: row.assigned_classes.length > 0,
          });

          results.push(`Created teacher account for ${email}.`);
          createdCount += 1;
        } catch (createError) {
          results.push(`Failed to create ${email}: ${createError instanceof Error ? createError.message : 'Unknown error'}`);
        }
      }

      const failures = results.filter((result) => result.startsWith('Failed to create'));
      const linkedCount = results.length - failures.length - createdCount;
      const msg = `Teacher setup completed: ${createdCount} new account(s) created, ${linkedCount} existing account(s) linked, ${failures.length} failed.`;
      if (failures.length > 0) setError(failures.join(' '));
      if (results.length > failures.length) setSuccess(msg);
      if (failures.length === 0) setTeacherRows([createEmptyTeacherRow()]);
      if (failures.length === results.length) {
        toast({ title: 'Teacher setup failed', description: msg, variant: 'destructive' });
      } else {
        toast({ title: 'Teacher setup completed', description: msg });
      }
      await loadTeachers();
      await onTeachersChanged?.();
      setTimeout(() => setSuccess(''), 7000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveTeacher = async (teacherId: string) => {
    if (teacherId === user.id) {
      setError('You cannot delete your own school admin account.');
      return;
    }
    if (!confirm('Are you sure you want to remove this teacher?')) return;

    try {
      const { error: removeError } = await supabase.rpc('admin_remove_school_teacher', {
        p_school_id: school.id,
        p_teacher_id: teacherId,
      });
      if (removeError) throw removeError;

      if (selectedTeacherId === teacherId) {
        setSelectedTeacherId(null);
        setTeacherClasses([]);
        setSelectedClassId(null);
        setClassStudents([]);
      }
      setSuccess('Teacher deleted from this school successfully');
      await loadTeachers();
      await onTeachersChanged?.();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error deleting teacher');
    }
  };

  const handleStartEditTeacher = async (teacher: Teacher) => {
    setError('');
    setEditingTeacherId(teacher.id);
    setEditTeacherForm({
      full_name: teacher.full_name,
      phone: teacher.phone || '',
      subjects: (teacher.subjects || []).join(', '),
      assigned_classes: [],
    });

    const { data, error: classesError } = await supabase
      .from('classes')
      .select('id')
      .eq('school_id', school.id)
      .eq('teacher_id', teacher.id);
    if (classesError) {
      setError(classesError.message);
      return;
    }
    setEditTeacherForm((prev) => ({ ...prev, assigned_classes: (data || []).map((item) => item.id) }));
  };

  const handleUpdateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeacherId || !editTeacherForm.full_name.trim()) {
      setError('Teacher name is required.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const subjects = editTeacherForm.subjects
        ? editTeacherForm.subjects.split(',').map((subject) => subject.trim()).filter(Boolean)
        : null;
      const teacher = teachers.find((item) => item.id === editingTeacherId);
      if (!teacher) throw new Error('Teacher record could not be found. Refresh and try again.');
      await upsertTeacherSchoolLink({
        teacherUserId: editingTeacherId,
        email: teacher.email,
        fullName: editTeacherForm.full_name,
        phone: editTeacherForm.phone,
        schoolId: school.id,
        subjects,
        assignedClasses: editTeacherForm.assigned_classes,
        replaceAssignments: true,
      });

      setEditingTeacherId(null);
      setEditTeacherForm(createEmptyEditTeacherForm());
      setSuccess('Teacher updated successfully');
      await loadTeachers();
      await onTeachersChanged?.();
      if (selectedTeacherId === editingTeacherId) await loadTeacherClasses(editingTeacherId);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error updating teacher');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    if (onClose) {
      onClose();
    }
  };

  return (
    <>
      {!onClose && (
        <div className="flex gap-3">
          <button
            onClick={() => setIsOpen(true)}
            className="px-4 py-2 bg-emerald-100 text-emerald-700 rounded-lg font-medium hover:bg-emerald-200 transition flex items-center gap-2"
          >
            <Plus size={18} />
            Add Teacher
          </button>
          <button
            onClick={() => setIsBulkOpen(true)}
            className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg font-medium hover:bg-blue-200 transition flex items-center gap-2"
          >
            Bulk Add
          </button>
        </div>
      )}

      {isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <Users className="text-emerald-600" size={28} />
                <h2 className="text-2xl font-bold text-gray-900">Manage Teachers</h2>
              </div>
              <button
                onClick={handleClose}
                className="p-2 hover:bg-gray-100 rounded-lg transition"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>

            {success && (
              <div className="p-3 bg-green-50 border border-green-200 rounded-lg flex items-start gap-3 mb-4">
                <CheckCircle2 className="text-green-600 mt-0.5" size={18} />
                <p className="text-green-700 text-sm">{success}</p>
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3 mb-4">
                <AlertCircle className="text-red-600 mt-0.5" size={18} />
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 mb-6 pb-6 border-b border-gray-200">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-semibold text-gray-900">Add Teachers</h3>
                  <p className="text-sm text-gray-500">Add one or more teachers at once. Each teacher gets a temporary password that they can update after signing in.</p>
                </div>
                <button
                  type="button"
                  onClick={handleAddTeacherRow}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100 transition"
                >
                  <Plus size={16} /> Add row
                </button>
              </div>

              <div className="space-y-4">
                {teacherRows.map((row, index) => (
                  <div key={row.id} className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">Teacher {index + 1}</p>
                        <p className="text-xs text-gray-500">Each row creates one teacher account.</p>
                      </div>
                      {teacherRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTeacherRow(row.id)}
                          className="text-sm font-medium text-red-600 hover:text-red-800"
                        >
                          Remove row
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Full Name *</label>
                        <input
                          type="text"
                          value={row.full_name}
                          onChange={(e) => handleTeacherRowChange(row.id, 'full_name', e.target.value)}
                          placeholder="e.g., Mr. John Smith"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                        <input
                          type="email"
                          value={row.email}
                          onChange={(e) => handleTeacherRowChange(row.id, 'email', e.target.value)}
                          placeholder="teacher@school.com"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Temporary Password *</label>
                        <input
                          type="password"
                          value={row.password}
                          onChange={(e) => handleTeacherRowChange(row.id, 'password', e.target.value)}
                          placeholder="At least 6 characters"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                        <input
                          type="tel"
                          value={row.phone}
                          onChange={(e) => handleTeacherRowChange(row.id, 'phone', e.target.value)}
                          placeholder="Phone number"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Subjects</label>
                        <input
                          type="text"
                          value={row.subjects}
                          onChange={(e) => handleTeacherRowChange(row.id, 'subjects', e.target.value)}
                          placeholder="e.g., Mathematics, Physics"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Assign Classes</label>
                        <select
                          multiple
                          value={row.assigned_classes}
                          onChange={(e) => {
                            const options = Array.from(e.target.selectedOptions).map((o) => o.value);
                            handleTeacherRowChange(row.id, 'assigned_classes', options);
                          }}
                          className="w-full h-32 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500"
                        >
                          {schoolClasses.map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-2 mt-2">
                          <input
                            type="checkbox"
                            checked={row.is_admin}
                            onChange={(e) => handleTeacherRowChange(row.id, 'is_admin', e.target.checked)}
                            className="h-4 w-4"
                          />
                          <span className="text-sm text-gray-700">Make admin</span>
                        </label>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 transition disabled:opacity-50"
              >
                {loading ? 'Creating...' : 'Create Teacher Accounts'}
              </button>
            </form>

            <div>
              <h3 className="font-semibold text-gray-900 mb-4">Teachers in School</h3>
              {teachers.length === 0 ? (
                <p className="text-gray-500 text-center py-4">No teachers added yet</p>
              ) : (
                <div className="space-y-3">
                  {teachers.map((teacher) => {
                    const isSelected = selectedTeacherId === teacher.id;
                    return (
                      <div key={teacher.id} className={`rounded-xl border p-3 transition ${isSelected ? 'border-emerald-400 bg-emerald-50' : 'border-gray-200 bg-gray-50'}`}>
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={async () => {
                              setSelectedTeacherId(teacher.id);
                              await loadTeacherClasses(teacher.id);
                            }}
                            className="flex-1 text-left"
                          >
                            <div className="flex items-center gap-2">
                              <GraduationCap className="text-emerald-600" size={18} />
                              <p className="font-medium text-gray-900">{teacher.full_name}</p>
                            </div>
                            <p className="text-sm text-gray-500">{teacher.email}</p>
                            {teacher.phone && <p className="text-sm text-gray-500">{teacher.phone}</p>}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEditTeacher(teacher)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                            title="Edit teacher"
                          >
                            <Edit2 size={18} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveTeacher(teacher.id)}
                            disabled={teacher.id === user.id}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition disabled:cursor-not-allowed disabled:opacity-30"
                            title={teacher.id === user.id ? 'You cannot delete your own account' : 'Delete teacher'}
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                        {editingTeacherId === teacher.id && (
                          <form onSubmit={handleUpdateTeacher} className="mt-4 space-y-3 border-t border-emerald-200 pt-4">
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                              <label className="text-sm font-medium text-gray-700">
                                Full name
                                <input
                                  value={editTeacherForm.full_name}
                                  onChange={(e) => setEditTeacherForm((prev) => ({ ...prev, full_name: e.target.value }))}
                                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 font-normal outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500"
                                  required
                                />
                              </label>
                              <label className="text-sm font-medium text-gray-700">
                                Email
                                <input
                                  value={teacher.email}
                                  className="mt-1 w-full rounded-lg border border-gray-200 bg-gray-100 px-3 py-2 font-normal text-gray-500"
                                  readOnly
                                />
                              </label>
                              <label className="text-sm font-medium text-gray-700">
                                Phone
                                <input
                                  value={editTeacherForm.phone}
                                  onChange={(e) => setEditTeacherForm((prev) => ({ ...prev, phone: e.target.value }))}
                                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 font-normal outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500"
                                />
                              </label>
                              <label className="text-sm font-medium text-gray-700">
                                Subjects
                                <input
                                  value={editTeacherForm.subjects}
                                  onChange={(e) => setEditTeacherForm((prev) => ({ ...prev, subjects: e.target.value }))}
                                  placeholder="Mathematics, Physics"
                                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 font-normal outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500"
                                />
                              </label>
                            </div>
                            <label className="block text-sm font-medium text-gray-700">
                              Assigned classes
                              <select
                                multiple
                                value={editTeacherForm.assigned_classes}
                                onChange={(e) => setEditTeacherForm((prev) => ({
                                  ...prev,
                                  assigned_classes: Array.from(e.target.selectedOptions).map((option) => option.value),
                                }))}
                                className="mt-1 h-24 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-normal outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500"
                              >
                                {schoolClasses.map((schoolClass) => (
                                  <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
                                ))}
                              </select>
                            </label>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTeacherId(null);
                                  setEditTeacherForm(createEmptyEditTeacherForm());
                                }}
                                className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={loading}
                                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <Save size={16} /> {loading ? 'Saving...' : 'Save changes'}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedTeacherId && (
              <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-4">
                <div className="mb-4 flex items-center gap-2">
                  <BookOpen className="text-emerald-600" size={18} />
                  <h4 className="font-semibold text-gray-900">
                    Classes for {teachers.find((teacher) => teacher.id === selectedTeacherId)?.full_name || 'selected teacher'}
                  </h4>
                </div>

                {teacherClasses.length === 0 ? (
                  <p className="text-sm text-gray-500">No classes assigned to this teacher yet.</p>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {teacherClasses.map((schoolClass) => {
                      const isSelectedClass = selectedClassId === schoolClass.id;
                      return (
                        <button
                          key={schoolClass.id}
                          type="button"
                          onClick={() => loadClassStudents(schoolClass.id)}
                          className={`rounded-xl border p-3 text-left transition ${isSelectedClass ? 'border-emerald-400 bg-emerald-50' : 'border-gray-200 bg-white hover:border-emerald-300'}`}
                        >
                          <p className="font-medium text-gray-900">{schoolClass.name}</p>
                          {schoolClass.grade && <p className="text-sm text-gray-500">Grade {schoolClass.grade}</p>}
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedClassId && (
                  <div className="mt-5 rounded-xl border border-gray-100 bg-gray-50 p-4">
                    <div className="mb-3 flex items-center gap-2">
                      <ClipboardList className="text-emerald-600" size={18} />
                      <h5 className="font-semibold text-gray-900">Students in this class</h5>
                    </div>

                    {classStudents.length === 0 ? (
                      <p className="text-sm text-gray-500">No students enrolled in this class yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {classStudents.map((student) => (
                          <div key={student.id} className="rounded-lg border border-gray-200 bg-white p-3">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <p className="font-medium text-gray-900">{student.full_name}</p>
                                <p className="text-sm text-gray-500">{student.email}</p>
                              </div>
                              <div className="text-sm text-gray-600">
                                <p>Reports: {studentResults[student.student_id]?.reportCount || 0}</p>
                                <p>Assessments: {studentResults[student.student_id]?.assessmentCount || 0}</p>
                                <p>Latest grade: {studentResults[student.student_id]?.latestGrade || '—'}</p>
                                {studentResults[student.student_id]?.latestPercentage !== null && studentResults[student.student_id]?.latestPercentage !== undefined && (
                                  <p>Latest %: {studentResults[student.student_id]?.latestPercentage}%</p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-3 pt-6 border-t border-gray-200">
              <button
                onClick={handleClose}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition"
              >
                Close
              </button>
            </div>
            {isBulkOpen && (
              <BulkTeacherUpload schoolId={school.id} onClose={() => setIsBulkOpen(false)} onDone={async () => { await loadTeachers(); await onTeachersChanged?.(); setIsBulkOpen(false); }} />
            )}
          </div>
        </div>
      )}
    </>
  );
}
