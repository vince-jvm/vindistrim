import React, { useState, useEffect } from 'react';
import { StatCard, Section, Pill } from '../widgets';
import { generateContent } from '@vindi-edu/lib/openai';
import AIPanel from '../AIPanel';
import MessagingPanel from '../MessagingPanel';
import AnnouncementPanel from '../AnnouncementPanel';
import StudyMaterialPanel from '../StudyMaterialPanel';
import StudentRegistrationPanel from '../StudentRegistrationPanel';
import ClassRegisterPanel from '../ClassRegisterPanel';
import ClassDetailDialog from '../ClassDetailDialog';
import TeacherGradingInterface from '../TeacherGradingInterface';
import { Users, ClipboardCheck, BookOpen, Sparkles, AlertCircle, Loader2, ChevronDown, GraduationCap } from 'lucide-react';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import { supabase } from '@vindi-edu/lib/supabase';
import { classesAPI } from '@vindi-edu/services/schoolAPI';
import { parseClassMetadata, getClassGrade, getClassSubjects, type ClassMetadata } from '../../lib/classUtils';
import DashboardWelcome from './DashboardWelcome';

type AttState = 'present' | 'absent' | 'late';

interface SelectedClass {
  id: string;
  name: string;
  grade: string;
  subjects: string[];
}

interface DatabaseClass {
  id: string;
  name: string;
  description?: string | null;
  grade: string;
  subjects: string[];
  school_id: string;
  teacher_id: string;
  created_at: string;
}

