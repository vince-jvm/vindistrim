import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAppContext } from '@/contexts/AppContext';
import {
  Play, Pause, Search, Filter, Clock, HardDrive, Eye, Calendar,
  ChevronLeft, ChevronRight, Loader2, Film, Trash2, Download,
  X, Volume2, VolumeX, Maximize, SkipBack, SkipForward,
  Share2, ExternalLink, RotateCcw, AlertCircle, Video
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface Recording {
  id: string;
  stream_id: string;
  title: string;
  description: string | null;
  sport_type: string;
  duration_seconds: number;
  file_size_bytes: number;
  file_url: string | null;
  thumbnail_url: string | null;
  status: string;
  segment_count: number;
  resolution: string;
  venue: string | null;
  viewer_count_peak: number;
  events_count: number;
  started_at: string;
  ended_at: string | null;
  created_at: string;
}

interface RecordingSegment {
  id: string;
  recording_id: string;
  segment_index: number;
  file_path: string;
  file_size_bytes: number;
  duration_ms: number;
}

const sportColors: Record<string, string> = {
  football: 'from-emerald-500 to-green-600',
  basketball: 'from-orange-500 to-amber-600',
  tennis: 'from-yellow-500 to-lime-600',
  cricket: 'from-blue-500 to-indigo-600',
  mma: 'from-red-500 to-rose-600',
  rugby: 'from-teal-500 to-cyan-600',
  hockey: 'from-sky-500 to-blue-600',
  baseball: 'from-violet-500 to-purple-600',
};

const sportIcons: Record<string, string> = {
  football: 'FTB',
  basketball: 'BBL',
  tennis: 'TEN',
  cricket: 'CRK',
  mma: 'MMA',
  rugby: 'RBY',
  hockey: 'HCK',
  baseball: 'BSB',
};

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0:00';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function timeAgo(dateStr: string): string {
  const now = Date.now();
  const diff = now - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(dateStr);
}

