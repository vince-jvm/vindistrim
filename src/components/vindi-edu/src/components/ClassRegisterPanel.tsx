import React, { useState, useEffect } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import { ClipboardCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { getClassGrade } from '../lib/classUtils';

interface Class {
  id: string;
  name: string;
  grade: string;
}

interface ClassStudent {
  student_id: string;
  full_name: string;
  email: string;
  status: 'present' | 'absent' | 'late' | 'excused';
}

type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export default function ClassRegisterPanel() {
  const { user, profile } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [classes, setClasses] = useState<Class[]>([]);
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [students, setStudents] = useState<ClassStudent[]>([]);
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>({});
  const [saving, setSaving] = useState(false);

  if (!user || profile?.role !== 'teacher') return null;

  useEffect(() => {
    if (isOpen) {
      loadClasses();
    }
  }, [isOpen]);

  useEffect(() => {
    if (selectedClass && selectedDate) {
      loadStudentsAndAttendance();
    }
  }, [selectedClass, selectedDate]);

  const loadClasses = async () => {
    try {
      const { data: directTeacherClasses } = await supabase
        .from('classes')
        .select('id, name, description')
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
            .select('id, name, description')
            .in('school_teacher_id', schoolTeacherIds);

          assignedClasses = [...assignedClasses, ...(schoolTeacherClasses || [])];
        }
      }

      const uniqueClasses = assignedClasses.filter((cls, index, arr) => arr.findIndex(item => item.id === cls.id) === index);

      setClasses((uniqueClasses || []).map((cls: any) => ({
        id: cls.id,
        name: cls.name,
        grade: getClassGrade(cls.description),
      })));
      if (uniqueClasses.length > 0) {
        setSelectedClass(uniqueClasses[0].id);
      }
    } catch (err) {
      console.error('Error loading classes:', err);
    }
  };

  const loadStudentsAndAttendance = async () => {
    try {
      // Load enrolled students
      const { data: enrollments } = await supabase
        .from('class_enrollments')
        .select(`
          student_id,
          profiles:student_id(id, full_name, email)
        `)
        .eq('class_id', selectedClass)
        .eq('status', 'active');

      const studentList = enrollments?.map(e => ({
        student_id: (e.profiles as any).id,
        full_name: (e.profiles as any).full_name,
        email: (e.profiles as any).email,
        status: 'present' as AttendanceStatus,
      })) || [];

      setStudents(studentList);

      // Load existing attendance records for this date
      const { data: attendanceRecords } = await supabase
        .from('attendance')
        .select('student_id, status')
        .eq('class_id', selectedClass)
        .eq('attendance_date', selectedDate);

      const attendanceMap: Record<string, AttendanceStatus> = {};
      attendanceRecords?.forEach(record => {
        attendanceMap[record.student_id] = record.status;
      });

      // Set attendance - use existing records if available, otherwise default to present
      const initialAttendance: Record<string, AttendanceStatus> = {};
      studentList.forEach(student => {
        initialAttendance[student.student_id] = attendanceMap[student.student_id] || 'present';
      });

      setAttendance(initialAttendance);
    } catch (err) {
      console.error('Error loading students:', err);
      setError('Failed to load students');
    }
  };

  const handleStatusChange = (studentId: string, status: AttendanceStatus) => {
    setAttendance(prev => ({ ...prev, [studentId]: status }));
  };

  const handleSaveAttendance = async () => {
    if (!selectedClass || !selectedDate) {
      setError('Please select a class and date');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      // Delete existing records for this date
      await supabase
        .from('attendance')
        .delete()
        .eq('class_id', selectedClass)
        .eq('attendance_date', selectedDate);

      // Insert new attendance records
      const records = students.map(student => ({
        class_id: selectedClass,
        student_id: student.student_id,
        attendance_date: selectedDate,
        status: attendance[student.student_id] || 'present',
        marked_by: user.id,
        created_at: new Date().toISOString(),
      }));

      const { error: insertError } = await supabase
        .from('attendance')
        .insert(records);

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setSuccess('Attendance marked successfully!');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error saving attendance');
    } finally {
      setSaving(false);
    }
  };

  if (classes.length === 0) {
    return null;
  }

  const presentCount = Object.values(attendance).filter(s => s === 'present').length;
  const totalCount = students.length;

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="px-4 py-2 bg-amber-100 text-amber-700 rounded-lg font-medium hover:bg-amber-200 transition flex items-center gap-2"
      >
        <ClipboardCheck size={18} />
        Class Register
      </button>

      {isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-3 mb-6">
              <ClipboardCheck className="text-amber-600" size={28} />
              <h2 className="text-2xl font-bold text-gray-900">Daily Attendance Register</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Class</label>
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent outline-none"
                >
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} - {c.grade}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Date</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent outline-none"
                />
              </div>

              <div className="flex items-end">
                <div className="w-full p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <p className="text-sm text-amber-700 font-medium">
                    Present: {presentCount}/{totalCount}
                  </p>
                </div>
              </div>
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

            <div className="overflow-x-auto mb-6">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-600 border-b border-gray-200">
                    <th className="py-3 px-4 font-semibold">Student Name</th>
                    <th className="py-3 px-4 font-semibold">Email</th>
                    <th className="py-3 px-4 font-semibold text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-gray-500">
                        No students registered in this class
                      </td>
                    </tr>
                  ) : (
                    students.map(student => (
                      <tr
                        key={student.student_id}
                        className="border-b border-gray-100 hover:bg-gray-50 transition"
                      >
                        <td className="py-3 px-4">
                          <p className="font-medium text-gray-900">{student.full_name}</p>
                        </td>
                        <td className="py-3 px-4 text-gray-600">{student.email}</td>
                        <td className="py-3 px-4">
                          <div className="flex justify-center">
                            <select
                              value={attendance[student.student_id] || 'present'}
                              onChange={(e) => handleStatusChange(student.student_id, e.target.value as AttendanceStatus)}
                              className={`px-3 py-1.5 rounded-lg border font-medium outline-none transition ${
                                attendance[student.student_id] === 'present'
                                  ? 'bg-green-50 border-green-300 text-green-700'
                                  : attendance[student.student_id] === 'absent'
                                  ? 'bg-red-50 border-red-300 text-red-700'
                                  : attendance[student.student_id] === 'late'
                                  ? 'bg-yellow-50 border-yellow-300 text-yellow-700'
                                  : 'bg-blue-50 border-blue-300 text-blue-700'
                              }`}
                            >
                              <option value="present">Present</option>
                              <option value="absent">Absent</option>
                              <option value="late">Late</option>
                              <option value="excused">Excused</option>
                            </select>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex gap-3 pt-4 border-t border-gray-200">
              <button
                onClick={() => setIsOpen(false)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveAttendance}
                disabled={saving || students.length === 0}
                className="flex-1 px-4 py-2 bg-amber-600 text-white rounded-lg font-medium hover:bg-amber-700 transition disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Attendance'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
