import React, { useState, useEffect } from 'react';
import { supabase } from '@vindi-edu/lib/supabase';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import {
  Award,
  AlertCircle,
  Loader2,
  TrendingUp,
  Calendar,
  Eye,
  X,
} from 'lucide-react';

interface GradeWithAssignment {
  id: string;
  submission_id: string;
  assignment_id: string;
  marks_obtained: number;
  total_marks: number;
  percentage: number;
  feedback: string;
  graded_at: string;
  status: string;
  assignment_title: string;
  assignment_type: string;
  teacher_name: string;
}

export default function StudentGradesView() {
  const { user } = useAuth();
  const [grades, setGrades] = useState<GradeWithAssignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedGrade, setSelectedGrade] = useState<GradeWithAssignment | null>(null);
  const [filter, setFilter] = useState<'all' | 'test' | 'assignment' | 'exam'>('all');

  useEffect(() => {
    loadGrades();
  }, [user?.id]);

  const loadGrades = async () => {
    if (!user?.id) return;

    setLoading(true);
    setError('');

    try {
      const { data, error: fetchError } = await supabase
        .from('grades')
        .select(`
          id,
          submission_id,
          assignment_id,
          marks_obtained,
          total_marks,
          percentage,
          feedback,
          graded_at,
          status,
          teacher_id,
          assignments:assignment_id(title, assignment_type)
        `)
        .eq('student_id', user.id)
        .eq('status', 'graded')
        .order('graded_at', { ascending: false });

      if (fetchError) {
        console.warn('Grades table unavailable, falling back to empty state:', fetchError.message);
        setGrades([]);
        return;
      }

      // Map to include assignment details
      // Fetch teacher email separately if needed to avoid relationship issues
      const gradesWithDetails: GradeWithAssignment[] = (data || []).map((grade: any) => ({
        id: grade.id,
        submission_id: grade.submission_id,
        assignment_id: grade.assignment_id,
        marks_obtained: grade.marks_obtained,
        total_marks: grade.total_marks,
        percentage: parseFloat(grade.percentage),
        feedback: grade.feedback,
        graded_at: grade.graded_at,
        status: grade.status,
        assignment_title: grade.assignments?.title || 'Unknown Assignment',
        assignment_type: grade.assignments?.assignment_type || 'assignment',
        teacher_name: 'Teacher', // Teacher details will be fetched separately if needed
      }));

      setGrades(gradesWithDetails);
    } catch (error: any) {
      console.error('Load Grades Error:', error);
      setError(error.message || 'Error loading grades');
    } finally {
      setLoading(false);
    }
  };

  const getGradeColor = (percentage: number) => {
    if (percentage >= 80) return { bg: 'bg-emerald-50', border: 'border-emerald-200', text: 'text-emerald-700', bar: 'bg-emerald-500' };
    if (percentage >= 70) return { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', bar: 'bg-blue-500' };
    if (percentage >= 60) return { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', bar: 'bg-amber-500' };
    return { bg: 'bg-rose-50', border: 'border-rose-200', text: 'text-rose-700', bar: 'bg-rose-500' };
  };

  const getGradeLabel = (percentage: number) => {
    if (percentage >= 90) return 'A+';
    if (percentage >= 80) return 'A';
    if (percentage >= 70) return 'B';
    if (percentage >= 60) return 'C';
    if (percentage >= 50) return 'D';
    return 'F';
  };

  const calculateStats = () => {
    if (grades.length === 0) return { average: 0, highest: 0, lowest: 0 };

    const percentages = grades.map((g) => g.percentage);
    const average = percentages.reduce((a, b) => a + b, 0) / percentages.length;
    const highest = Math.max(...percentages);
    const lowest = Math.min(...percentages);

    return { average: average.toFixed(1), highest, lowest };
  };

  const filteredGrades = grades.filter(
    (grade) => filter === 'all' || grade.assignment_type === filter
  );

  const stats = calculateStats();
  const colors = getGradeColor(parseFloat(stats.average as string));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-xl p-6">
        <div className="flex items-start gap-4">
          <div className="bg-emerald-600 text-white p-3 rounded-lg">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-bold text-gray-900 text-lg">Your Grades</h2>
            <p className="text-gray-600 text-sm mt-1">
              View all your graded assignments, tests, and exams with feedback
            </p>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-3 text-rose-700">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* Stats Cards */}
      {grades.length > 0 && (
        <div className="grid md:grid-cols-4 gap-4">
          <div className={`${colors.bg} border ${colors.border} rounded-xl p-4`}>
            <p className={`text-sm font-medium ${colors.text}`}>Average Score</p>
            <p className={`text-3xl font-bold ${colors.text} mt-2`}>{stats.average}%</p>
            <p className={`text-xs ${colors.text} mt-1`}>{getGradeLabel(parseFloat(stats.average as string))}</p>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
            <p className="text-sm font-medium text-emerald-700">Highest Score</p>
            <p className="text-3xl font-bold text-emerald-600 mt-2">{stats.highest}%</p>
            <p className="text-xs text-emerald-600 mt-1">{getGradeLabel(stats.highest as any)}</p>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
            <p className="text-sm font-medium text-amber-700">Lowest Score</p>
            <p className="text-3xl font-bold text-amber-600 mt-2">{stats.lowest}%</p>
            <p className="text-xs text-amber-600 mt-1">{getGradeLabel(stats.lowest as any)}</p>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
            <p className="text-sm font-medium text-blue-700">Graded Items</p>
            <p className="text-3xl font-bold text-blue-600 mt-2">{grades.length}</p>
            <p className="text-xs text-blue-600 mt-1">assignments total</p>
          </div>
        </div>
      )}

      {/* Filter */}
      {grades.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {[
            { id: 'all', label: 'All' },
            { id: 'assignment', label: 'Assignments' },
            { id: 'test', label: 'Tests' },
            { id: 'exam', label: 'Exams' },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id as any)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                filter === f.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Grades List */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
        </div>
      ) : filteredGrades.length === 0 ? (
        <div className="bg-gray-50 rounded-xl p-12 text-center">
          <Award className="w-16 h-16 mx-auto mb-4 opacity-30" />
          <p className="font-medium text-gray-900">
            {grades.length === 0 ? 'No grades yet' : 'No grades in this category'}
          </p>
          <p className="text-sm text-gray-500 mt-1">
            {grades.length === 0
              ? 'Grades will appear here once teachers grade your submissions'
              : 'Try selecting a different category'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGrades.map((grade) => {
            const colors = getGradeColor(grade.percentage);

            return (
              <div
                key={grade.id}
                className={`${colors.bg} border ${colors.border} rounded-xl p-5 hover:shadow-md transition cursor-pointer`}
                onClick={() => setSelectedGrade(grade)}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    {/* Title */}
                    <h3 className="font-bold text-gray-900 mb-1">{grade.assignment_title}</h3>

                    {/* Details */}
                    <div className="grid sm:grid-cols-3 gap-3 text-sm mb-3">
                      <div>
                        <p className="text-xs text-gray-500 uppercase tracking-wide">Type</p>
                        <p className="text-gray-700 font-medium">{grade.assignment_type.toUpperCase()}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 uppercase tracking-wide">Teacher</p>
                        <p className="text-gray-700 font-medium truncate">{grade.teacher_name}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 uppercase tracking-wide">Graded</p>
                        <p className="text-gray-700 font-medium">
                          {new Date(grade.graded_at).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </p>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${colors.bar}`}
                          style={{ width: `${grade.percentage}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-500 whitespace-nowrap">
                        {grade.percentage}%
                      </span>
                    </div>
                  </div>

                  {/* Grade Display */}
                  <div className="flex-shrink-0 text-right">
                    <p className={`text-4xl font-bold ${colors.text}`}>
                      {getGradeLabel(grade.percentage)}
                    </p>
                    <p className={`text-sm font-semibold ${colors.text}`}>
                      {grade.marks_obtained}/{grade.total_marks}
                    </p>
                  </div>
                </div>

                {/* Feedback Preview */}
                {grade.feedback && (
                  <div className="mt-3 pt-3 border-t border-opacity-50 border-current">
                    <p className="text-xs font-medium text-gray-600 mb-1">💬 Teacher Feedback</p>
                    <p className="text-sm text-gray-700 line-clamp-2">{grade.feedback}</p>
                  </div>
                )}

                {/* View Details */}
                <button className={`text-xs font-medium ${colors.text} mt-3 flex items-center gap-1 hover:opacity-75`}>
                  <Eye className="w-3 h-3" />
                  View Details
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Grade Detail Modal */}
      {selectedGrade && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full">
            {/* Modal Header */}
            <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h3 className="font-bold text-gray-900 text-lg">{selectedGrade.assignment_title}</h3>
              <button
                onClick={() => setSelectedGrade(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {/* Grade Card */}
              <div className={`${getGradeColor(selectedGrade.percentage).bg} border ${getGradeColor(selectedGrade.percentage).border} rounded-xl p-6 text-center space-y-3`}>
                <p className={`text-sm font-medium ${getGradeColor(selectedGrade.percentage).text}`}>
                  Your Score
                </p>
                <p className={`text-5xl font-bold ${getGradeColor(selectedGrade.percentage).text}`}>
                  {getGradeLabel(selectedGrade.percentage)}
                </p>
                <p className={`text-2xl font-bold ${getGradeColor(selectedGrade.percentage).text}`}>
                  {selectedGrade.marks_obtained}/{selectedGrade.total_marks}
                </p>
                <p className={`text-lg font-semibold ${getGradeColor(selectedGrade.percentage).text}`}>
                  {selectedGrade.percentage}%
                </p>
              </div>

              {/* Details Grid */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-xs text-gray-600 uppercase tracking-wide font-medium">Type</p>
                  <p className="text-gray-900 font-semibold mt-1">{selectedGrade.assignment_type.toUpperCase()}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-xs text-gray-600 uppercase tracking-wide font-medium">Teacher</p>
                  <p className="text-gray-900 font-semibold mt-1">{selectedGrade.teacher_name}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-xs text-gray-600 uppercase tracking-wide font-medium">Graded Date</p>
                  <p className="text-gray-900 font-semibold mt-1">
                    {new Date(selectedGrade.graded_at).toLocaleDateString('en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-xs text-gray-600 uppercase tracking-wide font-medium">Status</p>
                  <p className="text-emerald-600 font-semibold mt-1">✓ Graded</p>
                </div>
              </div>

              {/* Feedback */}
              {selectedGrade.feedback && (
                <div>
                  <h4 className="font-bold text-gray-900 mb-2">Teacher's Feedback</h4>
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-gray-700 whitespace-pre-wrap">
                    {selectedGrade.feedback}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="border-t border-gray-200 px-6 py-4">
              <button
                onClick={() => setSelectedGrade(null)}
                className="w-full px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium transition"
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
