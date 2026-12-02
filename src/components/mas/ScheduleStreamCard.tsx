import React, { useState, useEffect } from 'react';
import {
  Clock, MapPin, Eye, Users, Camera, Radio, Play, CheckCircle,
  Smartphone, Monitor, Tv, Timer, Calendar, ChevronRight, Trophy
} from 'lucide-react';
import type { ScheduleStream } from './ScheduleCalendar';

interface ScheduleStreamCardProps {
  stream: ScheduleStream;
  onWatch: (stream: ScheduleStream) => void;
}

const sportConfig: Record<string, { gradient: string; icon: string; bg: string }> = {
  football: { gradient: 'from-green-500 to-emerald-600', icon: '⚽', bg: 'bg-green-500/10' },
  basketball: { gradient: 'from-orange-500 to-amber-600', icon: '🏀', bg: 'bg-orange-500/10' },
  tennis: { gradient: 'from-yellow-500 to-lime-600', icon: '🎾', bg: 'bg-yellow-500/10' },
  mma: { gradient: 'from-red-500 to-rose-600', icon: '🥊', bg: 'bg-red-500/10' },
  cricket: { gradient: 'from-blue-500 to-indigo-600', icon: '🏏', bg: 'bg-blue-500/10' },
  rugby: { gradient: 'from-purple-500 to-violet-600', icon: '🏉', bg: 'bg-purple-500/10' },
  hockey: { gradient: 'from-cyan-500 to-teal-600', icon: '🏒', bg: 'bg-cyan-500/10' },
  baseball: { gradient: 'from-pink-500 to-fuchsia-600', icon: '⚾', bg: 'bg-pink-500/10' },
};

const cameraIcons: Record<string, React.ReactNode> = {
  phone: <Smartphone className="w-3.5 h-3.5" />,
  webcam: <Monitor className="w-3.5 h-3.5" />,
  external: <Camera className="w-3.5 h-3.5" />,
  multi: <Tv className="w-3.5 h-3.5" />,
};

const cameraLabels: Record<string, string> = {
  phone: 'Phone',
  webcam: 'Webcam',
  external: 'External',
  multi: 'Multi-Cam',
};

function useCountdown(targetDate: string) {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 });

  useEffect(() => {
    const calculate = () => {
      const now = new Date().getTime();
      const target = new Date(targetDate).getTime();
      const diff = target - now;

      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 });
        return;
      }

      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
        minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((diff % (1000 * 60)) / 1000),
        total: diff,
      });
    };

    calculate();
    const interval = setInterval(calculate, 1000);
    return () => clearInterval(interval);
  }, [targetDate]);

  return timeLeft;
}

