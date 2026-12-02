import React, { useState, useRef, useEffect } from 'react';
import {
  Play, Pause, Share2, Eye, Clock, Zap, ChevronRight,
  Download, Maximize2, Volume2, VolumeX
} from 'lucide-react';

export interface HighlightData {
  id: string;
  stream_id: string;
  event_id: string;
  title: string;
  clip_url: string;
  duration: number;
  event_type: string;
  confidence: number;
  team: string | null;
  player_name: string | null;
  minute: number | null;
  views: number;
  social_share_count: number;
  shared_to: string[];
  thumbnail_url: string;
  created_at: string;
  stream_title?: string;
}

interface HighlightCardProps {
  highlight: HighlightData;
  onShare: (highlight: HighlightData) => void;
  onSelect: (highlight: HighlightData) => void;
  isSelected?: boolean;
  viewMode: 'grid' | 'list';
}

const eventConfig: Record<string, { label: string; color: string; bg: string; border: string; gradient: string; icon: React.ReactNode }> = {
  goal: {
    label: 'GOAL',
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/15',
    border: 'border-emerald-500/30',
    gradient: 'from-emerald-500/30 to-emerald-600/10',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
      </svg>
    ),
  },
  red_card: {
    label: 'RED CARD',
    color: 'text-red-400',
    bg: 'bg-red-500/15',
    border: 'border-red-500/30',
    gradient: 'from-red-500/30 to-red-600/10',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
        <rect x="6" y="2" width="12" height="18" rx="2" />
      </svg>
    ),
  },
  yellow_card: {
    label: 'YELLOW CARD',
    color: 'text-yellow-400',
    bg: 'bg-yellow-500/15',
    border: 'border-yellow-500/30',
    gradient: 'from-yellow-500/30 to-yellow-600/10',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
        <rect x="6" y="2" width="12" height="18" rx="2" />
      </svg>
    ),
  },
  substitution: {
    label: 'SUBSTITUTION',
    color: 'text-blue-400',
    bg: 'bg-blue-500/15',
    border: 'border-blue-500/30',
    gradient: 'from-blue-500/30 to-blue-600/10',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 3l4 4-4 4" />
        <path d="M20 7H4" />
        <path d="M8 21l-4-4 4-4" />
        <path d="M4 17h16" />
      </svg>
    ),
  },
  half_time: {
    label: 'HALF TIME',
    color: 'text-orange-400',
    bg: 'bg-orange-500/15',
    border: 'border-orange-500/30',
    gradient: 'from-orange-500/30 to-orange-600/10',
    icon: <Clock className="w-5 h-5" />,
  },
  full_time: {
    label: 'FULL TIME',
    color: 'text-purple-400',
    bg: 'bg-purple-500/15',
    border: 'border-purple-500/30',
    gradient: 'from-purple-500/30 to-purple-600/10',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 11.08V12a10 10 0 11-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
    ),
  },
};

const getEventConfig = (type: string) => eventConfig[type] || {
  label: type.replace('_', ' ').toUpperCase(),
  color: 'text-gray-400',
  bg: 'bg-gray-500/15',
  border: 'border-gray-500/30',
  gradient: 'from-gray-500/30 to-gray-600/10',
  icon: <Zap className="w-5 h-5" />,
};

const formatViews = (n: number) => {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toString();
};

const formatTimeAgo = (dateStr: string) => {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
};

