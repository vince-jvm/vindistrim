import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAppContext } from '@/contexts/AppContext';
import {
  Play, Pause, Search, Clock, Eye, Calendar, Heart,
  ChevronLeft, ChevronRight, Loader2, Scissors, Trash2, Download,
  X, Volume2, VolumeX, Maximize, SkipBack, SkipForward,
  Share2, RotateCcw, AlertCircle, Film, TrendingUp, ThumbsUp,
  Code, Link, Copy, Check
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import ShareHighlightModal from './ShareHighlightModal';

interface Clip {
  id: string;
  title: string;
  description: string | null;
  duration_seconds: number;
  source_type: string;
  source_stream_id: string | null;
  source_recording_id: string | null;
  sport_type: string;
  file_url: string | null;
  file_size_bytes: number;
  thumbnail_url: string | null;
  status: string;
  view_count: number;
  like_count: number;
  share_count: number;
  created_at: string;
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

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// ═══ CLIP VIDEO PLAYER MODAL ═══
const ClipPlayerModal: React.FC<{
  clip: Clip;
  onClose: () => void;
  onLike: (id: string) => void;
  onShare: (clip: Clip) => void;
}> = ({ clip, onClose, onLike, onShare }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Track view
    supabase.functions.invoke('manage-clips', {
      body: { action: 'get', clip_id: clip.id },
    }).catch(() => {});
  }, [clip.id]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-4xl bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl overflow-hidden max-h-[95vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-800/50 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${sportColors[clip.sport_type] || 'from-gray-500 to-gray-600'} flex items-center justify-center flex-shrink-0`}>
              <Scissors className="w-3.5 h-3.5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-white truncate">{clip.title}</h3>
              <p className="text-xs text-gray-500">
                {formatDuration(clip.duration_seconds)} &middot; {clip.sport_type} &middot; {timeAgo(clip.created_at)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => onLike(clip.id)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 text-gray-400 hover:text-red-400 transition-colors text-xs">
              <Heart className="w-3.5 h-3.5" /> {clip.like_count}
            </button>
            <button onClick={() => onShare(clip)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 text-gray-400 hover:text-cyan-400 transition-colors text-xs">
              <Share2 className="w-3.5 h-3.5" /> Share
            </button>
            {clip.file_url && (
              <a href={clip.file_url} download className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors">
                <Download className="w-4 h-4" />
              </a>
            )}
            <button onClick={onClose} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="relative bg-black aspect-video group cursor-pointer" onClick={() => {
          if (videoRef.current) { isPlaying ? videoRef.current.pause() : videoRef.current.play().catch(() => {}); }
        }}>
          {isLoading && !error && (
            <div className="absolute inset-0 flex items-center justify-center z-10">
              <Loader2 className="w-10 h-10 text-cyan-400 animate-spin" />
            </div>
          )}
          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center z-10">
              <AlertCircle className="w-12 h-12 text-red-400 mb-3" />
              <p className="text-sm text-red-400">{error}</p>
            </div>
          )}
          {clip.file_url && (
            <video
              ref={videoRef}
              src={clip.file_url}
              className="w-full h-full object-contain"
              muted={isMuted}
              playsInline
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onTimeUpdate={() => { if (videoRef.current) setCurrentTime(videoRef.current.currentTime); }}
              onLoadedMetadata={() => { if (videoRef.current) { setDuration(videoRef.current.duration || clip.duration_seconds); setIsLoading(false); } }}
              onCanPlay={() => setIsLoading(false)}
              onError={() => setError('Failed to play clip')}
            />
          )}
          {!isPlaying && !isLoading && !error && clip.file_url && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/30">
              <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center hover:bg-white/30 transition-colors">
                <Play className="w-8 h-8 text-white ml-1" />
              </div>
            </div>
          )}
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 to-transparent p-4 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2">
              <input type="range" min={0} max={duration || 100} value={currentTime}
                onChange={(e) => { if (videoRef.current) { videoRef.current.currentTime = parseFloat(e.target.value); setCurrentTime(parseFloat(e.target.value)); } }}
                className="w-full h-1 appearance-none bg-gray-600 rounded-full cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan-400"
                style={{ background: `linear-gradient(to right, #06b6d4 0%, #06b6d4 ${(currentTime / (duration || 1)) * 100}%, #4b5563 ${(currentTime / (duration || 1)) * 100}%, #4b5563 100%)` }} />
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button onClick={() => { if (videoRef.current) { isPlaying ? videoRef.current.pause() : videoRef.current.play().catch(() => {}); } }}
                  className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors">
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                </button>
                <button onClick={() => setIsMuted(!isMuted)} className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors">
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <span className="text-xs text-gray-300 font-mono">
                  {formatDuration(Math.floor(currentTime))} / {formatDuration(Math.floor(duration || clip.duration_seconds))}
                </span>
              </div>
              <button onClick={() => { const el = document.getElementById('clip-player'); if (el) el.requestFullscreen?.().catch(() => {}); }}
                className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors">
                <Maximize className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="p-5 border-t border-gray-800/50 flex-shrink-0">
          <div className="flex items-center gap-6 text-xs text-gray-500">
            <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> {clip.view_count} views</span>
            <span className="flex items-center gap-1"><Heart className="w-3.5 h-3.5" /> {clip.like_count} likes</span>
            <span className="flex items-center gap-1"><Share2 className="w-3.5 h-3.5" /> {clip.share_count} shares</span>
            <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {formatDuration(clip.duration_seconds)}</span>
          </div>
          {clip.description && <p className="text-sm text-gray-400 mt-2">{clip.description}</p>}
        </div>
      </div>
    </div>
  );
};

// ═══ CLIP CARD ═══
const ClipCard: React.FC<{
  clip: Clip;
  onPlay: (clip: Clip) => void;
  onLike: (id: string) => void;
  onShare: (clip: Clip) => void;
  onDelete: (id: string) => void;
}> = ({ clip, onPlay, onLike, onShare, onDelete }) => {
  const [hovered, setHovered] = useState(false);
  const sportGradient = sportColors[clip.sport_type] || 'from-gray-500 to-gray-600';

  return (
    <div
      className="group relative rounded-xl overflow-hidden bg-gray-900/80 border border-gray-800/50 hover:border-gray-700/50 transition-all duration-300 hover:shadow-lg hover:shadow-black/20 cursor-pointer"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => onPlay(clip)}
    >
      <div className="relative aspect-video bg-gray-800">
        {clip.thumbnail_url ? (
          <img src={clip.thumbnail_url} alt={clip.title} className="w-full h-full object-cover" />
        ) : (
          <div className={`w-full h-full bg-gradient-to-br ${sportGradient} opacity-20`} />
        )}
        <div className="absolute top-3 left-3">
          <div className={`px-2 py-1 rounded-md bg-gradient-to-r ${sportGradient} text-[10px] font-bold text-white uppercase`}>
            {clip.sport_type}
          </div>
        </div>
        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 px-2 py-1 rounded-md bg-black/70 backdrop-blur-sm">
          <Clock className="w-3 h-3 text-gray-300" />
          <span className="text-xs font-mono text-white">{formatDuration(clip.duration_seconds)}</span>
        </div>
        <div className={`absolute inset-0 flex items-center justify-center bg-black/30 transition-opacity duration-200 ${hovered ? 'opacity-100' : 'opacity-0'}`}>
          <div className="w-12 h-12 rounded-full bg-cyan-500/90 flex items-center justify-center shadow-lg shadow-cyan-500/30">
            <Play className="w-6 h-6 text-white ml-0.5" />
          </div>
        </div>
        <div className="absolute top-3 right-3">
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-black/60 text-gray-300 backdrop-blur-sm capitalize">
            {clip.source_type}
          </span>
        </div>
      </div>

      <div className="p-4">
        <h3 className="text-sm font-semibold text-white truncate mb-1 group-hover:text-cyan-400 transition-colors">
          {clip.title}
        </h3>
        <div className="flex items-center justify-between text-xs text-gray-500">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {clip.view_count}</span>
            <span className="flex items-center gap-1"><Heart className="w-3 h-3" /> {clip.like_count}</span>
          </div>
          <span>{timeAgo(clip.created_at)}</span>
        </div>
      </div>

      {/* Action buttons on hover */}
      <div className={`absolute top-3 right-10 flex items-center gap-1 transition-opacity duration-200 ${hovered ? 'opacity-100' : 'opacity-0'}`}>
        <button onClick={(e) => { e.stopPropagation(); onLike(clip.id); }}
          className="p-1.5 rounded-md bg-black/60 text-gray-300 hover:text-red-400 backdrop-blur-sm transition-colors" title="Like">
          <Heart className="w-3.5 h-3.5" />
        </button>
        <button onClick={(e) => { e.stopPropagation(); onShare(clip); }}
          className="p-1.5 rounded-md bg-black/60 text-gray-300 hover:text-cyan-400 backdrop-blur-sm transition-colors" title="Share">
          <Share2 className="w-3.5 h-3.5" />
        </button>
        <button onClick={(e) => { e.stopPropagation(); onDelete(clip.id); }}
          className="p-1.5 rounded-md bg-black/60 text-gray-300 hover:text-red-400 backdrop-blur-sm transition-colors" title="Delete">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

// ═══ MAIN CLIPS GALLERY ═══
const ClipsGallery: React.FC = () => {
  const { setCurrentView, activeClipId, setActiveClipId } = useAppContext();
  const [clips, setClips] = useState<Clip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sportFilter, setSportFilter] = useState('all');
  const [sortBy, setSortBy] = useState('recent');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedClip, setSelectedClip] = useState<Clip | null>(null);
  const [shareClip, setShareClip] = useState<Clip | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const limit = 12;

  const fetchClips = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('manage-clips', {
        body: {
          action: 'list',
          page,
          limit,
          sport_type: sportFilter,
          search: searchQuery || undefined,
          sort_by: sortBy,
        },
      });

      if (error) throw error;
      setClips(data?.clips || []);
      setTotalCount(data?.total || 0);
    } catch (err: any) {
      console.error('Error fetching clips:', err);
      toast({ title: 'Error', description: 'Failed to load clips.', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  }, [page, sportFilter, searchQuery, sortBy]);

  useEffect(() => { fetchClips(); }, [fetchClips]);

  // Handle deep link to specific clip
  useEffect(() => {
    if (activeClipId) {
      const fetchClip = async () => {
        try {
          const { data, error } = await supabase.functions.invoke('manage-clips', {
            body: { action: 'get', clip_id: activeClipId },
          });
          if (error) throw error;
          if (data) {
            setSelectedClip(data);
          }
        } catch (err) {
          console.error('Error fetching clip:', err);
          toast({ title: 'Error', description: 'Clip not found.', variant: 'destructive' });
        }
      };
      fetchClip();
    }
  }, [activeClipId]);

  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleSearch = (value: string) => {
    setSearchQuery(value);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => setPage(1), 300);
  };

  const handleLike = async (id: string) => {
    try {
      await supabase.functions.invoke('manage-clips', { body: { action: 'like', clip_id: id } });
      setClips(prev => prev.map(c => c.id === id ? { ...c, like_count: c.like_count + 1 } : c));
      toast({ title: 'Liked!' });
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to like clip' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await supabase.functions.invoke('manage-clips', { body: { action: 'delete', clip_id: id } });
      toast({ title: 'Clip Deleted' });
      setShowDeleteConfirm(null);
      fetchClips();
    } catch (err) {
      toast({ title: 'Error', description: 'Failed to delete clip', variant: 'destructive' });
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

  const sortOptions = [
    { value: 'recent', label: 'Most Recent', icon: <Calendar className="w-3.5 h-3.5" /> },
    { value: 'popular', label: 'Most Viewed', icon: <TrendingUp className="w-3.5 h-3.5" /> },
    { value: 'likes', label: 'Most Liked', icon: <ThumbsUp className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-purple-500/5 via-transparent to-transparent" />
        <div className="max-w-7xl mx-auto px-4 lg:px-6 py-10">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center">
                  <Scissors className="w-5 h-5 text-white" />
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white">Clips Gallery</h1>
              </div>
              <p className="text-gray-400 text-sm">
                Browse highlight clips from live streams and recordings. {totalCount > 0 ? `${totalCount} clip${totalCount !== 1 ? 's' : ''} available.` : ''}
              </p>
            </div>
            <button onClick={fetchClips}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-gray-600 transition-colors text-sm font-medium">
              <RotateCcw className="w-4 h-4" /> Refresh
            </button>
          </div>

          {/* Search, Sort & Filters */}
          <div className="flex flex-col sm:flex-row gap-3 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input type="text" value={searchQuery} onChange={(e) => handleSearch(e.target.value)}
                placeholder="Search clips..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20 transition-all text-sm" />
            </div>
            <div className="flex items-center gap-2">
              {sortOptions.map((opt) => (
                <button key={opt.value} onClick={() => { setSortBy(opt.value); setPage(1); }}
                  className={`flex items-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                    sortBy === opt.value
                      ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
                      : 'bg-gray-800/60 text-gray-400 border border-gray-700/50 hover:text-white'
                  }`}>
                  {opt.icon} {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            {sportFilterOptions.map((opt) => (
              <button key={opt.value} onClick={() => { setSportFilter(opt.value); setPage(1); }}
                className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                  sportFilter === opt.value
                    ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                    : 'bg-gray-800/60 text-gray-400 border border-gray-700/50 hover:text-white hover:border-gray-600'
                }`}>
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 lg:px-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-10 h-10 text-purple-400 animate-spin mb-4" />
            <p className="text-gray-400 text-sm">Loading clips...</p>
          </div>
        ) : clips.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-20 h-20 rounded-2xl bg-gray-800/50 flex items-center justify-center mb-6">
              <Scissors className="w-10 h-10 text-gray-600" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">No Clips Found</h3>
            <p className="text-gray-400 text-sm text-center max-w-md mb-6">
              {searchQuery || sportFilter !== 'all'
                ? 'No clips match your search. Try adjusting your filters.'
                : 'Create clips while watching live streams or recordings.'}
            </p>
            <button onClick={() => setCurrentView('channels')}

              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 text-white font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all">
              <Play className="w-4 h-4" /> Watch Live Streams
            </button>
          </div>
        ) : (
          <>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 mb-8">
              {clips.map((clip) => (
                <ClipCard key={clip.id} clip={clip}
                  onPlay={setSelectedClip}
                  onLike={handleLike}
                  onShare={setShareClip}
                  onDelete={(id) => setShowDeleteConfirm(id)} />
              ))}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3">
                <button onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm">
                  <ChevronLeft className="w-4 h-4" /> Previous
                </button>
                <span className="text-sm text-gray-400">Page {page} of {totalPages}</span>
                <button onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm">
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Clip Player Modal */}
      {selectedClip && (
        <ClipPlayerModal clip={selectedClip} onClose={() => { setSelectedClip(null); setActiveClipId(null); }}
          onLike={handleLike} onShare={setShareClip} />
      )}

      {/* Share Modal */}
      {shareClip && (
        <ShareHighlightModal isOpen={true} onClose={() => setShareClip(null)}
          clipId={shareClip.id} clipTitle={shareClip.title} fileUrl={shareClip.file_url || undefined} />
      )}

      {/* Delete Confirmation */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 max-w-sm mx-4 shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Delete Clip?</h3>
                <p className="text-sm text-gray-400">This action cannot be undone.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setShowDeleteConfirm(null)}
                className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">Cancel</button>
              <button onClick={() => handleDelete(showDeleteConfirm)}
                className="flex-1 px-4 py-2.5 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 transition-colors">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClipsGallery;
