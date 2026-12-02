import React, { useState, useEffect } from 'react';
import { supabase, supabaseProvisioning } from '@vindi-edu/lib/supabase';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import { Users, Plus, AlertCircle, CheckCircle2, Trash2, Check, X, Calendar, Play, Loader2, Building2 } from 'lucide-react';
import { getClassGrade } from '../lib/classUtils';

interface Class {
  id: string;
  name: string;
  grade: string;
  school_id?: string;
}

interface School {
  id: string;
  name: string;
  school_code?: string;
}

interface Student {
  id: string;
  studentId: string;
  full_name: string;
  email: string;
  roll_number?: string;
  status: 'active' | 'inactive' | 'dropped';
  parentEmail?: string;
  parentLinked?: boolean;
}

interface StudentRegistrationPanelProps {
  classId?: string;
  className?: string;
  isStandalone?: boolean;
}

export default function StudentRegistrationPanel({ classId = '', className = '', isStandalone = false }: StudentRegistrationPanelProps) {
  const { user, profile } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [schools, setSchools] = useState<School[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSchool, setSelectedSchool] = useState('');
  const [classStudents, setClassStudents] = useState<Student[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [showAddForm, setShowAddForm] = useState(false);

  interface StudentRow {
    id: string;
    student_name: string;
    student_email: string;
    student_password: string;
    parent_email: string;
    roll_number: string;
  }

  const createEmptyStudentRow = (): StudentRow => ({
    id: `row-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    student_name: '',
    student_email: '',
    student_password: '',
    parent_email: '',
    roll_number: '',
  });

  const [studentRows, setStudentRows] = useState<StudentRow[]>([createEmptyStudentRow()]);

  // Load schools from database
  useEffect(() => {
    if (user && profile?.role === 'teacher') loadSchools();
  }, [user?.id, profile?.role]);

  const loadSchools = async () => {
    try {
      const { data } = await supabase
        .from('schools')
        .select('id, name, school_code');
      setSchools(data || []);
    } catch (err) {
      console.error('Error loading schools:', err);
    }
  };

  // Use provided classId if available, otherwise load from database
  useEffect(() => {
    if (!user || profile?.role !== 'teacher') return;
    if (classId) {
      setSelectedClass(classId);
      loadClassStudents(classId);
    } else if (isOpen && !selectedClass) {
      loadClasses();
    }
  }, [isOpen, classId, user?.id, profile?.role]);

  useEffect(() => {
    if (!user || profile?.role !== 'teacher') return;
    if (selectedClass && selectedClass !== classId) {
      loadClassStudents(selectedClass);
    }
  }, [selectedClass, classId, user?.id, profile?.role]);

  const loadClasses = async () => {
    try {
      const { data: directTeacherClasses } = await supabase
        .from('classes')
        .select('id, name, description, school_id')
        .eq('teacher_id', user.id);

      let assignedClasses = directTeacherClasses || [];
      const teacherEmail = (profile?.email || '').trim().toLowerCase();

      if (teacherEmail) {
        const { data: matchingSchoolTeachers } = await supabase
          .from('school_teachers')
          .select('id')
          .ilike('email', teacherEmail);

        const schoolTeacherIds = (matchingSchoolTeachers || [])
          .map((row: any) => row.id)
          .filter(Boolean);

        if (schoolTeacherIds.length) {
          const { data: schoolTeacherClasses } = await supabase
            .from('classes')
            .select('id, name, description, school_id')
            .in('school_teacher_id', schoolTeacherIds);

          assignedClasses = [...assignedClasses, ...(schoolTeacherClasses || [])];
        }
      }

      const uniqueClasses = assignedClasses.filter((cls, index, arr) => arr.findIndex(item => item.id === cls.id) === index);

      setClasses((uniqueClasses || []).map((cls: any) => ({
        id: cls.id,
        name: cls.name,
        grade: getClassGrade(cls.description),
        school_id: cls.school_id,
      })));
      if (uniqueClasses.length > 0) {
        setSelectedClass(uniqueClasses[0].id);
      }
    } catch (err) {
      console.error('Error loading classes:', err);
    }
  };

  const loadClassStudents = async (cId: string) => {
    try {
      const { data } = await supabase
        .from('class_enrollments')
        .select(`
          id,
          student_id,
          status,
          enrollment_date,
          profiles:student_id(id, full_name, email)
        `)
        .eq('class_id', cId)
        .eq('status', 'active');

      const studentList = data || [];
      const studentIds = studentList.map((e: any) => e.student_id).filter(Boolean);

      const { data: studentProfiles } = studentIds.length > 0
        ? await supabase
            .from('student_profiles')
            .select('id, user_id, parent_email')
            .in('user_id', studentIds)
        : { data: [] };

      const profileByUserId = new Map<string, any>();
      const profileIds: string[] = [];
      (studentProfiles || []).forEach((profile: any) => {
        profileByUserId.set(profile.user_id, profile);
        if (profile.id) profileIds.push(profile.id);
      });

      const { data: parentLinks } = profileIds.length > 0
        ? await supabase
            .from('student_parents')
            .select('student_id')
            .in('student_id', profileIds)
        : { data: [] };

      const linkedByProfileId = new Map<string, boolean>();
      (parentLinks || []).forEach((link: any) => {
        if (link.student_id) {
          linkedByProfileId.set(link.student_id, true);
        }
      });

      const students = studentList.map((e: any) => {
        const profile = profileByUserId.get(e.student_id);
        const isLinked = profile ? Boolean(linkedByProfileId.get(profile.id)) : false;

        return {
          id: e.id,
          studentId: e.student_id,
          full_name: e.profiles?.full_name || 'Unknown',
          email: e.profiles?.email || 'Unknown',
          status: e.status,
          roll_number: '',
          parentEmail: profile?.parent_email || undefined,
          parentLinked: isLinked,
        };
      });

      setClassStudents(students);
    } catch (err) {
      console.error('Error loading class students:', err);
    }
  };

  const handleStudentRowChange = (id: string, field: keyof Omit<StudentRow, 'id'>, value: string) => {
    setStudentRows((prev) => prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  };

  const handleAddStudentRow = () => {
    setStudentRows((prev) => [...prev, createEmptyStudentRow()]);
  };

  const handleRemoveStudentRow = (id: string) => {
    setStudentRows((prev) => prev.filter((row) => row.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const activeClass = selectedClass || classId;
      if (!activeClass) {
        setError('Please select a class first');
        setLoading(false);
        return;
      }

      if (studentRows.length === 0) {
        setError('Add at least one student row before submitting.');
        setLoading(false);
        return;
      }

      const validationErrors: string[] = [];
      studentRows.forEach((row, index) => {
        const rowNumber = index + 1;
        if (!row.student_name.trim()) validationErrors.push(`Row ${rowNumber}: student name is required.`);
        if (!row.student_email.trim()) validationErrors.push(`Row ${rowNumber}: student email is required.`);
        if (!row.student_password.trim()) validationErrors.push(`Row ${rowNumber}: password is required.`);
        if (row.student_password && row.student_password.length < 6) validationErrors.push(`Row ${rowNumber}: password must be at least 6 characters.`);
      });

      if (validationErrors.length > 0) {
        setError(validationErrors.join(' '));
        setLoading(false);
        return;
      }

      const activeClassRecord = classes.find((classItem) => classItem.id === activeClass);
      const schoolId = activeClassRecord?.school_id || profile?.school_id;

      if (!schoolId) {
        setError('Unable to determine the school for this class');
        setLoading(false);
        return;
      }

      const results: string[] = [];

      for (const row of studentRows) {
        const studentEmail = row.student_email.trim().toLowerCase();
        const studentName = row.student_name.trim();
        const parentEmail = row.parent_email.trim().toLowerCase();
        const rollNumber = row.roll_number.trim() || null;

        try {
          const { data: existingStudentId, error: studentLookupError } = await supabase.rpc('lookup_class_user_by_email', {
            p_class_id: activeClass,
            p_email: studentEmail,
            p_expected_role: 'student',
          });
          if (studentLookupError) throw studentLookupError;

          let studentUserId = existingStudentId as string | null;

          if (!studentUserId) {
            const { data: authData, error: authError } = await supabaseProvisioning.auth.signUp({
              email: studentEmail,
              password: row.student_password,
              options: {
                data: {
                  full_name: studentName,
                  role: 'student',
                  school_id: schoolId,
                },
              },
            });

            if (authError) {
              throw new Error(`Failed to create student account for ${studentEmail}: ${authError.message}`);
            }

            studentUserId = authData.user?.id;
          }

          if (!studentUserId) {
            throw new Error(`Unable to create the student account for ${studentEmail}.`);
          }

          let parentUserId: string | null = null;

          if (parentEmail) {
            const { data: existingParentId, error: parentLookupError } = await supabase.rpc('lookup_class_user_by_email', {
              p_class_id: activeClass,
              p_email: parentEmail,
              p_expected_role: 'parent',
            });
            if (parentLookupError) throw parentLookupError;

            parentUserId = existingParentId as string | null;

            if (!parentUserId) {
              const tempPassword = `Parent${Math.random().toString(36).slice(-8)}!`;
              const { data: parentAuthData, error: parentAuthError } = await supabaseProvisioning.auth.signUp({
                email: parentEmail,
                password: tempPassword,
                options: {
                  data: {
                    full_name: `${studentName} Parent`,
                    role: 'parent',
                    school_id: schoolId,
                  },
                },
              });

              if (parentAuthError) {
                throw new Error(`Failed to create parent account for ${parentEmail}: ${parentAuthError.message}`);
              }

              parentUserId = parentAuthData.user?.id || null;
              if (!parentUserId) throw new Error(`Unable to create the parent account for ${parentEmail}.`);
            }
          }

          const { error: enrollmentError } = await supabase.rpc('teacher_enroll_student', {
            p_class_id: activeClass,
            p_student_id: studentUserId,
            p_student_name: studentName,
            p_student_email: studentEmail,
            p_parent_email: parentEmail || null,
            p_roll_number: rollNumber,
            p_parent_user_id: parentUserId,
          });
          if (enrollmentError) throw enrollmentError;

          results.push(`Created ${studentName} (${studentEmail})`);
        } catch (rowError) {
          results.push(`Row for ${row.student_email || 'unknown email'} failed: ${rowError instanceof Error ? rowError.message : 'Unknown error'}`);
        }
      }

      setSuccess(`Students created and enrolled: ${results.filter((r) => !r.includes('failed')).length}. ${results.filter((r) => r.includes('failed')).length} rows had issues.`);
      setStudentRows([createEmptyStudentRow()]);
      await loadClassStudents(activeClass);
      setTimeout(() => setSuccess(''), 7000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveStudent = async (studentId: string) => {
    if (!confirm('Are you sure you want to remove this student from the class?')) return;

    try {
      const activeClass = selectedClass || classId;
      await supabase
        .from('class_enrollments')
        .update({ status: 'inactive' })
        .eq('class_id', activeClass)
        .eq('student_id', studentId);

      setSuccess('Student removed successfully');
      await loadClassStudents(activeClass);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error removing student');
    }
  };

  const notifyParentsOfAttendance = async (studentUserId: string, activeClassId: string, attendanceStatus: 'present' | 'absent' | 'late' | 'excused') => {
    try {
      const { data: studentProfile } = await supabase
        .from('student_profiles')
        .select('id')
        .eq('user_id', studentUserId)
        .maybeSingle();

      if (!studentProfile?.id) return;

      const { data: parentLinks } = await supabase
        .from('student_parents')
        .select('parent_user_id')
        .eq('student_id', studentProfile.id)
        .eq('can_view_attendance', true);

      const parentIds = (parentLinks || [])
        .map((link: any) => link.parent_user_id)
        .filter(Boolean);

      if (parentIds.length === 0) return;

      const attendanceNotifications = parentIds.map((parentId: string) => ({
        class_id: activeClassId,
        student_id: studentUserId,
        parent_id: parentId,
        attendance_date: selectedDate,
        status: attendanceStatus,
        read: false,
      }));

      await supabase.from('attendance_notifications').insert(attendanceNotifications);

      await supabase.from('user_notifications').insert(
        parentIds.map((parentId: string) => ({
          user_id: parentId,
          title: 'Attendance updated',
          message: `${className || 'A student'} was marked ${attendanceStatus} for ${selectedDate}`,
          notification_type: 'attendance',
          related_entity_id: activeClassId,
          related_entity_type: 'class',
          priority: 'normal',
          send_email: false,
          send_sms: false,
        }))
      );
    } catch (notificationError) {
      console.warn('Could not create parent attendance notifications:', notificationError);
    }
  };

  const markAttendance = async (studentId: string, status: 'present' | 'absent' | 'late' | 'excused') => {
    const activeClass = selectedClass || classId;
    if (!activeClass || !user) return;

    try {
      await supabase
        .from('class_attendance')
        .upsert({
          class_id: activeClass,
          student_id: studentId,
          attendance_date: selectedDate,
          status,
          marked_by: user.id,
        }, {
          onConflict: 'class_id,student_id,attendance_date'
        });

      await notifyParentsOfAttendance(studentId, activeClass, status);
      
      setSuccess('Attendance marked ✓');
      setTimeout(() => setSuccess(''), 1500);
    } catch (err: any) {
      setError('Failed to mark attendance');
    }
  };

  const startOnlineClass = async () => {
    const activeClass = selectedClass || classId;
    if (!activeClass || !user) return;

    try {
      setLoading(true);
      const roomId = `room_${activeClass}_${Date.now()}`;

      const { data: session } = await supabase
        .from('class_sessions')
        .insert({
          class_id: activeClass,
          title: `${className || classes.find(c => c.id === activeClass)?.name} - Live Class`,
          scheduled_start: new Date().toISOString(),
          scheduled_end: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          status: 'live',
          created_by: user.id,
          room_id: roomId,
        })
        .select('id')
        .single();

      if (session) {
        const activeStudents = classStudents.filter(s => s.status === 'active');
        if (activeStudents.length > 0) {
          await supabase
            .from('class_session_participants')
            .insert(activeStudents.map(s => ({
              session_id: session.id,
              student_id: s.studentId,
              participation_status: 'invited',
            })));
        }
      }

      setSuccess('Online class started! Redirecting to chat...');
      setTimeout(() => {
        window.location.href = `/class/${activeClass}/chat?room=${roomId}`;
      }, 1500);
    } catch (err: any) {
      setError('Failed to start online class');
    } finally {
      setLoading(false);
    }
  };

  if (!user || profile?.role !== 'teacher') return null;

  const activeClass = selectedClass || classId;
  const activeClassName = className || classes.find(c => c.id === activeClass)?.name;

  // When called from Teacher dashboard with classId, show inline UI
  if (classId && !isStandalone) {
    return (
      <div className="space-y-4">
        {/* Messages */}
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm flex gap-2">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            {error}
          </div>
        )}
        {success && (
          <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">
            ✓ {success}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg text-sm font-medium hover:bg-blue-200 transition flex items-center gap-2"
          >
            <Plus size={16} />
            Add Students
          </button>
          <button
            onClick={startOnlineClass}
            disabled={loading || classStudents.filter(s => s.status === 'active').length === 0}
            className="px-4 py-2 bg-emerald-100 text-emerald-700 rounded-lg text-sm font-medium hover:bg-emerald-200 disabled:opacity-50 transition flex items-center gap-2"
          >
            <Play size={16} />
            Start Online Class
          </button>
        </div>

        {/* Attendance Date Picker */}
        <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg">
          <Calendar className="w-5 h-5 text-gray-600" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <span className="text-sm text-gray-600">Select date to mark attendance</span>
        </div>

        {/* Add Student Form */}
        {showAddForm && (
          <form onSubmit={handleSubmit} className="space-y-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-gray-900">Create Student Accounts</h3>
                <p className="text-sm text-gray-500">Add multiple students at once and optionally link each student to a parent email.</p>
              </div>
              <button
                type="button"
                onClick={handleAddStudentRow}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 transition"
              >
                <Plus size={16} /> Add row
              </button>
            </div>

            <div className="space-y-4">
              {studentRows.map((row, index) => (
                <div key={row.id} className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">Student {index + 1}</p>
                      <p className="text-xs text-gray-500">Enter the student and parent details for this row.</p>
                    </div>
                    {studentRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveStudentRow(row.id)}
                        className="text-sm font-medium text-red-600 hover:text-red-800"
                      >
                        Remove row
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Student Name *</label>
                      <input
                        type="text"
                        value={row.student_name}
                        onChange={(e) => handleStudentRowChange(row.id, 'student_name', e.target.value)}
                        placeholder="e.g., John Doe"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Student Email *</label>
                      <input
                        type="email"
                        value={row.student_email}
                        onChange={(e) => handleStudentRowChange(row.id, 'student_email', e.target.value)}
                        placeholder="student@school.com"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Temporary Password *</label>
                      <input
                        type="password"
                        value={row.student_password}
                        onChange={(e) => handleStudentRowChange(row.id, 'student_password', e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Parent Email</label>
                      <input
                        type="email"
                        value={row.parent_email}
                        onChange={(e) => handleStudentRowChange(row.id, 'parent_email', e.target.value)}
                        placeholder="parent@school.com"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                      />
                    </div>
                    <div className="lg:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Roll Number</label>
                      <input
                        type="text"
                        value={row.roll_number}
                        onChange={(e) => handleStudentRowChange(row.id, 'roll_number', e.target.value)}
                        placeholder="Optional"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs text-gray-600">Each created student can sign in with the email and temporary password you provide, then update their password from their dashboard.</p>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition disabled:opacity-50"
              >
                {loading ? 'Creating...' : 'Create Student Accounts'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-100 transition"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Students Table */}
        <div>
          <h3 className="font-semibold text-gray-900 mb-3">
            Students ({classStudents.filter(s => s.status === 'active').length})
          </h3>
          {classStudents.filter(s => s.status === 'active').length === 0 ? (
            <div className="text-center py-6 text-gray-500 bg-gray-50 rounded-lg border border-gray-200">
              <p className="mb-3">No students enrolled yet</p>
              <button
                onClick={() => setShowAddForm(true)}
                className="text-blue-600 hover:text-blue-700 font-medium text-sm"
              >
                Add the first student →
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr className="text-left text-gray-700 text-xs font-semibold">
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Parent</th>
                    <th className="py-3 px-4 text-center">✓</th>
                    <th className="py-3 px-4 text-center">✕</th>
                    <th className="py-3 px-4 text-center">L</th>
                    <th className="py-3 px-4 text-center">E</th>
                    <th className="py-3 px-4 text-center">Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {classStudents
                    .filter(s => s.status === 'active')
                    .map((student) => (
                      <tr key={student.id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                        <td className="py-3 px-4 font-medium text-gray-900">{student.full_name}</td>
                        <td className="py-3 px-4 text-gray-600 text-xs">{student.email}</td>
                        <td className="py-3 px-4 text-xs text-gray-700">
                          {student.parentLinked ? (
                            <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-1 font-medium text-emerald-700">
                              Linked{student.parentEmail ? `: ${student.parentEmail}` : ''}
                            </span>
                          ) : student.parentEmail ? (
                            <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-1 font-medium text-amber-700">
                              Pending: {student.parentEmail}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-1 font-medium text-gray-600">
                              No parent
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => markAttendance(student.studentId, 'present')}
                            className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200 inline-flex items-center justify-center transition text-sm font-medium"
                            title="Mark Present"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => markAttendance(student.studentId, 'absent')}
                            className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200 inline-flex items-center justify-center transition text-sm font-medium"
                            title="Mark Absent"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => markAttendance(student.studentId, 'late')}
                            className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 hover:bg-amber-200 inline-flex items-center justify-center transition text-sm font-medium"
                            title="Mark Late"
                          >
                            L
                          </button>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => markAttendance(student.studentId, 'excused')}
                            className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 inline-flex items-center justify-center transition text-sm font-medium"
                            title="Mark Excused"
                          >
                            E
                          </button>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => handleRemoveStudent(student.studentId)}
                            className="w-7 h-7 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 inline-flex items-center justify-center transition"
                            title="Remove Student"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Original modal UI for standalone mode
  if (!activeClass) {
    return (
      <button 
        disabled
        className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 text-gray-400 cursor-not-allowed"
      >
        <Users className="w-4 h-4 inline mr-2" />
        Select a class first
      </button>
    );
  }

  return (
    <div className="space-y-4">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 transition"
      >
        <Users className="w-4 h-4 inline mr-2" />
        Manage Students
      </button>

      {isOpen && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          {/* Same content as inline version */}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm flex gap-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              {error}
            </div>
          )}
          {success && (
            <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">
              ✓ {success}
            </div>
          )}

          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Select Class</label>
            <select
              value={activeClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
            >
              {classes.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} - {c.grade}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2 mb-4 flex-wrap">
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg text-sm font-medium hover:bg-blue-200 transition flex items-center gap-2"
            >
              <Plus size={16} />
              Add Students
            </button>
            <button
              onClick={startOnlineClass}
              disabled={loading || classStudents.filter(s => s.status === 'active').length === 0}
              className="px-4 py-2 bg-emerald-100 text-emerald-700 rounded-lg text-sm font-medium hover:bg-emerald-200 disabled:opacity-50 transition flex items-center gap-2"
            >
              <Play size={16} />
              Start Online Class
            </button>
          </div>

          <div className="mb-4 flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
            <Calendar className="w-5 h-5 text-gray-600" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {showAddForm && (
            <form onSubmit={handleSubmit} className="space-y-4 mb-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-semibold text-gray-900">Create Student Accounts</h3>
                  <p className="text-sm text-gray-500">Add multiple students at once and link each student to a parent email.</p>
                </div>
                <button
                  type="button"
                  onClick={handleAddStudentRow}
                  className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 transition"
                >
                  <Plus size={16} /> Add row
                </button>
              </div>

              <div className="space-y-4">
                {studentRows.map((row, index) => (
                  <div key={row.id} className="rounded-2xl border border-gray-200 bg-white p-4">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">Student {index + 1}</p>
                        <p className="text-xs text-gray-500">Fill in the student details for this row.</p>
                      </div>
                      {studentRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveStudentRow(row.id)}
                          className="text-sm font-medium text-red-600 hover:text-red-800"
                        >
                          Remove row
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Student Name *</label>
                        <input
                          type="text"
                          value={row.student_name}
                          onChange={(e) => handleStudentRowChange(row.id, 'student_name', e.target.value)}
                          placeholder="John Doe"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Student Email *</label>
                        <input
                          type="email"
                          value={row.student_email}
                          onChange={(e) => handleStudentRowChange(row.id, 'student_email', e.target.value)}
                          placeholder="student@school.com"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Temporary Password *</label>
                        <input
                          type="password"
                          value={row.student_password}
                          onChange={(e) => handleStudentRowChange(row.id, 'student_password', e.target.value)}
                          placeholder="At least 6 characters"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Parent Email</label>
                        <input
                          type="email"
                          value={row.parent_email}
                          onChange={(e) => handleStudentRowChange(row.id, 'parent_email', e.target.value)}
                          placeholder="parent@school.com"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                        />
                      </div>
                      <div className="lg:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Roll Number</label>
                        <input
                          type="text"
                          value={row.roll_number}
                          onChange={(e) => handleStudentRowChange(row.id, 'roll_number', e.target.value)}
                          placeholder="Optional"
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-xs text-gray-600">Each student can sign in with the email and temporary password you provide, then change it from their dashboard.</p>
              <div className="flex gap-2">
                <button type="submit" disabled={loading} className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition disabled:opacity-50">
                  {loading ? 'Creating...' : 'Create Student Accounts'}
                </button>
                <button type="button" onClick={() => setShowAddForm(false)} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-100 transition">
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr className="text-left text-gray-700 text-xs font-semibold">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Parent</th>
                  <th className="py-3 px-4 text-center">✓</th>
                  <th className="py-3 px-4 text-center">✕</th>
                  <th className="py-3 px-4 text-center">L</th>
                  <th className="py-3 px-4 text-center">E</th>
                  <th className="py-3 px-4 text-center">Remove</th>
                </tr>
              </thead>
              <tbody>
                {classStudents.filter(s => s.status === 'active').map((student) => (
                  <tr key={student.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 font-medium text-gray-900">{student.full_name}</td>
                    <td className="py-3 px-4 text-gray-600 text-xs">{student.email}</td>
                    <td className="py-3 px-4 text-xs text-gray-700">
                      {student.parentLinked ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-1 font-medium text-emerald-700">
                          Linked{student.parentEmail ? `: ${student.parentEmail}` : ''}
                        </span>
                      ) : student.parentEmail ? (
                        <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-1 font-medium text-amber-700">
                          Pending: {student.parentEmail}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-1 font-medium text-gray-600">
                          No parent
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button onClick={() => markAttendance(student.studentId, 'present')} className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200 inline-flex items-center justify-center transition">
                        <Check className="w-4 h-4" />
                      </button>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button onClick={() => markAttendance(student.studentId, 'absent')} className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200 inline-flex items-center justify-center transition">
                        <X className="w-4 h-4" />
                      </button>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button onClick={() => markAttendance(student.studentId, 'late')} className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 hover:bg-amber-200 inline-flex items-center justify-center transition">
                        L
                      </button>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button onClick={() => markAttendance(student.studentId, 'excused')} className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 inline-flex items-center justify-center transition">
                        E
                      </button>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button onClick={() => handleRemoveStudent(student.studentId)} className="w-7 h-7 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 inline-flex items-center justify-center transition">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button onClick={() => setIsOpen(false)} className="mt-4 px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition">
            Close
          </button>
        </div>
      )}
    </div>
  );
}