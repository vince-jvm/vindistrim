import React, { useState, useEffect } from 'react';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import { supabase } from '@vindi-edu/lib/supabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Check, X, Trash2, UserPlus, Calendar, AlertCircle, Play } from 'lucide-react';

interface StudentEnrollment {
  id: string;
  student_id: string;
  student_email: string;
  student_name: string;
  enrolled_date: string;
  status: string;
}

interface AttendanceRecord {
  student_id: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  marked_by: string;
}

interface ClassRegisterPanelProps {
  classId: string;
  className: string;
  schoolId: string;
}

export const ClassRegisterPanel: React.FC<ClassRegisterPanelProps> = ({ classId, className, schoolId }) => {
  const { user } = useAuth();
  const [students, setStudents] = useState<StudentEnrollment[]>([]);
  const [attendance, setAttendance] = useState<Map<string, AttendanceRecord>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [newStudentEmail, setNewStudentEmail] = useState('');

  useEffect(() => {
    loadStudents();
  }, [classId]);

  useEffect(() => {
    loadAttendance();
  }, [classId, selectedDate]);

  const loadStudents = async () => {
    try {
      setLoading(true);
      
      // Get enrollments
      const { data: enrollments, error: enrollErr } = await supabase
        .from('class_enrollments')
        .select('id, student_id, enrollment_date, status')
        .eq('class_id', classId)
        .eq('status', 'active');

      if (enrollErr) throw enrollErr;

      // Get student profiles
      const studentIds = (enrollments || []).map((e) => e.student_id);
      if (studentIds.length === 0) {
        setStudents([]);
        return;
      }

      const { data: profiles, error: profileErr } = await supabase
        .from('profiles')
        .select('id, email, full_name')
        .in('id', studentIds);

      if (profileErr) throw profileErr;

      const enrolledStudents: StudentEnrollment[] = (enrollments || []).map((enrollment) => {
        const profile = profiles?.find((p) => p.id === enrollment.student_id);
        return {
          id: enrollment.id,
          student_id: enrollment.student_id,
          student_email: profile?.email || '',
          student_name: profile?.full_name || 'Unknown Student',
          enrolled_date: enrollment.enrollment_date,
          status: enrollment.status,
        };
      });

      setStudents(enrolledStudents);
      setError(null);
    } catch (err) {
      console.error('Error loading students:', err);
      setError('Failed to load enrolled students');
    } finally {
      setLoading(false);
    }
  };

  const loadAttendance = async () => {
    try {
      const { data, error: err } = await supabase
        .from('class_attendance')
        .select('student_id, status, marked_by')
        .eq('class_id', classId)
        .eq('attendance_date', selectedDate);

      if (err) throw err;

      const attendanceMap = new Map<string, AttendanceRecord>();
      (data || []).forEach((record) => {
        attendanceMap.set(record.student_id, {
          student_id: record.student_id,
          status: record.status,
          marked_by: record.marked_by,
        });
      });

      setAttendance(attendanceMap);
    } catch (err) {
      console.error('Error loading attendance:', err);
    }
  };

  const markAttendance = async (studentId: string, status: 'present' | 'absent' | 'late' | 'excused') => {
    try {
      setLoading(true);

      // Check if record exists
      const { data: existing } = await supabase
        .from('class_attendance')
        .select('id')
        .eq('class_id', classId)
        .eq('student_id', studentId)
        .eq('attendance_date', selectedDate)
        .single();

      if (existing) {
        // Update
        const { error: err } = await supabase
          .from('class_attendance')
          .update({ status, updated_at: new Date().toISOString() })
          .eq('id', existing.id);

        if (err) throw err;
      } else {
        // Insert
        const { error: err } = await supabase
          .from('class_attendance')
          .insert({
            class_id: classId,
            student_id: studentId,
            attendance_date: selectedDate,
            status,
            marked_by: user?.id,
          });

        if (err) throw err;
      }

      await loadAttendance();
      setSuccess('Attendance marked successfully');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Error marking attendance:', err);
      setError('Failed to mark attendance');
    } finally {
      setLoading(false);
    }
  };

  const addStudent = async () => {
    if (!newStudentEmail.trim()) {
      setError('Please enter an email address');
      return;
    }

    try {
      setLoading(true);

      // Find user by email
      const { data: profile, error: searchErr } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', newStudentEmail)
        .single();

      if (searchErr || !profile) {
        setError('Student with this email not found. Please ensure they have signed up first.');
        return;
      }

      // Check if already enrolled
      const { data: existing } = await supabase
        .from('class_enrollments')
        .select('id')
        .eq('class_id', classId)
        .eq('student_id', profile.id)
        .single();

      if (existing) {
        setError('Student is already enrolled in this class');
        return;
      }

      // Add enrollment
      const { error: enrollErr } = await supabase
        .from('class_enrollments')
        .insert({
          class_id: classId,
          student_id: profile.id,
          enrolled_by: user?.id,
          status: 'active',
        });

      if (enrollErr) throw enrollErr;

      setNewStudentEmail('');
      setShowAddStudentModal(false);
      await loadStudents();
      setSuccess('Student added successfully');
      setTimeout(() => setSuccess(null), 3000);
      setError(null);
    } catch (err) {
      console.error('Error adding student:', err);
      setError('Failed to add student');
    } finally {
      setLoading(false);
    }
  };

  const removeStudent = async (studentId: string) => {
    if (!window.confirm('Are you sure you want to remove this student from the class?')) return;

    try {
      const { error } = await supabase
        .from('class_enrollments')
        .update({ status: 'inactive', updated_at: new Date().toISOString() })
        .eq('class_id', classId)
        .eq('student_id', studentId);

      if (error) throw error;

      await loadStudents();
      setSuccess('Student removed successfully');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Error removing student:', err);
      setError('Failed to remove student');
    }
  };

  const startOnlineClass = async () => {
    try {
      setLoading(true);

      // Create class session
      const { data: session, error: err } = await supabase
        .from('class_sessions')
        .insert({
          class_id: classId,
          title: `${className} - ${new Date().toLocaleDateString()}`,
          description: 'Live online class',
          scheduled_start: new Date().toISOString(),
          scheduled_end: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          status: 'live',
          created_by: user?.id,
          room_id: `class-${classId}-${Date.now()}`,
        })
        .select()
        .single();

      if (err) throw err;

      // Redirect to class session (will need to implement chat component)
      window.location.href = `/class/${classId}/session/${session?.id}`;
    } catch (err) {
      console.error('Error starting class:', err);
      setError('Failed to start online class');
    } finally {
      setLoading(false);
    }
  };

  const getStudentAttendance = (studentId: string) => attendance.get(studentId);

  return (
    <div className="w-full space-y-6 p-6 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h3 className="text-2xl font-bold text-gray-900">📚 Class Register</h3>
          <p className="text-gray-600 mt-1">{className} • {students.length} students enrolled</p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() => setShowAddStudentModal(true)}
            className="bg-green-600 hover:bg-green-700"
            disabled={loading}
          >
            <UserPlus className="w-4 h-4 mr-2" />
            Add Student
          </Button>
          <Button
            onClick={startOnlineClass}
            className="bg-purple-600 hover:bg-purple-700"
            disabled={loading}
          >
            <Play className="w-4 h-4 mr-2" />
            Start Class
          </Button>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex gap-2">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
          <p className="text-red-800">{error}</p>
        </div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex gap-2">
          <Check className="w-5 h-5 text-green-600 flex-shrink-0" />
          <p className="text-green-800">{success}</p>
        </div>
      )}

      {/* Date Selector */}
      <div className="flex items-center gap-4 bg-white p-4 rounded-lg border border-gray-200">
        <Calendar className="w-5 h-5 text-gray-700" />
        <label className="font-medium text-gray-700">Attendance Date:</label>
        <Input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="w-48 border-gray-300"
        />
      </div>

      {/* Attendance Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 bg-gray-50 border-b border-gray-200">
          <h4 className="font-semibold text-gray-900">Attendance for {selectedDate}</h4>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Student</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Email</th>
                <th className="px-6 py-3 text-center text-sm font-semibold text-gray-900">Present</th>
                <th className="px-6 py-3 text-center text-sm font-semibold text-gray-900">Absent</th>
                <th className="px-6 py-3 text-center text-sm font-semibold text-gray-900">Late</th>
                <th className="px-6 py-3 text-center text-sm font-semibold text-gray-900">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                    Loading...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                    No students enrolled. Add a student to begin.
                  </td>
                </tr>
              ) : (
                students.map((student) => {
                  const att = getStudentAttendance(student.student_id);
                  return (
                    <tr key={student.student_id} className="border-b border-gray-200 hover:bg-gray-50">
                      <td className="px-6 py-4 font-medium text-gray-900">{student.student_name}</td>
                      <td className="px-6 py-4 text-gray-600 text-sm">{student.student_email}</td>
                      <td className="px-6 py-4 text-center">
                        <button
                          onClick={() => markAttendance(student.student_id, 'present')}
                          className={`px-3 py-1 rounded font-medium transition-all ${
                            att?.status === 'present'
                              ? 'bg-green-600 text-white'
                              : 'bg-gray-200 text-gray-700 hover:bg-green-100'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <button
                          onClick={() => markAttendance(student.student_id, 'absent')}
                          className={`px-3 py-1 rounded font-medium transition-all ${
                            att?.status === 'absent'
                              ? 'bg-red-600 text-white'
                              : 'bg-gray-200 text-gray-700 hover:bg-red-100'
                          }`}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <button
                          onClick={() => markAttendance(student.student_id, 'late')}
                          className={`px-3 py-1 rounded font-medium transition-all ${
                            att?.status === 'late'
                              ? 'bg-yellow-600 text-white'
                              : 'bg-gray-200 text-gray-700 hover:bg-yellow-100'
                          }`}
                        >
                          L
                        </button>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <button
                          onClick={() => removeStudent(student.student_id)}
                          className="text-red-600 hover:text-red-900 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Student Modal */}
      <Dialog open={showAddStudentModal} onOpenChange={setShowAddStudentModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Student to {className}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Student Email</label>
              <Input
                type="email"
                placeholder="student@example.com"
                value={newStudentEmail}
                onChange={(e) => setNewStudentEmail(e.target.value)}
                disabled={loading}
              />
              <p className="text-xs text-gray-500 mt-2">Student must already be registered in the system</p>
            </div>
            <div className="flex gap-3">
              <Button
                onClick={addStudent}
                disabled={loading || !newStudentEmail.trim()}
                className="flex-1 bg-green-600 hover:bg-green-700"
              >
                {loading ? 'Adding...' : 'Add Student'}
              </Button>
              <Button onClick={() => setShowAddStudentModal(false)} variant="outline" className="flex-1">
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ClassRegisterPanel;