// ═══ VIDEO PLAYER MODAL ═══
const VideoPlayerModal: React.FC<{
  recording: Recording;
  onClose: () => void;
}> = ({ recording, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [segments, setSegments] = useState<RecordingSegment[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(true);
  const controlsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    loadRecording();
    return () => {
      if (controlsTimer.current) clearTimeout(controlsTimer.current);
    };
  }, [recording.id]);

  const loadRecording = async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Try to use the full recording URL first
      if (recording.file_url) {
        setVideoUrl(recording.file_url);
        setIsLoading(false);
        return;
      }

      // Fetch segments from edge function
      const { data, error: fetchError } = await supabase.functions.invoke('manage-recordings', {
        body: { action: 'get', recording_id: recording.id },
      });

      if (fetchError) throw fetchError;

      if (data?.segments && data.segments.length > 0) {
        setSegments(data.segments);

        // Try to get the full recording file
        const fullPath = `${recording.id}/full_recording.webm`;
        const { data: urlData } = supabase.storage
          .from('stream-recordings')
          .getPublicUrl(fullPath);

        if (urlData?.publicUrl) {
          setVideoUrl(urlData.publicUrl);
        } else if (data.segments.length > 0) {
          // Use first segment as fallback
          const { data: segUrlData } = supabase.storage
            .from('stream-recordings')
            .getPublicUrl(data.segments[0].file_path);
          if (segUrlData?.publicUrl) {
            setVideoUrl(segUrlData.publicUrl);
          }
        }
      } else {
        setError('No recording data found');
      }
    } catch (err: any) {
      console.error('Error loading recording:', err);
      setError(err.message || 'Failed to load recording');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePlayPause = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play().catch(() => {});
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!videoRef.current) return;
    const time = parseFloat(e.target.value);
    videoRef.current.currentTime = time;
    setCurrentTime(time);
  };

  const handleSkip = (seconds: number) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = Math.max(0, Math.min(duration, videoRef.current.currentTime + seconds));
  };

  const handleFullscreen = () => {
    const container = document.getElementById('video-player-container');
    if (container) {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        container.requestFullscreen().catch(() => {});
      }
    }
  };

  const handleMouseMove = () => {
    setShowControls(true);
    if (controlsTimer.current) clearTimeout(controlsTimer.current);
    controlsTimer.current = setTimeout(() => {
      if (isPlaying) setShowControls(false);
    }, 3000);
  };

  const handleDownload = () => {
    if (videoUrl) {
      const a = document.createElement('a');
      a.href = videoUrl;
      a.download = `${recording.title.replace(/[^a-zA-Z0-9]/g, '_')}.webm`;
      a.click();
      toast({ title: 'Download Started', description: 'Your recording is being downloaded.' });
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-5xl bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl overflow-hidden max-h-[95vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-800/50 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${sportColors[recording.sport_type] || 'from-gray-500 to-gray-600'} flex items-center justify-center flex-shrink-0`}>
              <span className="text-[10px] font-bold text-white">{sportIcons[recording.sport_type] || 'REC'}</span>
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white truncate">{recording.title}</h3>
              <p className="text-xs text-gray-500">
                {formatDate(recording.started_at)} &middot; {formatDuration(recording.duration_seconds)} &middot; {recording.resolution}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {videoUrl && (
              <button
                onClick={handleDownload}
                className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
                title="Download"
              >
                <Download className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Video Player */}
        <div
          id="video-player-container"
          className="relative bg-black aspect-video cursor-pointer"
          onMouseMove={handleMouseMove}
          onClick={handlePlayPause}
        >
          {isLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mb-3" />
              <p className="text-sm text-gray-400">Loading recording...</p>
            </div>
          )}

          {error && !isLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6">
              <AlertCircle className="w-12 h-12 text-red-400 mb-3" />
              <p className="text-sm text-red-400 text-center mb-4">{error}</p>
              <button
                onClick={loadRecording}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-800 text-gray-300 hover:text-white transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Retry
              </button>
            </div>
          )}

          {videoUrl && !error && (
            <video
              ref={videoRef}
              src={videoUrl}
              className="w-full h-full object-contain"
              muted={isMuted}
              playsInline
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onTimeUpdate={() => {
                if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
              }}
              onLoadedMetadata={() => {
                if (videoRef.current) {
                  setDuration(videoRef.current.duration || recording.duration_seconds);
                  setIsLoading(false);
                }
              }}
              onCanPlay={() => setIsLoading(false)}
              onError={() => setError('Failed to play video')}
            />
          )}

          {/* Play overlay */}
          {!isPlaying && !isLoading && !error && videoUrl && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/30">
              <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center hover:bg-white/30 transition-colors">
                <Play className="w-8 h-8 text-white ml-1" />
              </div>
            </div>
          )}

          {/* Controls overlay */}
          {videoUrl && !error && (
            <div
              className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-4 transition-opacity duration-300 ${
                showControls ? 'opacity-100' : 'opacity-0'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Progress bar */}
              <div className="mb-3">
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  value={currentTime}
                  onChange={handleSeek}
                  className="w-full h-1 appearance-none bg-gray-600 rounded-full cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan-400"
                  style={{
                    background: `linear-gradient(to right, #06b6d4 0%, #06b6d4 ${(currentTime / (duration || 1)) * 100}%, #4b5563 ${(currentTime / (duration || 1)) * 100}%, #4b5563 100%)`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    onClick={handlePlayPause}
                    className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors"
                  >
                    {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                  </button>
                  <button
                    onClick={() => handleSkip(-10)}
                    className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleSkip(10)}
                    className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setIsMuted(!isMuted)}
                    className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors"
                  >
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <span className="text-xs text-gray-300 font-mono ml-2">
                    {formatDuration(Math.floor(currentTime))} / {formatDuration(Math.floor(duration || recording.duration_seconds))}
                  </span>
                </div>
                <button
                  onClick={handleFullscreen}
                  className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors"
                >
                  <Maximize className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Recording Details */}
        <div className="p-5 border-t border-gray-800/50 flex-shrink-0 overflow-y-auto max-h-[200px]">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <span className="text-xs text-gray-500 block mb-1">Duration</span>
              <span className="text-sm font-semibold text-white">{formatDuration(recording.duration_seconds)}</span>
            </div>
            <div>
              <span className="text-xs text-gray-500 block mb-1">File Size</span>
              <span className="text-sm font-semibold text-white">{formatFileSize(recording.file_size_bytes)}</span>
            </div>
            <div>
              <span className="text-xs text-gray-500 block mb-1">Segments</span>
              <span className="text-sm font-semibold text-white">{recording.segment_count}</span>
            </div>
            <div>
              <span className="text-xs text-gray-500 block mb-1">Resolution</span>
              <span className="text-sm font-semibold text-white">{recording.resolution}</span>
            </div>
          </div>
          {recording.description && (
            <p className="text-sm text-gray-400 mt-3">{recording.description}</p>
          )}
          {recording.venue && (
            <p className="text-xs text-gray-500 mt-2">Venue: {recording.venue}</p>
          )}
        </div>
      </div>
    </div>
  );
};

