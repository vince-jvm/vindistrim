import React, { useState, useRef, useCallback } from 'react';
import { Clock, Zap, ChevronLeft, ChevronRight } from 'lucide-react';
import { HighlightData } from './HighlightCard';

interface HighlightTimelineProps {
  highlights: HighlightData[];
  selectedHighlight: HighlightData | null;
  onSelectHighlight: (h: HighlightData) => void;
  streamTitle?: string;
}

const eventColors: Record<string, string> = {
  goal: '#10b981',
  red_card: '#ef4444',
  yellow_card: '#eab308',
  substitution: '#3b82f6',
  half_time: '#f97316',
  full_time: '#8b5cf6',
};

const eventLabels: Record<string, string> = {
  goal: 'GOAL',
  red_card: 'RED',
  yellow_card: 'YLW',
  substitution: 'SUB',
  half_time: 'HT',
  full_time: 'FT',
};

const HighlightTimeline: React.FC<HighlightTimelineProps> = ({
  highlights,
  selectedHighlight,
  onSelectHighlight,
  streamTitle,
}) => {
  const [hoveredEvent, setHoveredEvent] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Sort by minute
  const sorted = [...highlights]
    .filter(h => h.minute != null)
    .sort((a, b) => (a.minute || 0) - (b.minute || 0));

  const maxMinute = Math.max(90, ...sorted.map(h => h.minute || 0));

  const scrollTimeline = useCallback((direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const amount = direction === 'left' ? -200 : 200;
      scrollRef.current.scrollBy({ left: amount, behavior: 'smooth' });
    }
  }, []);

  if (sorted.length === 0) {
    return (
      <div className="p-6 rounded-2xl bg-gray-900/40 border border-gray-800/40 text-center">
        <Clock className="w-8 h-8 text-gray-600 mx-auto mb-2" />
        <p className="text-sm text-gray-500">No timeline events to display</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-gray-900/40 border border-gray-800/40 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-gray-800/40">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500/15 to-blue-600/15 flex items-center justify-center border border-cyan-500/20">
            <Zap className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Match Timeline</h3>
            {streamTitle && <p className="text-[10px] text-gray-500">{streamTitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => scrollTimeline('left')}
            className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/5 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => scrollTimeline('right')}
            className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/5 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Timeline */}
      <div className="px-5 py-4">
        <div ref={scrollRef} className="overflow-x-auto scrollbar-hide">
          <div className="relative min-w-[600px]" style={{ height: '120px' }}>
            {/* Time markers */}
            <div className="absolute bottom-0 left-0 right-0 flex items-end">
              {[0, 15, 30, 45, 60, 75, 90].filter(m => m <= maxMinute).map(minute => (
                <div
                  key={minute}
                  className="absolute bottom-0 flex flex-col items-center"
                  style={{ left: `${(minute / maxMinute) * 100}%` }}
                >
                  <div className="w-px h-3 bg-gray-700" />
                  <span className="text-[10px] text-gray-600 font-mono mt-1">{minute}'</span>
                </div>
              ))}
            </div>

            {/* Timeline bar */}
            <div className="absolute bottom-6 left-0 right-0 h-1 bg-gray-800 rounded-full">
              {/* Half time marker */}
              <div
                className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 bg-gray-600"
                style={{ left: `${(45 / maxMinute) * 100}%` }}
              />
              {/* Progress fill based on latest event */}
              {sorted.length > 0 && (
                <div
                  className="absolute top-0 left-0 h-full bg-gradient-to-r from-cyan-500/40 to-cyan-400/20 rounded-full"
                  style={{ width: `${((sorted[sorted.length - 1].minute || 0) / maxMinute) * 100}%` }}
                />
              )}
            </div>

            {/* Event markers */}
            {sorted.map((highlight) => {
              const left = ((highlight.minute || 0) / maxMinute) * 100;
              const color = eventColors[highlight.event_type] || '#6b7280';
              const label = eventLabels[highlight.event_type] || highlight.event_type.slice(0, 3).toUpperCase();
              const isHovered = hoveredEvent === highlight.id;
              const isActive = selectedHighlight?.id === highlight.id;

              return (
                <div
                  key={highlight.id}
                  className="absolute cursor-pointer group"
                  style={{ left: `${left}%`, bottom: '24px', transform: 'translateX(-50%)' }}
                  onMouseEnter={() => setHoveredEvent(highlight.id)}
                  onMouseLeave={() => setHoveredEvent(null)}
                  onClick={() => onSelectHighlight(highlight)}
                >
                  {/* Connector line */}
                  <div
                    className="absolute bottom-0 left-1/2 -translate-x-1/2 w-px transition-all"
                    style={{
                      height: isActive || isHovered ? '16px' : '10px',
                      backgroundColor: color,
                      opacity: isActive ? 1 : 0.5,
                    }}
                  />

                  {/* Event dot */}
                  <div
                    className={`relative -mb-1 transition-all duration-200 ${isActive || isHovered ? 'scale-125' : ''}`}
                  >
                    <div
                      className="w-4 h-4 rounded-full border-2 transition-all"
                      style={{
                        backgroundColor: isActive ? color : 'transparent',
                        borderColor: color,
                        boxShadow: isActive || isHovered ? `0 0 12px ${color}40` : 'none',
                      }}
                    />
                  </div>

                  {/* Label above */}
                  <div
                    className={`absolute bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap transition-all duration-200 ${
                      isActive || isHovered ? 'opacity-100 translate-y-0' : 'opacity-60 translate-y-1'
                    }`}
                  >
                    <div
                      className="px-2 py-1 rounded-lg text-center border backdrop-blur-sm"
                      style={{
                        backgroundColor: `${color}15`,
                        borderColor: `${color}30`,
                      }}
                    >
                      <span className="text-[10px] font-bold block" style={{ color }}>
                        {label}
                      </span>
                      {highlight.player_name && (
                        <span className="text-[9px] text-gray-400 block truncate max-w-[80px]">
                          {highlight.player_name}
                        </span>
                      )}
                      <span className="text-[9px] text-gray-500 font-mono">{highlight.minute}'</span>
                    </div>
                  </div>

                  {/* Tooltip on hover */}
                  {isHovered && (
                    <div className="absolute bottom-[80px] left-1/2 -translate-x-1/2 z-10 w-48 p-2.5 rounded-xl bg-gray-800 border border-gray-700 shadow-xl">
                      <p className="text-xs font-semibold text-white truncate">{highlight.title}</p>
                      <div className="flex items-center gap-2 mt-1.5">
                        {highlight.team && (
                          <span className="text-[10px] text-gray-400">{highlight.team}</span>
                        )}
                        <span className="text-[10px] text-gray-500">
                          {Math.round((highlight.confidence || 0) * 100)}% conf.
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] text-gray-500">
                          {highlight.views?.toLocaleString()} views
                        </span>
                        <span className="text-[10px] text-gray-500">
                          {highlight.social_share_count} shares
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="px-5 py-2.5 border-t border-gray-800/30 flex items-center gap-3 flex-wrap">
        {Object.entries(eventColors).map(([type, color]) => (
          <div key={type} className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
            <span className="text-[10px] text-gray-500 capitalize">{type.replace('_', ' ')}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default HighlightTimeline;