const CountdownDisplay: React.FC<{ targetDate: string }> = ({ targetDate }) => {
  const { days, hours, minutes, seconds, total } = useCountdown(targetDate);

  if (total <= 0) {
    return (
      <div className="flex items-center gap-1.5 text-cyan-400 text-xs font-medium">
        <Timer className="w-3.5 h-3.5" />
        Starting soon...
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Timer className="w-3.5 h-3.5 text-cyan-400" />
      <div className="flex items-center gap-1">
        {days > 0 && (
          <div className="flex items-center gap-0.5">
            <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-xs font-bold tabular-nums">{days}</span>
            <span className="text-[10px] text-gray-500">d</span>
          </div>
        )}
        <div className="flex items-center gap-0.5">
          <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-xs font-bold tabular-nums">{String(hours).padStart(2, '0')}</span>
          <span className="text-[10px] text-gray-500">h</span>
        </div>
        <div className="flex items-center gap-0.5">
          <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-xs font-bold tabular-nums">{String(minutes).padStart(2, '0')}</span>
          <span className="text-[10px] text-gray-500">m</span>
        </div>
        <div className="flex items-center gap-0.5">
          <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-xs font-bold tabular-nums animate-pulse">{String(seconds).padStart(2, '0')}</span>
          <span className="text-[10px] text-gray-500">s</span>
        </div>
      </div>
    </div>
  );
};

const ScheduleStreamCard: React.FC<ScheduleStreamCardProps> = ({ stream, onWatch }) => {
  const sport = sportConfig[stream.sport_type] || sportConfig.football;
  const startDate = new Date(stream.start_time);
  const isLive = stream.status === 'live';
  const isScheduled = stream.status === 'scheduled';
  const isEnded = stream.status === 'ended';

  // Calculate duration for ended streams
  const getDuration = () => {
    if (!stream.end_time) return null;
    const start = new Date(stream.start_time).getTime();
    const end = new Date(stream.end_time).getTime();
    const diffMs = end - start;
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };

  return (
    <div
      className={`group relative bg-gray-900/50 border rounded-2xl overflow-hidden transition-all duration-300 hover:shadow-xl ${
        isLive
          ? 'border-red-500/30 hover:border-red-500/50 hover:shadow-red-500/5'
          : isScheduled
          ? 'border-cyan-500/20 hover:border-cyan-500/40 hover:shadow-cyan-500/5'
          : 'border-gray-800/50 hover:border-gray-700/50'
      }`}
    >
      {/* Top gradient accent */}
      <div className={`h-1 bg-gradient-to-r ${sport.gradient}`} />

      <div className="p-4 md:p-5">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex-1 min-w-0">
            {/* Status badge */}
            <div className="flex items-center gap-2 mb-2">
              {isLive && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-bold">
                  <Radio className="w-3 h-3 animate-pulse" />
                  LIVE NOW
                </span>
              )}
              {isScheduled && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-xs font-semibold">
                  <Calendar className="w-3 h-3" />
                  Upcoming
                </span>
              )}
              {isEnded && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-700/50 border border-gray-600/30 text-gray-400 text-xs font-semibold">
                  <CheckCircle className="w-3 h-3" />
                  Completed
                </span>
              )}
              {stream.status === 'paused' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-yellow-500/10 border border-yellow-500/25 text-yellow-400 text-xs font-semibold">
                  <Clock className="w-3 h-3" />
                  Paused
                </span>
              )}
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase bg-gradient-to-r ${sport.gradient} text-white`}>
                {stream.sport_type}
              </span>
            </div>

            {/* Title */}
            <h3 className="text-base md:text-lg font-bold text-white group-hover:text-cyan-400 transition-colors leading-tight">
              {stream.title}
            </h3>

            {/* Description */}
            {stream.description && (
              <p className="text-sm text-gray-500 mt-1 line-clamp-2">{stream.description}</p>
            )}
          </div>

          {/* Sport icon */}
          <div className={`w-12 h-12 rounded-xl ${sport.bg} flex items-center justify-center text-2xl flex-shrink-0`}>
            {sport.icon}
          </div>
        </div>

        {/* Meta info */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            {startDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            {' '}
            {startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {stream.venue && (
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              {stream.venue}
            </span>
          )}
          <span className="flex items-center gap-1.5">
            {cameraIcons[stream.camera_type] || cameraIcons.multi}
            {cameraLabels[stream.camera_type] || 'Camera'}
          </span>
          {isEnded && getDuration() && (
            <span className="flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5" />
              Duration: {getDuration()}
            </span>
          )}
        </div>

        {/* Countdown for scheduled */}
        {isScheduled && (
          <div className="mb-4 p-3 rounded-xl bg-gray-800/30 border border-gray-700/30">
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-500 font-medium">Starts in</span>
              <CountdownDisplay targetDate={stream.start_time} />
            </div>
          </div>
        )}

        {/* Stats for live / ended */}
        {(isLive || isEnded) && (
          <div className={`mb-4 p-3 rounded-xl ${isLive ? 'bg-red-500/5 border border-red-500/15' : 'bg-gray-800/30 border border-gray-700/30'}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5">
                  {isLive ? <Eye className="w-4 h-4 text-red-400" /> : <Users className="w-4 h-4 text-gray-500" />}
                  <span className={`text-sm font-bold ${isLive ? 'text-red-400' : 'text-gray-300'}`}>
                    {stream.viewer_count.toLocaleString()}
                  </span>
                  <span className="text-xs text-gray-500">
                    {isLive ? 'watching' : 'peak viewers'}
                  </span>
                </div>
                {isEnded && (
                  <div className="flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-yellow-500" />
                    <span className="text-xs text-gray-500">Final</span>
                  </div>
                )}
              </div>
              {isLive && (
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                  <span className="text-xs font-semibold text-red-400">
                    {(() => {
                      const elapsed = Date.now() - new Date(stream.start_time).getTime();
                      const mins = Math.floor(elapsed / 60000);
                      return `${mins}'`;
                    })()}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Action button */}
        <button
          onClick={() => onWatch(stream)}
          className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
            isLive
              ? 'bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25'
              : isScheduled
              ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/25 hover:bg-cyan-500/20'
              : 'bg-gray-800/50 text-gray-400 border border-gray-700/30 hover:bg-gray-800 hover:text-white'
          }`}
        >
          {isLive ? (
            <>
              <Play className="w-4 h-4" />
              Watch Live
            </>
          ) : isScheduled ? (
            <>
              <Calendar className="w-4 h-4" />
              Set Reminder
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              Watch Replay
            </>
          )}
          <ChevronRight className="w-4 h-4 ml-auto opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
        </button>
      </div>
    </div>
  );
};

export default ScheduleStreamCard;
