import React, { useState, useEffect } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import { VINDI_EDU_STORAGE_BUCKETS } from '../lib/storageBuckets';
import {
  CheckCircle,
  AlertCircle,
  Loader2,
  X,
  Download,
  Send,
  Eye,
  FileText,
  Award,
  Clock,
  User,
} from 'lucide-react';

interface Assignment {
  id: string;
  title: string;
  description: string;
  assignment_type: string;
  total_marks: number;
  due_date: string;
}

interface SubmissionWithStudent {
  id: string;
  assignment_id: string | null;
  class_id?: string | null;
  student_id: string;
  student_name: string;
  title?: string;
  subject?: string;
  submission_text: string;
  file_url?: string;
  file_name?: string;
  submission_time: string;
  is_late: boolean;
  status: string;
}

interface Grade {
  id: string;
  submission_id: string;
  marks_obtained: number;
  feedback: string;
  status: string;
}

export default function TeacherGradingInterface() {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionWithStudent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Grading modal state
  const [showGradingModal, setShowGradingModal] = useState(false);
  const [selectedSubmission, setSelectedSubmission] = useState<SubmissionWithStudent | null>(null);
  const [marks, setMarks] = useState('');
  const [feedback, setFeedback] = useState('');
  const [grading, setGrading] = useState(false);

  // Detail view modal state
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailSubmission, setDetailSubmission] = useState<SubmissionWithStudent | null>(null);
  const [detailGrade, setDetailGrade] = useState<Grade | null>(null);

  // Student self-uploads (not linked to a teacher-created assignment)
  const [inboxView, setInboxView] = useState<'assignments' | 'uploads'>('assignments');
  const [openUploads, setOpenUploads] = useState<SubmissionWithStudent[]>([]);
  const [openMarksTotal, setOpenMarksTotal] = useState('100');

  useEffect(() => {
    loadAssignments();
    loadOpenUploads();
  }, [user?.id]);

  useEffect(() => {
    if (selectedAssignment) {
      loadSubmissions(selectedAssignment.id);
    }
  }, [selectedAssignment]);

  const loadOpenUploads = async () => {
    if (!user?.id) return;
    try {
      const { data } = await supabase
        .from('submissions')
        .select('id, assignment_id, class_id, student_id, title, subject, submission_text, file_url, file_name, submission_time, is_late, status, auth_users:student_id(email), classes:class_id(name, teacher_id)')
        .is('assignment_id', null)
        .order('submission_time', { ascending: false })
        .limit(50);
      const rows: SubmissionWithStudent[] = (data || [])
        .filter((row: any) => !row.classes?.teacher_id || row.classes.teacher_id === user.id)
        .map((row: any) => ({ ...row, student_name: row.auth_users?.email || 'Student' }));
      setOpenUploads(rows);
    } catch {
      // open uploads are additive; ignore if the table lacks the columns
    }
  };

  const loadAssignments = async () => {
    if (!user?.id) return;

    setLoading(true);
    setError('');

    try {
      const { data, error: fetchError } = await supabase
        .from('assignments')
        .select('*')
        .eq('teacher_id', user.id)
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;

      setAssignments(data || []);
      if (data && data.length > 0) {
        setSelectedAssignment(data[0]);
      }
    } catch (error: any) {
      console.error('Load Assignments Error:', error);
      setError(error.message || 'Error loading assignments');
    } finally {
      setLoading(false);
    }
  };

  const loadSubmissions = async (assignmentId: string) => {
    setLoading(true);
    setError('');

    try {
      const { data, error: fetchError } = await supabase
        .from('submissions')
        .select(`
          id,
          assignment_id,
          student_id,
          submission_text,
          file_url,
          file_name,
          submission_time,
          is_late,
          status,
          auth_users:student_id(email)
        `)
        .eq('assignment_id', assignmentId)
        .order('submission_time', { ascending: false });

      if (fetchError) throw fetchError;

      // Map submissions with student names
      const submissionsWithNames: SubmissionWithStudent[] = (data || []).map((sub: any) => ({
        ...sub,
        student_name: sub.auth_users?.email || 'Unknown Student',
      }));

      setSubmissions(submissionsWithNames);
    } catch (error: any) {
      console.error('Load Submissions Error:', error);
      setError(error.message || 'Error loading submissions');
    } finally {
      setLoading(false);
    }
  };

  const openSubmissionFile = async (filePath: string) => {
    try {
      const url = filePath.startsWith('http')
        ? filePath
        : (await supabase.storage
            .from(VINDI_EDU_STORAGE_BUCKETS.assignmentSubmissions)
            .createSignedUrl(filePath, 600)).data?.signedUrl;

      if (!url) throw new Error('Could not create a download link');
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (error: any) {
      setError(error.message || 'Could not open the submission file');
    }
  };

  const handleGradeSubmit = async () => {
    if (!selectedSubmission || !user?.id) {
      setError('Invalid grading data');
      return;
    }

    if (!marks.trim()) {
      setError('Please enter marks');
      return;
    }

    const totalMarks = selectedAssignment?.total_marks || parseInt(openMarksTotal) || 100;
    const marksNum = parseInt(marks);
    if (isNaN(marksNum) || marksNum < 0 || marksNum > totalMarks) {
      setError(`Marks must be between 0 and ${totalMarks}`);
      return;
    }

    setGrading(true);
    setError('');

    try {
      const percentage = (marksNum / totalMarks) * 100;

      // Create or update grade. If the grades table is unavailable, keep the submission updated and surface a warning.
      const gradePayload = {
        submission_id: selectedSubmission.id,
        assignment_id: selectedAssignment?.id ?? null,
        student_id: selectedSubmission.student_id,
        teacher_id: user.id,
        marks_obtained: marksNum,
        total_marks: totalMarks,
        percentage: percentage.toFixed(2),
        feedback: feedback || null,
        graded_at: new Date().toISOString(),
        status: 'graded',
      };

      const { data: existingGrade } = await supabase
        .from('grades')
        .select('id')
        .eq('submission_id', selectedSubmission.id)
        .maybeSingle();

      const { error: gradeError } = existingGrade
        ? await supabase.from('grades').update(gradePayload).eq('id', existingGrade.id)
        : await supabase.from('grades').insert(gradePayload);

      if (gradeError) {
        console.warn('Grades table unavailable; keeping submission marked as graded.', gradeError.message);
        setSuccess('✅ Submission marked as graded. Grade storage is currently unavailable in the live database.');
      } else {
        setSuccess('✅ Assignment graded successfully!');
      }

      // Update submission status
      await supabase
        .from('submissions')
        .update({ status: 'graded' })
        .eq('id', selectedSubmission.id);

      // Reload submissions
      if (selectedAssignment) {
        await loadSubmissions(selectedAssignment.id);
      }
      await loadOpenUploads();

      setShowGradingModal(false);
      setMarks('');
      setFeedback('');
      setSelectedSubmission(null);
      setOpenMarksTotal('100');

      setTimeout(() => {
        setSuccess('');
      }, 3000);
    } catch (error: any) {
      console.error('Grade Error:', error);
      setError(error.message || 'Error grading assignment');
    } finally {
      setGrading(false);
    }
  };

  const viewSubmissionDetail = async (submission: SubmissionWithStudent) => {
    setDetailSubmission(submission);

    // Load grade if exists
    try {
      const { data } = await supabase
        .from('grades')
        .select('*')
        .eq('submission_id', submission.id)
        .single();

      if (data) {
        setDetailGrade(data);
      }
    } catch (error) {
      // Grade doesn't exist yet
    }

    setShowDetailModal(true);
  };

  const getStatusColor = (status: string, isLate: boolean) => {
    if (status === 'graded') return 'bg-emerald-100 text-emerald-700';
    if (isLate) return 'bg-rose-100 text-rose-700';
    if (status === 'submitted') return 'bg-blue-100 text-blue-700';
    return 'bg-gray-100 text-gray-700';
  };

  const getGradeColor = (percentage: number) => {
    if (percentage >= 80) return 'text-emerald-600';
    if (percentage >= 70) return 'text-blue-600';
    if (percentage >= 60) return 'text-amber-600';
    return 'text-rose-600';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 rounded-xl p-6">
        <div className="flex items-start gap-4">
          <div className="bg-purple-600 text-white p-3 rounded-lg">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-bold text-gray-900 text-lg">Grading Interface</h2>
            <p className="text-gray-600 text-sm mt-1">Grade student submissions and provide feedback</p>
          </div>
        </div>
      </div>

      {/* Error/Success Messages */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-3 text-rose-700">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3 text-emerald-700">
          <CheckCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <p className="text-sm">{success}</p>
        </div>
      )}

      {/* View toggle: assignment submissions vs student uploads */}
      <div className="flex gap-2">
        {([['assignments', 'Assignment submissions'], ['uploads', `Student uploads${openUploads.filter((s) => s.status !== 'graded').length ? ` (${openUploads.filter((s) => s.status !== 'graded').length} new)` : ''}`]] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setInboxView(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${inboxView === key ? 'bg-purple-600 text-white shadow-sm' : 'bg-white border border-gray-200 text-gray-600 hover:border-purple-300'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Assignment Selector */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
        </div>
      ) : inboxView === 'uploads' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-gray-900">Student uploads ({openUploads.length})</h3>
            <button onClick={() => void loadOpenUploads()} className="text-xs text-purple-700 hover:text-purple-900 font-medium">Refresh</button>
          </div>
          {openUploads.length === 0 ? (
            <div className="bg-gray-50 rounded-xl p-8 text-center">
              <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="text-gray-600">No student uploads yet</p>
              <p className="text-xs text-gray-500 mt-1">Students can upload completed assignment, test, or exam work from their Submission Portal.</p>
            </div>
          ) : (
            openUploads.map((submission) => (
              <div key={submission.id} className="bg-white border border-gray-200 rounded-xl p-4 hover:shadow-md transition">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <User className="w-5 h-5 text-gray-400" />
                      <h4 className="font-semibold text-gray-900">{submission.student_name}</h4>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(submission.status, submission.is_late)}`}>
                        {submission.status === 'graded' ? 'Marked' : 'Awaiting marking'}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-gray-800">{submission.title || 'Uploaded work'}{submission.subject ? ` · ${submission.subject}` : ''}</p>
                    <p className="text-xs text-gray-500 mb-3">Uploaded: {new Date(submission.submission_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                    {submission.submission_text && <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-700 mb-3 line-clamp-2">{submission.submission_text}</div>}
                    {submission.file_url && (
                      <div className="flex items-center gap-2 text-sm text-gray-600 mb-3">
                        <FileText className="w-4 h-4" />
                        <span className="truncate">{submission.file_name}</span>
                        <button type="button" onClick={() => openSubmissionFile(submission.file_url!)} className="text-blue-600 hover:text-blue-700 font-medium">View</button>
                      </div>
                    )}
                  </div>
                  <div className="flex-shrink-0 space-y-2">
                    <button onClick={() => viewSubmissionDetail(submission)} className="w-full px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-sm font-medium transition flex items-center justify-center gap-1">
                      <Eye className="w-4 h-4" /> View
                    </button>
                    {submission.status !== 'graded' ? (
                      <button onClick={() => { setSelectedSubmission(submission); setSelectedAssignment(null); setOpenMarksTotal('100'); setShowGradingModal(true); }} className="w-full px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-medium transition flex items-center justify-center gap-1">
                        <Award className="w-4 h-4" /> Mark
                      </button>
                    ) : (
                      <button onClick={() => viewSubmissionDetail(submission)} className="w-full px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-sm font-medium transition flex items-center justify-center gap-1">
                        <CheckCircle className="w-4 h-4" /> View mark
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : assignments.length === 0 ? (
        <div className="bg-gray-50 rounded-xl p-12 text-center">
          <FileText className="w-16 h-16 mx-auto mb-4 opacity-30" />
          <p className="font-medium text-gray-900">No assignments created yet</p>
          <p className="text-sm text-gray-500 mt-1">Create an assignment to start receiving submissions</p>
        </div>
      ) : (
        <>
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Select Assignment to Grade</label>
            <select
              value={selectedAssignment?.id || ''}
              onChange={(e) => {
                const assignment = assignments.find((a) => a.id === e.target.value);
                setSelectedAssignment(assignment || null);
              }}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
            >
              <option value="">-- Select Assignment --</option>
              {assignments.map((assignment) => (
                <option key={assignment.id} value={assignment.id}>
                  {assignment.title} ({assignment.assignment_type})
                </option>
              ))}
            </select>
          </div>

          {/* Submissions List */}
          {selectedAssignment && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-gray-900">
                  Submissions ({submissions.length})
                </h3>
                <div className="flex gap-2">
                  <span className="text-xs bg-blue-100 text-blue-700 px-2.5 py-1 rounded-full">
                    {submissions.filter((s) => s.status !== 'graded').length} Pending
                  </span>
                  <span className="text-xs bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full">
                    {submissions.filter((s) => s.status === 'graded').length} Graded
                  </span>
                </div>
              </div>

              {submissions.length === 0 ? (
                <div className="bg-gray-50 rounded-xl p-8 text-center">
                  <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
                  <p className="text-gray-600">No submissions yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {submissions.map((submission) => (
                    <div key={submission.id} className="bg-white border border-gray-200 rounded-xl p-4 hover:shadow-md transition">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          {/* Student Info */}
                          <div className="flex items-center gap-2 mb-2">
                            <User className="w-5 h-5 text-gray-400" />
                            <h4 className="font-semibold text-gray-900">{submission.student_name}</h4>
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                                submission.status,
                                submission.is_late
                              )}`}
                            >
                              {submission.is_late && submission.status !== 'graded' && '⏰ '}
                              {submission.status === 'graded' ? 'Graded' : submission.is_late ? 'Late' : 'Submitted'}
                            </span>
                          </div>

                          {/* Submission Details */}
                          <p className="text-xs text-gray-500 mb-3">
                            Submitted:{' '}
                            {new Date(submission.submission_time).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>

                          {/* Submission Content Preview */}
                          {submission.submission_text && (
                            <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-700 mb-3 line-clamp-2">
                              {submission.submission_text}
                            </div>
                          )}

                          {/* File */}
                          {submission.file_url && (
                            <div className="flex items-center gap-2 text-sm text-gray-600 mb-3">
                              <FileText className="w-4 h-4" />
                              <span className="truncate">{submission.file_name}</span>
                              <button
                                type="button"
                                onClick={() => openSubmissionFile(submission.file_url!)}
                                className="text-blue-600 hover:text-blue-700 font-medium"
                              >
                                View
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex-shrink-0 space-y-2">
                          <button
                            onClick={() => viewSubmissionDetail(submission)}
                            className="w-full px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-sm font-medium transition flex items-center justify-center gap-1"
                          >
                            <Eye className="w-4 h-4" />
                            View
                          </button>

                          {submission.status !== 'graded' ? (
                            <button
                              onClick={() => {
                                setSelectedSubmission(submission);
                                setShowGradingModal(true);
                              }}
                              className="w-full px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-medium transition flex items-center justify-center gap-1"
                            >
                              <Award className="w-4 h-4" />
                              Grade
                            </button>
                          ) : (
                            <button
                              onClick={() => viewSubmissionDetail(submission)}
                              className="w-full px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-sm font-medium transition flex items-center justify-center gap-1"
                            >
                              <CheckCircle className="w-4 h-4" />
                              View Grade
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Grading Modal */}
      {showGradingModal && selectedSubmission && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900">Grade Submission</h3>
                <p className="text-sm text-gray-600">Student: {selectedSubmission.student_name}</p>
              </div>
              <button
                onClick={() => {
                  setShowGradingModal(false);
                  setMarks('');
                  setFeedback('');
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {/* Submission Preview */}
              {selectedSubmission.submission_text && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-2">Student's Answer</h4>
                  <div className="bg-gray-50 rounded-lg p-4 text-sm text-gray-700 whitespace-pre-wrap max-h-40 overflow-y-auto">
                    {selectedSubmission.submission_text}
                  </div>
                </div>
              )}

              {/* File */}
              {selectedSubmission.file_url && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <FileText className="w-5 h-5 text-blue-600" />
                    <div>
                      <p className="font-medium text-blue-900">{selectedSubmission.file_name}</p>
                      <p className="text-xs text-blue-700">Submitted file</p>
                    </div>
                  </div>
                  <a
                    href={selectedSubmission.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:text-blue-700 font-medium text-sm flex items-center gap-1"
                  >
                    <Download className="w-4 h-4" />
                    Download
                  </a>
                </div>
              )}

              {/* Marks Input */}
              <div className={`grid gap-3 ${selectedAssignment ? '' : 'sm:grid-cols-2'}`}>
                {!selectedAssignment && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Total marks</label>
                    <input
                      type="number"
                      value={openMarksTotal}
                      onChange={(e) => setOpenMarksTotal(e.target.value)}
                      min="1"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Marks Obtained (out of {selectedAssignment?.total_marks || openMarksTotal || 100})
                  </label>
                  <input
                    type="number"
                    value={marks}
                    onChange={(e) => setMarks(e.target.value)}
                    placeholder="0"
                    min="0"
                    max={selectedAssignment?.total_marks || openMarksTotal || 100}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none"
                  />
                  {marks && (
                    <p className="text-sm text-purple-600 mt-2">
                      {((parseInt(marks) / (selectedAssignment?.total_marks || parseInt(openMarksTotal) || 100)) * 100).toFixed(1)}%
                    </p>
                  )}
                </div>
              </div>

              {/* Feedback */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Teacher's Feedback (Optional)</label>
                <textarea
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Provide constructive feedback for the student..."
                  rows={5}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent outline-none transition resize-none"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="border-t border-gray-200 px-6 py-4 flex gap-3 justify-end bg-gray-50">
              <button
                onClick={() => {
                  setShowGradingModal(false);
                  setMarks('');
                  setFeedback('');
                }}
                className="px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleGradeSubmit}
                disabled={grading || !marks.trim()}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white rounded-lg font-medium transition flex items-center gap-2"
              >
                {grading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Grading...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Submit Grade
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail View Modal */}
      {showDetailModal && detailSubmission && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900">Submission Details</h3>
                <p className="text-sm text-gray-600">{detailSubmission.student_name}</p>
              </div>
              <button
                onClick={() => {
                  setShowDetailModal(false);
                  setDetailSubmission(null);
                  setDetailGrade(null);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {/* Grade */}
              {detailGrade && (
                <div className={`rounded-lg p-4 text-center space-y-2 ${getGradeColor(detailGrade.percentage)} bg-opacity-10`}>
                  <p className="text-sm font-medium">Marks</p>
                  <p className={`text-3xl font-bold ${getGradeColor(detailGrade.percentage)}`}>
                    {detailGrade.marks_obtained}/{selectedAssignment?.total_marks}
                  </p>
                  <p className={`text-lg font-semibold ${getGradeColor(detailGrade.percentage)}`}>
                    {detailGrade.percentage}%
                  </p>
                </div>
              )}

              {/* Submission Time */}
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <Clock className="w-4 h-4" />
                <span>
                  Submitted:{' '}
                  {new Date(detailSubmission.submission_time).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>

              {/* Answer */}
              {detailSubmission.submission_text && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-2">Student's Answer</h4>
                  <div className="bg-gray-50 rounded-lg p-4 text-sm text-gray-700 whitespace-pre-wrap max-h-60 overflow-y-auto">
                    {detailSubmission.submission_text}
                  </div>
                </div>
              )}

              {/* File */}
              {detailSubmission.file_url && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <FileText className="w-5 h-5 text-blue-600" />
                    <p className="font-medium text-blue-900">{detailSubmission.file_name}</p>
                  </div>
                  <a
                    href={detailSubmission.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:text-blue-700 font-medium text-sm flex items-center gap-1"
                  >
                    <Download className="w-4 h-4" />
                    Download
                  </a>
                </div>
              )}

              {/* Feedback */}
              {detailGrade && detailGrade.feedback && (
                <div>
                  <h4 className="font-medium text-gray-900 mb-2">Teacher's Feedback</h4>
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-gray-700 whitespace-pre-wrap">
                    {detailGrade.feedback}
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-gray-200 px-6 py-4">
              <button
                onClick={() => {
                  setShowDetailModal(false);
                  setDetailSubmission(null);
                  setDetailGrade(null);
                }}
                className="w-full px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
