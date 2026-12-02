import React, { useState, useEffect } from 'react';
import { X, Users, Calendar, BookOpen, Plus, Trash2 } from 'lucide-react';
import { enrollmentsAPI, attendanceAPI, materialsAPI } from '@vindi-edu/services/schoolAPI';

interface ClassMetadataInfo {
  grade?: string;
  subjects?: string[];
  room?: string;
  shortName?: string;
  classType?: string;
  academicYear?: string;
  maxStudents?: number;
}

interface ClassDetailDialogProps {
  classId: string;
  className: string;
  teacherId?: string;
  metadata?: ClassMetadataInfo;
  onClose: () => void;
}

interface Student {
  id: string;
  full_name: string;
  email: string;
  phone?: string;
}

interface AttendanceRecord {
  id: string;
  student_id: string;
  attendance_date: string;
  status: 'present' | 'absent' | 'late';
}

interface Material {
  id: string;
  title: string;
  description?: string;
  material_type: string;
  file_url?: string;
  uploaded_at: string;
}

export default function ClassDetailDialog({
  classId,
  className,
  teacherId,
  metadata,
  onClose,
}: ClassDetailDialogProps) {
  const [tab, setTab] = useState<'students' | 'attendance' | 'materials'>('students');
  const [students, setStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [attendanceStatus, setAttendanceStatus] = useState<Record<string, 'present' | 'absent' | 'late'>>({});

  useEffect(() => {
    loadStudents();
    loadMaterials();
  }, [classId]);

  useEffect(() => {
    if (tab === 'attendance') {
      loadAttendance();
    }
  }, [tab, selectedDate]);

  const loadStudents = async () => {
    try {
      setLoading(true);
      const { data, error: err } = await enrollmentsAPI.getClassStudents(classId);
      if (err) {
        setError(err);
        return;
      }
      setStudents(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load students');
    } finally {
      setLoading(false);
    }
  };

  const loadAttendance = async () => {
    try {
      const { data, error: err } = await attendanceAPI.getClassAttendance(classId, selectedDate);
      if (err) {
        setError(err);
        return;
      }
      setAttendance(data);

      // Initialize attendance status
      const status: Record<string, 'present' | 'absent' | 'late'> = {};
      students.forEach(student => {
        const record = data.find(a => a.student_id === student.id);
        status[student.id] = record?.status || 'present';
      });
      setAttendanceStatus(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load attendance');
    }
  };

  const loadMaterials = async () => {
    try {
      const { data, error: err } = await materialsAPI.getClassMaterials(classId);
      if (err) {
        setError(err);
        return;
      }
      setMaterials(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load materials');
    }
  };

  const handleMarkAttendance = async () => {
    try {
      const records = students.map(student => ({
        class_id: classId,
        student_id: student.id,
        attendance_date: selectedDate,
        status: attendanceStatus[student.id] || 'present',
      }));

      const { error: err } = await attendanceAPI.markAttendance(records);
      if (err) {
        setError(err);
        return;
      }

      setError('');
      alert('Attendance marked successfully!');
      loadAttendance();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark attendance');
    }
  };

  const handleDeleteMaterial = async (materialId: string) => {
    if (!confirm('Are you sure you want to delete this material?')) return;

    try {
      const { error: err } = await materialsAPI.deleteMaterial(materialId);
      if (err) {
        setError(err);
        return;
      }

      loadMaterials();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete material');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">{className}</h2>
              <div className="flex flex-wrap gap-2 mt-2 text-sm">
                {metadata?.shortName && <span className="rounded-full bg-gray-100 px-2 py-1 text-gray-700">Short name: {metadata.shortName}</span>}
                {metadata?.grade && <span className="rounded-full bg-emerald-100 px-2 py-1 text-emerald-700">Grade: {metadata.grade}</span>}
                {metadata?.room && <span className="rounded-full bg-blue-100 px-2 py-1 text-blue-700">Room: {metadata.room}</span>}
                {metadata?.subjects?.length ? <span className="rounded-full bg-amber-100 px-2 py-1 text-amber-700">Subjects: {metadata.subjects.join(', ')}</span> : null}
              </div>
              <p className="text-gray-500 text-sm mt-1">Class Management</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
          >
            <X size={20} className="text-gray-500" />
          </button>
        </div>

        {/* Error Message */}
        {error && (
          <div className="px-6 py-3 bg-red-50 border-b border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-2 px-6 pt-4 border-b border-gray-200 overflow-x-auto">
          {[
            { id: 'students', label: 'Students', icon: Users },
            { id: 'attendance', label: 'Attendance', icon: Calendar },
            { id: 'materials', label: 'Materials', icon: BookOpen },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id as any)}
              className={`px-4 py-2 font-medium flex items-center gap-2 border-b-2 transition whitespace-nowrap ${
                tab === id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading && (
            <div className="text-center py-8 text-gray-500">Loading...</div>
          )}

          {/* Students Tab */}
          {tab === 'students' && !loading && (
            <div className="space-y-3">
              {students.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Users size={32} className="mx-auto mb-2 opacity-50" />
                  <p>No students enrolled in this class</p>
                </div>
              ) : (
                students.map(student => (
                  <div
                    key={student.id}
                    className="p-4 bg-gray-50 rounded-lg border border-gray-200 hover:border-blue-300 transition"
                  >
                    <p className="font-semibold text-gray-900">{student.full_name}</p>
                    <p className="text-sm text-gray-500">{student.email}</p>
                    {student.phone && (
                      <p className="text-sm text-gray-500">{student.phone}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* Attendance Tab */}
          {tab === 'attendance' && !loading && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select Date
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                />
              </div>

              <div className="space-y-2">
                {students.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    No students to mark attendance
                  </div>
                ) : (
                  students.map(student => (
                    <div
                      key={student.id}
                      className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                    >
                      <p className="font-medium text-gray-900">{student.full_name}</p>
                      <select
                        value={attendanceStatus[student.id] || 'present'}
                        onChange={(e) =>
                          setAttendanceStatus(prev => ({
                            ...prev,
                            [student.id]: e.target.value as any,
                          }))
                        }
                        className="px-3 py-1 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                      >
                        <option value="present">Present</option>
                        <option value="absent">Absent</option>
                        <option value="late">Late</option>
                      </select>
                    </div>
                  ))
                )}
              </div>

              {students.length > 0 && (
                <button
                  onClick={handleMarkAttendance}
                  className="w-full mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition"
                >
                  Save Attendance
                </button>
              )}
            </div>
          )}

          {/* Materials Tab */}
          {tab === 'materials' && !loading && (
            <div className="space-y-3">
              <button
                onClick={() => {
                  const title = prompt('Enter material title:');
                  if (title) {
                    const type = prompt('Enter material type (e.g., PDF, Video, Document):') || 'Document';
                    materialsAPI.uploadMaterial(classId, {
                      title,
                      material_type: type,
                    }).then(() => loadMaterials());
                  }
                }}
                className="w-full px-4 py-2 border-2 border-dashed border-blue-300 text-blue-600 rounded-lg font-medium hover:bg-blue-50 transition flex items-center justify-center gap-2"
              >
                <Plus size={18} />
                Add Material
              </button>

              {materials.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <BookOpen size={32} className="mx-auto mb-2 opacity-50" />
                  <p>No materials uploaded yet</p>
                </div>
              ) : (
                materials.map(material => (
                  <div
                    key={material.id}
                    className="p-4 bg-gray-50 rounded-lg border border-gray-200 hover:border-blue-300 transition"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <p className="font-semibold text-gray-900">{material.title}</p>
                        <p className="text-sm text-gray-500 mt-1">
                          Type: {material.material_type}
                        </p>
                        {material.description && (
                          <p className="text-sm text-gray-600 mt-2">{material.description}</p>
                        )}
                        <p className="text-xs text-gray-400 mt-2">
                          Uploaded: {new Date(material.uploaded_at).toLocaleDateString()}
                        </p>
                      </div>
                      <button
                        onClick={() => handleDeleteMaterial(material.id)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition ml-2"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-gray-200 p-6 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
