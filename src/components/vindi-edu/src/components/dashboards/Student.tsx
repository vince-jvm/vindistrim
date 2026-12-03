import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StatCard, Section, Pill } from '../widgets';
import { ANNOUNCEMENTS } from '../../lib/data';
import { generateContent } from '../../lib/openai';
import { supabase } from '../../lib/supabase';
import AIPanel from '../AIPanel';
import AIProjectAssistant from '../AIProjectAssistant';
import AssignmentSubmissionPortal from '../AssignmentSubmissionPortal';
import StudentGradesView from '../StudentGradesView';
import AnnouncementPanel from '../AnnouncementPanel';
import HomeworkDetail from '../HomeworkDetail';
import TestDetail from '../TestDetail';
import DigitalLibrary from '../DigitalLibrary';
import { BookOpen, ClipboardList, Award, Calendar, Play, Download, Sparkles, ChevronRight, Loader2, AlertCircle, GraduationCap, Home, Users, Bot, Library, Megaphone, Trophy, ArrowLeft, MessageSquare } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { parseClassMetadata } from '../../lib/classUtils';
import DashboardWelcome from './DashboardWelcome';

interface GradeRecord {
  id: string;
  subject: string;
  score: number;
  grade: string;
  assessment_date: string;
}

interface AttendanceRecord {
  present_count: number;
  absent_count: number;
  late_count: number;
}

interface HomeworkItem {
  id: string;
  title: string;
  subject: string;
  dueDate: string;
  urgency: 'urgent' | 'warning' | 'normal';
  description: string;
}

interface TestItem {
  id: string;
  title: string;
  subject: string;
  testDate: string;
  duration: number;
  totalMarks: number;
  topics: string[];
  description: string;
}

interface ClassInfo {
  id: string;
  name: string;
  subject: string;
  teacherName: string;
  enrolledDate: string;
  shortName?: string;
  grade?: string;
  subjects?: string[];
  room?: string;
}

interface AssignmentData {
  id: string;
  title: string;
  subject: string;
  description?: string;
  due_date: string;
  assignment_type?: string;
  max_score?: number;
}

interface SubjectResult {
  subject: string;
  score: number;
  grade: string;
}

const STUDENT_QUICK_LINKS = [
  { tab: 'dashboard', label: 'Dashboard', description: 'Overview of your progress', icon: BookOpen, tone: 'purple' },
  { tab: 'classes', label: 'My Classes', description: 'Access your classes', icon: Users, tone: 'blue' },
  { tab: 'results', label: 'My Results', description: 'Review your performance', icon: Award, tone: 'green' },
  { tab: 'submissions', label: 'Submissions', description: 'Submit and view your work', icon: ClipboardList, tone: 'green' },
  { tab: 'tutor', label: 'AI Tutor', description: 'Get help from AI', icon: Bot, tone: 'purple' },
  { tab: 'ai-assistance', label: 'AI Assignments', description: 'Complete assignments', icon: Play, tone: 'orange' },
  { tab: 'library', label: 'Library & VindiStream', description: 'Access learning resources', icon: Library, tone: 'blue' },
  { tab: 'announcements', label: 'Announcements', description: 'Latest updates and news', icon: Megaphone, tone: 'purple' },
  { tab: 'social', label: 'School Social', description: 'Connect with your school community', icon: MessageSquare, tone: 'blue' },
] as const;

