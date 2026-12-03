import React, { useState } from 'react';
import { StatCard, Section, Pill } from '../widgets';
import { SUBJECTS_RESULTS, ANNOUNCEMENTS, IMAGES } from '../../lib/data';
import MessagingPanel from '../MessagingPanel';
import AnnouncementPanel from '../AnnouncementPanel';
import AttendanceNotificationPanel from '../AttendanceNotificationPanel';
import SchoolFeePayment from '../SchoolFeePayment';
import { Calendar, ClipboardList, Award, DollarSign, Send, MessageCircle, TrendingUp, AlertCircle, CheckCircle2, Bell, Users } from 'lucide-react';
import DashboardWelcome from './DashboardWelcome';

export default function Parent() {
  const [tab, setTab] = useState<'overview' | 'fees' | 'messages' | 'announcements' | 'attendance'>('overview');
  const [msg, setMsg] = useState('');
  const [chat, setChat] = useState([
    { from: 'teacher', text: 'Hello! Grace is doing very well in Science this term.' },
    { from: 'parent', text: 'Thank you Mrs. Chanda! How is her Mathematics?' },
    { from: 'teacher', text: 'Improving steadily. Please ensure she completes the fractions homework.' },
  ]);
  const [paid, setPaid] = useState(false);

  const send = () => {
    if (!msg.trim()) return;
    setChat((c) => [...c, { from: 'parent', text: msg }]);
    setMsg('');
    setTimeout(() => setChat((c) => [...c, { from: 'teacher', text: 'Thank you for reaching out! I will follow up on this.' }]), 1200);
  };

  // Child progress data
  const childProgress = {
    attendance: 96,
    homeworkDone: 8,
    homeworkTotal: 9,
    avgScore: 81,
    trend: 'up' as const,
  };

  // Alerts
  const alerts = [
    { type: 'warning', message: 'Science homework due tomorrow', icon: AlertCircle },
    { type: 'success', message: 'Math test score: 85% (Grade A)', icon: CheckCircle2 },
  ];

  return (
    <div className="vindi-edu-dashboard space-y-6" data-role="parent">
      <DashboardWelcome
        role="Parent"
        name="Parent"
        subtitle="Stay connected to your child's learning journey."
        icon={Users}
      />
      {/* Child Tracking Card */}
      <div className="bg-gradient-to-r from-rose-500 to-pink-600 rounded-2xl p-4 sm:p-5 text-white flex flex-col gap-4 sm:flex-row sm:items-center hover:shadow-lg transition">
        <img src={IMAGES.student1} alt="child" className="w-16 h-16 rounded-full object-cover border-4 border-white shadow-lg" />
        <div className="flex-1">
          <p className="text-white/80 text-sm font-medium">👧 Your Child</p>
          <h3 className="text-2xl font-bold">Grace Mwape · Grade 4 Blue</h3>
          <p className="text-white/80 text-sm">📍 Sunrise Academy</p>
        </div>
        <div className="text-left sm:text-right">
          <TrendingUp className="w-6 h-6 ml-auto text-emerald-200" />
          <p className="text-sm text-white/80">Excellent Progress</p>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <StatCard label="Attendance" value={`${childProgress.attendance}%`} icon={Calendar} color="bg-blue-500" sub="Present today" />
        <StatCard label="Homework Done" value={`${childProgress.homeworkDone}/${childProgress.homeworkTotal}`} icon={ClipboardList} color="bg-emerald-500" />
        <StatCard label="Avg Score" value={`${childProgress.avgScore}%`} icon={Award} color="bg-amber-500" sub="Grade A" />
        <StatCard label="Fees Balance" value={paid ? 'K0' : 'K2,400'} icon={DollarSign} color={paid ? 'bg-emerald-500' : 'bg-rose-500'} sub={paid ? 'Paid ✓' : 'Due 15th'} />
      </div>

      {/* Alerts */}
      <div className="grid gap-3">
        {alerts.map((alert, idx) => {
          const Icon = alert.icon;
          return (
            <div key={idx} className={`flex items-center gap-3 p-4 rounded-xl border ${
              alert.type === 'warning' 
                ? 'bg-amber-50 border-amber-200' 
                : 'bg-emerald-50 border-emerald-200'
            }`}>
              <Icon className={`w-5 h-5 flex-shrink-0 ${
                alert.type === 'warning' ? 'text-amber-600' : 'text-emerald-600'
              }`} />
              <span className={`font-medium ${
                alert.type === 'warning' ? 'text-amber-800' : 'text-emerald-800'
              }`}>
                {alert.message}
              </span>
            </div>
          );
        })}
      </div>

      {/* Tab Navigation */}
      <div className="vindi-edu-dashboard-tabs flex flex-wrap gap-2 bg-white p-1.5 rounded-xl border border-gray-200 w-full sm:w-fit overflow-x-auto">
        {[['overview', 'Overview'], ['fees', 'School Fees'], ['attendance', 'Attendance'], ['messages', 'Messages'], ['announcements', 'Announcements']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k as any)} className={`px-4 py-2 rounded-lg text-sm font-medium transition whitespace-nowrap ${tab === k ? 'bg-rose-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>{l}</button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
          <div className="xl:col-span-2 space-y-4 sm:space-y-6">
            {/* Latest Results Section */}
            <Section title="Latest Results - Subject Performance">
              <div className="space-y-3">
                {SUBJECTS_RESULTS.map((r) => (
                  <div key={r.subject} className="flex items-center justify-between p-3 rounded-xl border border-gray-100 hover:bg-gray-50 transition">
                    <div className="flex-1">
                      <p className="font-medium text-gray-800 text-sm">{r.subject}</p>
                      <div className="h-1.5 bg-gray-200 rounded-full mt-1 max-w-xs">
                        <div 
                          className="h-1.5 bg-gradient-to-r from-amber-400 to-emerald-500 rounded-full" 
                          style={{ width: `${r.score}%` }}
                        />
                      </div>
                    </div>
                    <div className="text-right ml-4">
                      <p className="font-semibold text-gray-900">{r.score}%</p>
                      <Pill color="bg-emerald-100 text-emerald-700">{r.grade}</Pill>
                    </div>
                  </div>
                ))}
              </div>
            </Section>

            {/* School Fees Section */}
            <Section title="School Fees Payment">
              <div className="flex items-center justify-between p-4 bg-gradient-to-r from-rose-50 to-pink-50 rounded-xl border border-rose-200">
                <div>
                  <p className="text-sm text-rose-700 font-medium">💰 Term 1 Tuition</p>
                  <p className="text-3xl font-bold text-gray-900 mt-1">{paid ? 'Paid ✓' : 'K2,400'}</p>
                  <p className="text-xs text-gray-500 mt-2">Payment Methods: Mobile Money • Bank • Card • VindiPay</p>
                </div>
                <button 
                  onClick={() => setPaid(true)} 
                  disabled={paid} 
                  className={`px-6 py-3 rounded-xl font-medium text-white transition ${
                    paid 
                      ? 'bg-emerald-600 cursor-default' 
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {paid ? '✓ Paid' : 'Pay Now'}
                </button>
              </div>
            </Section>

            {/* Child's Homework & Tests */}
            <Section title="Upcoming Deadlines">
              <div className="space-y-2">
                {[
                  { type: 'homework', name: 'Math: Fractions worksheet', due: 'Tomorrow', color: 'bg-rose-100 text-rose-700' },
                  { type: 'homework', name: 'Science: Human Body essay', due: 'In 3 days', color: 'bg-amber-100 text-amber-700' },
                  { type: 'test', name: 'Mathematics Mid-Term Test', due: 'In 7 days', color: 'bg-blue-100 text-blue-700' },
                ].map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between p-3 rounded-xl border border-gray-100 hover:bg-gray-50 transition">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.type === 'homework' ? '#f87171' : '#3b82f6' }} />
                      <div className="min-w-0">
                        <p className="font-medium text-gray-800 text-sm truncate">{item.name}</p>
                        <p className="text-xs text-gray-500">{item.type === 'homework' ? '📝 Assignment' : '📋 Test'}</p>
                      </div>
                    </div>
                    <Pill color={item.color}>{item.due}</Pill>
                  </div>
                ))}
              </div>
            </Section>
          </div>

          {/* Right Column - Chat & Info */}
          <div className="space-y-6">
            {/* Chat Section */}
            <Section title="Chat with Teacher" action={<MessageCircle className="w-4 h-4 text-gray-400" />}>
              <div className="h-56 overflow-y-auto space-y-2 mb-3 p-2 bg-gray-50 rounded-lg">
                {chat.map((c, i) => (
                  <div key={i} className={`max-w-[90%] p-2.5 rounded-2xl text-sm ${c.from === 'parent' ? 'ml-auto bg-rose-500 text-white' : 'bg-white text-gray-800 border border-gray-200'}`}>
                    {c.text}
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input 
                  value={msg} 
                  onChange={(e) => setMsg(e.target.value)} 
                  onKeyDown={(e) => e.key === 'Enter' && send()} 
                  placeholder="Ask about Grace..." 
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-rose-500 outline-none" 
                />
                <button onClick={send} className="bg-rose-500 text-white p-2.5 rounded-lg hover:bg-rose-600 transition sm:self-auto">
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </Section>

            {/* Quick Links */}
            <Section title="School Links">
              <div className="space-y-2">
                {[
                  { name: '📚 Class Timetable', icon: '📚' },
                  { name: '👨‍🏫 Teacher Contacts', icon: '👨‍🏫' },
                  { name: '🎫 View Receipt', icon: '🎫' },
                  { name: '📞 Support', icon: '📞' },
                ].map((link, idx) => (
                  <button key={idx} className="w-full text-left p-3 rounded-lg border border-gray-200 hover:bg-gray-50 transition text-sm font-medium text-gray-700">
                    {link.name}
                  </button>
                ))}
              </div>
            </Section>
          </div>
        </div>
      )}

      {tab === 'fees' && <SchoolFeePayment />}

      {tab === 'messages' && <MessagingPanel />}

      {tab === 'attendance' && <AttendanceNotificationPanel />}

      {tab === 'announcements' && <AnnouncementPanel />}
    </div>
  );
}
