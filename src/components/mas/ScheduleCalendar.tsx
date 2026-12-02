import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Radio, Clock, MapPin, Users, Eye } from 'lucide-react';

export interface ScheduleStream {
  id: string;
  title: string;
  status: string;
  start_time: string;
  end_time: string | null;
  camera_type: string;
  viewer_count: number;
  sport_type: string;
  description: string | null;
  venue: string | null;
}

interface ScheduleCalendarProps {
  streams: ScheduleStream[];
  onStreamClick: (stream: ScheduleStream) => void;
}

const sportColors: Record<string, string> = {
  football: 'bg-green-500',
  basketball: 'bg-orange-500',
  tennis: 'bg-yellow-500',
  mma: 'bg-red-500',
  cricket: 'bg-blue-500',
  rugby: 'bg-purple-500',
  hockey: 'bg-cyan-500',
  baseball: 'bg-pink-500',
};

const statusBadge: Record<string, { bg: string; text: string; label: string }> = {
  live: { bg: 'bg-red-500/15 border-red-500/30', text: 'text-red-400', label: 'LIVE' },
  scheduled: { bg: 'bg-cyan-500/15 border-cyan-500/30', text: 'text-cyan-400', label: 'Upcoming' },
  ended: { bg: 'bg-gray-700/50 border-gray-600/30', text: 'text-gray-400', label: 'Ended' },
  paused: { bg: 'bg-yellow-500/15 border-yellow-500/30', text: 'text-yellow-400', label: 'Paused' },
  offline: { bg: 'bg-gray-700/50 border-gray-600/30', text: 'text-gray-500', label: 'Offline' },
};

