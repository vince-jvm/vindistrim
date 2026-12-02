import React, { useState, useEffect } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { supabase } from '@/lib/supabase';
import {
  BarChart3, TrendingUp, Eye, Clock, Radio, Calendar,
  ArrowLeft, Loader2, Film, Users, Activity, ChevronDown,
  Play, Zap
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Area, AreaChart
} from 'recharts';

interface StreamRecord {
  id: string;
  title: string;
  status: string;
  sport_type: string;
  camera_type: string;
  viewer_count: number;
  peak_viewers: number;
  venue: string | null;
  start_time: string;
  ended_at: string | null;
  created_at: string;
}

const SPORT_COLORS: Record<string, string> = {
  football: '#10B981', basketball: '#F59E0B', tennis: '#84CC16',
  cricket: '#3B82F6', mma: '#EF4444', rugby: '#8B5CF6',
  hockey: '#06B6D4', baseball: '#EC4899', church: '#F59E0B',
};

const StreamAnalytics: React.FC = () => {
  const { setCurrentView } = useAppContext();
  const [streams, setStreams] = useState<StreamRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');

  useEffect(() => {
    const fetchStreams = async () => {
      setLoading(true);
      let query = supabase.from('streams').select('*').order('created_at', { ascending: false });

      if (timeRange !== 'all') {
        const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90;
        const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
        query = query.gte('created_at', since);
      }

      const { data } = await query.limit(500);
      setStreams(data || []);
      setLoading(false);
    };
    fetchStreams();
  }, [timeRange]);

  // Compute metrics
  const totalStreams = streams.length;
  const endedStreams = streams.filter(s => s.ended_at);
  const totalDurationMin = endedStreams.reduce((sum, s) => {
    if (!s.ended_at || !s.start_time) return sum;
    return sum + (new Date(s.ended_at).getTime() - new Date(s.start_time).getTime()) / 60000;
  }, 0);
  const avgDuration = endedStreams.length > 0 ? totalDurationMin / endedStreams.length : 0;
  const totalWatchHours = streams.reduce((sum, s) => {
    const dur = s.ended_at && s.start_time ? (new Date(s.ended_at).getTime() - new Date(s.start_time).getTime()) / 3600000 : 0;
    return sum + dur * (s.viewer_count || 1);
  }, 0);
  const avgViewers = streams.length > 0 ? streams.reduce((s, st) => s + (st.viewer_count || 0), 0) / streams.length : 0;
  const peakViewers = Math.max(0, ...streams.map(s => s.peak_viewers || s.viewer_count || 0));

  // Sport distribution
  const sportCounts: Record<string, number> = {};
  streams.forEach(s => { const t = s.sport_type || 'other'; sportCounts[t] = (sportCounts[t] || 0) + 1; });
  const sportPieData = Object.entries(sportCounts).map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value }));

  // Streams per day
  const dayMap: Record<string, number> = {};
  const viewerDayMap: Record<string, number> = {};
  streams.forEach(s => {
    const day = new Date(s.start_time || s.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    dayMap[day] = (dayMap[day] || 0) + 1;
    viewerDayMap[day] = Math.max(viewerDayMap[day] || 0, s.peak_viewers || s.viewer_count || 0);
  });
  const dailyData = Object.entries(dayMap).reverse().slice(-14).map(([date, count]) => ({
    date, streams: count, peakViewers: viewerDayMap[date] || 0,
  }));

  // Viewer trend
  const viewerTrend = streams.slice(0, 20).reverse().map((s, i) => ({
    name: new Date(s.start_time || s.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    viewers: s.viewer_count || 0,
    peak: s.peak_viewers || s.viewer_count || 0,
  }));

  const formatDuration = (minutes: number) => {
    if (minutes < 60) return `${Math.round(minutes)}m`;
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return `${h}h ${m}m`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center">
        <div className="text-center"><Loader2 className="w-10 h-10 text-cyan-400 animate-spin mx-auto mb-4" /><p className="text-gray-400">Loading analytics...</p></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <button onClick={() => setCurrentView('dashboard')} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-6 transition-colors group">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Back to Dashboard
        </button>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-white flex items-center gap-3"><BarChart3 className="w-8 h-8 text-cyan-400" /> Stream Analytics</h1>
            <p className="text-gray-400 mt-1">Insights from your past broadcasts</p>
          </div>
          <div className="flex items-center gap-2">
            {(['7d', '30d', '90d', 'all'] as const).map(range => (
              <button key={range} onClick={() => setTimeRange(range)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${timeRange === range ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30' : 'bg-gray-800 text-gray-400 hover:text-white'}`}>
                {range === '7d' ? '7 Days' : range === '30d' ? '30 Days' : range === '90d' ? '90 Days' : 'All Time'}
              </button>
            ))}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          {[
            { label: 'Total Streams', value: totalStreams, icon: <Radio className="w-5 h-5" />, color: 'text-cyan-400', bg: 'bg-cyan-500/10' },
            { label: 'Watch Hours', value: totalWatchHours.toFixed(1), icon: <Eye className="w-5 h-5" />, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
            { label: 'Avg Viewers', value: Math.round(avgViewers), icon: <Users className="w-5 h-5" />, color: 'text-purple-400', bg: 'bg-purple-500/10' },
            { label: 'Peak Viewers', value: peakViewers, icon: <TrendingUp className="w-5 h-5" />, color: 'text-amber-400', bg: 'bg-amber-500/10' },
            { label: 'Avg Duration', value: formatDuration(avgDuration), icon: <Clock className="w-5 h-5" />, color: 'text-rose-400', bg: 'bg-rose-500/10' },
          ].map((kpi, i) => (
            <div key={i} className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <div className={`w-10 h-10 rounded-xl ${kpi.bg} flex items-center justify-center ${kpi.color} mb-3`}>{kpi.icon}</div>
              <div className="text-2xl font-bold text-white">{kpi.value}</div>
              <div className="text-xs text-gray-500 mt-1">{kpi.label}</div>
            </div>
          ))}
        </div>

        {/* Charts Row */}
        <div className="grid lg:grid-cols-2 gap-6 mb-8">
          {/* Viewer Trend */}
          <div className="p-6 rounded-2xl bg-gray-900/80 border border-gray-800/50">
            <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-cyan-400" /> Viewer Trends</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={viewerTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" />
                  <XAxis dataKey="name" tick={{ fill: '#6B7280', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#6B7280', fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 12, color: '#fff', fontSize: 12 }} />
                  <Area type="monotone" dataKey="peak" stroke="#06B6D4" fill="#06B6D4" fillOpacity={0.1} strokeWidth={2} name="Peak Viewers" />
                  <Area type="monotone" dataKey="viewers" stroke="#8B5CF6" fill="#8B5CF6" fillOpacity={0.1} strokeWidth={2} name="Avg Viewers" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Streams per Day */}
          <div className="p-6 rounded-2xl bg-gray-900/80 border border-gray-800/50">
            <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2"><BarChart3 className="w-4 h-4 text-emerald-400" /> Streams per Day</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1F2937" />
                  <XAxis dataKey="date" tick={{ fill: '#6B7280', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#6B7280', fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 12, color: '#fff', fontSize: 12 }} />
                  <Bar dataKey="streams" fill="#10B981" radius={[4, 4, 0, 0]} name="Streams" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Sport Distribution + Table */}
        <div className="grid lg:grid-cols-3 gap-6 mb-8">
          <div className="p-6 rounded-2xl bg-gray-900/80 border border-gray-800/50">
            <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2"><Activity className="w-4 h-4 text-amber-400" /> Sport Distribution</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={sportPieData} cx="50%" cy="50%" outerRadius={80} innerRadius={40} paddingAngle={3} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                    {sportPieData.map((entry, i) => (
                      <Cell key={i} fill={SPORT_COLORS[entry.name.toLowerCase()] || '#6B7280'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 12, color: '#fff', fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Past Streams Table */}
          <div className="lg:col-span-2 rounded-2xl bg-gray-900/80 border border-gray-800/50 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-800/50">
              <h3 className="text-sm font-bold text-white flex items-center gap-2"><Film className="w-4 h-4 text-purple-400" /> Past Streams</h3>
            </div>
            <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
              <table className="w-full">
                <thead className="sticky top-0 bg-gray-900">
                  <tr className="text-xs text-gray-500 uppercase tracking-wider">
                    <th className="px-4 py-3 text-left">Title</th>
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Sport</th>
                    <th className="px-4 py-3 text-right">Duration</th>
                    <th className="px-4 py-3 text-right">Peak</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800/30">
                  {streams.slice(0, 50).map(stream => {
                    const dur = stream.ended_at && stream.start_time
                      ? (new Date(stream.ended_at).getTime() - new Date(stream.start_time).getTime()) / 60000
                      : 0;
                    return (
                      <tr key={stream.id} className="hover:bg-gray-800/20 transition-colors">
                        <td className="px-4 py-3 text-sm text-white font-medium truncate max-w-[200px]">{stream.title}</td>
                        <td className="px-4 py-3 text-xs text-gray-400">{new Date(stream.start_time || stream.created_at).toLocaleDateString()}</td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold capitalize" style={{ backgroundColor: `${SPORT_COLORS[stream.sport_type] || '#6B7280'}20`, color: SPORT_COLORS[stream.sport_type] || '#6B7280' }}>
                            {stream.sport_type}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-400 text-right font-mono">{dur > 0 ? formatDuration(dur) : '—'}</td>
                        <td className="px-4 py-3 text-xs text-white text-right font-bold">{(stream.peak_viewers || stream.viewer_count || 0).toLocaleString()}</td>
                        <td className="px-4 py-3 text-right">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            stream.status === 'live' ? 'bg-red-500/15 text-red-400' :
                            stream.status === 'ended' ? 'bg-gray-500/15 text-gray-400' :
                            'bg-gray-500/15 text-gray-500'
                          }`}>{stream.status}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {streams.length === 0 && (
                <div className="text-center py-12"><Radio className="w-8 h-8 text-gray-700 mx-auto mb-2" /><p className="text-sm text-gray-500">No streams found for this period</p></div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StreamAnalytics;
