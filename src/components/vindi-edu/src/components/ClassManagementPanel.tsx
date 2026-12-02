import React, { useState, useEffect } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import { BookOpen, Plus, X, Trash2, Edit2, Loader2, CheckCircle2, AlertCircle, Tv } from 'lucide-react';
import { encodeClassMetadata, getClassGrade, getClassSubjects } from '../lib/classUtils';

interface Class {
  id: string;
  name: string;
  grade: string;
  teacher_id: string;
  teacher_name?: string;
  max_students: number;
  subjects: string[];
  student_count?: number;
  created_at: string;
}

interface Teacher {
  id: string;
  full_name: string;
  email: string;
}

interface Channel {
  id: string;
  channel_name: string;
  description?: string;
}

export default function ClassManagementPanel() {
  const { profile, school } = useAuth();
  const [classes, setClasses] = useState<Class[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<Class | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [channelModalOpen, setChannelModalOpen] = useState<string | null>(null);
  const [selectedChannels, setSelectedChannels] = useState<{ [classId: string]: string[] }>({});
  const [formData, setFormData] = useState({
    name: '',
    grade: '',
    teacher_id: '',
    max_students: '50',
    subjects: '',
  });

  useEffect(() => {
    if (!school?.id || profile?.role !== 'admin') return;
    loadClasses();
    loadTeachers();
    loadChannels();
  }, [school?.id, profile?.role]);

  const loadClasses = async () => {
    if (!school?.id) return;
    try {
      setLoading(true);
      const { data: classesData, error: classError } = await supabase
        .from('classes')
        .select('id, name, description, teacher_id, status, created_at, updated_at')
        .eq('school_id', school.id)
        .order('created_at', { ascending: false });

      if (classError) throw classError;

      // Get teacher names for each class
      const classesWithTeachers = await Promise.all(
        (classesData || []).map(async (cls) => {
          let teacher_name = 'Unassigned';
          if (cls.teacher_id) {
            const { data: teacher } = await supabase
              .from('profiles')
              .select('full_name')
              .eq('id', cls.teacher_id)
              .maybeSingle();
            if (teacher) teacher_name = teacher.full_name;
          }

          // Get student count
          const { count: studentCount } = await supabase
            .from('class_enrollments')
            .select('*', { count: 'exact', head: true })
            .eq('class_id', cls.id);

          const subjectsArray = getClassSubjects(cls.description);

          return {
            ...cls,
            grade: getClassGrade(cls.description),
            subjects: subjectsArray,
            teacher_name,
            student_count: studentCount || 0,
          };
        })
      );

      setClasses(classesWithTeachers);
    } catch (err) {
      console.error('Error loading classes:', err);
      setError('Failed to load classes');
    } finally {
      setLoading(false);
    }
  };

  const loadTeachers = async () => {
    if (!school?.id) return;
    try {
      const { data: teacherProfiles, error: teacherError } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .eq('school_id', school.id)
        .eq('role', 'teacher')
        .order('full_name');

      if (teacherError) throw teacherError;
      setTeachers(teacherProfiles || []);
    } catch (err) {
      console.error('Error loading teachers:', err);
      setTeachers([]);
    }
  };

  const loadChannels = async () => {
    if (!school?.id) return;
    try {
      const { data, error: err } = await supabase
        .from('school_tv_channels')
        .select('id, channel_name, description')
        .eq('school_id', school.id)
        .order('channel_name');

      if (err) {
        console.error('Error loading school_tv_channels:', err);
        throw err;
      }
      setChannels(data || []);
      console.log('Channels loaded:', data?.length || 0);

      // Load existing assignments for each class
      const { data: assignments, error: assignError } = await supabase
        .from('channel_class_assignments')
        .select('channel_id, class_id');

      if (assignError) {
        console.error('Error loading channel_class_assignments:', assignError);
        throw assignError;
      }

      const assignmentsByClass: { [classId: string]: string[] } = {};
      assignments?.forEach(a => {
        if (!assignmentsByClass[a.class_id]) {
          assignmentsByClass[a.class_id] = [];
        }
        assignmentsByClass[a.class_id].push(a.channel_id);
      });

      setSelectedChannels(assignmentsByClass);
      console.log('Assignments loaded:', Object.keys(assignmentsByClass).length, 'classes have assignments');
    } catch (err) {
      console.error('Error loading channels:', err);
      setError('Failed to load TV channels. Check browser console for details.');
    }
  };

  const handleAssignChannel = async (classId: string, channelId: string, isAssigned: boolean) => {
    try {
      if (isAssigned) {
        // Remove assignment
        const { error: deleteError } = await supabase
          .from('channel_class_assignments')
          .delete()
          .eq('channel_id', channelId)
          .eq('class_id', classId);

        if (deleteError) throw deleteError;
      } else {
        // Add assignment
        const { error: insertError } = await supabase
          .from('channel_class_assignments')
          .insert({
            channel_id: channelId,
            class_id: classId,
            assigned_by: profile.id,
          });

        if (insertError) throw insertError;
      }

      setSuccess('Channel assignment updated!');
      await loadChannels();
      setTimeout(() => setSuccess(''), 2000);
    } catch (err: any) {
      setError(err.message || 'Failed to update channel assignment');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!formData.name || !formData.grade) {
      setError('Class name and grade are required');
      return;
    }

    try {
      const subjectsArray = formData.subjects
        .split(',')
        .map(s => s.trim())
        .filter(s => s.length > 0);
      const description = encodeClassMetadata({
        grade: formData.grade,
        subjects: subjectsArray,
        maxStudents: parseInt(formData.max_students) || undefined,
      });

      if (editing) {
        // Update existing class
        const { error: updateError } = await supabase
          .from('classes')
          .update({
            name: formData.name,
            description,
            teacher_id: formData.teacher_id || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editing.id);

        if (updateError) throw updateError;
        setSuccess('Class updated successfully!');
      } else {
        // Create new class
        const { error: insertError } = await supabase
          .from('classes')
          .insert({
            school_id: school.id,
            name: formData.name,
            description,
            teacher_id: formData.teacher_id || null,
            status: 'active',
          });

        if (insertError) {
          console.error('Class Insert Error:', insertError);
          throw insertError;
        }
        setSuccess('Class created successfully!');
      }

      setFormData({
        name: '',
        grade: '',
        teacher_id: '',
        max_students: '50',
        subjects: '',
      });
      setEditing(null);
      await loadClasses();

      setTimeout(() => {
        setSuccess('');
        setIsOpen(false);
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Failed to save class');
    }
  };

  const handleEdit = (cls: Class) => {
    setFormData({
      name: cls.name,
      grade: cls.grade || '',
      teacher_id: cls.teacher_id || '',
      max_students: cls.max_students?.toString() || '50',
      subjects: cls.subjects?.join(', ') || '',
    });
    setEditing(cls);
    setIsOpen(true);
  };

  const handleDelete = async (classId: string) => {
    if (!confirm('Are you sure you want to delete this class? This action cannot be undone.')) return;

    try {
      const { error: deleteError } = await supabase
        .from('classes')
        .delete()
        .eq('id', classId);

      if (deleteError) throw deleteError;
      setSuccess('Class deleted successfully!');
      await loadClasses();
      setTimeout(() => setSuccess(''), 2000);
    } catch (err: any) {
      setError(err.message || 'Failed to delete class');
    }
  };

  const handleAddTeacher = async (classId: string) => {
    const newTeacherId = formData.teacher_id;
    if (!newTeacherId) {
      setError('Please select a teacher');
      return;
    }

    try {
      const { error: updateError } = await supabase
        .from('classes')
        .update({ teacher_id: newTeacherId })
        .eq('id', classId);

      if (updateError) throw updateError;
      setSuccess('Teacher assigned successfully!');
      await loadClasses();
    } catch (err: any) {
      setError(err.message || 'Failed to assign teacher');
    }
  };

  if (!school?.id || profile?.role !== 'admin') return null;

  return (
    <>
      {!isOpen && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <BookOpen className="w-6 h-6 text-purple-600" />
                Classes ({classes.length})
              </h3>
              <p className="text-sm text-gray-500 mt-1">Manage all school classes, teachers, and students</p>
            </div>
            <button
              onClick={() => {
                setIsOpen(true);
                setEditing(null);
                setFormData({
                  name: '',
                  grade: '',
                  teacher_id: '',
                  max_students: '50',
                  subjects: '',
                });
              }}
              className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg font-medium flex items-center gap-2 hover:shadow-lg transition"
            >
              <Plus className="w-4 h-4" />
              New Class
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
            </div>
          ) : classes.length === 0 ? (
            <div className="p-8 bg-gray-50 rounded-xl text-center">
              <BookOpen className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-600 font-medium">No classes yet</p>
              <p className="text-sm text-gray-500 mt-1">Create your first class to get started</p>
            </div>
          ) : (
            <div className="grid gap-4">
              {classes.map((cls) => (
                <div
                  key={cls.id}
                  className="bg-white border border-gray-200 rounded-xl p-6 hover:shadow-md transition"
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1">
                      <h4 className="text-lg font-bold text-gray-900">{cls.name}</h4>
                      <p className="text-sm text-gray-600 mt-1">Grade: {cls.grade}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleEdit(cls)}
                        className="p-2 hover:bg-blue-50 rounded-lg text-blue-600 transition"
                        title="Edit class"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(cls.id)}
                        className="p-2 hover:bg-red-50 rounded-lg text-red-600 transition"
                        title="Delete class"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-600 font-medium">Students</p>
                      <p className="text-lg font-bold text-gray-900">{cls.student_count || 0}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-600 font-medium">Max Capacity</p>
                      <p className="text-lg font-bold text-gray-900">{cls.max_students}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3 lg:col-span-2">
                      <p className="text-xs text-gray-600 font-medium">Teacher</p>
                      <p className="text-sm font-semibold text-gray-900 truncate">{cls.teacher_name || 'Unassigned'}</p>
                    </div>
                  </div>

                  {cls.subjects && cls.subjects.length > 0 && (
                    <div className="mb-4">
                      <p className="text-xs text-gray-600 font-medium mb-2">Subjects</p>
                      <div className="flex flex-wrap gap-2">
                        {cls.subjects.map((subject) => (
                          <span
                            key={subject}
                            className="bg-purple-100 text-purple-700 px-3 py-1 rounded-full text-xs font-medium"
                          >
                            {subject}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {!cls.teacher_id && teachers.length > 0 && (
                    <div className="flex gap-2 items-center pt-4 border-t border-gray-200">
                      <select
                        value={formData.teacher_id}
                        onChange={(e) => setFormData({ ...formData, teacher_id: e.target.value })}
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 outline-none"
                      >
                        <option value="">Select a teacher to assign...</option>
                        {teachers.map((teacher) => (
                          <option key={teacher.id} value={teacher.id}>
                            {teacher.full_name} ({teacher.email})
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => handleAddTeacher(cls.id)}
                        className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 transition text-sm whitespace-nowrap"
                      >
                        Assign
                      </button>
                    </div>
                  )}

                  {/* Channel Assignment Section */}
                  <div className="pt-4 border-t border-gray-200">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs text-gray-600 font-medium">📺 TV CHANNELS</p>
                      <button
                        onClick={() => setChannelModalOpen(channelModalOpen === cls.id ? null : cls.id)}
                        className="text-xs px-3 py-1.5 bg-gradient-to-r from-cyan-100 to-blue-100 text-cyan-700 rounded hover:shadow-md transition flex items-center gap-1.5 font-medium"
                      >
                        <Tv className="w-3.5 h-3.5" />
                        {(selectedChannels[cls.id] || []).length > 0 ? `${selectedChannels[cls.id].length} channels` : 'Assign'}
                      </button>
                    </div>

                    {/* Show assigned channels */}
                    {(selectedChannels[cls.id] || []).length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-3">
                        {selectedChannels[cls.id].map(channelId => {
                          const channel = channels.find(c => c.id === channelId);
                          return channel ? (
                            <span
                              key={channelId}
                              className="text-xs bg-gradient-to-r from-cyan-50 to-blue-50 text-cyan-700 px-2.5 py-1 rounded-full border border-cyan-200 flex items-center gap-1.5 font-medium shadow-sm"
                            >
                              <Tv className="w-3 h-3" />
                              {channel.channel_name}
                            </span>
                          ) : null;
                        })}
                      </div>
                    )}

                    {/* Channel Selection Modal */}
                    {channelModalOpen === cls.id && (
                      <div className="mt-3 p-4 bg-gradient-to-br from-blue-50 to-cyan-50 rounded-lg border-2 border-cyan-200 shadow-md">
                        <p className="text-xs font-bold text-cyan-900 mb-3 flex items-center gap-2">
                          <Tv className="w-4 h-4" />
                          Select Channels for {cls.name}
                        </p>
                        <div className="space-y-2.5 max-h-40 overflow-y-auto bg-white rounded-md p-3 border border-cyan-100">
                          {loading ? (
                            <p className="text-xs text-gray-500 py-2">Loading channels...</p>
                          ) : channels.length === 0 ? (
                            <div className="text-xs text-gray-500 py-3 text-center">
                              <p className="font-medium">No channels available</p>
                              <p className="text-gray-400 mt-1">Create channels in the "Create Channel" button above</p>
                            </div>
                          ) : (
                            channels.map(channel => {
                              const isAssigned = (selectedChannels[cls.id] || []).includes(channel.id);
                              return (
                                <label key={channel.id} className="flex items-center gap-3 cursor-pointer hover:bg-cyan-50 p-2 rounded transition">
                                  <input
                                    type="checkbox"
                                    checked={isAssigned}
                                    onChange={() => handleAssignChannel(cls.id, channel.id, isAssigned)}
                                    className="w-4 h-4 text-cyan-600 rounded accent-cyan-600"
                                  />
                                  <div className="flex-1">
                                    <span className="text-xs text-gray-800 font-medium">{channel.channel_name}</span>
                                    {channel.description && (
                                      <p className="text-xs text-gray-500 mt-0.5">{channel.description}</p>
                                    )}
                                  </div>
                                </label>
                              );
                            })
                          )}
                        </div>
                        <button
                          onClick={() => setChannelModalOpen(null)}
                          className="mt-3 text-xs px-3 py-1.5 bg-cyan-600 text-white rounded-md hover:bg-cyan-700 transition w-full font-medium"
                        >
                          Done
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 my-8">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <BookOpen className="w-6 h-6 text-purple-600" />
                <h2 className="text-2xl font-bold text-gray-900">
                  {editing ? 'Edit Class' : 'Create New Class'}
                </h2>
              </div>
              <button
                onClick={() => {
                  setIsOpen(false);
                  setEditing(null);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}

            {success && (
              <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
                <p className="text-green-700 text-sm">{success}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Class Name *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Grade 5 Blue"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Grade *</label>
                <input
                  type="text"
                  value={formData.grade}
                  onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                  placeholder="e.g., 5"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Assign Teacher</label>
                <select
                  value={formData.teacher_id}
                  onChange={(e) => setFormData({ ...formData, teacher_id: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                >
                  <option value="">No teacher assigned</option>
                  {teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.full_name} ({teacher.email})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">You can assign a teacher later</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Max Students</label>
                <input
                  type="number"
                  value={formData.max_students}
                  onChange={(e) => setFormData({ ...formData, max_students: e.target.value })}
                  placeholder="50"
                  min="1"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Subjects</label>
                <input
                  type="text"
                  value={formData.subjects}
                  onChange={(e) => setFormData({ ...formData, subjects: e.target.value })}
                  placeholder="e.g., English, Mathematics, Science"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                />
                <p className="text-xs text-gray-500 mt-1">Separate subjects with commas</p>
              </div>

              <div className="flex gap-3 pt-6 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setEditing(null);
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition"
                >
                  {editing ? 'Update Class' : 'Create Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
