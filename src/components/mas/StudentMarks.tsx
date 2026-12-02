import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { AlertCircle, TrendingUp, Award, BookOpen } from 'lucide-react';
import assignmentService from '@/lib/assignmentService';

interface AcademicHistoryItem {
  id: string;
  student_id: string;
  class_id: string;
  assignment_id: string;
  grade: number;
  max_grade: number;
  submission_id: string;
  grade_date: string;
  created_at: string;
  class?: { name: string };
  assignment?: { title: string };
  feedback?: string;
}

interface StudentMarksProps {
  studentId: string;
  classId?: string;
}

export default function StudentMarks({ studentId, classId }: StudentMarksProps) {
  const [academicHistory, setAcademicHistory] = useState<AcademicHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    loadAcademicHistory();
  }, [studentId]);

  const loadAcademicHistory = async () => {
    try {
      setIsLoading(true);
      const data = await assignmentService.getAcademicHistory(studentId);
      setAcademicHistory(data);
    } catch (err) {
      console.error('Error loading academic history:', err);
      setError('Failed to load academic history');
    } finally {
      setIsLoading(false);
    }
  };

  // Calculate statistics
  const calculateStats = () => {
    if (academicHistory.length === 0) return null;

    const total = academicHistory.reduce((sum, item) => sum + item.grade, 0);
    const maxTotal = academicHistory.reduce((sum, item) => sum + item.max_grade, 0);
    const average = academicHistory.length > 0 ? (total / maxTotal) * 100 : 0;
    const highest = Math.max(...academicHistory.map((item) => (item.grade / item.max_grade) * 100));
    const lowest = Math.min(...academicHistory.map((item) => (item.grade / item.max_grade) * 100));

    return {
      average: average.toFixed(1),
      highest: highest.toFixed(1),
      lowest: lowest.toFixed(1),
      total: academicHistory.length,
    };
  };

  const getGradeColor = (grade: number, maxGrade: number) => {
    const percentage = (grade / maxGrade) * 100;
    if (percentage >= 90) return 'text-green-400';
    if (percentage >= 80) return 'text-blue-400';
    if (percentage >= 70) return 'text-yellow-400';
    if (percentage >= 60) return 'text-orange-400';
    return 'text-red-400';
  };

  const getGradeLabel = (grade: number, maxGrade: number) => {
    const percentage = (grade / maxGrade) * 100;
    if (percentage >= 90) return 'Excellent';
    if (percentage >= 80) return 'Very Good';
    if (percentage >= 70) return 'Good';
    if (percentage >= 60) return 'Satisfactory';
    return 'Needs Improvement';
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const stats = calculateStats();

  if (isLoading) {
    return <div className="text-center text-gray-400">Loading academic history...</div>;
  }

  // Filter by classId if provided
  const filteredHistory = classId
    ? academicHistory.filter((item) => item.class_id === classId)
    : academicHistory;

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-start gap-3 p-3 bg-red-900/20 border border-red-800 rounded text-red-300">
          <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {/* Statistics Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card className="bg-slate-900 border-slate-700 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-400 text-xs uppercase font-medium">Average</p>
                <p className="text-2xl font-bold text-blue-400 mt-1">{stats.average}%</p>
              </div>
              <TrendingUp className="w-8 h-8 text-blue-600" />
            </div>
          </Card>

          <Card className="bg-slate-900 border-slate-700 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-400 text-xs uppercase font-medium">Highest</p>
                <p className="text-2xl font-bold text-green-400 mt-1">{stats.highest}%</p>
              </div>
              <Award className="w-8 h-8 text-green-600" />
            </div>
          </Card>

          <Card className="bg-slate-900 border-slate-700 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-400 text-xs uppercase font-medium">Lowest</p>
                <p className="text-2xl font-bold text-orange-400 mt-1">{stats.lowest}%</p>
              </div>
              <TrendingUp className="w-8 h-8 text-orange-600 transform rotate-180" />
            </div>
          </Card>

          <Card className="bg-slate-900 border-slate-700 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-400 text-xs uppercase font-medium">Total</p>
                <p className="text-2xl font-bold text-purple-400 mt-1">{stats.total}</p>
              </div>
              <BookOpen className="w-8 h-8 text-purple-600" />
            </div>
          </Card>
        </div>
      )}

      {/* Academic History List */}
      {filteredHistory.length === 0 ? (
        <Card className="bg-slate-900 border-slate-700 p-8 text-center">
          <BookOpen className="w-12 h-12 text-gray-600 mx-auto mb-3" />
          <p className="text-gray-400">No grades yet</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {filteredHistory.map((item) => {
            const percentage = (item.grade / item.max_grade) * 100;
            const gradeColor = getGradeColor(item.grade, item.max_grade);
            const gradeLabel = getGradeLabel(item.grade, item.max_grade);

            return (
              <Card
                key={item.id}
                className="bg-slate-900 border-slate-700 p-4 hover:bg-slate-800 transition cursor-pointer"
                onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <h3 className="font-semibold text-white">{item.assignment?.title || 'Assignment'}</h3>
                    <p className="text-sm text-gray-400">{item.class?.name}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Graded on {formatDate(item.grade_date || item.created_at)}
                    </p>
                  </div>
                  <div className="text-right ml-4">
                    <p className={`text-2xl font-bold ${gradeColor}`}>
                      {item.grade}/{item.max_grade}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">{percentage.toFixed(1)}%</p>
                    <p className={`text-xs font-medium ${gradeColor} mt-1`}>{gradeLabel}</p>
                  </div>
                </div>

                {/* Expanded Feedback */}
                {expandedId === item.id && item.feedback && (
                  <div className="mt-4 pt-4 border-t border-slate-700">
                    <p className="text-sm font-medium text-gray-300 mb-2">Feedback from Teacher:</p>
                    <p className="text-sm text-gray-400 whitespace-pre-wrap">{item.feedback}</p>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