const ScheduleCalendar: React.FC<ScheduleCalendarProps> = ({ streams, onStreamClick }) => {
  const [currentDate, setCurrentDate] = useState(new Date());

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfMonth = new Date(year, month, 1).getDay();

  const monthName = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const goToToday = () => setCurrentDate(new Date());

  // Group streams by date
  const streamsByDate = useMemo(() => {
    const map: Record<string, ScheduleStream[]> = {};
    streams.forEach((stream) => {
      const dateKey = new Date(stream.start_time).toISOString().split('T')[0];
      if (!map[dateKey]) map[dateKey] = [];
      map[dateKey].push(stream);
    });
    return map;
  }, [streams]);

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  // Build calendar grid
  const calendarDays: (number | null)[] = [];
  for (let i = 0; i < firstDayOfMonth; i++) calendarDays.push(null);
  for (let d = 1; d <= daysInMonth; d++) calendarDays.push(d);
  // Pad to fill last row
  while (calendarDays.length % 7 !== 0) calendarDays.push(null);

  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const getDateKey = (day: number) => {
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };

  const selectedStreams = selectedDay ? (streamsByDate[selectedDay] || []) : [];

  return (
    <div className="space-y-4">
      {/* Calendar Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h3 className="text-xl font-bold text-white">{monthName}</h3>
          <button
            onClick={goToToday}
            className="px-3 py-1 rounded-lg text-xs font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 hover:bg-cyan-500/20 transition-colors"
          >
            Today
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={prevMonth}
            className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={nextMonth}
            className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="bg-gray-900/50 border border-gray-800/50 rounded-2xl overflow-hidden">
        {/* Day headers */}
        <div className="grid grid-cols-7 border-b border-gray-800/50">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
            <div key={day} className="px-2 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">
              {day}
            </div>
          ))}
        </div>

        {/* Day cells */}
        <div className="grid grid-cols-7">
          {calendarDays.map((day, idx) => {
            if (day === null) {
              return <div key={`empty-${idx}`} className="min-h-[80px] md:min-h-[100px] border-b border-r border-gray-800/30 bg-gray-950/30" />;
            }

            const dateKey = getDateKey(day);
            const dayStreams = streamsByDate[dateKey] || [];
            const isToday = dateKey === todayKey;
            const isSelected = dateKey === selectedDay;
            const hasLive = dayStreams.some((s) => s.status === 'live');

            return (
              <button
                key={dateKey}
                onClick={() => setSelectedDay(isSelected ? null : dateKey)}
                className={`min-h-[80px] md:min-h-[100px] border-b border-r border-gray-800/30 p-1.5 md:p-2 text-left transition-all hover:bg-white/[0.02] ${
                  isSelected ? 'bg-cyan-500/5 ring-1 ring-inset ring-cyan-500/30' : ''
                } ${isToday ? 'bg-cyan-500/[0.03]' : ''}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-sm font-medium ${
                      isToday
                        ? 'bg-cyan-500 text-white'
                        : 'text-gray-400'
                    }`}
                  >
                    {day}
                  </span>
                  {hasLive && (
                    <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                  )}
                </div>
                <div className="space-y-0.5">
                  {dayStreams.slice(0, 3).map((stream) => (
                    <div
                      key={stream.id}
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] md:text-xs truncate"
                      style={{ maxWidth: '100%' }}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${sportColors[stream.sport_type] || 'bg-gray-500'}`} />
                      <span className={`truncate ${stream.status === 'live' ? 'text-red-400 font-medium' : 'text-gray-400'}`}>
                        {stream.title.length > 20 ? stream.title.substring(0, 18) + '...' : stream.title}
                      </span>
                    </div>
                  ))}
                  {dayStreams.length > 3 && (
                    <div className="text-[10px] text-gray-600 px-1.5">
                      +{dayStreams.length - 3} more
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Detail */}
      {selectedDay && (
        <div className="bg-gray-900/50 border border-gray-800/50 rounded-2xl p-4 md:p-6">
          <h4 className="text-sm font-semibold text-gray-400 mb-4">
            {new Date(selectedDay + 'T00:00:00').toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
            <span className="ml-2 text-gray-600">
              ({selectedStreams.length} {selectedStreams.length === 1 ? 'stream' : 'streams'})
            </span>
          </h4>

          {selectedStreams.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No streams scheduled for this day</p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedStreams
                .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
                .map((stream) => {
                  const badge = statusBadge[stream.status] || statusBadge.offline;
                  return (
                    <button
                      key={stream.id}
                      onClick={() => onStreamClick(stream)}
                      className="w-full flex items-center gap-4 p-4 rounded-xl bg-gray-800/30 border border-gray-700/30 hover:bg-gray-800/50 hover:border-gray-600/40 transition-all text-left group"
                    >
                      {/* Time */}
                      <div className="text-center min-w-[60px]">
                        <div className="text-lg font-bold text-white">
                          {new Date(stream.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                        <div className="text-[10px] text-gray-500 uppercase">
                          {new Date(stream.start_time).toLocaleTimeString([], { hour12: true }).split(' ')[1]}
                        </div>
                      </div>

                      {/* Sport indicator */}
                      <div className={`w-1 h-12 rounded-full ${sportColors[stream.sport_type] || 'bg-gray-500'}`} />

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-semibold text-white truncate group-hover:text-cyan-400 transition-colors">
                            {stream.title}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.bg} ${badge.text} flex-shrink-0`}>
                            {stream.status === 'live' && <Radio className="w-2.5 h-2.5 inline mr-1 animate-pulse" />}
                            {badge.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-gray-500">
                          {stream.venue && (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {stream.venue}
                            </span>
                          )}
                          <span className="capitalize">{stream.sport_type}</span>
                        </div>
                      </div>

                      {/* Viewer count */}
                      {(stream.status === 'live' || stream.status === 'ended') && stream.viewer_count > 0 && (
                        <div className="flex items-center gap-1.5 text-sm">
                          {stream.status === 'live' ? (
                            <Eye className="w-4 h-4 text-red-400" />
                          ) : (
                            <Users className="w-4 h-4 text-gray-500" />
                          )}
                          <span className={stream.status === 'live' ? 'text-red-400 font-semibold' : 'text-gray-400'}>
                            {stream.viewer_count.toLocaleString()}
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 px-2">
        {Object.entries(sportColors).map(([sport, color]) => (
          <div key={sport} className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${color}`} />
            <span className="text-xs text-gray-500 capitalize">{sport}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ScheduleCalendar;
