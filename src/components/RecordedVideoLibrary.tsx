import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { UnifiedVideoStorage, type VideoRecord } from '@/lib/unified-video-storage';
import { toast } from '@/components/ui/use-toast';
import {
  Video, Search, Filter, Trash2, Edit2, Share2, Play,
  Loader2, FileVideo, Calendar, Clock, HardDrive,
  ChevronDown, List, Grid, Eye, Download, AlertCircle
} from 'lucide-react';

interface RecordedVideoLibraryProps {
  userId?: string;
  source?: 'stream_recording' | 'user_upload' | 'rtmp_stream' | 'live_broadcast';
  onVideoSelect?: (video: VideoRecord) => void;
  compact?: boolean;
  maxItems?: number;
}

const RecordedVideoLibrary: React.FC<RecordedVideoLibraryProps> = ({
  userId: externalUserId,
  source,
  onVideoSelect,
  compact = false,
  maxItems = 20,
}) => {
  const { user } = useAuth();
  const userId = externalUserId || user?.id;

  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'size' | 'title'>('date');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedVideo, setSelectedVideo] = useState<VideoRecord | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [storageUsage, setStorageUsage] = useState<any>(null);

  // Load videos
  const loadVideos = useCallback(async () => {
    if (!userId) return;

    setLoading(true);
    try {
      const records = await UnifiedVideoStorage.listUserVideos(userId, {
        limit: maxItems,
        source: source,
      });

      // Filter by search query
      const filtered = records.filter((video) =>
        video.metadata.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        video.metadata.description?.toLowerCase().includes(searchQuery.toLowerCase())
      );

      // Sort
      const sorted = [...filtered].sort((a, b) => {
        if (sortBy === 'date') {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        } else if (sortBy === 'size') {
          return b.metadata.fileSize - a.metadata.fileSize;
        } else {
          return (a.metadata.title || '').localeCompare(b.metadata.title || '');
        }
      });

      setVideos(sorted);
    } catch (err) {
      console.error('[RecordedVideoLibrary] Failed to load videos:', err);
      toast({
        title: 'Failed to load videos',
        description: 'Could not retrieve your video library',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [userId, source, maxItems, searchQuery, sortBy]);

  // Load storage usage
  const loadStorageUsage = useCallback(async () => {
    if (!userId) return;

    try {
      const usage = await UnifiedVideoStorage.getUserStorageUsage(userId);
      setStorageUsage(usage);
    } catch (err) {
      console.error('[RecordedVideoLibrary] Failed to get storage usage:', err);
    }
  }, [userId]);

  // Initial load
  useEffect(() => {
    loadVideos();
    loadStorageUsage();
  }, [loadVideos, loadStorageUsage]);

  // Delete video
  const handleDelete = useCallback(
    async (videoId: string) => {
      if (!userId) return;

      if (!window.confirm('Are you sure you want to delete this video?')) {
        return;
      }

      setDeleting(videoId);
      try {
        const success = await UnifiedVideoStorage.deleteVideo(videoId, userId);
        if (success) {
          setVideos((prev) => prev.filter((v) => v.id !== videoId));
          setSelectedVideo(null);
          toast({ title: 'Video deleted successfully' });
          loadStorageUsage();
        } else {
          toast({
            title: 'Delete failed',
            description: 'Could not delete this video',
            variant: 'destructive',
          });
        }
      } finally {
        setDeleting(null);
      }
    },
    [userId, loadStorageUsage]
  );

  // Format file size
  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Format date
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (!userId) {
    return (
      <div className="w-full p-6 text-center text-gray-400">
        <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-50" />
        <p>Sign in to view your recorded videos</p>
      </div>
    );
  }

  return (
    <div className={`w-full bg-gray-900/50 rounded-lg border border-gray-700/50 ${compact ? 'p-4' : 'p-6'}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Video className="w-5 h-5 text-cyan-400" />
          <h2 className="text-lg font-semibold text-white">
            {source ? source.replace('_', ' ').toUpperCase() : 'Video Library'}
          </h2>
        </div>

        {!compact && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
              className="p-2 rounded hover:bg-gray-700/50 transition text-gray-400"
              title={`Switch to ${viewMode === 'grid' ? 'list' : 'grid'} view`}
            >
              {viewMode === 'grid' ? (
                <List className="w-4 h-4" />
              ) : (
                <Grid className="w-4 h-4" />
              )}
            </button>
          </div>
        )}
      </div>

      {/* Storage Usage */}
      {storageUsage && (
        <div className="mb-4 p-3 bg-gray-800/50 rounded border border-gray-700/30">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 text-gray-300">
              <HardDrive className="w-4 h-4" />
              <span>Storage: {formatSize(storageUsage.totalBytes)} / 5 GB</span>
            </div>
            {storageUsage.totalBytes > 0 && (
              <div className="w-32 h-2 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-cyan-500 transition-all"
                  style={{ width: `${Math.min(100, (storageUsage.totalBytes / (5 * 1024 ** 3)) * 100)}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Search & Filter */}
      {!compact && (
        <div className="mb-4 space-y-3">
          <div className="flex gap-3">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                type="text"
                placeholder="Search videos..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-gray-800 border border-gray-700 rounded text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-gray-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white text-sm focus:outline-none focus:border-cyan-500"
              >
                <option value="date">Latest</option>
                <option value="size">Size</option>
                <option value="title">Title</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Video Count */}
      <div className="text-sm text-gray-400 mb-4">
        {videos.length} video{videos.length !== 1 ? 's' : ''} found
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex justify-center py-8">
          <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
        </div>
      )}

      {/* Empty State */}
      {!loading && videos.length === 0 && (
        <div className="text-center py-8 text-gray-400">
          <FileVideo className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p>No videos yet</p>
        </div>
      )}

      {/* Videos Grid/List */}
      {!loading && videos.length > 0 && (
        <div
          className={
            viewMode === 'grid'
              ? 'grid gap-4 auto-rows-max'
              : 'space-y-2'
          }
          style={
            viewMode === 'grid'
              ? { gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }
              : undefined
          }
        >
          {videos.map((video) => (
            <div
              key={video.id}
              className={`bg-gray-800/50 border border-gray-700/50 rounded overflow-hidden hover:border-cyan-500/50 transition cursor-pointer group ${
                selectedVideo?.id === video.id
                  ? 'border-cyan-500 bg-cyan-500/10'
                  : ''
              }`}
              onClick={() => {
                setSelectedVideo(video);
                onVideoSelect?.(video);
              }}
            >
              {/* Thumbnail */}
              <div className="relative bg-black/50 aspect-video overflow-hidden">
                <video
                  src={video.publicUrl}
                  className="w-full h-full object-cover"
                  crossOrigin="anonymous"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition flex items-center justify-center">
                  <Play className="w-12 h-12 text-white/0 group-hover:text-white/80 transition" />
                </div>

                {/* Duration Badge */}
                {video.metadata.duration && (
                  <div className="absolute bottom-2 right-2 px-2 py-1 rounded bg-black/80 text-white text-xs font-mono">
                    {Math.floor(video.metadata.duration / 60)}:
                    {String(video.metadata.duration % 60).padStart(2, '0')}
                  </div>
                )}

                {/* Format Badge */}
                <div className="absolute top-2 left-2 px-2 py-1 rounded bg-cyan-500/80 text-white text-xs font-semibold">
                  {video.fileName.split('.').pop()?.toUpperCase() || 'VIDEO'}
                </div>
              </div>

              {/* Info */}
              <div className="p-3">
                <h3 className="font-medium text-white text-sm truncate">
                  {video.metadata.title || 'Untitled'}
                </h3>

                {viewMode === 'list' && (
                  <p className="text-xs text-gray-400 truncate mt-1">
                    {video.metadata.description || 'No description'}
                  </p>
                )}

                <div className="flex items-center gap-2 text-xs text-gray-400 mt-2">
                  <Calendar className="w-3 h-3" />
                  <span>{formatDate(video.createdAt).split(',')[0]}</span>
                </div>

                <div className="flex items-center gap-2 text-xs text-gray-400 mt-1">
                  <HardDrive className="w-3 h-3" />
                  <span>{formatSize(video.metadata.fileSize)}</span>
                </div>

                {/* Actions */}
                {!compact && (
                  <div className="flex gap-2 mt-3 pt-3 border-t border-gray-700/50">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onVideoSelect?.(video);
                      }}
                      className="flex-1 px-2 py-1.5 rounded bg-cyan-600/80 hover:bg-cyan-600 text-white text-xs font-medium transition flex items-center justify-center gap-1"
                    >
                      <Play className="w-3 h-3" />
                      Play
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        window.open(video.publicUrl, '_blank');
                      }}
                      className="px-2 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-white text-xs transition"
                      title="Download"
                    >
                      <Download className="w-3 h-3" />
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(video.id);
                      }}
                      disabled={deleting === video.id}
                      className="px-2 py-1.5 rounded bg-red-900/30 hover:bg-red-900/50 text-red-400 text-xs transition disabled:opacity-50"
                      title="Delete"
                    >
                      {deleting === video.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* No results */}
      {!loading && videos.length === 0 && searchQuery && (
        <div className="text-center py-8 text-gray-400">
          <Search className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p>No videos match your search</p>
        </div>
      )}
    </div>
  );
};

export default RecordedVideoLibrary;
