import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { AlertCircle, CheckCircle, Download, MessageSquare } from 'lucide-react';
import assignmentService from '@/lib/assignmentService';

interface Assignment {
  id: string;
  title: string;
  description: string;
  due_date: string;
  created_at: string;
}

interface Submission {
  id: string;
  assignment_id: string;
  student_id: string;
  submission_file_path: string;
  submitted_at: string;
  student_name?: string;
  student_email?: string;
  grade?: number;
  feedback?: string;
}

interface TeacherGradingProps {
  classId: string;
  assignment: Assignment;
  onGradingComplete?: () => void;
}

export default function TeacherGrading({
  classId,
  assignment,
  onGradingComplete,
}: TeacherGradingProps) {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [grades, setGrades] = useState<Map<string, { grade: number; feedback: string }>>(new Map());
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  useEffect(() => {
    loadSubmissions();
  }, [assignment.id]);

  const loadSubmissions = async () => {
    try {
      setIsLoading(true);
      const data = await assignmentService.getAssignmentSubmissions(assignment.id);
      setSubmissions(data as Submission[]);

      // Initialize grades map from submissions with existing grades
      const gradesMap = new Map();
      data.forEach((submission: any) => {
        if (submission.grade) {
          gradesMap.set(submission.id, {
            grade: submission.grade,
            feedback: submission.feedback || '',
          });
        }
      });
      setGrades(gradesMap);
    } catch (err) {
      console.error('Error loading submissions:', err);
      setError('Failed to load submissions');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadSubmission = async (submission: Submission) => {
    try {
      const url = await assignmentService.getSignedDownloadUrl(
        'assignments',
        submission.submission_file_path
      );
      window.open(url, '_blank');
    } catch (err) {
      console.error('Error downloading submission:', err);
      setError('Failed to download submission');
    }
  };

  const handleGradeChange = (submissionId: string, grade: number) => {
    const current = grades.get(submissionId) || { grade: 0, feedback: '' };
    setGrades(new Map(grades).set(submissionId, { ...current, grade }));
  };

  const handleFeedbackChange = (submissionId: string, feedback: string) => {
    const current = grades.get(submissionId) || { grade: 0, feedback: '' };
    setGrades(new Map(grades).set(submissionId, { ...current, feedback }));
  };

  const handleSaveGrade = async (submissionId: string) => {
    const gradeData = grades.get(submissionId);
    if (!gradeData) {
      setError('Please enter a grade');
      return;
    }

    setSubmittingId(submissionId);
    try {
      const userId = (await (await import('@/lib/supabase')).supabase.auth.getUser()).data.user?.id;
      if (!userId) throw new Error('Not authenticated');

      await assignmentService.gradeSubmission(
        submissionId,
        userId,
        gradeData.grade,
        100,
        gradeData.feedback
      );

      // Reload submissions
      await loadSubmissions();
      setError('');
    } catch (err) {
      console.error('Error saving grade:', err);
      setError(err instanceof Error ? err.message : 'Failed to save grade');
    } finally {
      setSubmittingId(null);
    }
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

  const submittedCount = submissions.length;
  const gradedCount = submissions.filter((s: any) => s.grade !== null && s.grade !== undefined).length;

  if (isLoading) {
    return <div className="text-center text-gray-400">Loading submissions...</div>;
  }

  return (
    <div className="space-y-4">
      {/* Header Stats */}
      <Card className="bg-slate-900 border-slate-700 p-4">
        <div className="flex justify-between items-center">
          <div>
            <p className="text-gray-400 text-sm">Submissions</p>
            <p className="text-2xl font-bold text-white">{submittedCount}</p>
          </div>
          <div>
            <p className="text-gray-400 text-sm">Graded</p>
            <p className="text-2xl font-bold text-green-400">{gradedCount}</p>
          </div>
          <div>
            <p className="text-gray-400 text-sm">Pending</p>
            <p className="text-2xl font-bold text-yellow-400">{submittedCount - gradedCount}</p>
          </div>
        </div>
      </Card>

      {error && (
        <div className="flex items-start gap-3 p-3 bg-red-900/20 border border-red-800 rounded text-red-300">
          <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {submissions.length === 0 ? (
        <Card className="bg-slate-900 border-slate-700 p-8 text-center">
          <p className="text-gray-400">No submissions yet</p>
        </Card>
      ) : (
        submissions.map((submission) => {
          const gradeData = grades.get(submission.id);
          const isGraded = gradeData && gradeData.grade > 0;

          return (
            <Card
              key={submission.id}
              className="bg-slate-900 border-slate-700 p-4 hover:bg-slate-800 transition cursor-pointer"
              onClick={() => setExpandedId(expandedId === submission.id ? null : submission.id)}
            >
              {/* Header */}
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h3 className="font-semibold text-white">{submission.student_name || 'Student'}</h3>
                  <p className="text-sm text-gray-400">{submission.student_email}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Submitted: {formatDate(submission.submitted_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {isGraded ? (
                    <div className="text-right">
                      <p className="text-2xl font-bold text-green-400">{gradeData.grade}</p>
                      <CheckCircle className="w-5 h-5 text-green-400 mt-1" />
                    </div>
                  ) : (
                    <p className="text-gray-500">Not graded</p>
                  )}
                </div>
              </div>

              {/* Expanded Section */}
              {expandedId === submission.id && (
                <div className="mt-4 pt-4 border-t border-slate-700 space-y-4">
                  {/* Download Button */}
                  <Button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownloadSubmission(submission);
                    }}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Download Submission
                  </Button>

                  {/* Grading Form */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-1">
                        Grade (0-100)
                      </label>
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        value={gradeData?.grade || ''}
                        onChange={(e) => handleGradeChange(submission.id, parseFloat(e.target.value) || 0)}
                        placeholder="Enter grade"
                        className="bg-slate-800 border-slate-600 text-white placeholder-gray-500"
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-1 flex items-center gap-2">
                        <MessageSquare className="w-4 h-4" />
                        Feedback
                      </label>
                      <Textarea
                        value={gradeData?.feedback || ''}
                        onChange={(e) => handleFeedbackChange(submission.id, e.target.value)}
                        placeholder="Provide feedback to the student..."
                        rows={4}
                        className="bg-slate-800 border-slate-600 text-white placeholder-gray-500"
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>

                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSaveGrade(submission.id);
                      }}
                      disabled={submittingId === submission.id || !gradeData?.grade}
                      className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600"
                    >
                      {submittingId === submission.id ? 'Saving...' : 'Save Grade & Feedback'}
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          );
        })
      )}
    </div>
  );
}
