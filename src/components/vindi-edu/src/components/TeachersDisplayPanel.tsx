import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { teachersAPI } from '@vindi-edu/services/schoolAPI';
import { Users, Mail, Phone, Plus } from 'lucide-react';
import TeacherManagementPanel from './TeacherManagementPanel';

interface Teacher {
  id: string;
  full_name: string;
  email: string;
  phone?: string;
  avatar_url?: string;
}

export default function TeachersDisplayPanel() {
  const { school } = useAuth();
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showManageModal, setShowManageModal] = useState(false);

  useEffect(() => {
    if (school?.id) {
      loadTeachers();
    }
  }, [school?.id]);

  const loadTeachers = async () => {
    if (!school?.id) return;
    try {
      setLoading(true);
      setError('');
      const { data, error: err } = await teachersAPI.getSchoolTeachers(school.id);
      if (err) {
        setError(err);
        return;
      }
      setTeachers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load teachers');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            👨‍🏫 TEACHERS
          </h3>
          <div className="h-1 w-12 bg-gradient-to-r from-emerald-500 to-emerald-300 rounded mt-2"></div>
        </div>
        <button
          onClick={() => setShowManageModal(true)}
          className="px-3 py-2 bg-emerald-100 text-emerald-700 rounded-lg font-medium hover:bg-emerald-200 transition flex items-center gap-2 text-sm"
        >
          <Plus size={16} />
          Add Teacher
        </button>
      </div>

      {showManageModal && (
        <TeacherManagementPanel 
          onClose={() => {
            setShowManageModal(false);
            loadTeachers();
          }} 
        />
      )}

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm mb-4">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-8 text-gray-500">Loading teachers...</div>
      ) : teachers.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <Users size={32} className="mx-auto mb-2 opacity-50" />
          <p>No teachers assigned yet</p>
        </div>
      ) : (
        <div className="space-y-3 max-h-[400px] overflow-y-auto">
          {teachers.map(teacher => (
            <div
              key={teacher.id}
              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition"
            >
              <div className="flex items-center gap-3 flex-1">
                {teacher.avatar_url ? (
                  <img
                    src={teacher.avatar_url}
                    alt={teacher.full_name}
                    className="w-10 h-10 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center">
                    <span className="text-emerald-700 font-semibold text-sm">
                      {teacher.full_name?.charAt(0).toUpperCase()}
                    </span>
                  </div>
                )}
                <div className="flex-1">
                  <p className="font-semibold text-gray-900">{teacher.full_name}</p>
                  <div className="flex items-center gap-4 text-xs text-gray-500 mt-1">
                    {teacher.email && (
                      <div className="flex items-center gap-1">
                        <Mail size={12} />
                        {teacher.email}
                      </div>
                    )}
                    {teacher.phone && (
                      <div className="flex items-center gap-1">
                        <Phone size={12} />
                        {teacher.phone}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
