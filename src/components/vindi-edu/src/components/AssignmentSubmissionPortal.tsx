import React, { useState, useEffect } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import { VINDI_EDU_STORAGE_BUCKETS } from '../lib/storageBuckets';
import {
  Upload,
  Send,
  AlertCircle,
  CheckCircle,
  Clock,
  Loader2,
  X,
  File,
  Download,
  Eye,
  FileText,
  Award,
  RotateCcw,
} from 'lucide-react';

interface Assignment {
  id: string;
  title: string;
  description: string;
  assignment_type: 'assignment' | 'test' | 'exam';
  subject: string;
  due_date: string;
  total_marks: number;
  instructions: string;
  file_url?: string;
  created_at: string;
}

interface Submission {
  id: string;
  assignment_id: string;
  submission_text: string;
  file_url?: string;
  file_name?: string;
  submission_time: string;
  status: string;
  is_late: boolean;
}

interface Grade {
  id: string;
  submission_id: string;
  marks_obtained: number;
  total_marks: number;
  percentage: number;
  feedback: string;
  graded_at: string;
  status: string;
}

export default function AssignmentSubmissionPortal() {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Map<string, Submission>>(new Map());
  const [openSubmissions, setOpenSubmissions] = useState<Submission[]>([]);
  const [enrolledClasses, setEnrolledClasses] = useState<Array<{ id: string; name: string; subject?: string }>>([]);
  const [grades, setGrades] = useState<Map<string, Grade>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Modal state
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
  const [submissionText, setSubmissionText] = useState('');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Open upload flow (student uploads work without a teacher-created assignment)
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadSubject, setUploadSubject] = useState('');
  const [uploadClassId, setUploadClassId] = useState('');

  // Grade view state
  const [showGradeDetail, setShowGradeDetail] = useState<Grade | null>(null);

  useEffect(() => {
    loadAssignments();
    loadEnrolledClasses();
  }, [user?.id]);

  const loadEnrolledClasses = async () => {
    if (!user?.id) return;
    try {
      const { data: enrollments } = await supabase
        .from('class_enrollments')
        .select('class_id, classes(name, subject)')
        .eq('student_id', user.id);
      const classes = (enrollments || [])
        .map((row: any) => ({ id: row.class_id, name: row.classes?.name || 'Class', subject: row.classes?.subject }))
        .filter((row) => row.id);
      setEnrolledClasses(classes);
    } catch {
      // class picker is optional; ignore and let students type a subject
    }
  };

  const loadAssignments = async () => {
    if (!user?.id) {
      console.warn('⚠️  No user ID available');
      return;
    }

    setLoading(true);
    setError('');

    try {
      console.log('📚 Loading assignments for user:', user.id);
      
      const { data: enrollments, error: enrollmentError } = await supabase
        .from('class_enrollments')
        .select('class_id')
        .eq('student_id', user.id);

      if (enrollmentError) throw enrollmentError;

      const classIds = (enrollments || []).map((enrollment) => enrollment.class_id).filter(Boolean);
      if (classIds.length === 0) {
        setAssignments([]);
        setSubmissions(new Map());
        setGrades(new Map());
        return;
      }

      // Fetch only assignments belonging to classes where this student is enrolled.
      const { data: assignments, error: assignError } = await supabase
        .from('assignments')
        .select('*')
        .in('class_id', classIds)
        .order('due_date', { ascending: true });

      if (assignError) {
        if (assignError.message?.includes('Could not find the table') || assignError.code === 'PGRST205' || assignError.code === '42P01') {
          console.warn('⚠️ Assignments table is not available yet; showing empty state.');
          setAssignments([]);
          setSubmissions(new Map());
          setGrades(new Map());
          return;
        }
        console.error('❌ Assignment fetch error:', assignError);
        throw assignError;
      }

      console.log(`📦 Found ${assignments?.length || 0} assignments`);
      setAssignments(assignments || []);

      // Load submissions and grades for each assignment
      const submissionsMap = new Map();
      const gradesMap = new Map();

      for (const assignment of assignments || []) {
        // Load submission
        const { data: submission, error: subError } = await supabase
          .from('submissions')
          .select('*')
          .eq('assignment_id', assignment.id)
          .eq('student_id', user.id)
          .order('submission_time', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (subError && subError.code !== 'PGRST116') {
          if (subError.message?.includes('Could not find the table') || subError.code === 'PGRST205' || subError.code === '42P01') {
            console.warn(`⚠️ Submissions table is not available yet for ${assignment.id}.`);
            continue;
          }
          console.warn(`⚠️  Submission fetch error for ${assignment.id}:`, subError);
        }

        if (submission) {
          console.log(`✅ Found submission for assignment ${assignment.id}`);
          submissionsMap.set(assignment.id, submission);

          // Load grade for this submission
          const { data: grade } = await supabase
            .from('grades')
            .select('*')
            .eq('submission_id', submission.id)
            .single();

          if (grade) {
            console.log(`📊 Found grade for submission ${submission.id}`);
            gradesMap.set(assignment.id, grade);
          }
        }
      }

      console.log(`📤 Loaded ${submissionsMap.size} submissions and ${gradesMap.size} grades`);
      setSubmissions(submissionsMap);
      setGrades(gradesMap);

      // Open (self-uploaded) submissions: not linked to any teacher-created assignment
      const { data: openRows } = await supabase
        .from('submissions')
        .select('*')
        .eq('student_id', user.id)
        .is('assignment_id', null)
        .order('submission_time', { ascending: false })
        .limit(20);
      setOpenSubmissions(openRows || []);
    } catch (error: any) {
      console.error('Load Assignments Error:', error);
      setError(error.message || 'Error loading assignments. Please refresh the page.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 50 * 1024 * 1024) {
        setError('File size must be less than 50MB');
        return;
      }
      setUploadedFile(file);
      setError('');
    }
  };

  const uploadFile = async (): Promise<string | null> => {
    if (!uploadedFile || !user?.id) return null;

    setUploading(true);
    try {
      const fileExt = uploadedFile.name.split('.').pop()?.toLowerCase() || 'bin';
      const safeName = uploadedFile.name.replace(/[^a-zA-Z0-9._-]/g, '-');
      const filePath = `submissions/${selectedAssignment?.id}/${user.id}/${Date.now()}-${safeName || `submission.${fileExt}`}`;

      const { error: uploadError } = await supabase.storage
        .from(VINDI_EDU_STORAGE_BUCKETS.assignmentSubmissions)
        .upload(filePath, uploadedFile, { contentType: uploadedFile.type || 'application/octet-stream' });

      if (uploadError) throw uploadError;

      return filePath;
    } catch (error: any) {
      console.error('File Upload Error:', error);
      setError(error.message || 'Error uploading file');
      return null;
    } finally {
      setUploading(false);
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
      setError(error.message || 'Could not open your submitted file');
    }
  };

  const handleSubmit = async () => {
    if (!selectedAssignment || !user?.id) {
      setError('Invalid submission');
      return;
    }

    if (!submissionText.trim() && !uploadedFile) {
      setError('Please enter text or upload a file');
      return;
    }

    setUploading(true);
    setError('');

    try {
      let fileUrl = null;
      let fileName = null;

      if (uploadedFile) {
        fileUrl = await uploadFile();
        if (!fileUrl) {
          setError('Failed to upload file. Please try again.');
          return;
        }
        fileName = uploadedFile.name;
      }

      // Check if assignment is late
      const dueDate = new Date(selectedAssignment.due_date);
      const isLate = new Date() > dueDate;

      console.log('📤 Submitting assignment...', {
        assignment_id: selectedAssignment.id,
        student_id: user.id,
        has_file: !!fileUrl,
        is_late: isLate
      });

      const existingSubmission = submissions.get(selectedAssignment.id);
      let submissionQuery = supabase.from('submissions');
      const submissionPayload = {
        assignment_id: selectedAssignment.id,
        student_id: user.id,
        submission_text: submissionText || null,
        file_url: fileUrl,
        file_name: fileName,
        is_late: isLate,
        status: 'submitted',
        updated_at: new Date().toISOString(),
      };

      const { data: submission, error: submitError } = existingSubmission
        ? await submissionQuery
            .update(submissionPayload)
            .eq('id', existingSubmission.id)
            .select()
            .single()
        : await submissionQuery
            .insert(submissionPayload)
            .select()
            .single();

      if (submitError) {
        console.error('❌ Submission error:', submitError);
        throw submitError;
      }

      console.log('✅ Submission created:', submission);

      // Update local state
      submissions.set(selectedAssignment.id, submission);
      setSubmissions(new Map(submissions));

      setSuccess('✅ Assignment submitted successfully to your teacher!');
      setShowSubmitModal(false);
      setSubmissionText('');
      setUploadedFile(null);

      // Reload assignments to reflect the change in UI
      setTimeout(async () => {
        await loadAssignments();
        setSuccess('');
      }, 1500);
    } catch (error: any) {
      console.error('Submit Error:', error);
      setError(error.message || 'Error submitting assignment. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleOpenUpload = async () => {
    if (!user?.id) return;
    if (!uploadTitle.trim()) {
      setError('Give your work a title so your teacher knows what it is.');
      return;
    }
    if (!submissionText.trim() && !uploadedFile) {
      setError('Please enter text or upload a file.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      let fileUrl: string | null = null;
      let fileName: string | null = null;
      if (uploadedFile) {
        const fileExt = uploadedFile.name.split('.').pop()?.toLowerCase() || 'bin';
        const safeName = uploadedFile.name.replace(/[^a-zA-Z0-9._-]/g, '-');
        const filePath = `submissions/open/${user.id}/${Date.now()}-${safeName || `submission.${fileExt}`}`;
        const { error: uploadError } = await supabase.storage
          .from(VINDI_EDU_STORAGE_BUCKETS.assignmentSubmissions)
          .upload(filePath, uploadedFile, { contentType: uploadedFile.type || 'application/octet-stream' });
        if (uploadError) throw uploadError;
        fileUrl = filePath;
        fileName = uploadedFile.name;
      }
      const payload = {
        assignment_id: null,
        class_id: uploadClassId || null,
        student_id: user.id,
        title: uploadTitle.trim().slice(0, 160),
        subject: uploadSubject.trim() || null,
        submission_text: submissionText || null,
        file_url: fileUrl,
        file_name: fileName,
        is_late: false,
        status: 'submitted',
        submission_time: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const { data: submission, error: submitError } = await supabase.from('submissions').insert(payload).select().single();
      if (submitError) throw submitError;
      setOpenSubmissions((current) => [submission, ...current]);
      setSuccess('✅ Your work was uploaded and sent to your teacher for marking.');
      setShowUploadModal(false);
      setUploadTitle('');
      setUploadSubject('');
      setUploadClassId('');
      setSubmissionText('');
      setUploadedFile(null);
      setTimeout(() => setSuccess(''), 4000);
    } catch (err: any) {
      setError(err?.message || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const getStatusColor = (status: string, isLate: boolean) => {
    if (status === 'graded') return 'bg-emerald-100 text-emerald-700';
    if (isLate) return 'bg-rose-100 text-rose-700';
    if (status === 'submitted') return 'bg-blue-100 text-blue-700';
    return 'bg-gray-100 text-gray-700';
  };

  const getStatusLabel = (status: string, isLate: boolean) => {
    if (status === 'graded') return 'Graded';
    if (isLate) return 'Submitted Late';
    if (status === 'submitted') return 'Submitted';
    return 'Pending';
  };

  const getDaysUntilDue = (dueDate: string) => {
    const today = new Date();
    const due = new Date(dueDate);
    const diffTime = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return 'Overdue';
    if (diffDays === 0) return 'Due today';
    if (diffDays === 1) return 'Due tomorrow';
    return `${diffDays} days left`;
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'test':
        return '📝';
      case 'exam':
        return '🎓';
      case 'assignment':
        return '📋';
      default:
        return '📄';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4 flex-1">
            <div className="bg-blue-600 text-white p-3 rounded-lg">
              <Upload className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-bold text-gray-900 text-lg">Submission Portal</h2>
              <p className="text-gray-600 text-sm mt-1">
                Submit your assignments, tests, and exams. Teachers will grade and provide feedback.
              </p>
            </div>
          </div>
          <button
            onClick={() => loadAssignments()}
            disabled={loading}
            className="flex-shrink-0 p-2 hover:bg-blue-100 rounded-lg transition disabled:opacity-50"
            title="Refresh assignments"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
            ) : (
              <RotateCcw className="w-5 h-5 text-blue-600" />
            )}
          </button>
        </div>
        <button
          onClick={() => setShowUploadModal(true)}
          className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm transition"
        >
          <Upload className="w-4 h-4" />
          Upload your assignment / test / exam work
        </button>
        <p className="text-xs text-gray-500 mt-1.5">No assignment from your teacher yet? Upload your completed work here and it goes straight to your teacher for marking.</p>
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

      {/* Self-uploaded work */}
      {openSubmissions.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-bold text-gray-900 text-sm uppercase tracking-wide">Uploaded by you</h3>
          {openSubmissions.map((submission) => (
            <div key={submission.id} className="bg-white border border-gray-200 rounded-xl p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900">{(submission as any).title || 'Uploaded work'}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    {(submission as any).subject ? `${(submission as any).subject} · ` : ''}
                    {new Date(submission.submission_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </p>
                  {submission.submission_text && <p className="text-sm text-gray-600 mt-2 line-clamp-2">{submission.submission_text}</p>}
                </div>
                <div className="flex-shrink-0 flex items-center gap-2">
                  {submission.file_url && (
                    <button type="button" onClick={() => openSubmissionFile(submission.file_url!)} className="text-xs text-blue-600 hover:text-blue-700 font-medium">View file</button>
                  )}
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${submission.status === 'graded' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                    {submission.status === 'graded' ? 'Marked' : 'Awaiting marking'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Assignments List */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      ) : assignments.length === 0 ? (
        <div className="bg-gray-50 rounded-xl p-12 text-center">
          <FileText className="w-16 h-16 mx-auto mb-4 opacity-30" />
          <p className="font-medium text-gray-900">No assignments yet</p>
          <p className="text-sm text-gray-500 mt-1">Check back later for assignments from your teachers</p>
        </div>
      ) : (
        <div className="space-y-3">
          {assignments.map((assignment) => {
            const submission = submissions.get(assignment.id);
            const grade = grades.get(assignment.id);
            const isOverdue = new Date() > new Date(assignment.due_date);

            return (
              <div
                key={assignment.id}
                className="bg-white border border-gray-200 rounded-xl p-5 hover:shadow-md transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    {/* Title and Type */}
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-2xl">{getTypeIcon(assignment.assignment_type)}</span>
                      <h3 className="font-bold text-gray-900 text-lg truncate">{assignment.title}</h3>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700 whitespace-nowrap">
                        {assignment.assignment_type.toUpperCase()}
                      </span>
                    </div>

                    {/* Description */}
                    <p className="text-sm text-gray-600 mb-3 line-clamp-2">{assignment.description}</p>

                    {/* Details */}
                    <div className="grid sm:grid-cols-3 gap-3 text-sm mb-4">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-gray-400" />
                        <span className={isOverdue && !submission ? 'text-rose-600 font-medium' : 'text-gray-600'}>
                          {getDaysUntilDue(assignment.due_date)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Award className="w-4 h-4 text-gray-400" />
                        <span className="text-gray-600">Total: {assignment.total_marks} marks</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-gray-600">Subject: {assignment.subject}</span>
                      </div>
                    </div>

                    {/* Submission Status */}
                    {submission ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(
                              submission.status,
                              submission.is_late
                            )}`}
                          >
                            {submission.is_late && submission.status === 'submitted' && '⏰ '}
                            {getStatusLabel(submission.status, submission.is_late)}
                          </span>
                          <span className="text-xs text-gray-500">
                            {new Date(submission.submission_time).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {submission.file_url && (
                            <button
                              type="button"
                              onClick={() => openSubmissionFile(submission.file_url!)}
                              className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                            >
                              View file
                            </button>
                          )}
                        </div>

                        {/* Grade if available */}
                        {grade && (
                          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-medium text-emerald-900">Marks: {grade.marks_obtained}/{grade.total_marks}</span>
                              <span className="text-lg font-bold text-emerald-600">{grade.percentage}%</span>
                            </div>
                            {grade.feedback && (
                              <button
                                onClick={() => setShowGradeDetail(grade)}
                                className="text-xs text-emerald-700 hover:text-emerald-900 font-medium flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" />
                                View Feedback
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-sm text-gray-500">Not submitted yet</div>
                    )}
                  </div>

                  {/* Action Button */}
                  {!submission ? (
                    <button
                      onClick={() => {
                        setSelectedAssignment(assignment);
                        setShowSubmitModal(true);
                      }}
                      disabled={isOverdue}
                      className={`flex-shrink-0 px-4 py-2 rounded-lg font-medium transition flex items-center gap-2 whitespace-nowrap ${
                        isOverdue
                          ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      <Upload className="w-4 h-4" />
                      Submit
                    </button>
                  ) : submission.status !== 'graded' ? (
                    <button
                      onClick={() => {
                        setSelectedAssignment(assignment);
                        setSubmissionText(submission.submission_text || '');
                        setShowSubmitModal(true);
                      }}
                      className="flex-shrink-0 px-4 py-2 rounded-lg font-medium transition flex items-center gap-2 whitespace-nowrap bg-blue-600 hover:bg-blue-700 text-white"
                    >
                      <Upload className="w-4 h-4" />
                      Resubmit
                    </button>
                  ) : (
                    <div className="text-center">
                      <CheckCircle className="w-6 h-6 text-emerald-600 mb-1" />
                      <span className="text-xs text-gray-500">Submitted</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Open Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900 text-lg">Upload your work</h3>
                <p className="text-sm text-gray-600">Assignment, test or exam work — your teacher will mark it on the portal.</p>
              </div>
              <button onClick={() => { setShowUploadModal(false); setUploadTitle(''); setUploadSubject(''); setUploadClassId(''); setSubmissionText(''); setUploadedFile(null); }} className="text-gray-400 hover:text-gray-600"><X className="w-6 h-6" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                <input value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} placeholder="e.g. Term 2 Mathematics test script" maxLength={160} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                  <input value={uploadSubject} onChange={(e) => setUploadSubject(e.target.value)} placeholder="e.g. Mathematics" maxLength={80} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Class</label>
                  <select value={uploadClassId} onChange={(e) => setUploadClassId(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none">
                    <option value="">General / not linked to a class</option>
                    {enrolledClasses.map((cls) => <option key={cls.id} value={cls.id}>{cls.name}{cls.subject ? ` — ${cls.subject}` : ''}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes for your teacher (optional)</label>
                <textarea value={submissionText} onChange={(e) => setSubmissionText(e.target.value)} placeholder="Anything the marker should know, or type your answers here…" rows={4} className="w-full px-4 py-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none resize-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Upload from your device</label>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-blue-400 transition bg-gray-50">
                  <input type="file" onChange={handleFileUpload} className="hidden" id="open-file-upload" accept=".pdf,.doc,.docx,.txt,.zip,.jpg,.jpeg,.png" disabled={uploading} />
                  <label htmlFor="open-file-upload" className="cursor-pointer flex flex-col items-center gap-2">
                    {uploadedFile ? (
                      <div className="space-y-2">
                        <File className="w-8 h-8 mx-auto text-emerald-600" />
                        <p className="font-medium text-gray-900">{uploadedFile.name}</p>
                        <p className="text-xs text-gray-500">{(uploadedFile.size / 1024).toFixed(1)} KB</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <Upload className="w-8 h-8 mx-auto text-gray-400" />
                        <p className="font-medium text-gray-700">Choose a file from your device</p>
                        <p className="text-xs text-gray-500">PDF, DOC, DOCX, TXT, ZIP, JPG, PNG (Max 50MB)</p>
                      </div>
                    )}
                  </label>
                </div>
              </div>
            </div>
            <div className="border-t border-gray-200 px-6 py-4 flex gap-3 justify-end bg-gray-50">
              <button onClick={() => { setShowUploadModal(false); setUploadTitle(''); setUploadSubject(''); setUploadClassId(''); setSubmissionText(''); setUploadedFile(null); }} className="px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition">Cancel</button>
              <button onClick={() => void handleOpenUpload()} disabled={uploading || !uploadTitle.trim() || (!submissionText.trim() && !uploadedFile)} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white rounded-lg font-medium transition flex items-center gap-2">
                {uploading ? (<><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</>) : (<><Send className="w-4 h-4" /> Send to teacher</>)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Modal */}
      {showSubmitModal && selectedAssignment && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900 text-lg">{selectedAssignment.title}</h3>
                <p className="text-sm text-gray-600">Submit your work below</p>
              </div>
              <button
                onClick={() => {
                  setShowSubmitModal(false);
                  setSubmissionText('');
                  setUploadedFile(null);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {/* Instructions */}
              {selectedAssignment.instructions && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <h4 className="font-medium text-blue-900 text-sm mb-2">Instructions</h4>
                  <p className="text-sm text-blue-800 whitespace-pre-wrap">{selectedAssignment.instructions}</p>
                </div>
              )}

              {/* File Reference */}
              {selectedAssignment.file_url && (
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <File className="w-5 h-5 text-gray-600" />
                    <span className="text-sm text-gray-700">Assignment file available</span>
                  </div>
                  <a
                    href={selectedAssignment.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:text-blue-700 font-medium text-sm flex items-center gap-1"
                  >
                    <Download className="w-4 h-4" />
                    Download
                  </a>
                </div>
              )}

              {/* Text Submission */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Your Answer (Optional)</label>
                <textarea
                  value={submissionText}
                  onChange={(e) => setSubmissionText(e.target.value)}
                  placeholder="Type your answer or solution here..."
                  rows={6}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition resize-none"
                />
              </div>

              {/* File Upload */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Upload from your device (Optional)</label>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-blue-400 transition bg-gray-50">
                  <input
                    type="file"
                    onChange={handleFileUpload}
                    className="hidden"
                    id="file-upload"
                    accept=".pdf,.doc,.docx,.txt,.zip,.jpg,.jpeg,.png"
                    disabled={uploading}
                  />
                  <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center gap-2">
                    {uploadedFile ? (
                      <div className="space-y-2">
                        <File className="w-8 h-8 mx-auto text-emerald-600" />
                        <p className="font-medium text-gray-900">{uploadedFile.name}</p>
                        <p className="text-xs text-gray-500">{(uploadedFile.size / 1024).toFixed(1)} KB</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <Upload className="w-8 h-8 mx-auto text-gray-400" />
                        <p className="font-medium text-gray-700">Choose a file from your device</p>
                        <p className="text-xs text-gray-500">PDF, DOC, DOCX, TXT, ZIP, JPG, PNG (Max 50MB)</p>
                      </div>
                    )}
                  </label>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="border-t border-gray-200 px-6 py-4 flex gap-3 justify-end bg-gray-50">
              <button
                onClick={() => {
                  setShowSubmitModal(false);
                  setSubmissionText('');
                  setUploadedFile(null);
                }}
                className="px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                disabled={uploading || (!submissionText.trim() && !uploadedFile)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white rounded-lg font-medium transition flex items-center gap-2"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Submit
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Grade Detail Modal */}
      {showGradeDetail && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full">
            <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h3 className="font-bold text-gray-900">Grade Details</h3>
              <button
                onClick={() => setShowGradeDetail(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-emerald-50 rounded-lg p-4 text-center space-y-2">
                <p className="text-sm text-emerald-700">Your Marks</p>
                <p className="text-4xl font-bold text-emerald-600">
                  {showGradeDetail.marks_obtained}/{showGradeDetail.total_marks}
                </p>
                <p className="text-lg font-semibold text-emerald-700">{showGradeDetail.percentage}%</p>
              </div>

              {showGradeDetail.feedback && (
                <div className="space-y-2">
                  <h4 className="font-medium text-gray-900">Teacher's Feedback</h4>
                  <div className="bg-gray-50 rounded-lg p-4 text-sm text-gray-700 whitespace-pre-wrap">
                    {showGradeDetail.feedback}
                  </div>
                </div>
              )}

              <p className="text-xs text-gray-500 text-center">
                Graded on:{' '}
                {new Date(showGradeDetail.graded_at).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>

            <div className="border-t border-gray-200 px-6 py-4">
              <button
                onClick={() => setShowGradeDetail(null)}
                className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition"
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