// ═══ RECORDING CARD ═══
const RecordingCard: React.FC<{
  recording: Recording;
  onPlay: (recording: Recording) => void;
  onDelete: (id: string) => void;
}> = ({ recording, onPlay, onDelete }) => {
  const [showActions, setShowActions] = useState(false);
  const sportGradient = sportColors[recording.sport_type] || 'from-gray-500 to-gray-600';

  return (
    <div
      className="group relative rounded-xl overflow-hidden bg-gray-900/80 border border-gray-800/50 hover:border-gray-700/50 transition-all duration-300 hover:shadow-lg hover:shadow-black/20 cursor-pointer"
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
      onClick={() => onPlay(recording)}
    >
      {/* Thumbnail / Preview */}
      <div className="relative aspect-video bg-gray-800">
        {recording.thumbnail_url ? (
          <img src={recording.thumbnail_url} alt={recording.title} className="w-full h-full object-cover" />
        ) : (
          <div className={`w-full h-full bg-gradient-to-br ${sportGradient} opacity-20`} />
        )}

        {/* Sport badge */}
        <div className="absolute top-3 left-3">
          <div className={`px-2 py-1 rounded-md bg-gradient-to-r ${sportGradient} text-[10px] font-bold text-white uppercase`}>
            {recording.sport_type}
          </div>
        </div>

        {/* Duration badge */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 px-2 py-1 rounded-md bg-black/70 backdrop-blur-sm">
          <Clock className="w-3 h-3 text-gray-300" />
          <span className="text-xs font-mono text-white">{formatDuration(recording.duration_seconds)}</span>
        </div>

        {/* Play overlay */}
        <div className={`absolute inset-0 flex items-center justify-center bg-black/30 transition-opacity duration-200 ${showActions ? 'opacity-100' : 'opacity-0'}`}>
          <div className="w-14 h-14 rounded-full bg-cyan-500/90 flex items-center justify-center shadow-lg shadow-cyan-500/30 hover:bg-cyan-500 transition-colors">
            <Play className="w-7 h-7 text-white ml-0.5" />
          </div>
        </div>

        {/* Resolution badge */}
        <div className="absolute top-3 right-3">
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-black/60 text-gray-300 backdrop-blur-sm">
            {recording.resolution}
          </span>
        </div>
      </div>

      {/* Info */}
      <div className="p-4">
        <h3 className="text-sm font-semibold text-white truncate mb-1 group-hover:text-cyan-400 transition-colors">
          {recording.title}
        </h3>
        {recording.venue && (
          <p className="text-xs text-gray-500 truncate mb-2">{recording.venue}</p>
        )}
        <div className="flex items-center justify-between text-xs text-gray-500">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              {timeAgo(recording.created_at)}
            </span>
            <span className="flex items-center gap-1">
              <HardDrive className="w-3 h-3" />
              {formatFileSize(recording.file_size_bytes)}
            </span>
          </div>
          {recording.segment_count > 0 && (
            <span className="flex items-center gap-1">
              <Film className="w-3 h-3" />
              {recording.segment_count} seg
            </span>
          )}
        </div>
      </div>

      {/* Action buttons */}
      <div className={`absolute top-3 right-12 flex items-center gap-1 transition-opacity duration-200 ${showActions ? 'opacity-100' : 'opacity-0'}`}>
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (recording.file_url) {
              const a = document.createElement('a');
              a.href = recording.file_url;
              a.download = `${recording.title.replace(/[^a-zA-Z0-9]/g, '_')}.webm`;
              a.click();
            }
          }}
          className="p-1.5 rounded-md bg-black/60 text-gray-300 hover:text-white backdrop-blur-sm transition-colors"
          title="Download"
        >
          <Download className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete(recording.id);
          }}
          className="p-1.5 rounded-md bg-black/60 text-gray-300 hover:text-red-400 backdrop-blur-sm transition-colors"
          title="Delete"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

