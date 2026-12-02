import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Plus, X, Loader2, CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { encodeClassMetadata } from '../lib/classUtils';

interface ClassCreationPanelProps {
  onClassCreated?: () => void;
}

interface SchoolTeacherOption {
  id: string;
  full_name: string;
  email: string;
}

export default function ClassCreationPanel({ onClassCreated }: ClassCreationPanelProps) {
  const { profile, school } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [className, setClassName] = useState('');
  const [grade, setGrade] = useState('');
  const [subjects, setSubjects] = useState('');
  const [classType, setClassType] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [room, setRoom] = useState('');
  const [shortName, setShortName] = useState('');
  const [maxStudents, setMaxStudents] = useState('50');
  const [teachers, setTeachers] = useState<SchoolTeacherOption[]>([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [createdClasses, setCreatedClasses] = useState<any[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    const loadTeachers = async () => {
      const schoolId = school?.id || profile?.school_id;
      if (!schoolId) {
        setTeachers([]);
        return;
      }

      setTeachersLoading(true);
      const { data, error: teacherError } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .eq('school_id', schoolId)
        .eq('role', 'teacher')
        .order('full_name');

      if (!active) return;
      setTeachersLoading(false);
      if (teacherError) {
        setError(`Unable to load school teachers: ${teacherError.message}`);
        setTeachers([]);
        return;
      }
      setTeachers(data || []);
    };

    void loadTeachers();
    return () => { active = false; };
  }, [isOpen, profile?.school_id, school?.id]);

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      // First try to get school_id from profile
      let schoolId = school?.id || profile?.school_id;

      // If not found, reload profile and try again
      if (!schoolId && profile?.id) {
        const { data: freshProfile, error: profileError } = await supabase
          .from('profiles')
          .select('school_id, school_name')
          .eq('id', profile.id)
          .single();

        if (!profileError && freshProfile?.school_id) {
          schoolId = freshProfile.school_id;
        } else if (!profileError && freshProfile?.school_name) {
          // Fallback: lookup by school name
          const { data: schoolData, error: schoolError } = await supabase
            .from('schools')
            .select('id')
            .eq('name', freshProfile.school_name)
            .single();

          if (!schoolError && schoolData) {
            schoolId = schoolData.id;
          }
        }
      }

      // Final fallback: try lookup by school_name from original profile
      if (!schoolId && profile?.school_name) {
        const { data: schoolData, error: schoolError } = await supabase
          .from('schools')
          .select('id')
          .eq('name', profile.school_name)
          .single();

        if (!schoolError && schoolData) {
          schoolId = schoolData.id;
        }
      }

      // Additional fallbacks: check school_admins and schools owned by the user
      if (!schoolId && profile?.id) {
        const { data: adminRow } = await supabase
          .from('school_admins')
          .select('school_id')
          .eq('user_id', profile.id)
          .limit(1)
          .maybeSingle();

        if (adminRow && adminRow.school_id) {
          schoolId = adminRow.school_id;
        }

        if (!schoolId) {
          const { data: ownedSchool } = await supabase
            .from('schools')
            .select('id')
            .eq('owner_user_id', profile.id)
            .limit(1)
            .maybeSingle();

          if (ownedSchool && ownedSchool.id) {
            schoolId = ownedSchool.id;
          }
        }

        // If we discovered a school id, update the profile to avoid future lookups
        if (schoolId && profile?.school_id !== schoolId) {
          await supabase.from('profiles').update({ school_id: schoolId }).eq('id', profile.id);
        }
      }

      if (!schoolId) {
        throw new Error('School information not found. Please ensure your school is set up and try again.');
      }

      if (!selectedTeacherId) {
        throw new Error('Select a teacher from this school before creating the class.');
      }

      const { data: teacher, error: teacherError } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', selectedTeacherId)
        .eq('school_id', schoolId)
        .eq('role', 'teacher')
        .maybeSingle();

      if (teacherError) throw teacherError;
      if (!teacher) throw new Error('The selected teacher is no longer assigned to this school. Refresh and select a current teacher.');

      const subjectsArray = subjects
        .split(',')
        .map(s => s.trim())
        .filter(s => s.length > 0);

      const description = encodeClassMetadata({
        grade,
        subjects: subjectsArray,
        maxStudents: parseInt(maxStudents) || undefined,
        classType: classType.trim() || undefined,
        academicYear: academicYear.trim() || undefined,
        room: room.trim() || undefined,
        shortName: shortName.trim() || undefined,
      });

      const { data, error: classError } = await supabase
        .from('classes')
        .insert({
          school_id: schoolId,
          name: className,
          description,
          teacher_id: teacher.id,
          status: 'active',
        })
        .select('id, name, description');

      if (classError) throw classError;

      setSuccess(`Class "${className}" created successfully!`);
      setCreatedClasses([...createdClasses, { name: className, grade, subjects: subjectsArray }]);
      setClassName('');
      setGrade('');
      setSubjects('');
      setClassType('');
      setAcademicYear('');
      setRoom('');
      setShortName('');
      setMaxStudents('50');
      setSelectedTeacherId('');

      if (onClassCreated) onClassCreated();

      setTimeout(() => {
        setSuccess('');
        setIsOpen(false);
      }, 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to create class');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="bg-blue-600 text-white px-4 py-2.5 rounded-xl font-medium text-sm flex items-center gap-2 hover:bg-blue-700 transition"
      >
        <Plus className="w-4 h-4" /> Create Class
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl my-8">
        <div className="bg-gradient-to-r from-purple-600 to-indigo-600 p-6 rounded-t-2xl text-white flex items-center justify-between">
          <h2 className="text-xl font-bold">Create New Class</h2>
          <button
            onClick={() => setIsOpen(false)}
            className="text-white/80 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleCreateClass} className="p-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700">Class Name</label>
            <input
              type="text"
              required
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="e.g., Grade 5 Blue"
              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-gray-700">Grade/Level</label>
            <input
              type="text"
              required
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              placeholder="e.g., Grade 5"
              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-gray-700">Assign Teacher *</label>
            <select
              required
              value={selectedTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              disabled={teachersLoading || teachers.length === 0}
              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none disabled:bg-gray-100"
            >
              <option value="">{teachersLoading ? 'Loading teachers...' : 'Select a teacher'}</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>{teacher.full_name} ({teacher.email})</option>
              ))}
            </select>
            {teachers.length === 0 && !teachersLoading && (
              <p className="mt-1 text-xs text-amber-700">Add a teacher to this school before creating a class.</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700">Class Type</label>
              <input
                type="text"
                value={classType}
                onChange={(e) => setClassType(e.target.value)}
                placeholder="e.g., Morning"
                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Academic Year</label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="e.g., 2026/27"
                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700">Room / Section</label>
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="e.g., A1"
                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Short Name</label>
              <input
                type="text"
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                placeholder="e.g., G5B"
                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium text-gray-700">Subjects (comma-separated)</label>
            <input
              type="text"
              value={subjects}
              onChange={(e) => setSubjects(e.target.value)}
              placeholder="e.g., Mathematics, English, Science"
              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-gray-700">Max Students</label>
            <input
              type="number"
              value={maxStudents}
              onChange={(e) => setMaxStudents(e.target.value)}
              min="1"
              max="100"
              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:ring-2 focus:ring-purple-500 outline-none"
            />
          </div>

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {success && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg px-3 py-2 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white py-3 rounded-lg font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            Create Class
          </button>

          {createdClasses.length > 0 && (
            <div className="mt-6 pt-6 border-t border-gray-200">
              <h3 className="font-semibold text-gray-900 mb-3 text-sm">Created Classes</h3>
              <div className="space-y-2">
                {createdClasses.map((cls, idx) => (
                  <div key={idx} className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg text-sm">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-gray-700 font-medium truncate">{cls.name}</p>
                      <p className="text-xs text-gray-500">{cls.grade}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
