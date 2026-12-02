import React, { useState, useEffect } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Users, CheckCircle2, XCircle, Clock, Trash2, Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react';

interface JoinRequest {
  id: string;
  teacher_email: string;
  teacher_name: string;
  subjects?: string[];
  bio?: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  approved_at?: string;
}

interface ActiveTeacher {
  id: string;
  full_name: string;
  email: string;
  role: string;
  created_at: string;
}

export default function TeacherJoinManagementPanel() {
  const { profile, school } = useAuth();
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [activeTeachers, setActiveTeachers] = useState<ActiveTeacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [tab, setTab] = useState<'pending' | 'active'>('pending');
  const [rejectionReason, setRejectionReason] = useState<{ [key: string]: string }>({});

  if (!school?.id || profile?.role !== 'admin') return null;

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000); // Refresh every 5 seconds
    return () => clearInterval(interval);
  }, [school?.id]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      // Load join requests
      const { data: requests, error: requestsError } = await supabase
        .from('teacher_join_requests')
        .select('*')
        .eq('school_id', school.id)
        .order('created_at', { ascending: false });

      if (requestsError) throw requestsError;
      setJoinRequests(requests || []);

      // Load active teachers
      const { data: teachers, error: teachersError } = await supabase
        .from('profiles')
        .select('id, full_name, email, role, created_at')
        .eq('school_id', school.id)
        .eq('role', 'teacher')
        .order('created_at', { ascending: false });

      if (teachersError) throw teachersError;
      setActiveTeachers(teachers || []);
    } catch (err: any) {
      console.error('Error loading data:', err);
      setError(err.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (requestId: string) => {
    try {
      setError('');
      setSuccess('');

      const { error: updateError } = await supabase
        .from('teacher_join_requests')
        .update({
          status: 'approved',
          approved_by: profile.id,
          approved_at: new Date().toISOString(),
        })
        .eq('id', requestId);

      if (updateError) throw updateError;

      setSuccess('Teacher approved! They can now access the school.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to approve teacher');
    }
  };

  const handleReject = async (requestId: string, reason: string) => {
    try {
      setError('');
      setSuccess('');

      if (!reason.trim()) {
        setError('Please provide a rejection reason');
        return;
      }

      const { error: updateError } = await supabase
        .from('teacher_join_requests')
        .update({
          status: 'rejected',
          rejected_reason: reason,
          approved_by: profile.id,
        })
        .eq('id', requestId);

      if (updateError) throw updateError;

      setSuccess('Teacher request rejected.');
      setRejectionReason(prev => {
        const newState = { ...prev };
        delete newState[requestId];
        return newState;
      });
      setExpandedId(null);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to reject teacher');
    }
  };

  const handleRemoveTeacher = async (teacherId: string) => {
    if (!window.confirm('Are you sure you want to remove this teacher from the school? They will no longer have access to classes.')) {
      return;
    }

    try {
      setError('');
      setSuccess('');

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ 
          role: 'student', // Demote to student
          school_id: null 
        })
        .eq('id', teacherId);

      if (updateError) throw updateError;

      setSuccess('Teacher removed from school.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to remove teacher');
    }
  };

  const pendingCount = joinRequests.filter(r => r.status === 'pending').length;
  const approvedCount = joinRequests.filter(r => r.status === 'approved').length;

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="mb-6">
        <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2 mb-2">
          <Users className="w-6 h-6 text-blue-600" />
          Teacher Management
        </h3>
        <p className="text-sm text-gray-600">Manage teacher join requests and active teachers</p>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-gap-2">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {success && (
        <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg flex items-gap-2">
          <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-green-700">{success}</p>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex gap-2 mb-6 border-b border-gray-200">
        <button
          onClick={() => setTab('pending')}
          className={`px-4 py-2 font-medium transition-colors ${
            tab === 'pending'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Clock className="inline w-4 h-4 mr-2" />
          Pending Requests ({pendingCount})
        </button>
        <button
          onClick={() => setTab('active')}
          className={`px-4 py-2 font-medium transition-colors ${
            tab === 'active'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <CheckCircle2 className="inline w-4 h-4 mr-2" />
          Active Teachers ({activeTeachers.length})
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
        </div>
      ) : tab === 'pending' ? (
        <div className="space-y-3">
          {joinRequests.filter(r => r.status === 'pending').length === 0 ? (
            <div className="text-center py-8">
              <Users className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-600">No pending teacher requests</p>
            </div>
          ) : (
            joinRequests
              .filter(r => r.status === 'pending')
              .map(request => (
                <div
                  key={request.id}
                  className="border border-gray-200 rounded-lg p-4 hover:border-blue-300 transition"
                >
                  <div className="flex items-start justify-between cursor-pointer" onClick={() => setExpandedId(expandedId === request.id ? null : request.id)}>
                    <div className="flex-1">
                      <h4 className="font-semibold text-gray-900">{request.teacher_name}</h4>
                      <p className="text-sm text-gray-600">{request.teacher_email}</p>
                      <p className="text-xs text-gray-500 mt-1">
                        {new Date(request.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="ml-2">
                      {expandedId === request.id ? (
                        <EyeOff className="w-4 h-4 text-gray-400" />
                      ) : (
                        <Eye className="w-4 h-4 text-gray-400" />
                      )}
                    </div>
                  </div>

                  {expandedId === request.id && (
                    <div className="mt-4 pt-4 border-t border-gray-200 space-y-4">
                      {request.bio && (
                        <div>
                          <p className="text-xs text-gray-600 font-medium mb-1">Bio</p>
                          <p className="text-sm text-gray-700">{request.bio}</p>
                        </div>
                      )}

                      {request.subjects && request.subjects.length > 0 && (
                        <div>
                          <p className="text-xs text-gray-600 font-medium mb-2">Subjects</p>
                          <div className="flex flex-wrap gap-2">
                            {(Array.isArray(request.subjects) ? request.subjects : JSON.parse(request.subjects || '[]')).map(subject => (
                              <span key={subject} className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs">
                                {subject}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <button
                          onClick={() => handleApprove(request.id)}
                          className="flex-1 px-3 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition flex items-center justify-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Approve
                        </button>
                        <input
                          type="text"
                          placeholder="Rejection reason..."
                          value={rejectionReason[request.id] || ''}
                          onChange={(e) =>
                            setRejectionReason({ ...rejectionReason, [request.id]: e.target.value })
                          }
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                        />
                        <button
                          onClick={() => handleReject(request.id, rejectionReason[request.id] || '')}
                          className="flex-1 px-3 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition flex items-center justify-center gap-2"
                        >
                          <XCircle className="w-4 h-4" />
                          Reject
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {activeTeachers.length === 0 ? (
            <div className="text-center py-8">
              <Users className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-600">No active teachers</p>
            </div>
          ) : (
            activeTeachers.map(teacher => (
              <div
                key={teacher.id}
                className="border border-gray-200 rounded-lg p-4 flex items-center justify-between hover:border-blue-300 transition"
              >
                <div>
                  <h4 className="font-semibold text-gray-900">{teacher.full_name}</h4>
                  <p className="text-sm text-gray-600">{teacher.email}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Joined {new Date(teacher.created_at).toLocaleDateString()}
                  </p>
                </div>
                <button
                  onClick={() => handleRemoveTeacher(teacher.id)}
                  className="p-2 hover:bg-red-50 rounded-lg text-red-600 transition"
                  title="Remove teacher"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