export default function Teacher() {
  const { user, profile } = useAuth();
  const [tab, setTab] = useState<'classes' | 'attendance' | 'materials' | 'submissions' | 'ai' | 'messages' | 'announcements'>('classes');
  const [aiMode, setAiMode] = useState<'test' | 'homework' | 'lesson' | 'tutor'>('test');
  const [teacherStats, setTeacherStats] = useState({ totalStudents: 0, presentToday: 0, totalClasses: 0 });
  const [selectedClassDetail, setSelectedClassDetail] = useState<{ id: string; name: string; metadata?: ClassMetadata } | null>(null);
  const [selectedClassForPanel, setSelectedClassForPanel] = useState<string>('');
  const [dbClasses, setDbClasses] = useState<DatabaseClass[]>([]);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const [tutorInput, setTutorInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiOutput, setAiOutput] = useState('');
  const [aiGenerationCount, setAiGenerationCount] = useState(0);

  // Load classes from database
  useEffect(() => {
    if (user && profile?.role === 'teacher') {
      loadTeacherClasses();
      loadAiGenerationCount();
    }
  }, [user, profile]);

  const loadAiGenerationCount = async () => {
    if (!user?.id) {
      setAiGenerationCount(0);
      return;
    }

    try {
      const { count, error } = await supabase
        .from('ai_interactions')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id);

      if (!error) {
        setAiGenerationCount(count ?? 0);
      } else {
        setAiGenerationCount(0);
      }
    } catch (err) {
      console.error('Error loading AI generation count:', err);
      setAiGenerationCount(0);
    }
  };

  const loadTeacherClasses = async () => {
    try {
      setLoadingClasses(true);
      if (!user?.id) {
        throw new Error('User ID not available');
      }

      const { data, error } = await classesAPI.getTeacherClasses(user.id);
      if (error) {
        throw new Error(error);
      }

      const classesData = (data || []).map((cls: any) => {
        const metadata = parseClassMetadata(cls.description);
        return {
          ...cls,
          grade: metadata.grade || getClassGrade(cls.description),
          subjects: metadata.subjects?.length ? metadata.subjects : getClassSubjects(cls.description),
          metadata,
        };
      });
      setDbClasses(classesData);

      if (classesData.length > 0 && !selectedClassForPanel) {
        setSelectedClassForPanel(classesData[0].id);
      }

      const classIds = classesData.map((cls: any) => cls.id);
      let totalStudents = 0;
      if (classIds.length > 0) {
        const { data: enrollments, error: enrollmentsError } = await supabase
          .from('class_enrollments')
          .select('student_id')
          .in('class_id', classIds)
          .eq('status', 'active');

        if (!enrollmentsError) {
          totalStudents = new Set(enrollments?.map((entry: any) => entry.student_id)).size;
        }
      }

      setTeacherStats({
        totalStudents,
        presentToday: Math.min(totalStudents, 0),
        totalClasses: classesData.length,
      });
    } catch (err) {
      console.error('Error loading classes:', err);
      setDbClasses([]);
      setSelectedClassForPanel('');
      setTeacherStats({ totalStudents: 0, presentToday: 0, totalClasses: 0 });
    } finally {
      setLoadingClasses(false);
    }
  };

  return (
    <div className="vindi-edu-dashboard space-y-6" data-role="teacher">
      <DashboardWelcome
        role="Teacher"
        name={profile?.full_name?.trim().split(/\s+/)[0] || 'Teacher'}
        subtitle="Your classes, students, and teaching tools are ready."
        icon={GraduationCap}
      />
      {selectedClassDetail && (
        <ClassDetailDialog
          classId={selectedClassDetail.id}
          className={selectedClassDetail.name}
          teacherId={user?.id}
          metadata={selectedClassDetail.metadata}
          onClose={() => setSelectedClassDetail(null)}
        />
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <StatCard label="My Classes" value={teacherStats.totalClasses.toString()} icon={BookOpen} color="bg-emerald-500" />
        <StatCard label="Total Students" value={teacherStats.totalStudents.toString()} icon={Users} color="bg-blue-500" />
        <StatCard label="Present Today" value={teacherStats.totalStudents > 0 ? `${teacherStats.presentToday}/${teacherStats.totalStudents}` : '0/0'} icon={ClipboardCheck} color="bg-amber-500" />
        <StatCard label="AI Generations" value={aiGenerationCount.toString()} icon={Sparkles} color="bg-purple-500" sub="From database" />
      </div>

      <div className="vindi-edu-dashboard-tabs flex flex-wrap gap-2 bg-white p-1.5 rounded-xl border border-gray-200 w-full sm:w-fit overflow-x-auto">
        {[['classes', 'My Classes'], ['attendance', 'Daily Register'], ['materials', 'Study Materials'], ['submissions', 'Submissions'], ['ai', 'AI Tools'], ['messages', 'Messages'], ['announcements', 'Announcements']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k as any)} className={`px-4 py-2 rounded-lg text-sm font-medium transition whitespace-nowrap ${tab === k ? 'bg-emerald-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>{l}</button>
        ))}
      </div>

      {tab === 'classes' && (
        <div className="space-y-6">
          <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-700">
            📚 Click on any class below to view students, mark attendance, and upload materials.
          </div>
          
          {/* All Classes Grid */}
          <div>
            <h3 className="text-lg font-bold text-gray-900 mb-4">📖 My Classes</h3>
            {loadingClasses ? (
              <div className="text-center py-8 text-gray-500 flex items-center justify-center gap-2">
                <Loader2 size={20} className="animate-spin" />
                Loading classes...
              </div>
            ) : dbClasses.length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
                <BookOpen size={40} className="mx-auto mb-3 opacity-50 text-gray-400" />
                <p className="text-gray-600">No classes assigned yet</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {dbClasses.map((cls) => {
                  const metadata = parseClassMetadata(cls.description);
                  const subjectText = metadata.subjects?.length ? metadata.subjects.slice(0, 2).join(', ') + (metadata.subjects.length > 2 ? '…' : '') : 'General';
                  return (
                    <button
                      key={cls.id}
                      onClick={() => setSelectedClassDetail({ id: cls.id, name: cls.name, metadata })}
                      className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-lg hover:border-emerald-500 transition text-left"
                    >
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 mb-3" />
                      <h4 className="font-bold text-gray-900">{metadata.shortName || cls.name}</h4>
                      <p className="text-sm font-medium text-emerald-600">{metadata.grade || cls.grade || 'Grade TBD'}</p>
                      <div className="mt-2 flex flex-wrap gap-2 text-xs text-gray-500">
                        <span className="rounded-full bg-gray-100 px-2 py-1">{subjectText}</span>
                        {metadata.room && <span className="rounded-full bg-gray-100 px-2 py-1">Room {metadata.room}</span>}
                      </div>
                      <p className="text-xs text-gray-400 mt-3">
                        Created: {new Date(cls.created_at).toLocaleDateString()}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              📚 Manage Class Enrolments
            </h3>
            <div className="max-w-md mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">Select a Class</label>
              <div className="relative">
                <select
                  value={selectedClassForPanel}
                  onChange={(e) => setSelectedClassForPanel(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none appearance-none bg-white cursor-pointer"
                >
                  <option value="">Choose a class...</option>
                  {dbClasses.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} - Grade {c.grade}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-3 top-3 w-5 h-5 text-gray-400 pointer-events-none" />
              </div>
            </div>

            {/* Student Management for Selected Class */}
            {selectedClassForPanel && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-sm text-blue-700 mb-4">
                  <strong>Class:</strong> {dbClasses.find(c => c.id === selectedClassForPanel)?.name} (Grade {dbClasses.find(c => c.id === selectedClassForPanel)?.grade})
                </p>
                <StudentRegistrationPanel 
                  classId={selectedClassForPanel} 
                  className={dbClasses.find(c => c.id === selectedClassForPanel)?.name}
                  isStandalone={false}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="space-y-6">
          {/* Class Selector for Attendance */}
          <div className="max-w-md">
            <label className="block text-sm font-medium text-gray-700 mb-2">Select a Class for Attendance</label>
            <div className="relative">
              <select
                value={selectedClassForPanel}
                onChange={(e) => setSelectedClassForPanel(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none appearance-none bg-white cursor-pointer"
              >
                <option value="">Choose a class...</option>
                {dbClasses.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} - {c.grade}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-3 w-5 h-5 text-gray-400 pointer-events-none" />
            </div>
          </div>

          {/* Class Register with Attendance Marking */}
          {selectedClassForPanel ? (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-4">
                ✅ Class Register & Attendance
              </h3>
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 mb-4">
                <p className="text-sm text-emerald-700">
                  <strong>Class:</strong> {dbClasses.find(c => c.id === selectedClassForPanel)?.name} ({dbClasses.find(c => c.id === selectedClassForPanel)?.grade})
                </p>
              </div>
              <StudentRegistrationPanel 
                classId={selectedClassForPanel} 
                className={dbClasses.find(c => c.id === selectedClassForPanel)?.name}
                isStandalone={false}
              />
            </div>
          ) : (
            <div className="p-6 bg-blue-50 border border-blue-200 rounded-xl text-sm text-blue-700">
              <p>📌 Select a class above to view and mark attendance for students</p>
            </div>
          )}

          {!selectedClassForPanel && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-6 text-sm text-blue-700">
              <p>📌 Select a class above to manage attendance and register students from Supabase.</p>
            </div>
          )}
        </div>
      )}

      {tab === 'materials' && (
        <div className="space-y-6">
          {/* Class Selector for Materials */}
          <div className="max-w-md">
            <label className="block text-sm font-medium text-gray-700 mb-2">Select a Class</label>
            <div className="relative">
              <select
                value={selectedClassForPanel}
                onChange={(e) => setSelectedClassForPanel(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none appearance-none bg-white cursor-pointer"
              >
                <option value="">Choose a class...</option>
                {dbClasses.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} - {c.grade}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-3 w-5 h-5 text-gray-400 pointer-events-none" />
            </div>
          </div>

          {/* Study Materials Panel */}
          {selectedClassForPanel ? (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-4">
                📚 Study Materials
              </h3>
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
                <p className="text-sm text-amber-700">
                  <strong>Class:</strong> {dbClasses.find(c => c.id === selectedClassForPanel)?.name} ({dbClasses.find(c => c.id === selectedClassForPanel)?.grade})
                </p>
              </div>
              <StudyMaterialPanel classId={selectedClassForPanel} className={dbClasses.find(c => c.id === selectedClassForPanel)?.name} isTeacher={true} />
            </div>
          ) : (
            <div className="p-6 bg-blue-50 border border-blue-200 rounded-xl text-sm text-blue-700">
              <p>📌 Select a class above to upload and manage study materials</p>
              <p className="mt-2 text-xs text-blue-600">Materials uploaded will be visible to all students in that class.</p>
            </div>
          )}
        </div>
      )}

      {tab === 'submissions' && <TeacherGradingInterface />}

      {tab === 'ai' && (
        <div>
          <div className="flex gap-2 mb-4 overflow-x-auto">
            {[['test', 'Test'], ['homework', 'Homework'], ['lesson', 'Lesson Plan'], ['tutor', 'AI Tutor']].map(([k, l]) => (
              <button key={k} onClick={() => setAiMode(k as any)} className={`px-4 py-2 rounded-lg text-sm font-medium border whitespace-nowrap ${aiMode === k ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200'}`}>{l}</button>
            ))}
          </div>
          {aiMode === 'tutor' ? (
            <div className="max-w-4xl">
              <div className="bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-200 rounded-xl p-6 mb-6">
                <div className="flex items-start gap-4">
                  <div className="bg-blue-600 text-white p-3 rounded-lg">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-lg">AI Tutor - Ask Anything</p>
                    <p className="text-gray-600 text-sm mt-1">Get AI-powered explanations, tutoring help, and assistance with any topic. The AI adapts to your teaching needs.</p>
                  </div>
                </div>
              </div>
              <Section title="AI Tutor Assistant">
                <div className="space-y-4">
                  {aiError && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex gap-2 text-red-700 text-sm">
                      <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                      <div>{aiError}</div>
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Ask anything</label>
                    <textarea
                      value={tutorInput}
                      onChange={(e) => setTutorInput(e.target.value)}
                      placeholder="e.g., Explain photosynthesis. How do I teach fractions? Create a lesson outline on World War 2."
                      className="w-full px-4 py-2.5 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 h-24 resize-none"
                    />
                  </div>
                  <button
                    onClick={async () => {
                      if (!tutorInput.trim()) {
                        setAiError('Please enter a question or topic');
                        return;
                      }
                      if (!user?.id) {
                        setAiError('You must be logged in');
                        return;
                      }
                      setAiLoading(true);
                      setAiError('');
                      setAiOutput('');
                      try {
                        const content = await generateContent({
                          type: 'tutor',
                          subject: 'General',
                          grade: '5',
                          topic: tutorInput,
                          userId: user.id,
                        });
                        setAiOutput(content);
                      } catch (e: any) {
                        console.error('AI Error:', e);
                        setAiError(e.message || 'Error generating response');
                      } finally {
                        setAiLoading(false);
                      }
                    }}
                    disabled={aiLoading}
                    className="w-full px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 text-white rounded-lg font-medium hover:shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                    {aiLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Get AI Response
                      </>
                    )}
                  </button>
                  {aiOutput && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-4">
                      <p className="text-sm font-medium text-blue-900 mb-3">💡 AI Tutor Response:</p>
                      <div className="prose prose-sm max-w-none text-gray-700 text-sm leading-relaxed whitespace-pre-wrap">
                        {aiOutput}
                      </div>
                    </div>
                  )}
                </div>
              </Section>
            </div>
          ) : (
            <AIPanel mode={aiMode} />
          )}
        </div>
      )}

      {tab === 'messages' && <MessagingPanel />}

      {tab === 'announcements' && <AnnouncementPanel />}
    </div>
  );
}