const HighlightCard: React.FC<HighlightCardProps> = ({ highlight, onShare, onSelect, isSelected, viewMode }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const config = getEventConfig(highlight.event_type);

  useEffect(() => {
    if (isPlaying) {
      intervalRef.current = setInterval(() => {
        setProgress(prev => {
          if (prev >= 100) {
            setIsPlaying(false);
            return 0;
          }
          return prev + (100 / (highlight.duration * 10));
        });
      }, 100);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isPlaying, highlight.duration]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsPlaying(!isPlaying);
    if (!isPlaying) setProgress(0);
  };

  const confidencePercent = Math.round((highlight.confidence || 0) * 100);

  if (viewMode === 'list') {
    return (
      <div
        onClick={() => onSelect(highlight)}
        className={`group flex items-center gap-4 p-3 rounded-xl border transition-all duration-200 cursor-pointer ${
          isSelected
            ? 'bg-cyan-500/5 border-cyan-500/30 shadow-lg shadow-cyan-500/5'
            : 'bg-gray-900/40 border-gray-800/40 hover:bg-gray-800/40 hover:border-gray-700/50'
        }`}
      >
        {/* Thumbnail */}
        <div className="relative w-32 h-20 rounded-lg overflow-hidden flex-shrink-0 bg-gray-800">
          <div className={`absolute inset-0 bg-gradient-to-br ${config.gradient}`} />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className={`${config.color}`}>{config.icon}</div>
          </div>
          {/* Play overlay */}
          <button
            onClick={togglePlay}
            className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity"
          >
            {isPlaying ? (
              <Pause className="w-6 h-6 text-white" />
            ) : (
              <Play className="w-6 h-6 text-white fill-white" />
            )}
          </button>
          {/* Duration badge */}
          <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/70 text-[10px] text-white font-mono">
            {highlight.duration}s
          </div>
          {/* Progress bar */}
          {isPlaying && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gray-700">
              <div className="h-full bg-cyan-400 transition-all" style={{ width: `${progress}%` }} />
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${config.bg} ${config.color} ${config.border} border`}>
              {config.label}
            </span>
            {highlight.minute && (
              <span className="text-xs text-gray-500 font-mono">{highlight.minute}'</span>
            )}
          </div>
          <h4 className="text-sm font-semibold text-white truncate">{highlight.title}</h4>
          <p className="text-xs text-gray-500 truncate mt-0.5">
            {highlight.stream_title || 'Unknown Stream'}
            {highlight.team && ` · ${highlight.team}`}
          </p>
        </div>

        {/* Stats */}
        <div className="hidden md:flex items-center gap-4 flex-shrink-0">
          <div className="text-center">
            <div className="text-xs font-bold text-white">{confidencePercent}%</div>
            <div className="text-[10px] text-gray-500">AI Conf.</div>
          </div>
          <div className="text-center">
            <div className="text-xs font-bold text-white">{formatViews(highlight.views)}</div>
            <div className="text-[10px] text-gray-500">Views</div>
          </div>
          <div className="text-center">
            <div className="text-xs font-bold text-white">{highlight.social_share_count}</div>
            <div className="text-[10px] text-gray-500">Shares</div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={(e) => { e.stopPropagation(); onShare(highlight); }}
            className="p-2 rounded-lg text-gray-500 hover:text-cyan-400 hover:bg-cyan-500/10 transition-colors"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <ChevronRight className="w-4 h-4 text-gray-600" />
        </div>
      </div>
    );
  }

  // Grid view
  return (
    <div
      onClick={() => onSelect(highlight)}
      className={`group relative rounded-2xl border overflow-hidden transition-all duration-300 cursor-pointer ${
        isSelected
          ? 'bg-cyan-500/5 border-cyan-500/30 shadow-xl shadow-cyan-500/10 scale-[1.02]'
          : 'bg-gray-900/60 border-gray-800/40 hover:bg-gray-800/30 hover:border-gray-700/50 hover:shadow-xl hover:shadow-black/20 hover:-translate-y-1'
      }`}
    >
      {/* Video Preview Area */}
      <div className="relative aspect-video bg-gray-800 overflow-hidden">
        <div className={`absolute inset-0 bg-gradient-to-br ${config.gradient}`} />
        
        {/* Simulated video frames */}
        <div className="absolute inset-0 flex items-center justify-center">
          {isPlaying ? (
            <div className="relative w-full h-full">
              {/* Animated playing visualization */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="flex items-end gap-1 h-16">
                  {[...Array(12)].map((_, i) => (
                    <div
                      key={i}
                      className={`w-1.5 rounded-full ${config.color.replace('text-', 'bg-').replace('400', '500')}`}
                      style={{
                        height: `${20 + Math.random() * 80}%`,
                        animation: `pulse ${0.3 + Math.random() * 0.7}s ease-in-out infinite alternate`,
                        animationDelay: `${i * 0.05}s`,
                      }}
                    />
                  ))}
                </div>
              </div>
              {/* Playing label */}
              <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2 py-1 rounded-md bg-black/60 backdrop-blur-sm">
                <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                <span className="text-[10px] font-bold text-white">PLAYING</span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div className={`w-14 h-14 rounded-2xl bg-black/30 backdrop-blur-sm flex items-center justify-center border ${config.border} ${config.color}`}>
                {config.icon}
              </div>
              <span className={`text-xs font-bold ${config.color}`}>{config.label}</span>
            </div>
          )}
        </div>

        {/* Play/Pause overlay */}
        <button
          onClick={togglePlay}
          className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-all"
        >
          <div className={`w-12 h-12 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all border border-white/20 ${isPlaying ? '' : 'scale-90 group-hover:scale-100'}`}>
            {isPlaying ? (
              <Pause className="w-5 h-5 text-white" />
            ) : (
              <Play className="w-5 h-5 text-white fill-white ml-0.5" />
            )}
          </div>
        </button>

        {/* Top badges */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          {highlight.confidence >= 0.95 && (
            <div className="px-2 py-0.5 rounded-md bg-emerald-500/20 backdrop-blur-sm border border-emerald-500/30">
              <span className="text-[10px] font-bold text-emerald-400">AI VERIFIED</span>
            </div>
          )}
          <div className="px-2 py-0.5 rounded-md bg-black/50 backdrop-blur-sm text-[10px] font-mono text-white">
            {highlight.duration}s
          </div>
        </div>

        {/* Bottom controls */}
        <div className="absolute bottom-0 left-0 right-0">
          {/* Progress bar */}
          <div className="h-1 bg-gray-700/50">
            <div
              className={`h-full transition-all ${isPlaying ? '' : 'transition-none'}`}
              style={{
                width: `${progress}%`,
                background: `linear-gradient(to right, ${config.color.includes('emerald') ? '#10b981' : config.color.includes('red') ? '#ef4444' : config.color.includes('yellow') ? '#eab308' : config.color.includes('blue') ? '#3b82f6' : config.color.includes('orange') ? '#f97316' : '#8b5cf6'}, ${config.color.includes('emerald') ? '#059669' : config.color.includes('red') ? '#dc2626' : config.color.includes('yellow') ? '#ca8a04' : config.color.includes('blue') ? '#2563eb' : config.color.includes('orange') ? '#ea580c' : '#7c3aed'})`,
              }}
            />
          </div>
          {/* Controls bar */}
          <div className="flex items-center justify-between px-3 py-2 bg-gradient-to-t from-black/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={(e) => { e.stopPropagation(); setIsMuted(!isMuted); }}
              className="p-1 text-white/70 hover:text-white transition-colors"
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <div className="flex items-center gap-1">
              <button
                onClick={(e) => { e.stopPropagation(); onShare(highlight); }}
                className="p-1 text-white/70 hover:text-white transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={(e) => e.stopPropagation()}
                className="p-1 text-white/70 hover:text-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={(e) => e.stopPropagation()}
                className="p-1 text-white/70 hover:text-white transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Card Content */}
      <div className="p-4">
        <h4 className="text-sm font-bold text-white truncate mb-1 group-hover:text-cyan-300 transition-colors">
          {highlight.title}
        </h4>
        <p className="text-xs text-gray-500 truncate mb-3">
          {highlight.stream_title || 'Unknown Stream'}
        </p>

        {/* Stats row */}
        <div className="flex items-center gap-3 mb-3">
          {highlight.minute && (
            <div className="flex items-center gap-1 text-xs text-gray-400">
              <Clock className="w-3 h-3" />
              <span className="font-mono">{highlight.minute}'</span>
            </div>
          )}
          <div className="flex items-center gap-1 text-xs text-gray-400">
            <Eye className="w-3 h-3" />
            <span>{formatViews(highlight.views)}</span>
          </div>
          <div className="flex items-center gap-1 text-xs text-gray-400">
            <Share2 className="w-3 h-3" />
            <span>{highlight.social_share_count}</span>
          </div>
        </div>

        {/* Confidence bar */}
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] text-gray-500 font-medium">AI Confidence</span>
              <span className={`text-[10px] font-bold ${confidencePercent >= 95 ? 'text-emerald-400' : confidencePercent >= 90 ? 'text-cyan-400' : 'text-yellow-400'}`}>
                {confidencePercent}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-gray-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  confidencePercent >= 95 ? 'bg-emerald-500' : confidencePercent >= 90 ? 'bg-cyan-500' : 'bg-yellow-500'
                }`}
                style={{ width: `${confidencePercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Tags */}
        <div className="flex items-center gap-1.5 mt-3 flex-wrap">
          {highlight.team && (
            <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-gray-800/80 text-gray-400 border border-gray-700/40">
              {highlight.team}
            </span>
          )}
          {highlight.player_name && (
            <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-gray-800/80 text-gray-400 border border-gray-700/40">
              {highlight.player_name}
            </span>
          )}
          <span className="text-[10px] text-gray-600">{formatTimeAgo(highlight.created_at)}</span>
        </div>
      </div>
    </div>
  );
};

export default HighlightCard;
