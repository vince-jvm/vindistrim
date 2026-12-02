import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import VideoPlayer from '@/components/mas/VideoPlayer';
import {
  X, Play, Pause, SkipBack, SkipForward, List,
  Clock, ChevronRight, Loader2, Volume2, Maximize,
  Minimize, RotateCcw, Shuffle, Repeat, Eye
} from 'lucide-react';

interface PlaylistVideo {
  id: string;
  title: string;
  description: string | null;
  video_url: string;
  thumbnail_url: string | null;
  duration: number;
  view_count: number;
  category: string;
  position: number;
}

interface PlaylistData {
  id: string;
  title: string;
  description: string | null;
  thumbnail_url: string | null;
}

interface PlaylistPlayerProps {
  playlistId: string;
  channelId: string;
  onClose: () => void;
}

const PlaylistPlayer: React.FC<PlaylistPlayerProps> = ({ playlistId, channelId, onClose }) => {
  const [playlist, setPlaylist] = useState<PlaylistData | null>(null);
  const [videos, setVideos] = useState<PlaylistVideo[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showSidebar, setShowSidebar] = useState(true);
  const [showNextUp, setShowNextUp] = useState(false);
  const [countdown, setCountdown] = useState(5);
  const [isRepeat, setIsRepeat] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const countdownRef = useRef<NodeJS.Timeout | null>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);

  // Fetch playlist and videos
  useEffect(() => {
    const fetchPlaylist = async () => {
      setLoading(true);
      try {
        const { data: pl } = await supabase
          .from('channel_playlists')
          .select('*')
          .eq('id', playlistId)
          .single();
        if (pl) setPlaylist(pl);

        const { data: items } = await supabase
          .from('channel_playlist_items')
          .select('video_id, position')
          .eq('playlist_id', playlistId)
          .order('position', { ascending: true });

        if (items && items.length > 0) {
          const videoIds = items.map(i => i.video_id);
          const { data: vids } = await supabase
            .from('channel_videos')
            .select('*')
            .in('id', videoIds);

          if (vids) {
            const sorted = items
              .map(item => {
                const video = vids.find(v => v.id === item.video_id);
                return video ? { ...video, position: item.position } : null;
              })
              .filter(Boolean) as PlaylistVideo[];
            setVideos(sorted);
          }
        }
      } catch (err) {
        console.error('Error fetching playlist:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchPlaylist();
  }, [playlistId]);

  const currentVideo = videos[currentIndex];
  const nextVideo = videos[currentIndex + 1];
  const hasNext = currentIndex < videos.length - 1;
  const hasPrev = currentIndex > 0;

  const playVideo = useCallback((index: number) => {
    if (index >= 0 && index < videos.length) {
      setCurrentIndex(index);
      setShowNextUp(false);
      setCountdown(5);
      if (countdownRef.current) clearInterval(countdownRef.current);
      // Increment view count
      supabase.from('channel_videos').update({ view_count: (videos[index]?.view_count || 0) + 1 }).eq('id', videos[index]?.id);
    }
  }, [videos]);

  const getNextIndex = useCallback(() => {
    if (isShuffle) {
      let next = Math.floor(Math.random() * videos.length);
      while (next === currentIndex && videos.length > 1) {
        next = Math.floor(Math.random() * videos.length);
      }
      return next;
    }
    if (hasNext) return currentIndex + 1;
    if (isRepeat) return 0;
    return -1;
  }, [currentIndex, hasNext, isRepeat, isShuffle, videos.length]);

  const handleVideoEnded = useCallback(() => {
    const nextIdx = getNextIndex();
    if (nextIdx === -1) return;

    setShowNextUp(true);
    setCountdown(5);

    countdownRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          if (countdownRef.current) clearInterval(countdownRef.current);
          playVideo(nextIdx);
          return 5;
        }
        return prev - 1;
      });
    }, 1000);
  }, [getNextIndex, playVideo]);

  const cancelNextUp = () => {
    setShowNextUp(false);
    if (countdownRef.current) clearInterval(countdownRef.current);
  };

  const skipToNext = () => {
    cancelNextUp();
    const nextIdx = getNextIndex();
    if (nextIdx >= 0) playVideo(nextIdx);
  };

  const skipToPrev = () => {
    cancelNextUp();
    if (hasPrev) playVideo(currentIndex - 1);
    else if (isRepeat) playVideo(videos.length - 1);
  };

  // Auto-scroll sidebar to current video
  useEffect(() => {
    if (sidebarRef.current) {
      const activeItem = sidebarRef.current.querySelector('[data-active="true"]');
      if (activeItem) {
        activeItem.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [currentIndex]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, []);

  const formatDuration = (seconds: number) => {
    if (!seconds) return '0:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const totalDuration = videos.reduce((sum, v) => sum + (v.duration || 0), 0);

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 bg-black flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-10 h-10 text-purple-400 animate-spin mx-auto mb-4" />
          <p className="text-gray-400 text-sm">Loading playlist...</p>
        </div>
      </div>
    );
  }

  if (videos.length === 0) {
    return (
      <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center">
        <List className="w-12 h-12 text-gray-600 mb-4" />
        <h3 className="text-lg font-bold text-white mb-2">Empty Playlist</h3>
        <p className="text-gray-400 text-sm mb-4">This playlist has no videos yet.</p>
        <button onClick={onClose} className="px-4 py-2 rounded-lg bg-gray-800 text-white text-sm hover:bg-gray-700">
          Close
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="fixed inset-0 z-50 bg-black flex">
      {/* Main Video Area */}
      <div className={`flex-1 flex flex-col relative transition-all duration-300 ${showSidebar ? 'lg:mr-80' : ''}`}>
        {/* Top Bar */}
        <div className="absolute top-0 left-0 right-0 z-30 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/80 to-transparent">
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="p-2 rounded-lg bg-white/10 backdrop-blur-sm text-white hover:bg-white/20 transition-colors">
              <X className="w-5 h-5" />
            </button>
            <div>
              <p className="text-xs text-gray-400 flex items-center gap-1.5">
                <List className="w-3 h-3" /> {playlist?.title || 'Playlist'}
              </p>
              <h3 className="text-sm font-bold text-white">{currentVideo?.title}</h3>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsShuffle(!isShuffle)}
              className={`p-2 rounded-lg transition-colors ${isShuffle ? 'bg-purple-500/20 text-purple-400' : 'bg-white/10 text-white hover:bg-white/20'}`}
              title="Shuffle"
            >
              <Shuffle className="w-4 h-4" />
            </button>
            <button
              onClick={() => setIsRepeat(!isRepeat)}
              className={`p-2 rounded-lg transition-colors ${isRepeat ? 'bg-purple-500/20 text-purple-400' : 'bg-white/10 text-white hover:bg-white/20'}`}
              title="Repeat"
            >
              <Repeat className="w-4 h-4" />
            </button>
            <span className="text-xs text-gray-400 bg-white/10 px-2.5 py-1 rounded-lg font-mono">
              {currentIndex + 1} / {videos.length}
            </span>
            <button
              onClick={() => setShowSidebar(!showSidebar)}
              className={`p-2 rounded-lg transition-colors ${showSidebar ? 'bg-purple-500/20 text-purple-400' : 'bg-white/10 text-white hover:bg-white/20'}`}
              title="Toggle playlist"
            >
              <List className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Video Player */}
        {!showNextUp ? (
          <VideoPlayer
            key={currentVideo?.id}
            src={currentVideo?.video_url || ''}
            title={currentVideo?.title}
            poster={currentVideo?.thumbnail_url || undefined}
            autoPlay
            onEnded={handleVideoEnded}
            showSkipButtons
            onSkipNext={skipToNext}
            onSkipPrev={skipToPrev}
            hasNext={hasNext || isRepeat}
            hasPrev={hasPrev || isRepeat}
            className="w-full h-full"
          />
        ) : (
          /* Next Up Overlay */
          <div className="flex-1 bg-black flex items-center justify-center">
            <div className="text-center max-w-lg px-4">
              <p className="text-sm text-gray-400 mb-4 uppercase tracking-wider font-semibold">Next Up</p>
              
              {/* Circular Countdown */}
              <div className="relative w-28 h-28 mx-auto mb-6">
                <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="#1f2937" strokeWidth="3" />
                  <circle
                    cx="50" cy="50" r="42" fill="none" stroke="url(#gradient)" strokeWidth="3"
                    strokeDasharray={`${(countdown / 5) * 264} 264`}
                    strokeLinecap="round"
                    className="transition-all duration-1000 ease-linear"
                  />
                  <defs>
                    <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#a855f7" />
                      <stop offset="100%" stopColor="#6366f1" />
                    </linearGradient>
                  </defs>
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-4xl font-bold text-white">
                  {countdown}
                </span>
              </div>

              {/* Next Video Preview */}
              {(() => {
                const nextIdx = getNextIndex();
                const nv = nextIdx >= 0 ? videos[nextIdx] : null;
                if (!nv) return null;
                return (
                  <div className="flex items-center gap-4 p-4 rounded-2xl bg-gray-900/80 border border-gray-700/50 mb-6 text-left">
                    <div className="relative flex-shrink-0 w-32 h-20 rounded-xl overflow-hidden">
                      {nv.thumbnail_url ? (
                        <img src={nv.thumbnail_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-gray-800 flex items-center justify-center">
                          <Play className="w-6 h-6 text-gray-600" />
                        </div>
                      )}
                      {nv.duration > 0 && (
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] text-white font-mono">
                          {formatDuration(nv.duration)}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-bold text-white truncate">{nv.title}</h4>
                      {nv.description && (
                        <p className="text-xs text-gray-500 line-clamp-2 mt-1">{nv.description}</p>
                      )}
                      <div className="flex items-center gap-3 mt-2 text-[10px] text-gray-500">
                        <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {nv.view_count} views</span>
                        <span className="capitalize">{nv.category}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={cancelNextUp}
                  className="px-6 py-3 rounded-xl bg-gray-800 text-gray-300 text-sm font-semibold hover:bg-gray-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={skipToNext}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-bold hover:shadow-lg hover:shadow-purple-500/25 transition-all"
                >
                  Play Now <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Playlist Sidebar */}
      <div
        className={`fixed right-0 top-0 bottom-0 w-80 bg-gray-950 border-l border-gray-800/50 flex flex-col z-30 transition-transform duration-300 ${
          showSidebar ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Sidebar Header */}
        <div className="px-4 py-3 border-b border-gray-800/50 flex-shrink-0">
          <div className="flex items-center justify-between mb-2">
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-bold text-white truncate">{playlist?.title || 'Playlist'}</h3>
              <div className="flex items-center gap-3 text-[10px] text-gray-500 mt-0.5">
                <span>{videos.length} videos</span>
                {totalDuration > 0 && (
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {formatDuration(totalDuration)}</span>
                )}
              </div>
            </div>
            <button onClick={() => setShowSidebar(false)} className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/5">
              <X className="w-4 h-4" />
            </button>
          </div>
          {/* Progress bar */}
          <div className="w-full h-1 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-indigo-500 rounded-full transition-all duration-300"
              style={{ width: `${((currentIndex + 1) / videos.length) * 100}%` }}
            />
          </div>
        </div>

        {/* Video List */}
        <div ref={sidebarRef} className="flex-1 overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
          {videos.map((video, idx) => {
            const isCurrent = idx === currentIndex;
            return (
              <button
                key={video.id}
                data-active={isCurrent}
                onClick={() => { cancelNextUp(); playVideo(idx); }}
                className={`w-full flex items-start gap-3 p-3 text-left transition-all ${
                  isCurrent
                    ? 'bg-purple-500/10 border-l-2 border-purple-500'
                    : 'hover:bg-white/5 border-l-2 border-transparent'
                }`}
              >
                <span className={`text-xs font-bold mt-3 w-5 text-center flex-shrink-0 ${isCurrent ? 'text-purple-400' : 'text-gray-600'}`}>
                  {isCurrent ? (
                    <div className="flex items-center justify-center gap-0.5">
                      <div className="w-0.5 h-3 bg-purple-400 rounded-full animate-pulse" />
                      <div className="w-0.5 h-2 bg-purple-400 rounded-full animate-pulse" style={{ animationDelay: '0.2s' }} />
                      <div className="w-0.5 h-3.5 bg-purple-400 rounded-full animate-pulse" style={{ animationDelay: '0.4s' }} />
                    </div>
                  ) : (
                    idx + 1
                  )}
                </span>
                <div className="relative flex-shrink-0">
                  {video.thumbnail_url ? (
                    <img src={video.thumbnail_url} alt="" className={`w-28 h-16 rounded-lg object-cover ${isCurrent ? 'ring-1 ring-purple-500/50' : ''}`} />
                  ) : (
                    <div className={`w-28 h-16 rounded-lg bg-gray-800 flex items-center justify-center ${isCurrent ? 'ring-1 ring-purple-500/50' : ''}`}>
                      <Play className="w-5 h-5 text-gray-600" />
                    </div>
                  )}
                  {video.duration > 0 && (
                    <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/70 text-[9px] text-white font-mono">
                      {formatDuration(video.duration)}
                    </span>
                  )}
                  {isCurrent && (
                    <div className="absolute inset-0 bg-purple-500/10 rounded-lg" />
                  )}
                </div>
                <div className="flex-1 min-w-0 mt-0.5">
                  <h4 className={`text-xs font-semibold truncate ${isCurrent ? 'text-purple-400' : 'text-white'}`}>
                    {video.title}
                  </h4>
                  <div className="flex items-center gap-2 mt-1 text-[10px] text-gray-500">
                    <span>{video.view_count} views</span>
                    <span className="capitalize">{video.category}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default PlaylistPlayer;
