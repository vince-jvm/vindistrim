import React, { useCallback, useEffect, useState } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { supabase } from '@/lib/supabase';
import {
  BarChart3, Eye, Globe, ArrowLeft, Loader2, Users, Zap,
  Download, RefreshCw, MessageSquare, Radio, Video, Circle
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { toast } from '@/components/ui/use-toast';

type TimeRange = 'today' | '7d' | '30d' | '90d';

interface StreamSummary {
  active_streams: number;
  active_viewers: number;
  streams_started: number;
  views: number;
  unique_viewers: number;
}

interface ChatSummary {
  live_chat_sessions: number;
  live_chat_participants: number;
  connected_live_chat_participants: number;
  live_chat_messages: number;
  meeting_chat_messages: number;
  average_live_chat_duration_seconds: number;
}

interface MeetingSummary {
  rooms: number;
  active_rooms: number;
  connected_participants: number;
  chat_messages: number;
}

interface ViewTrend {
  bucket: string;
  label: string;
  views: number;
  unique_viewers: number;
}

interface ChatCountry {
  country: string;
  participants: number;
  percentage: number;
}

interface MeetingRoom {
  room_code: string;
  title: string;
  is_active: boolean;
  is_permanent: boolean;
  is_recording: boolean;
  participant_count: number;
  max_participants: number;
  created_at: string;
  chat_messages: number;
}

interface RoomParticipantLocation {
  location: string;
  participants: number;
}

interface LiveInteractiveRoom {
  room_id: string;
  room_code: string;
  title: string;
  participant_count: number;
  max_participants: number;
  live_since: string | null;
  locations: RoomParticipantLocation[];
}

interface InteractiveRoomAnalytics {
  live_participants: number;
  live_rooms: LiveInteractiveRoom[];
}

interface AdPerformance {
  id: string;
  sponsor: string;
  impressions: number;
  clicks: number;
  ctr: number;
}

interface AnalyticsDashboardData {
  stream_summary: StreamSummary;
  view_trend: ViewTrend[];
  chat_summary: ChatSummary;
  chat_countries: ChatCountry[];
  meeting_summary: MeetingSummary;
  meeting_rooms: MeetingRoom[];
  interactive_room_analytics: InteractiveRoomAnalytics;
  ad_performance: AdPerformance[];
}

const EMPTY_DATA: AnalyticsDashboardData = {
  stream_summary: {
    active_streams: 0,
    active_viewers: 0,
    streams_started: 0,
    views: 0,
    unique_viewers: 0,
  },
  view_trend: [],
  chat_summary: {
    live_chat_sessions: 0,
    live_chat_participants: 0,
    connected_live_chat_participants: 0,
    live_chat_messages: 0,
    meeting_chat_messages: 0,
    average_live_chat_duration_seconds: 0,
  },
  chat_countries: [],
  meeting_summary: { rooms: 0, active_rooms: 0, connected_participants: 0, chat_messages: 0 },
  meeting_rooms: [],
  interactive_room_analytics: { live_participants: 0, live_rooms: [] },
  ad_performance: [],
};

const rangeStart = (range: TimeRange, end: Date) => {
  const start = new Date(end);
  if (range === 'today') {
    start.setHours(0, 0, 0, 0);
  } else {
    start.setDate(start.getDate() - (range === '7d' ? 7 : range === '30d' ? 30 : 90));
  }
  return start;
};

const formatNumber = (value: number) => value.toLocaleString();
const formatDuration = (seconds: number) => {
  if (!seconds) return '0m';
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  return `${minutes}m`;
};

const AnalyticsDashboard: React.FC = () => {
  const { setCurrentView } = useAppContext();
  const [timeRange, setTimeRange] = useState<TimeRange>('today');
  const [data, setData] = useState<AnalyticsDashboardData>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = useCallback(async (background = false) => {
    if (background) setRefreshing(true);
    else setLoading(true);

    try {
      const end = new Date();
      const start = rangeStart(timeRange, end);
      const [dashboardResponse, roomAnalyticsResponse, permanentRoomsResponse] = await Promise.all([
        supabase.rpc('get_admin_analytics_dashboard', {
          p_start: start.toISOString(),
          p_end: end.toISOString(),
        }),
        supabase.rpc('get_interactive_room_analytics'),
        supabase
          .from('interactive_service_rooms')
          .select('room_code,title,is_active,is_permanent,is_recording,participant_count,max_participants,created_at')
          .eq('is_permanent', true)
          .order('created_at', { ascending: false }),
      ]);

      if (dashboardResponse.error) throw dashboardResponse.error;
      if (roomAnalyticsResponse.error) throw roomAnalyticsResponse.error;
      if (permanentRoomsResponse.error) throw permanentRoomsResponse.error;
      if (!dashboardResponse.data || typeof dashboardResponse.data !== 'object' ||
          !roomAnalyticsResponse.data || typeof roomAnalyticsResponse.data !== 'object' ||
          !Array.isArray(permanentRoomsResponse.data)) {
        throw new Error('Analytics service returned an invalid response.');
      }

      const dashboardData = dashboardResponse.data as AnalyticsDashboardData;
      const meetingRooms = new Map(
        (Array.isArray(dashboardData.meeting_rooms) ? dashboardData.meeting_rooms : [])
          .map(room => [room.room_code, room]),
      );
      permanentRoomsResponse.data.forEach(room => {
        const existingRoom = meetingRooms.get(room.room_code);
        meetingRooms.set(room.room_code, {
          ...existingRoom,
          room_code: room.room_code,
          title: room.title || 'Untitled room',
          is_active: room.is_active ?? false,
          is_permanent: true,
          is_recording: room.is_recording ?? false,
          participant_count: room.participant_count ?? 0,
          max_participants: room.max_participants ?? 0,
          created_at: room.created_at ?? '',
          chat_messages: existingRoom?.chat_messages ?? 0,
        });
      });

      setData({
        ...dashboardData,
        meeting_rooms: Array.from(meetingRooms.values()),
        interactive_room_analytics: roomAnalyticsResponse.data as InteractiveRoomAnalytics,
      });
      setError(null);
    } catch (fetchError) {
      console.error('Failed to load analytics dashboard:', fetchError);
      setError(fetchError instanceof Error ? fetchError.message : 'Could not load analytics data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [timeRange]);

  useEffect(() => {
    void fetchAnalytics();
    const interval = setInterval(() => void fetchAnalytics(true), 60000);
    return () => clearInterval(interval);
  }, [fetchAnalytics]);

  const exportReport = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Active streams', data.stream_summary.active_streams],
      ['Active viewers', data.stream_summary.active_viewers],
      ['Stream views', data.stream_summary.views],
      ['Unique viewers', data.stream_summary.unique_viewers],
      ['Streams started', data.stream_summary.streams_started],
      ['Connected live chat participants', data.chat_summary.connected_live_chat_participants],
      ['Live chat participants', data.chat_summary.live_chat_participants],
      ['Live stream chat messages', data.chat_summary.live_chat_messages],
      ['Meeting chat messages', data.chat_summary.meeting_chat_messages],
      ['Registered permanent meeting rooms', data.meeting_rooms.filter(room => room.is_permanent).length],
      ['Live interactive room participants', data.interactive_room_analytics.live_participants],
      ['Live room title', 'Room code', 'Participants', 'Locations'],
      ...data.interactive_room_analytics.live_rooms.map(room => [
        room.title,
        room.room_code,
        room.participant_count,
        room.locations.map(location => `${location.location}: ${location.participants}`).join('; '),
      ]),
      ['Meeting room code', 'Title', 'Status', 'Participants', 'Chat messages'],
      ...data.meeting_rooms.map(room => [
        room.room_code,
        room.title,
        room.is_active ? 'Live' : 'Offline',
        room.participant_count,
        room.chat_messages,
      ]),
      ['Ad sponsor', 'Impressions (lifetime)', 'Clicks (lifetime)', 'CTR'],
      ...data.ad_performance.map(ad => [ad.sponsor, ad.impressions, ad.clicks, `${ad.ctr}%`]),
    ];
    const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `analytics-${timeRange}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Report Downloaded', description: 'Current analytics data exported as CSV.' });
  };

  const permanentRooms = data.meeting_rooms.filter(room => room.is_permanent);
  const metrics: Array<{ label: string; value: number; icon: React.ReactNode; color: string; live?: boolean }> = [
    { label: 'Active Viewers', value: data.stream_summary.active_viewers, icon: <Eye className="w-5 h-5" />, color: 'from-cyan-500/20 to-cyan-600/5 border-cyan-500/20' },
    { label: 'Stream Views', value: data.stream_summary.views, icon: <Radio className="w-5 h-5" />, color: 'from-emerald-500/20 to-emerald-600/5 border-emerald-500/20' },
    { label: 'Live Chat Participants', value: data.chat_summary.live_chat_participants, icon: <Users className="w-5 h-5" />, color: 'from-blue-500/20 to-blue-600/5 border-blue-500/20' },
    { label: 'Connected in Live Chat', value: data.chat_summary.connected_live_chat_participants, icon: <MessageSquare className="w-5 h-5" />, color: 'from-purple-500/20 to-purple-600/5 border-purple-500/20' },
    { label: 'Permanent Meeting Rooms', value: permanentRooms.length, icon: <Video className="w-5 h-5" />, color: 'from-orange-500/20 to-orange-600/5 border-orange-500/20' },
    { label: 'Live Interactive Participants', value: data.interactive_room_analytics.live_participants, icon: <Zap className="w-5 h-5" />, color: 'from-pink-500/20 to-pink-600/5 border-pink-500/20', live: true },
  ];
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mx-auto mb-4" />
          <p className="text-gray-400">Loading analytics...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-8 px-4 lg:px-6">
      <div className="max-w-[1920px] mx-auto">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-3">
              <BarChart3 className="w-7 h-7 text-cyan-400" />
              Analytics Dashboard
            </h1>
            <p className="text-sm text-gray-400 mt-1">Live data from streams, chat rooms, and ad delivery</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 bg-gray-900 rounded-lg border border-gray-800 p-1">
              {(['today', '7d', '30d', '90d'] as const).map(range => (
                <button
                  key={range}
                  onClick={() => setTimeRange(range)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                    timeRange === range ? 'bg-cyan-500/15 text-cyan-400' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {range === 'today' ? 'Today' : range}
                </button>
              ))}
            </div>
            <button
              onClick={() => void fetchAnalytics(true)}
              disabled={refreshing}
              title="Refresh analytics"
              className="p-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={exportReport}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 text-sm hover:text-white transition-colors"
            >
              <Download className="w-4 h-4" /> Export
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-300">
            Could not load current analytics. {error} Ensure the latest Supabase migrations are applied, then refresh.
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
          {metrics.map((metric) => (
            <div key={metric.label} className={`p-4 rounded-2xl bg-gradient-to-b border ${metric.color}`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-gray-400">{metric.icon}</span>
                <span className="text-[10px] text-gray-500">{metric.live ? 'Now' : timeRange === 'today' ? 'Today' : `Last ${timeRange}`}</span>
              </div>
              <div className="text-2xl font-bold text-white">{formatNumber(metric.value)}</div>
              <div className="text-xs text-gray-500 mt-1">{metric.label}</div>
            </div>
          ))}
        </div>

        <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-400" /> Live Interactive Rooms
              </h3>
              <p className="text-xs text-gray-500 mt-1">Current rooms with a connected host and active participants</p>
            </div>
            <span className="text-xs text-emerald-400">
              {formatNumber(data.interactive_room_analytics.live_participants)} connected
            </span>
          </div>
          {data.interactive_room_analytics.live_rooms.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">No interactive rooms are live right now.</p>
          ) : (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
              {data.interactive_room_analytics.live_rooms.map(room => (
                <div key={room.room_id} className="rounded-xl border border-gray-800 bg-gray-800/40 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-white truncate">{room.title}</h4>
                      <p className="text-[10px] text-gray-500 mt-1">{room.room_code}</p>
                    </div>
                    <span className="shrink-0 flex items-center gap-1 text-[10px] font-medium text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> LIVE
                    </span>
                  </div>
                  <div className="mt-3 text-lg font-bold text-white">
                    {formatNumber(room.participant_count)}
                    <span className="ml-1 text-xs font-normal text-gray-500">
                      connected{room.max_participants ? ` / ${formatNumber(room.max_participants)}` : ''}
                    </span>
                  </div>
                  {room.live_since && (
                    <p className="text-[10px] text-gray-500 mt-1">
                      Live since {new Date(room.live_since).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  )}
                  <div className="mt-3 border-t border-gray-700/70 pt-3">
                    <p className="text-[10px] uppercase tracking-wide text-gray-500 mb-2">Participant locations</p>
                    {room.locations.length === 0 ? (
                      <p className="text-xs text-gray-500">No location data available.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {room.locations.map(location => (
                          <div key={location.location} className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-gray-300 truncate">{location.location}</span>
                            <span className="shrink-0 text-gray-500">{formatNumber(location.participants)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <p className="text-[10px] text-gray-600 mt-2">Approximate network location; unavailable for some participants.</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid lg:grid-cols-2 gap-6 mb-6">
          <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">Stream Views</h3>
              <span className="text-xs text-gray-500">{formatNumber(data.stream_summary.unique_viewers)} unique viewers</span>
            </div>
            {data.view_trend.length === 0 ? (
              <div className="h-[280px] flex items-center justify-center text-sm text-gray-500">No stream view data in this period.</div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={data.view_trend}>
                  <defs>
                    <linearGradient id="viewerGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00D9FF" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#00D9FF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                  <XAxis dataKey="label" stroke="#6b7280" fontSize={12} />
                  <YAxis stroke="#6b7280" fontSize={12} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: '#111827', border: '1px solid #374151', borderRadius: '12px', color: '#fff' }} />
                  <Area type="monotone" dataKey="views" stroke="#00D9FF" fill="url(#viewerGrad)" strokeWidth={2} name="Views" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
            <h3 className="text-sm font-semibold text-white mb-1">Chat Activity</h3>
            <p className="text-xs text-gray-500 mb-4">Actual participant and message totals for the selected period</p>
            <div className="grid grid-cols-2 gap-3">
              {[
                ['Live stream chat sessions', data.chat_summary.live_chat_sessions],
                ['Unique live chat participants', data.chat_summary.live_chat_participants],
                ['Live stream chat messages', data.chat_summary.live_chat_messages],
                ['Meeting room chat messages', data.chat_summary.meeting_chat_messages],
                ['Connected stream chat now', data.chat_summary.connected_live_chat_participants],
                ['Avg. stream chat connection', formatDuration(data.chat_summary.average_live_chat_duration_seconds)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-gray-800/60 p-4">
                  <div className="text-xl font-bold text-white">{typeof value === 'number' ? formatNumber(value) : value}</div>
                  <div className="text-xs text-gray-500 mt-1">{label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6 mb-6">
          <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
            <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-400" /> Live Chat Locations
            </h3>
            {data.chat_countries.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">No location data recorded in this period.</p>
            ) : (
              <div className="space-y-3">
                {data.chat_countries.map(country => (
                  <div key={country.country}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm text-gray-300 truncate">{country.country}</span>
                      <span className="text-xs text-gray-500 ml-2">{formatNumber(country.participants)} · {country.percentage}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-gray-800 overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500" style={{ width: `${Math.min(country.percentage, 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-2 p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-white">Permanent Meeting Rooms</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Registered permanent rooms, including offline rooms
                </p>
              </div>
              <span className="flex items-center gap-1.5 text-xs text-emerald-400">
                <Users className="w-3.5 h-3.5" /> {formatNumber(permanentRooms.length)} rooms
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px]">
                <thead>
                  <tr className="border-b border-gray-800 text-left text-[10px] uppercase text-gray-500">
                    <th className="py-2 px-3">Room</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Participants</th>
                    <th className="py-2 px-3 text-right">Chat messages</th>
                    <th className="py-2 px-3 text-right">Recording</th>
                  </tr>
                </thead>
                <tbody>
                  {permanentRooms.map(room => (
                    <tr key={room.room_code} className="border-b border-gray-800/50">
                      <td className="py-3 px-3">
                        <div className="text-sm text-white">{room.title}</div>
                        <div className="text-[10px] text-gray-500">{room.room_code}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`inline-flex items-center gap-1 text-xs ${room.is_active ? 'text-emerald-400' : 'text-gray-500'}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${room.is_active ? 'bg-emerald-400' : 'bg-gray-600'}`} />
                          {room.is_active ? 'Live' : 'Offline'}
                        </span>
                        <span className="ml-2 text-[10px] text-cyan-400">Permanent</span>
                      </td>
                      <td className="py-3 px-3 text-right text-sm text-gray-300">
                        {formatNumber(room.participant_count)}{room.max_participants ? ` / ${formatNumber(room.max_participants)}` : ''}
                      </td>
                      <td className="py-3 px-3 text-right text-sm text-gray-300">{formatNumber(room.chat_messages)}</td>
                      <td className="py-3 px-3 text-right">
                        {room.is_recording ? <span className="inline-flex items-center gap-1 text-xs text-red-400"><Circle className="w-2.5 h-2.5 fill-current" /> REC</span> : <span className="text-xs text-gray-600">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {permanentRooms.length === 0 && (
                <p className="py-8 text-center text-sm text-gray-500">
                  No permanent rooms were returned. Confirm the analytics migration is applied and the rooms are marked permanent in the database.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Ad Delivery Performance</h3>
              <p className="text-xs text-gray-500 mt-1">Lifetime counters recorded on each ad listing</p>
            </div>
            <div className="text-xs text-gray-500">
              {formatNumber(data.stream_summary.streams_started)} streams started · {formatNumber(data.stream_summary.views)} views in selected period
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px]">
              <thead>
                <tr className="border-b border-gray-800 text-left text-[10px] uppercase text-gray-500">
                  <th className="py-2 px-3">Sponsor</th>
                  <th className="py-2 px-3 text-right">Impressions</th>
                  <th className="py-2 px-3 text-right">Clicks</th>
                  <th className="py-2 px-3 text-right">CTR</th>
                </tr>
              </thead>
              <tbody>
                {data.ad_performance.map(ad => (
                  <tr key={ad.id} className="border-b border-gray-800/50">
                    <td className="py-3 px-3 text-sm font-medium text-white">{ad.sponsor}</td>
                    <td className="py-3 px-3 text-right text-sm text-gray-300">{formatNumber(ad.impressions)}</td>
                    <td className="py-3 px-3 text-right text-sm text-gray-300">{formatNumber(ad.clicks)}</td>
                    <td className="py-3 px-3 text-right text-sm text-cyan-400">{ad.ctr}%</td>
                  </tr>
                ))}
              </tbody>
              {data.ad_performance.length > 0 && (
                <tfoot>
                  <tr>
                    <td className="py-3 px-3 text-sm font-semibold text-white">Total</td>
                    <td className="py-3 px-3 text-right text-sm font-semibold text-white">{formatNumber(data.ad_performance.reduce((sum, ad) => sum + ad.impressions, 0))}</td>
                    <td className="py-3 px-3 text-right text-sm font-semibold text-white">{formatNumber(data.ad_performance.reduce((sum, ad) => sum + ad.clicks, 0))}</td>
                    <td className="py-3 px-3 text-right text-sm font-semibold text-cyan-400">—</td>
                  </tr>
                </tfoot>
              )}
            </table>
            {data.ad_performance.length === 0 && (
              <p className="py-8 text-center text-sm text-gray-500">No ad listing performance data is available.</p>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between text-[10px] text-gray-600">
          <button onClick={() => setCurrentView('dashboard')} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white">
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </button>
          <span>Refreshes automatically every minute</span>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsDashboard;