// ═══ MAIN RECORDINGS LIBRARY ═══
const RecordingsLibrary: React.FC = () => {
  const { setCurrentView } = useAppContext();
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sportFilter, setSportFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedRecording, setSelectedRecording] = useState<Recording | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const limit = 12;

  const fetchRecordings = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('manage-recordings', {
        body: {
          action: 'list',
          page,
          limit,
          sport_type: sportFilter,
          search: searchQuery || undefined,
        },
      });

      if (error) throw error;

      setRecordings(data?.recordings || []);
      setTotalCount(data?.total || 0);
    } catch (err: any) {
      console.error('Error fetching recordings:', err);
      toast({ title: 'Error', description: 'Failed to load recordings.', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  }, [page, sportFilter, searchQuery]);

  useEffect(() => {
    fetchRecordings();
  }, [fetchRecordings]);

  // Debounced search
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearch = (value: string) => {
    setSearchQuery(value);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      setPage(1);
    }, 300);
  };

  const handleDelete = async (id: string) => {
    try {
      const { error } = await supabase.functions.invoke('manage-recordings', {
        body: { action: 'delete', recording_id: id },
      });
      if (error) throw error;
      toast({ title: 'Recording Deleted', description: 'The recording has been permanently deleted.' });
      setShowDeleteConfirm(null);
      fetchRecordings();
    } catch (err: any) {
      toast({ title: 'Error', description: 'Failed to delete recording.', variant: 'destructive' });
    }
  };

  const totalPages = Math.ceil(totalCount / limit);

  const sportFilterOptions = [
    { value: 'all', label: 'All Sports' },
    { value: 'football', label: 'Football' },
    { value: 'basketball', label: 'Basketball' },
    { value: 'tennis', label: 'Tennis' },
    { value: 'cricket', label: 'Cricket' },
    { value: 'mma', label: 'MMA' },
    { value: 'rugby', label: 'Rugby' },
    { value: 'hockey', label: 'Hockey' },
    { value: 'baseball', label: 'Baseball' },
  ];

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      {/* Hero Header */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-cyan-500/5 via-transparent to-transparent" />
        <div className="max-w-7xl mx-auto px-4 lg:px-6 py-10">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
                  <Film className="w-5 h-5 text-white" />
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white">Recordings Library</h1>
              </div>
              <p className="text-gray-400 text-sm">
                Browse and replay past broadcasts. {totalCount > 0 ? `${totalCount} recording${totalCount !== 1 ? 's' : ''} available.` : ''}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={fetchRecordings}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-gray-600 transition-colors text-sm font-medium"
              >
                <RotateCcw className="w-4 h-4" />
                Refresh
              </button>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="Search recordings..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20 transition-all text-sm"
              />
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              {sportFilterOptions.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => {
                    setSportFilter(opt.value);
                    setPage(1);
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                    sportFilter === opt.value
                      ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                      : 'bg-gray-800/60 text-gray-400 border border-gray-700/50 hover:text-white hover:border-gray-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 lg:px-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mb-4" />
            <p className="text-gray-400 text-sm">Loading recordings...</p>
          </div>
        ) : recordings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-20 h-20 rounded-2xl bg-gray-800/50 flex items-center justify-center mb-6">
              <Video className="w-10 h-10 text-gray-600" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">No Recordings Found</h3>
            <p className="text-gray-400 text-sm text-center max-w-md mb-6">
              {searchQuery || sportFilter !== 'all'
                ? 'No recordings match your search criteria. Try adjusting your filters.'
                : 'Start a live stream and enable recording to save your broadcasts here.'}
            </p>
            {!searchQuery && sportFilter === 'all' && (
              <button
                onClick={() => setCurrentView('dashboard')}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all"
              >
                <Video className="w-4 h-4" />
                Go to Dashboard
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Recordings Grid */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 mb-8">
              {recordings.map((rec) => (
                <RecordingCard
                  key={rec.id}
                  recording={rec}
                  onPlay={setSelectedRecording}
                  onDelete={(id) => setShowDeleteConfirm(id)}
                />
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page <= 1}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                    let pageNum: number;
                    if (totalPages <= 5) {
                      pageNum = i + 1;
                    } else if (page <= 3) {
                      pageNum = i + 1;
                    } else if (page >= totalPages - 2) {
                      pageNum = totalPages - 4 + i;
                    } else {
                      pageNum = page - 2 + i;
                    }
                    return (
                      <button
                        key={pageNum}
                        onClick={() => setPage(pageNum)}
                        className={`w-9 h-9 rounded-lg text-sm font-medium transition-colors ${
                          page === pageNum
                            ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                            : 'text-gray-400 hover:text-white hover:bg-gray-800'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>
                <button
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                  disabled={page >= totalPages}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Video Player Modal */}
      {selectedRecording && (
        <VideoPlayerModal
          recording={selectedRecording}
          onClose={() => setSelectedRecording(null)}
        />
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 max-w-sm mx-4 shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Delete Recording?</h3>
                <p className="text-sm text-gray-400">This action cannot be undone.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirm(null)}
                className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(showDeleteConfirm)}
                className="flex-1 px-4 py-2.5 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RecordingsLibrary;
