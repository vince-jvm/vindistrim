import React, { useState, useEffect } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Tv, Plus, X, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { getClassGrade } from '../lib/classUtils';

interface Channel {
  id: string;
  channel_name: string;
  description?: string;
  thumbnail_url?: string;
}

interface ClassItem {
  id: string;
  name: string;
  grade: string;
  teacher_name?: string;
}

interface Assignment {
  channel_id: string;
  class_id: string;
  channel_name: string;
  class_name: string;
}

export default function ChannelAssignmentPanel() {
  const { profile, school } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [selectedChannel, setSelectedChannel] = useState<string>('');
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);

  if (!school?.id || profile?.role !== 'admin') return null;

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen, school?.id]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      // Load channels
      const { data: channelsData, error: channelsError } = await supabase
        .from('school_tv_channels')
        .select('id, channel_name, description, thumbnail_url')
        .eq('school_id', school.id)
        .order('channel_name');

      if (channelsError) throw channelsError;
      setChannels(channelsData || []);

      // Load classes
      const { data: classesData, error: classesError } = await supabase
        .from('classes')
        .select('id, name, description, teacher_id')
        .eq('school_id', school.id)
        .order('name');

      if (classesError) throw classesError;

      // Enrich classes with teacher names
      const classesWithTeachers = await Promise.all(
        (classesData || []).map(async (cls) => {
          if (cls.teacher_id) {
            const { data: teacher } = await supabase
              .from('profiles')
              .select('full_name')
              .eq('id', cls.teacher_id)
              .maybeSingle();
            return { ...cls, grade: getClassGrade(cls.description), teacher_name: teacher?.full_name };
          }
          return { ...cls, grade: getClassGrade(cls.description) };
        })
      );

      setClasses(classesWithTeachers);

      // Load existing assignments
      const { data: assignmentsData, error: assignmentsError } = await supabase
        .from('channel_class_assignments')
        .select('channel_id, class_id')
        .in('channel_id', (channelsData || []).map(c => c.id));

      if (assignmentsError) throw assignmentsError;

      // Map assignments with names
      const assignmentsWithNames = assignmentsData.map(a => {
        const channel = channelsData?.find(c => c.id === a.channel_id);
        const cls = classesWithTeachers.find(c => c.id === a.class_id);
        return {
          channel_id: a.channel_id,
          class_id: a.class_id,
          channel_name: channel?.channel_name || '',
          class_name: cls?.name || '',
        };
      });

      setAssignments(assignmentsWithNames);
    } catch (err: any) {
      console.error('Error loading data:', err);
      setError(err.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleAssign = async () => {
    try {
      setError('');
      setSuccess('');

      if (!selectedChannel) {
        setError('Please select a channel');
        return;
      }

      if (selectedClasses.length === 0) {
        setError('Please select at least one class');
        return;
      }

      // Create assignments
      const newAssignments = selectedClasses.map(classId => ({
        channel_id: selectedChannel,
        class_id: classId,
        assigned_by: profile.id,
      }));

      const { error: insertError } = await supabase
        .from('channel_class_assignments')
        .insert(newAssignments);

      if (insertError) {
        // Check if it's a unique constraint error (already assigned)
        if (insertError.message.includes('duplicate') || insertError.message.includes('unique')) {
          setError('Some classes are already assigned to this channel');
        } else {
          throw insertError;
        }
      } else {
        setSuccess(`Channel assigned to ${selectedClasses.length} class(es)!`);
        setSelectedChannel('');
        setSelectedClasses([]);
        await loadData();
        setTimeout(() => setSuccess(''), 2000);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to assign channel');
    }
  };

  const handleRemoveAssignment = async (channelId: string, classId: string) => {
    try {
      setError('');
      const { error: deleteError } = await supabase
        .from('channel_class_assignments')
        .delete()
        .eq('channel_id', channelId)
        .eq('class_id', classId);

      if (deleteError) throw deleteError;

      setSuccess('Assignment removed');
      await loadData();
      setTimeout(() => setSuccess(''), 2000);
    } catch (err: any) {
      setError(err.message || 'Failed to remove assignment');
    }
  };

  const selectedChannelData = channels.find(c => c.id === selectedChannel);

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 text-white rounded-lg font-medium flex items-center gap-2 hover:shadow-lg transition"
      >
        <Tv className="w-4 h-4" />
        Assign Channels
      </button>

      {isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-gradient-to-r from-cyan-600 to-blue-600 text-white p-6 flex items-center justify-between">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Tv className="w-5 h-5" />
                Assign Channels to Classes
              </h2>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1 hover:bg-white/20 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {error && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-gap-2">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              {success && (
                <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-gap-2">
                  <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-green-700">{success}</p>
                </div>
              )}

              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                </div>
              ) : (
                <>
                  {/* Channel Selection */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Select Channel
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {channels.length === 0 ? (
                        <p className="text-sm text-gray-600 col-span-2">No channels available. Create a channel first.</p>
                      ) : (
                        channels.map(channel => (
                          <button
                            key={channel.id}
                            onClick={() => {
                              setSelectedChannel(channel.id);
                              setSelectedClasses([]); // Reset selected classes
                            }}
                            className={`p-3 rounded-lg border-2 transition text-left ${
                              selectedChannel === channel.id
                                ? 'border-blue-600 bg-blue-50'
                                : 'border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <p className="font-medium text-gray-900 text-sm">{channel.channel_name}</p>
                            {channel.description && (
                              <p className="text-xs text-gray-600 mt-1 truncate">{channel.description}</p>
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {selectedChannelData && (
                    <>
                      {/* Class Selection */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Select Classes to Assign to "{selectedChannelData.channel_name}"
                        </label>
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {classes.length === 0 ? (
                            <p className="text-sm text-gray-600">No classes available.</p>
                          ) : (
                            classes.map(cls => (
                              <label
                                key={cls.id}
                                className="flex items-center p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedClasses.includes(cls.id)}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedClasses([...selectedClasses, cls.id]);
                                    } else {
                                      setSelectedClasses(selectedClasses.filter(id => id !== cls.id));
                                    }
                                  }}
                                  className="w-4 h-4 text-blue-600 rounded"
                                />
                                <span className="ml-3 flex-1">
                                  <span className="font-medium text-gray-900">{cls.name}</span>
                                  <span className="text-sm text-gray-600 ml-2">
                                    (Grade {cls.grade}{cls.teacher_name ? ` - ${cls.teacher_name}` : ''})
                                  </span>
                                </span>
                              </label>
                            ))
                          )}
                        </div>
                        <button
                          onClick={handleAssign}
                          disabled={selectedClasses.length === 0}
                          className="mt-4 w-full px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                        >
                          <Plus className="w-4 h-4" />
                          Assign to {selectedClasses.length} Class{selectedClasses.length !== 1 ? 'es' : ''}
                        </button>
                      </div>
                    </>
                  )}

                  {/* Existing Assignments */}
                  <div className="border-t border-gray-200 pt-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Current Assignments</h3>
                    {assignments.length === 0 ? (
                      <p className="text-sm text-gray-600">No channels assigned yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {assignments.map(assignment => (
                          <div
                            key={`${assignment.channel_id}-${assignment.class_id}`}
                            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                          >
                            <div>
                              <p className="font-medium text-gray-900">{assignment.channel_name}</p>
                              <p className="text-sm text-gray-600">→ {assignment.class_name}</p>
                            </div>
                            <button
                              onClick={() =>
                                handleRemoveAssignment(assignment.channel_id, assignment.class_id)
                              }
                              className="p-2 hover:bg-red-50 rounded-lg text-red-600 transition"
                              title="Remove assignment"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
