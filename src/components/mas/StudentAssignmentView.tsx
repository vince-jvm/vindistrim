import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertCircle, FileText, Download, Upload, CheckCircle, Clock, Brain } from 'lucide-react';
import assignmentService from '@/lib/assignmentService';
import { schoolSupabase as supabase } from '@/lib/schoolSupabase';
import StudentAIAssignment from './StudentAIAssignment';

interface Assignment {
  id: string;
  class_id: string;
  teacher_id: string;
  title: string;
  description: string;
  instructions: string;
  assignment_file_path: string;
  file_type: string;
  due_date: string;
  created_at: string;
  updated_at: string;
}

interface AssignmentSubmission {
  id: string;
  assignment_id: string;
  student_id: string;
  submission_file_path: string;
  file_type: string;
  submitted_at: string;
  updated_at: string;
}

interface StudentAssignmentViewProps {
  classId: string;
  studentId: string;
}

export default function StudentAssignmentView({
  classId,
  studentId,
}: StudentAssignmentViewProps) {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Map<string, AssignmentSubmission>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [showAI, setShowAI] = useState(false);
  const [selectedAssignmentForAI, setSelectedAssignmentForAI] = useState<Assignment | null>(null);
  const [studentLevel, setStudentLevel] = useState<string>('secondary');

  useEffect(() => {
    loadAssignments();
    loadStudentLevel();
  }, [classId]);

  const loadStudentLevel = async () => {
    try {
      const { data: profile } = await supabase.auth.getUser();
      if (profile?.user?.id) {
        const { data } = await supabase
          .from('users')
          .select('user_level')
          .eq('id', profile.user.id)
          .single();
        setStudentLevel(data?.user_level || 'secondary');
      }
    } catch (err) {
      console.error('Error loading student level:', err);
    }
  };

  const loadAssignments = async () => {
    try {
      setIsLoading(true);
      const data = await assignmentService.getStudentAssignments(studentId, classId);
      setAssignments(data);

      // Load submissions for each assignment
      const submissionsMap = new Map();
      for (const assignment of data) {
        const submission = await assignmentService.getStudentSubmission(assignment.id, studentId);
        if (submission) {
          submissionsMap.set(assignment.id, submission);
        }
      }
      setSubmissions(submissionsMap);
    } catch (err) {
      console.error('Error loading assignments:', err);
      setError('Failed to load assignments');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadAssignment = async (assignment: Assignment) => {
    try {
      const url = await assignmentService.getSignedDownloadUrl('assignments', assignment.assignment_file_path);
      window.open(url, '_blank');
    } catch (err) {
      console.error('Error downloading assignment:', err);
      setError('Failed to download assignment');
    }
  };

  const handleSubmitAssignment = async (assignmentId: string) => {
    const fileInput = document.getElementById(`submit-${assignmentId}`) as HTMLInputElement;
    const file = fileInput?.files?.[0];

    if (!file) {
      setError('Please select a file');
      return;
    }

    // Validate Word document
    const validTypes = [
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (!validTypes.includes(file.type)) {
      setError('Please submit a Word document (.doc or .docx)');
      return;
    }

    setSubmittingId(assignmentId);
    try {
      const timestamp = Date.now();
      const fileName = `${classId}/${assignmentId}/${studentId}-${timestamp}.${file.name.split('.').pop()}`;

      // Upload file
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('assignments')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      // Save submission
      await assignmentService.submitAssignment(
        assignmentId,
        studentId,
        uploadData.path,
        file.type
      );

      // Reload assignments to show updated submission
      await loadAssignments();
      setError('');

      // Reset file input
      fileInput.value = '';
    } catch (err) {
      console.error('Error submitting assignment:', err);
      setError(err instanceof Error ? err.message : 'Failed to submit assignment');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleDownloadSubmission = async (submission: AssignmentSubmission) => {
    try {
      const url = await assignmentService.getSignedDownloadUrl('assignments', submission.submission_file_path);
      window.open(url, '_blank');
    } catch (err) {
      console.error('Error downloading submission:', err);
      setError('Failed to download submission');
    }
  };

  const isDueExpired = (dueDate: string) => {
    return new Date(dueDate) < new Date();
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (isLoading) {
    return <div className="text-center text-gray-400">Loading assignments...</div>;
  }

  if (assignments.length === 0) {
    return (
      <Card className="bg-slate-900 border-slate-700 p-8 text-center">
        <FileText className="w-12 h-12 text-gray-600 mx-auto mb-3" />
        <p className="text-gray-400">No assignments yet</p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-start gap-3 p-3 bg-red-900/20 border border-red-800 rounded text-red-300">
          <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {assignments.map((assignment) => {
        const submission = submissions.get(assignment.id);
        const isExpired = assignment.due_date && isDueExpired(assignment.due_date);

        return (
          <Card
            key={assignment.id}
            className="bg-slate-900 border-slate-700 p-4 hover:bg-slate-800 transition cursor-pointer"
            onClick={() => setExpandedId(expandedId === assignment.id ? null : assignment.id)}
          >
            {/* Header */}
            <div className="flex items-start justify-between mb-3">
              <div className="flex-1">
                <h3 className="font-semibold text-white text-lg">{assignment.title}</h3>
                {assignment.description && (
                  <p className="text-gray-400 text-sm mt-1">{assignment.description}</p>
                )}
              </div>
              <div className="flex items-center gap-2 ml-4">
                {submission ? (
                  <CheckCircle className="w-5 h-5 text-green-400" />
                ) : isExpired ? (
                  <Clock className="w-5 h-5 text-red-400" />
                ) : (
                  <Clock className="w-5 h-5 text-yellow-400" />
                )}
              </div>
            </div>

            {/* Meta info */}
            <div className="flex flex-wrap gap-4 text-sm text-gray-400 mb-3">
              {assignment.due_date && (
                <div className="flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  <span>Due: {formatDate(assignment.due_date)}</span>
                  {isExpired && <span className="text-red-400 ml-1">(Overdue)</span>}
                </div>
              )}
              {submission && (
                <div className="flex items-center gap-1 text-green-400">
                  <CheckCircle className="w-4 h-4" />
                  <span>Submitted: {formatDate(submission.submitted_at)}</span>
                </div>
              )}
            </div>

            {/* Expanded Details */}
            {expandedId === assignment.id && (
              <div className="mt-4 pt-4 border-t border-slate-700 space-y-4">
                {/* Instructions */}
                {assignment.instructions && (
                  <div>
                    <p className="text-sm font-medium text-gray-300 mb-2">Instructions:</p>
                    <p className="text-sm text-gray-400 whitespace-pre-wrap">{assignment.instructions}</p>
                  </div>
                )}

                {/* Download Assignment */}
                <Button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDownloadAssignment(assignment);
                  }}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Download Assignment PDF
                </Button>

                {/* AI Assistance for Tertiary Students */}
                {studentLevel === 'tertiary' && (
                  <Button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedAssignmentForAI(assignment);
                      setShowAI(true);
                    }}
                    className="w-full bg-purple-600 hover:bg-purple-700 text-white flex items-center justify-center gap-2"
                  >
                    <Brain className="w-4 h-4" />
                    Get AI Learning Assistance
                  </Button>
                )}

                {/* Submission Section */}
                <div className="space-y-3 pt-4 border-t border-slate-700">
                  <p className="text-sm font-medium text-gray-300">Submit Your Work:</p>

                  {submission ? (
                    <div className="space-y-2">
                      <p className="text-sm text-green-400 flex items-center gap-2">
                        <CheckCircle className="w-4 h-4" />
                        Submitted on {formatDate(submission.submitted_at)}
                      </p>
                      <Button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadSubmission(submission);
                        }}
                        variant="outline"
                        className="w-full border-slate-600 text-gray-300 hover:bg-slate-800"
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Download Your Submission
                      </Button>
                      <p className="text-xs text-gray-500">You can update your submission anytime</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-center w-full px-4 py-6 border-2 border-dashed border-slate-600 rounded-lg cursor-pointer hover:border-slate-500 hover:bg-slate-800/50 transition">
                        <label className="w-full text-center cursor-pointer">
                          <input
                            id={`submit-${assignment.id}`}
                            type="file"
                            accept=".doc,.docx"
                            className="hidden"
                            onChange={() => {}}
                          />
                          <div>
                            <Upload className="w-6 h-6 text-gray-400 mx-auto mb-1" />
                            <p className="text-gray-400 text-sm">Click to upload Word document</p>
                            <p className="text-xs text-gray-500">(.doc or .docx)</p>
                          </div>
                        </label>
                      </div>
                      <Button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSubmitAssignment(assignment.id);
                        }}
                        disabled={submittingId === assignment.id}
                        className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600"
                      >
                        {submittingId === assignment.id ? 'Uploading...' : 'Submit Assignment'}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>
        );
      })}

      {/* AI Assistance Modal */}
      {showAI && selectedAssignmentForAI && (
        <Card className="fixed inset-4 z-50 overflow-auto bg-slate-900 border-slate-700">
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                <Brain className="w-6 h-6 text-blue-400" />
                Student Assistancy AI
              </h2>
              <button
                onClick={() => {
                  setShowAI(false);
                  setSelectedAssignmentForAI(null);
                }}
                className="text-gray-400 hover:text-gray-200"
              >
                ✕
              </button>
            </div>
            <StudentAIAssignment
              studentId={studentId}
              assignmentId={selectedAssignmentForAI.id}
              assignmentTitle={selectedAssignmentForAI.title}
            />
          </div>
        </Card>
      )}
    </div>
  );
}