export default function Student({ onUpgradeRole }: { onUpgradeRole?: () => void } = {}) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'dashboard' | 'classes' | 'results' | 'submissions' | 'tutor' | 'ai-assistance' | 'library' | 'announcements' | 'social'>('dashboard');
  const [selectedHomework, setSelectedHomework] = useState<HomeworkItem | null>(null);
  const [selectedTest, setSelectedTest] = useState<TestItem | null>(null);
  const [enrolledClasses, setEnrolledClasses] = useState<ClassInfo[]>([]);
  const [studentAssignments, setStudentAssignments] = useState<AssignmentData[]>([]);
  const [subjectResults, setSubjectResults] = useState<SubjectResult[]>([]);
  const [averageScore, setAverageScore] = useState<number | null>(null);
  const [attendancePercent, setAttendancePercent] = useState<number | null>(null);
  const [loadingStudentData, setLoadingStudentData] = useState(false);
  
  // AI Assistance form state
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentType, setAssignmentType] = useState('Essay');
  const [assignmentRequirements, setAssignmentRequirements] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiOutput, setAiOutput] = useState('');

  const homeworkList: HomeworkItem[] = [
    {
      id: '1',
      title: 'Math: Fractions worksheet',
      subject: 'Mathematics',
      dueDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString(),
      urgency: 'urgent',
      description: 'Complete all fractions problems from pages 34-36. Show your working for each problem. Practice converting between improper fractions and mixed numbers.'
    },
    {
      id: '2',
      title: 'Science: Human Body essay',
      subject: 'Science',
      dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      urgency: 'warning',
      description: 'Write a 500-word essay on the human circulatory system. Include diagrams. Must cover: heart function, blood vessels, and blood circulation.'
    },
    {
      id: '3',
      title: 'English: Reading comprehension',
      subject: 'English',
      dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
      urgency: 'normal',
      description: 'Read the assigned story and answer the comprehension questions. Write in complete sentences and support your answers with evidence from the text.'
    }
  ];

  const testList: TestItem[] = [
    {
      id: '1',
      title: 'Mathematics Mid-Term Test',
      subject: 'Mathematics',
      testDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      duration: 90,
      totalMarks: 100,
      topics: ['Fractions & Decimals', 'Percentages', 'Algebra', 'Geometry', 'Data & Statistics'],
      description: 'Comprehensive mid-term test covering all topics from Term 1. The test will consist of multiple-choice questions and written problems requiring working to be shown.'
    },
    {
      id: '2',
      title: 'Science Unit Test: Human Body',
      subject: 'Science',
      testDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      duration: 60,
      totalMarks: 80,
      topics: ['Cells & Tissues', 'Skeletal System', 'Muscular System', 'Nervous System', 'Circulatory System'],
      description: 'Unit test on the human body systems. This will include diagrams to label, multiple choice, and short answer questions.'
    }
  ];

  const getUrgencyColor = (urgency: string) => {
    switch(urgency) {
      case 'urgent': return 'bg-rose-100 text-rose-700';
      case 'warning': return 'bg-amber-100 text-amber-700';
      default: return 'bg-blue-100 text-blue-700';
    }
  };

  const calculateDaysLeft = (dueDate: string) => {
    const today = new Date();
    const due = new Date(dueDate);
    const diffTime = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Due today';
    if (diffDays === 1) return 'Due tomorrow';
    return `Due in ${diffDays} days`;
  };

  const generateAssignmentIdeas = async () => {
    if (!assignmentTitle.trim()) {
      setAiError('Please enter an assignment title or topic');
      return;
    }

    if (!user?.id) {
      setAiError('You must be logged in to use AI assistance');
      return;
    }

    setAiLoading(true);
    setAiError('');
    setAiOutput('');

    try {
      const content = await generateContent({
        type: 'assignment',
        subject: 'General',
        grade: '5',
        topic: assignmentTitle,
        format: assignmentType,
        context: assignmentRequirements || undefined,
        userId: user.id,
      });
      
      setAiOutput(content);
    } catch (error: any) {
      console.error('AI Generation Error:', error);
      setAiError(error.message || 'Error generating assignment ideas. Please try again.');
    } finally {
      setAiLoading(false);
    }
  };

  const loadStudentData = async () => {
    if (!user?.id) return;

    setLoadingStudentData(true);
    try {
      // Load enrolled classes
      const { data: enrollments, error: enrollError } = await supabase
        .from('class_enrollments')
        .select('class_id, enrollment_date')
        .eq('student_id', user.id)
        .eq('status', 'active');

      if (enrollError) throw enrollError;

      const enrollmentRows = enrollments || [];
      const classIds = enrollmentRows.map((item) => item.class_id).filter(Boolean);
      const { data: classRows, error: classError } = classIds.length > 0
        ? await supabase
            .from('classes')
            .select('id, name, description, grade, teacher_id')
            .in('id', classIds)
        : { data: [], error: null };

      if (classError) throw classError;

      const classById = new Map((classRows || []).map((classRow) => [classRow.id, classRow]));
      const classes = enrollmentRows.map((item: any) => {
        const classRow = classById.get(item.class_id);
        const metadata = parseClassMetadata(classRow?.description);
        return {
          id: item.class_id,
          name: classRow?.name || 'Class',
          subject: metadata.grade || classRow?.grade || 'General',
          teacherName: classRow?.teacher_id || 'Teacher',
          enrolledDate: item.enrollment_date,
          shortName: metadata.shortName || classRow?.name || 'Class',
          grade: metadata.grade || classRow?.grade || 'General',
          subjects: metadata.subjects || [],
          room: metadata.room,
        };
      });

      setEnrolledClasses(classes);

      if (classIds.length === 0) {
        setStudentAssignments([]);
        setSubjectResults([]);
        return;
      }

      // Load assignments/homework
      const { data: assignmentsData, error: assignmentError } = await supabase
        .from('assignments')
        .select('id, title, subject, description, due_date, assignment_type, max_score')
        .in('class_id', classIds)
        .order('due_date', { ascending: true });

      if (assignmentError) throw assignmentError;
      setStudentAssignments((assignmentsData || []) as AssignmentData[]);

      // Load student grades/results from student_grades table
      const { data: gradesData, error: gradesError } = await supabase
        .from('student_grades')
        .select('id, subject, score, grade, assessment_date')
        .eq('student_id', user.id)
        .order('assessment_date', { ascending: false })
        .limit(20);

      if (gradesError) throw gradesError;

      // Process grades - get latest unique grade per subject
      const latestGrades: { [key: string]: GradeRecord } = {};
      (gradesData || []).forEach((grade) => {
        if (!latestGrades[grade.subject]) {
          latestGrades[grade.subject] = grade;
        }
      });

      const processedGrades = Object.values(latestGrades).map((g) => ({
        subject: g.subject,
        score: g.score,
        grade: g.grade,
      }));

      setSubjectResults(processedGrades);

      // Calculate average score
      if (processedGrades.length > 0) {
        const avgScore = Math.round(
          processedGrades.reduce((sum, g) => sum + g.score, 0) / processedGrades.length
        );
        setAverageScore(avgScore);
      }

      // Load attendance from class_register
      const { data: attendanceData, error: attendanceError } = await supabase
        .from('class_register')
        .select('status')
        .eq('student_id', user.id)
        .in('class_id', classIds);

      if (attendanceError) throw attendanceError;

      if (attendanceData && attendanceData.length > 0) {
        const present = attendanceData.filter((a: any) => a.status === 'present').length;
        const total = attendanceData.length;
        const attendancePercent = Math.round((present / total) * 100);
        setAttendancePercent(attendancePercent);
      }
    } catch (error: any) {
      console.error('Load student data error:', error);
    } finally {
      setLoadingStudentData(false);
    }
  };

  useEffect(() => {
    loadStudentData();
  }, [user?.id]);

  const studentHomework = studentAssignments.filter((item) => !item.assignment_type || item.assignment_type === 'homework' || item.assignment_type === 'assignment');
  const studentTests = studentAssignments.filter((item) => item.assignment_type === 'test' || item.assignment_type === 'exam');
  const upcomingHomework = studentHomework.slice(0, 4);
  const upcomingTests = studentTests.slice(0, 4);
  const activeQuickLink = STUDENT_QUICK_LINKS.find((link) => link.tab === tab);
  const ActivePageIcon = activeQuickLink?.icon || BookOpen;

  useEffect(() => {
    if (tab === 'ai-assistance') window.scrollTo(0, 0);
  }, [tab]);

  return (
    <div className={`vindi-edu-dashboard ${tab === 'ai-assistance' ? 'vindi-edu-ai-page' : 'space-y-6'}`} data-role="student">
      {selectedHomework && (
        <HomeworkDetail
          title={selectedHomework.title}
          subject={selectedHomework.subject}
          dueDate={selectedHomework.dueDate}
          description={selectedHomework.description}
          onClose={() => setSelectedHomework(null)}
        />
      )}

      {selectedTest && (
        <TestDetail
          title={selectedTest.title}
          subject={selectedTest.subject}
          testDate={selectedTest.testDate}
          duration={selectedTest.duration}
          totalMarks={selectedTest.totalMarks}
          topics={selectedTest.topics}
          description={selectedTest.description}
          onClose={() => setSelectedTest(null)}
        />
      )}

      {tab === 'dashboard' ? (
        <>
          <DashboardWelcome
            role="Student"
            name={profile?.full_name?.trim().split(/\s+/)[0] || 'Student'}
            subtitle="Your learning journey continues here."
            icon={GraduationCap}
            action={onUpgradeRole ? (
              <button type="button" onClick={onUpgradeRole} className="vindi-edu-dashboard-upgrade-button">
                <span>Upgrade account</span>
                <ChevronRight aria-hidden="true" />
              </button>
            ) : undefined}
          />
          <nav className="vindi-edu-student-primary-tabs" aria-label="Main student pages">
            {([
              ['dashboard', 'Main Dashboard', Home],
              ['classes', 'My Classes', Users],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                aria-current={tab === key ? 'page' : undefined}
                onClick={() => setTab(key)}
                className="vindi-edu-student-primary-tab"
              >
                <Icon aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="vindi-edu-student-stats grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            <StatCard label="Homework Due" value={studentHomework.length.toString()} icon={ClipboardList} color="bg-rose-500" sub="updated live" />
            <StatCard label="Average Score" value={averageScore !== null ? `${averageScore}%` : 'N/A'} icon={Award} color="bg-emerald-500" sub={averageScore !== null && averageScore >= 80 ? 'Grade A' : averageScore !== null && averageScore >= 70 ? 'Grade B' : 'Improving'} />
            <StatCard label="Attendance" value={attendancePercent !== null ? `${attendancePercent}%` : 'N/A'} icon={Calendar} color="bg-blue-500" />
          </div>
          <nav className="vindi-edu-student-quick-links" aria-label="Student learning tools">
            {STUDENT_QUICK_LINKS.map(({ tab: destination, label, description, icon: Icon, tone }) => (
              <button
                key={destination}
                type="button"
                onClick={() => {
                  if (destination === 'social') {
                    navigate('/vindi-edu/social-wall');
                    return;
                  }
                  setTab(destination);
                }}
                className="vindi-edu-student-quick-link"
              >
                <span className="vindi-edu-student-quick-link-icon" data-tone={tone}>
                  <Icon aria-hidden="true" />
                </span>
                <span className="vindi-edu-student-quick-link-copy">
                  <span className="vindi-edu-student-quick-link-label">{label}</span>
                  <span className="vindi-edu-student-quick-link-description">{description}</span>
                </span>
                <ChevronRight className="vindi-edu-student-quick-link-arrow" aria-hidden="true" />
              </button>
            ))}
          </nav>
          <aside className="vindi-edu-student-promo">
            <Trophy aria-hidden="true" />
            <div>
              <h2>Study Smart, Achieve More!</h2>
              <p>With VindiEdu, your success is our priority.</p>
            </div>
          </aside>
        </>
      ) : (
        <section className={`vindi-edu-student-page-header ${tab === 'ai-assistance' ? 'vindi-edu-ai-page-header' : ''}`}>
          <button
            type="button"
            onClick={() => setTab('dashboard')}
            className="vindi-edu-student-back-button"
            aria-label="Back to Dashboard"
            title="Back to Dashboard"
          >
            <ArrowLeft aria-hidden="true" />
            {tab !== 'ai-assistance' && <span>Back to Dashboard</span>}
          </button>
          {tab !== 'ai-assistance' && (
            <div className="vindi-edu-student-page-title">
              <span className="vindi-edu-student-quick-link-icon" data-tone={activeQuickLink?.tone || 'purple'}>
                <ActivePageIcon aria-hidden="true" />
              </span>
              <div>
                <h1>{activeQuickLink?.label || 'Student section'}</h1>
                <p>{activeQuickLink?.description}</p>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'dashboard' && (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
            <div className="xl:col-span-2 space-y-4 sm:space-y-6">
            <Section title="My Results">
              <div className="space-y-3">
                {subjectResults.length > 0 ? subjectResults.map((r) => (
                  <div key={r.subject}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium text-gray-800">{r.subject}</span>
                      <span className="font-semibold">{r.score}% <Pill color="bg-emerald-100 text-emerald-700">{r.grade}</Pill></span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full"><div className="h-2 rounded-full bg-gradient-to-r from-amber-400 to-emerald-500" style={{ width: `${r.score}%` }} /></div>
                  </div>
                )) : (
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">No grades recorded yet. Check back after assessments.</div>
                )}
              </div>
            </Section>

            <Section title="Homework & Upcoming Tests">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <h4 className="text-sm font-bold text-gray-900">📝 Homework Due</h4>
                  {loadingStudentData ? <span className="text-xs text-gray-500">Loading...</span> : <span className="text-xs text-gray-500">{studentHomework.length} items</span>}
                </div>
                <div className="space-y-2">
                  {upcomingHomework.length > 0 ? upcomingHomework.map((hw) => (
                    <button
                      key={hw.id}
                      onClick={() => setSelectedHomework({
                        id: hw.id,
                        title: hw.title,
                        subject: hw.subject,
                        dueDate: hw.due_date,
                        urgency: 'warning',
                        description: hw.description || 'Complete this homework task.',
                      })}
                      className="w-full flex items-center justify-between p-3 rounded-xl border border-gray-100 hover:border-amber-300 hover:bg-amber-50 transition"
                    >
                      <div className="text-left min-w-0 flex-1">
                        <p className="text-sm font-medium text-gray-800 truncate">{hw.title}</p>
                        <p className="text-xs text-gray-500">{hw.subject}</p>
                      </div>
                      <Pill color="bg-blue-100 text-blue-700">{calculateDaysLeft(hw.due_date)}</Pill>
                      <ChevronRight className="w-4 h-4 text-gray-400 ml-2 flex-shrink-0" />
                    </button>
                  )) : (
                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">No homework due soon.</div>
                  )}
                </div>

                <div className="pt-3 border-t border-gray-200">
                  <div className="flex items-center justify-between gap-4">
                    <h4 className="text-sm font-bold text-gray-900">📋 Upcoming Tests</h4>
                    {loadingStudentData ? <span className="text-xs text-gray-500">Loading...</span> : <span className="text-xs text-gray-500">{studentTests.length} items</span>}
                  </div>
                  <div className="space-y-2">
                    {upcomingTests.length > 0 ? upcomingTests.map((test) => (
                      <button
                        key={test.id}
                        onClick={() => setSelectedTest({
                          id: test.id,
                          title: test.title,
                          subject: test.subject,
                          testDate: test.due_date,
                          duration: test.max_score || 60,
                          totalMarks: test.max_score || 100,
                          topics: [test.subject],
                          description: test.description || 'Upcoming assessment',
                        })}
                        className="w-full flex items-center justify-between p-3 rounded-xl border border-gray-100 hover:border-blue-300 hover:bg-blue-50 transition"
                      >
                        <div className="text-left min-w-0 flex-1">
                          <p className="text-sm font-medium text-gray-800 truncate">{test.title}</p>
                          <p className="text-xs text-gray-500">{test.subject}</p>
                        </div>
                        <Pill color="bg-blue-100 text-blue-700">{Math.ceil((new Date(test.due_date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))}d</Pill>
                        <ChevronRight className="w-4 h-4 text-gray-400 ml-2 flex-shrink-0" />
                      </button>
                    )) : (
                      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">No upcoming tests found.</div>
                    )}
                  </div>
                </div>
              </div>
            </Section>
          </div>

          <Section title="School Announcements">
            <div className="space-y-3">
              {ANNOUNCEMENTS.map((a) => (
                <div key={a.title} className="border-l-4 border-amber-400 pl-3">
                  <p className="font-semibold text-gray-900 text-sm">{a.title}</p>
                  <p className="text-xs text-gray-500">{a.body}</p>
                </div>
              ))}
            </div>
          </Section>

          </div>
        </>
      )}

      {tab === 'classes' && (
        <div className="space-y-6">
          <Section title="My Classes">
            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
              {enrolledClasses.length > 0 ? enrolledClasses.map((cls) => (
                <div key={cls.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{cls.shortName || cls.name}</p>
                      <p className="text-sm font-medium text-amber-600">{cls.grade || cls.subject}</p>
                    </div>
                    <span className="text-xs text-gray-500">Enrolled</span>
                  </div>
                  <div className="text-sm text-gray-600 space-y-2">
                    {cls.subjects && cls.subjects.length > 0 && (
                      <p><span className="font-medium text-gray-800">Subjects:</span> {cls.subjects.join(', ')}</p>
                    )}
                    {cls.room && <p><span className="font-medium text-gray-800">Room:</span> {cls.room}</p>}
                    <p><span className="font-medium text-gray-800">Teacher:</span> {cls.teacherName}</p>
                    <p><span className="font-medium text-gray-800">Enrolled:</span> {new Date(cls.enrolledDate).toLocaleDateString()}</p>
                  </div>
                </div>
              )) : (
                <div className="rounded-2xl border border-gray-200 bg-gray-50 p-6 text-sm text-gray-500">No enrolled classes found. Check your school dashboard or ask your teacher.</div>
              )}
            </div>
          </Section>
        </div>
      )}

      {tab === 'results' && (
        <div className="space-y-6">
          <Section title="My Results">
            <StudentGradesView />
          </Section>
        </div>
      )}

      {tab === 'submissions' && (
        <div className="space-y-6">
          <AssignmentSubmissionPortal />
        </div>
      )}

      {tab === 'tutor' && (
        <div className="max-w-2xl">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4 flex items-center gap-2 text-amber-800 text-sm">
            <Sparkles className="w-5 h-5" />
            <div>
              <p className="font-medium">AI Tutor - Personalized Help</p>
              <p className="text-xs">Ask about any topic from your subjects — adapts to your grade level!</p>
            </div>
          </div>
          <AIPanel mode="tutor" />
        </div>
      )}

      {tab === 'ai-assistance' && (
        <div className="vindi-edu-ai-workspace w-full min-w-0">
          <AIProjectAssistant />
        </div>
      )}

      {tab === 'library' && (
        <DigitalLibrary />
      )}

      {tab === 'announcements' && <AnnouncementPanel />}
    </div>
  );
}
