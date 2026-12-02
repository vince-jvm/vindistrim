import React, { useState, useEffect } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import { X, Users, BookOpen, FileText, ClipboardCheck } from 'lucide-react';
import StudyMaterialPanel from './StudyMaterialPanel';

interface Student {
  id: string;
  full_name: string;
  email: string;
}

interface ClassDetailProps {
  classId: string;
  className: string;
  grade: string;
  subjects: string[];
  onClose: () => void;
  initialTab?: 'students' | 'materials' | 'attendance';
}

export default function ClassDetail({ classId, className, grade, subjects, onClose, initialTab }: ClassDetailProps) {
  const { profile } = useAuth();
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'students' | 'materials' | 'attendance'>(initialTab || 'students');

  useEffect(() => {
    loadClassData();
  }, [classId]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, classId]);

  const loadClassData = async () => {
    try {
      setLoading(true);
      
      // Load students in this class
      const { data: enrollments, error: err } = await supabase
        .from('class_enrollments')
        .select('student_id, profiles:student_id(id, full_name, email)')
        .eq('class_id', classId)
        .eq('status', 'active');

      if (err) throw err;

      const studentList = enrollments?.map(e => {
        const prof = e.profiles as any;
        return {
          id: prof.id,
          full_name: prof.full_name,
          email: prof.email,
        };
      }) || [];

      setStudents(studentList);
    } catch (err) {
      console.error('Error loading class data:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl my-8">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-600 p-6 rounded-t-2xl text-white flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">{className}</h2>
            <p className="text-emerald-100">{grade} • {subjects.join(', ')}</p>
          </div>
          <button onClick={onClose} className="text-white/80 hover:text-white">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-4 px-6 pt-4 border-b border-gray-200">
          {[
            { id: 'students', label: 'Students', icon: Users },
            { id: 'materials', label: 'Study Materials', icon: FileText },
            { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-3 font-medium text-sm flex items-center gap-2 border-b-2 transition ${
                activeTab === tab.id
                  ? 'border-emerald-600 text-emerald-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="p-6">
          {activeTab === 'students' && (
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Users className="w-5 h-5 text-emerald-600" />
                <h3 className="font-semibold text-gray-900">Class Students ({students.length})</h3>
              </div>
              {loading ? (
                <div className="text-center py-8 text-gray-500">Loading students...</div>
              ) : students.length > 0 ? (
                <div className="space-y-2">
                  {students.map(student => (
                    <div key={student.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition">
                      <div>
                        <p className="font-medium text-gray-900">{student.full_name}</p>
                        <p className="text-sm text-gray-500">{student.email}</p>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center text-white font-semibold">
                        {student.full_name.charAt(0).toUpperCase()}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500">No students enrolled yet</div>
              )}
            </div>
          )}

          {activeTab === 'materials' && (
            <StudyMaterialPanel
              classId={classId}
              className={className}
              isTeacher={profile?.role === 'teacher'}
            />
          )}

          {activeTab === 'attendance' && (
            <div>
              <div className="flex items-center gap-2 mb-4">
                <ClipboardCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="font-semibold text-gray-900">Mark Attendance</h3>
              </div>
              <div className="text-center py-8 text-gray-500">
                <p>Use the "Daily Register" tab on the main portal to mark attendance for this class.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
