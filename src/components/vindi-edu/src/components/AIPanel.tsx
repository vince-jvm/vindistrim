import React, { useEffect, useRef, useState } from 'react';
import { generateContent } from '@vindi-edu/lib/openai';
import { useAuth } from '@vindi-edu/contexts/AuthContext';
import Markdown from './Markdown';
import {
  AlertCircle,
  BookOpen,
  Copy,
  GraduationCap,
  Loader2,
  Maximize2,
  RotateCcw,
  Send,
  Sparkles,
  User as UserIcon,
  Wand2,
} from 'lucide-react';

interface Props {
  mode: 'test' | 'homework' | 'lesson' | 'tutor';
  grade?: string;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const MODE_META: Record<Props['mode'], { title: string; subtitle: string; placeholder: string; chips: string[] }> = {
  tutor: {
    title: 'AI Study Assistant',
    subtitle: 'Ask anything about your subjects. Follow-up questions keep the full context of this conversation.',
    placeholder: 'e.g. Explain photosynthesis step by step for Grade 10…',
    chips: ['Explain this topic simply', 'Give me a worked example', 'Research this topic with references', 'Quiz me on this topic'],
  },
  lesson: {
    title: 'AI Lesson Planner',
    subtitle: 'Generate professional lesson plans, then refine them with follow-ups.',
    placeholder: 'e.g. Grade 8 mathematics lesson on linear equations, 60 minutes…',
    chips: ['Add a starter activity', 'Add differentiation strategies', 'Add an exit-ticket assessment', 'Make it more interactive'],
  },
  homework: {
    title: 'AI Homework Generator',
    subtitle: 'Create homework tasks with answer keys, then adjust difficulty or length.',
    placeholder: 'e.g. Grade 9 English homework on persuasive writing techniques…',
    chips: ['Make it harder', 'Add an answer key', 'Add extension tasks', 'Reduce to 20 minutes of work'],
  },
  test: {
    title: 'AI Test Generator',
    subtitle: 'Build tests with answers and explanations, then expand sections.',
    placeholder: 'e.g. Grade 11 biology test on cell structure, 10 questions…',
    chips: ['Add 5 more questions', 'Add mark allocations', 'Make questions harder', 'Add a marking rubric'],
  },
};

const GRADES = ['Primary', 'Junior', 'Senior', 'Tertiary'];

export default function AIPanel({ mode, grade = 'Primary' }: Props) {
  const { user } = useAuth();
  const meta = MODE_META[mode];
  const [subject, setSubject] = useState('General');
  const [selectedGrade, setSelectedGrade] = useState(grade);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  const ask = async (question: string, expandRequest = false) => {
    const trimmed = question.trim();
    if (!trimmed) return;
    if (!user?.id) {
      setError('You must be logged in to use the AI Assistant.');
      return;
    }
    setError('');
    setInput('');
    setMessages((current) => [...current, { role: 'user', content: trimmed }]);
    setLoading(true);
    try {
      const transcript = messages
        .map((m) => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.content}`)
        .join('\n\n');
      const context = [
        expandRequest ? 'The student is asking you to expand, deepen, or refine the previous response. Keep the same structure and academic quality, add substantive new content, and do not repeat yourself.' : '',
        transcript ? `Conversation so far:\n${transcript}\n\nRespond to the latest message in a way that stays consistent with earlier answers.` : '',
      ].filter(Boolean).join('\n\n');
      const content = await generateContent({
        type: mode,
        subject,
        grade: selectedGrade,
        topic: trimmed,
        userId: user.id,
        context: context || undefined,
      });
      setMessages((current) => [...current, { role: 'assistant', content }]);
    } catch (e: any) {
      setMessages((current) => current.slice(0, -1));
      setError(e?.message || 'Error generating content. Please check your OpenAI configuration.');
    } finally {
      setLoading(false);
    }
  };

  const lastAssistantIndex = (() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) if (messages[i].role === 'assistant') return i;
    return -1;
  })();

  const copyMessage = async (content: string) => {
    try { await navigator.clipboard.writeText(content); } catch { /* clipboard unavailable */ }
  };

  const startNew = () => {
    setMessages([]);
    setInput('');
    setError('');
  };

  return (
    <div className={`bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden w-full flex flex-col ${expanded ? 'fixed inset-4 z-50' : ''}`}>
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-emerald-500 p-5 text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Sparkles className="w-6 h-6" />
          <div>
            <h3 className="text-lg font-bold">{meta.title}</h3>
            <p className="text-white/80 text-sm">{meta.subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <button onClick={startNew} title="Start a new conversation" className="p-2 rounded-lg bg-white/15 hover:bg-white/25 transition">
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button onClick={() => setExpanded((value) => !value)} title={expanded ? 'Exit full screen' : 'Full screen'} className="p-2 rounded-lg bg-white/15 hover:bg-white/25 transition">
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="px-5 pt-4 flex flex-wrap items-center gap-3 border-b border-gray-100 pb-4">
        <label className="flex items-center gap-2 text-xs font-medium text-gray-600">
          <BookOpen className="w-4 h-4 text-blue-600" /> Subject
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Mathematics" className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm text-gray-800 w-40" />
        </label>
        <label className="flex items-center gap-2 text-xs font-medium text-gray-600">
          <GraduationCap className="w-4 h-4 text-emerald-600" /> Level
          <select value={selectedGrade} onChange={(e) => setSelectedGrade(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm text-gray-800">
            {GRADES.map((level) => <option key={level} value={level}>{level}</option>)}
          </select>
        </label>
        {messages.length > 0 && <span className="ml-auto text-xs text-gray-400">{messages.length} message{messages.length === 1 ? '' : 's'} in this conversation</span>}
      </div>

      {/* Single conversation screen */}
      <div ref={threadRef} className={`flex-1 overflow-y-auto px-5 py-4 space-y-4 ${expanded ? '' : 'max-h-[58vh] min-h-[260px]'}`}>
        {messages.length === 0 && !loading ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-10">
            <Sparkles className="w-10 h-10 text-blue-300 mb-3" />
            <p className="text-gray-700 font-medium">Start by asking a question below</p>
            <p className="text-gray-400 text-sm mt-1 max-w-md">The assistant answers with professional, curriculum-aligned content. Ask follow-up questions to go deeper, expand any part, or change the level.</p>
            <div className="flex flex-wrap justify-center gap-2 mt-4">
              {meta.chips.map((chip) => (
                <button key={chip} onClick={() => setInput(chip + ': ')} className="text-xs px-3 py-1.5 rounded-full border border-blue-200 text-blue-700 hover:bg-blue-50 transition">{chip}</button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message, index) => (
            <div key={index} className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {message.role === 'assistant' && (
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-emerald-500 text-white flex items-center justify-center flex-shrink-0 mt-1"><Sparkles className="w-4 h-4" /></div>
              )}
              <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-sm ${message.role === 'user' ? 'bg-blue-600 text-white' : 'bg-gray-50 border border-gray-200 text-gray-800'}`}>
                {message.role === 'user'
                  ? <p className="whitespace-pre-wrap">{message.content}</p>
                  : <div className="prose-sm max-w-none"><Markdown text={message.content} /></div>}
                {message.role === 'assistant' && index === lastAssistantIndex && !loading && (
                  <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-gray-200">
                    <button onClick={() => void ask('Expand on the previous answer with more depth, examples, and analysis. Keep the same structure.', true)} className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-white border border-gray-300 text-gray-700 hover:border-blue-400 hover:text-blue-700 transition"><Wand2 className="w-3.5 h-3.5" /> Expand</button>
                    <button onClick={() => void ask('Give me a concrete worked example based on your previous answer.', true)} className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-white border border-gray-300 text-gray-700 hover:border-blue-400 hover:text-blue-700 transition">Add example</button>
                    <button onClick={() => void ask('Summarise your previous answer into clear key points.', true)} className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-white border border-gray-300 text-gray-700 hover:border-blue-400 hover:text-blue-700 transition">Summarise</button>
                    <button onClick={() => void copyMessage(message.content)} className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-white border border-gray-300 text-gray-700 hover:border-blue-400 hover:text-blue-700 transition"><Copy className="w-3.5 h-3.5" /> Copy</button>
                  </div>
                )}
              </div>
              {message.role === 'user' && (
                <div className="w-8 h-8 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center flex-shrink-0 mt-1"><UserIcon className="w-4 h-4" /></div>
              )}
            </div>
          ))
        )}
        {loading && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-emerald-500 text-white flex items-center justify-center flex-shrink-0"><Sparkles className="w-4 h-4" /></div>
            <div className="bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm text-gray-500 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Writing a detailed answer…
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mx-5 mb-3 bg-red-50 border border-red-200 rounded-lg p-3 flex gap-2 text-red-700 text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      {/* Input bar */}
      <form
        onSubmit={(event) => { event.preventDefault(); void ask(input); }}
        className="border-t border-gray-200 p-4 flex items-end gap-3 bg-white"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(input); } }}
          placeholder={messages.length ? 'Ask a follow-up question… (Enter to send, Shift+Enter for a new line)' : meta.placeholder}
          rows={2}
          className="flex-1 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-800 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
        <button
          type="submit"
          disabled={loading || !input.trim() || !user?.id}
          className="bg-gradient-to-r from-blue-600 to-emerald-500 text-white p-3 rounded-xl hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition flex-shrink-0"
          title="Send"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
        </button>
      </form>
    </div>
  );
}
