import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/components/ui/use-toast';
import { MAX_VIDEO_UPLOAD_BYTES, uploadVideoResumable } from '@/lib/resumable-video-upload';
import VideoPlayer from './VideoPlayer';
import {
  Upload, X, Loader2, Play, Trash2, Edit3, Eye, Clock,
  Film, BookOpen, Heart, Mic, Sparkles, Star, Users,
  Search, Filter, ChevronDown, Check, Video, FolderOpen,
  Plus, List, GripVertical, ChevronRight, MoreVertical,
  ListPlus, FolderPlus, ArrowUpDown, CheckSquare, Square, XCircle, Image,
  Music, Cross, Headphones, Clapperboard, Drama
} from 'lucide-react';
import { getOptimizedImageUrl, validateMediaUrl } from '@/lib/media-proxy';


interface ChannelVideo {
  id: string;
  channel_id: string;
  title: string;
  description: string | null;
  video_url: string;
  storage_path?: string | null;
  thumbnail_url: string | null;
  category: string;
  duration: number;
  view_count: number;
  is_featured: boolean;
  uploaded_by: string | null;
  user_id: string | null;
  created_at: string;
}

interface PlaylistInfo {
  id: string;
  title: string;
  description: string | null;
  thumbnail_url: string | null;
  is_public: boolean;
  video_count?: number;
}

const VIDEO_CATEGORIES = [
  { value: 'all', label: 'All Videos', icon: Film, color: 'text-gray-400', bg: 'bg-gray-500/10', border: 'border-gray-500/20' },
  { value: 'testimony', label: 'Testimony', icon: Star, color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },
  { value: 'teaching', label: 'Teaching', icon: BookOpen, color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20' },
  { value: 'prophecy', label: 'Prophecy', icon: Sparkles, color: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/20' },
  { value: 'healing', label: 'Healing', icon: Heart, color: 'text-rose-400', bg: 'bg-rose-500/10', border: 'border-rose-500/20' },
  { value: 'worship', label: 'Worship', icon: Mic, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
  { value: 'sermon', label: 'Sermon', icon: Users, color: 'text-cyan-400', bg: 'bg-cyan-500/10', border: 'border-cyan-500/20' },
  { value: 'music', label: 'Music', icon: Music, color: 'text-pink-400', bg: 'bg-pink-500/10', border: 'border-pink-500/20' },
  { value: 'gospel', label: 'Gospel', icon: Cross, color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20' },
  { value: 'secular', label: 'Secular', icon: Headphones, color: 'text-sky-400', bg: 'bg-sky-500/10', border: 'border-sky-500/20' },
  { value: 'movie', label: 'Movie', icon: Clapperboard, color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/20' },
  { value: 'drama', label: 'Drama', icon: Drama, color: 'text-fuchsia-400', bg: 'bg-fuchsia-500/10', border: 'border-fuchsia-500/20' },
  { value: 'general', label: 'General', icon: Video, color: 'text-gray-400', bg: 'bg-gray-500/10', border: 'border-gray-500/20' },
];

type VideoOrigin = 'stream' | 'uploads';

const VIDEO_ORIGINS: { value: 'all' | VideoOrigin; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'stream', label: 'Stream' },
  { value: 'uploads', label: 'Uploads' },
];

// Recordings of live streams are published by the stream recorder; everything else was uploaded by a person.
function getVideoOrigin(video: ChannelVideo): VideoOrigin {
  const fromRecorder = video.uploaded_by === 'Stream Recorder'
    || (video.storage_path || '').includes('/stream_recording/')
    || video.video_url.includes('/stream_recording/');
  return fromRecorder ? 'stream' : 'uploads';
}

interface Props {
  channelId: string;
  channelName: string;
  isOwner: boolean;
}

function getYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      return parsed.pathname.split('/').filter(Boolean)[0] || null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (parsed.pathname === '/watch') return parsed.searchParams.get('v');
      if (parsed.pathname.startsWith('/shorts/')) return parsed.pathname.split('/')[2] || null;
      if (parsed.pathname.startsWith('/embed/')) return parsed.pathname.split('/')[2] || null;
    }
  } catch {
    // Ignore malformed URL
  }
  return null;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (typeof error === 'string' && error.trim()) return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = error.message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return 'The video could not be uploaded. Please try again.';
}

const ChannelVideoManager: React.FC<Props> = ({ channelId, channelName, isOwner }) => {
  const { user } = useAuth();
  const [videos, setVideos] = useState<ChannelVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [editingVideo, setEditingVideo] = useState<ChannelVideo | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedOrigin, setSelectedOrigin] = useState<'all' | VideoOrigin>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [playingVideo, setPlayingVideo] = useState<ChannelVideo | null>(null);
  const [activeTab, setActiveTab] = useState<'videos' | 'playlists'>('videos');

  // Multi-select state
  const [selectMode, setSelectMode] = useState(false);
  const [selectedVideos, setSelectedVideos] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Playlist state
  const [playlists, setPlaylists] = useState<PlaylistInfo[]>([]);
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [playlistName, setPlaylistName] = useState('');
  const [playlistDesc, setPlaylistDesc] = useState('');
  const [playlistPublic, setPlaylistPublic] = useState(true);
  const [savingPlaylist, setSavingPlaylist] = useState(false);
  const [showAddToPlaylist, setShowAddToPlaylist] = useState<string | null>(null);
  const [playlistItems, setPlaylistItems] = useState<Record<string, string[]>>({});

  // Form state
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formCategory, setFormCategory] = useState('general');
  const [formVideoUrl, setFormVideoUrl] = useState('');
  const [formThumbnail, setFormThumbnail] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const thumbnailFileRef = useRef<HTMLInputElement>(null);

  const fetchVideos = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('channel_videos')
      .select('*')
      .eq('channel_id', channelId)
      .order('created_at', { ascending: false });
    if (!error) setVideos(data || []);
    setLoading(false);
  }, [channelId]);

  const fetchPlaylists = useCallback(async () => {
    const { data: playlistData } = await supabase
      .from('channel_playlists')
      .select('*')
      .eq('channel_id', channelId)
      .order('created_at', { ascending: false });

    if (playlistData) {
      const playlistsWithCounts = await Promise.all(
        playlistData.map(async (pl: any) => {
          const { count } = await supabase
            .from('channel_playlist_items')
            .select('id', { count: 'exact', head: true })
            .eq('playlist_id', pl.id);
          return { ...pl, video_count: count || 0 };
        })
      );
      setPlaylists(playlistsWithCounts);

      // Fetch playlist items for each playlist
      const items: Record<string, string[]> = {};
      for (const pl of playlistData) {
        const { data: itemData } = await supabase
          .from('channel_playlist_items')
          .select('video_id')
          .eq('playlist_id', pl.id);
        items[pl.id] = (itemData || []).map((i: any) => i.video_id);
      }
      setPlaylistItems(items);
    }
  }, [channelId]);

  useEffect(() => { fetchVideos(); fetchPlaylists(); }, [fetchVideos, fetchPlaylists]);

  const resetForm = () => {
    setFormTitle(''); setFormDesc(''); setFormCategory('general');
    setFormVideoUrl(''); setFormThumbnail(''); setSelectedFile(null); setThumbnailFile(null);
    setEditingVideo(null); setUploadError(null); setShowUploadModal(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      const looksLikeVideo = file.type.startsWith('video/') || (!file.type && /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name));
      if (!looksLikeVideo) {
        toast({ title: 'Not a video', description: 'Please choose a video file (MP4, WebM, MOV).', variant: 'destructive' });
        return;
      }
      if (file.size > MAX_VIDEO_UPLOAD_BYTES) {
        toast({ title: 'File Too Large', description: 'Maximum file size is 2GB', variant: 'destructive' });
        return;
      }
      setUploadError(null);
      setSelectedFile(file);
      if (!formTitle) setFormTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '));
    }
  };

  // Auto-generate thumbnail from video at 2-second mark
  const generateThumbnail = async (videoUrl: string): Promise<string | null> => {
    return new Promise((resolve) => {
      try {
        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.muted = true;
        video.preload = 'metadata';

        const timeout = setTimeout(() => {
          video.remove();
          resolve(null);
        }, 15000);

        video.onloadeddata = () => {
          video.currentTime = Math.min(2, video.duration * 0.1 || 2);
        };

        video.onseeked = async () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = video.videoWidth || 640;
            canvas.height = video.videoHeight || 360;
            const ctx = canvas.getContext('2d');
            if (!ctx) { clearTimeout(timeout); resolve(null); return; }

            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(async (blob) => {
              if (!blob) { clearTimeout(timeout); resolve(null); return; }

              const thumbName = `${channelId}/thumb-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
              const { error: uploadError } = await supabase.storage
                .from('channel-video')
                .upload(thumbName, blob, { contentType: 'image/jpeg', cacheControl: '3600', upsert: false });

              if (uploadError) { clearTimeout(timeout); resolve(null); return; }

              const { data: urlData } = supabase.storage.from('channel-video').getPublicUrl(thumbName);
              clearTimeout(timeout);
              video.remove();
              resolve(urlData.publicUrl);
            }, 'image/jpeg', 0.85);
          } catch {
            clearTimeout(timeout);
            video.remove();
            resolve(null);
          }
        };

        video.onerror = () => { clearTimeout(timeout); video.remove(); resolve(null); };
        video.src = videoUrl;
      } catch {
        resolve(null);
      }
    });
  };

  const handleUpload = async () => {
    if (!user?.id) {
      toast({ title: 'Sign in required', description: 'Please sign in to upload videos.', variant: 'destructive' });
      return;
    }
    if (!formTitle.trim()) {
      toast({ title: 'Title Required', description: 'Please enter a video title.' });
      return;
    }

    let videoUrl = formVideoUrl;
    let thumbnailUrl = formThumbnail;
    let storagePath: string | null = null;
    let thumbnailPath: string | null = null;

    if (!selectedFile && formVideoUrl.trim()) {
      const videoValidation = validateMediaUrl(formVideoUrl, 'video');
      if (!videoValidation.valid) {
        toast({ title: 'Invalid Video URL', description: videoValidation.message, variant: 'destructive' });
        return;
      }
      videoUrl = videoValidation.normalizedUrl || formVideoUrl;
    }

    if (formThumbnail.trim()) {
      const imageValidation = validateMediaUrl(formThumbnail, 'image');
      if (!imageValidation.valid) {
        toast({ title: 'Invalid Thumbnail URL', description: imageValidation.message, variant: 'destructive' });
        return;
      }
      thumbnailUrl = imageValidation.normalizedUrl || formThumbnail;
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadError(null);

    try {
      // Upload thumbnail image file if selected
      if (thumbnailFile) {
        const thumbExt = thumbnailFile.name.split('.').pop();
        const thumbPath = `${channelId}/thumb-${Date.now()}-${Math.random().toString(36).slice(2)}.${thumbExt}`;
        const { error: thumbUploadErr } = await supabase.storage
          .from('channel-video')
          .upload(thumbPath, thumbnailFile, { contentType: thumbnailFile.type, cacheControl: '3600', upsert: false });
        if (thumbUploadErr) throw thumbUploadErr;
        thumbnailPath = thumbPath;
        const { data: thumbUrlData } = supabase.storage.from('channel-video').getPublicUrl(thumbPath);
        thumbnailUrl = thumbUrlData.publicUrl;
      }

      if (selectedFile) {
        const ext = selectedFile.name.split('.').pop();
        const fileName = `${channelId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        setUploadProgress(2);

        await uploadVideoResumable('channel-video', fileName, selectedFile, {
          onProgress: (fraction) => setUploadProgress(Math.max(2, Math.round(fraction * 68))),
        });
        storagePath = fileName;

        const { data: urlData } = supabase.storage
          .from('channel-video')
          .getPublicUrl(fileName);

        videoUrl = urlData.publicUrl;
        setUploadProgress(70);

        // Auto-generate thumbnail if none provided
        if (!thumbnailUrl && videoUrl) {
          setUploadProgress(75);
          const autoThumb = await generateThumbnail(videoUrl);
          if (autoThumb) {
            thumbnailUrl = autoThumb;
          }
        }
        setUploadProgress(85);
      }

      if (!videoUrl) {
        toast({ title: 'No Video', description: 'Please select a file or enter a video URL.' });
        setUploading(false);
        return;
      }

      // Auto-generate thumbnail for URL-based videos too
      if (!thumbnailUrl && videoUrl && !selectedFile) {
        const youtubeId = getYouTubeVideoId(videoUrl);
        if (youtubeId) {
          thumbnailUrl = `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
        } else {
          const autoThumb = await generateThumbnail(videoUrl);
          if (autoThumb) thumbnailUrl = autoThumb;
        }
      }

      if (editingVideo) {
        const { error } = await supabase.from('channel_videos').update({
          title: formTitle.trim(),
          description: formDesc.trim() || null,
          video_url: videoUrl,
          thumbnail_url: thumbnailUrl.trim() || null,
          category: formCategory,
          updated_at: new Date().toISOString(),
        }).eq('id', editingVideo.id);
        if (error) throw error;
        toast({ title: 'Video Updated' });
      } else {
        const coreRow = {
          channel_id: channelId,
          title: formTitle.trim(),
          description: formDesc.trim() || null,
          video_url: videoUrl,
          thumbnail_url: thumbnailUrl.trim() || null,
          category: formCategory,
          uploaded_by: user?.email || 'Unknown',
          user_id: user?.id || null,
        };
        let { error } = await supabase.from('channel_videos').insert({
          ...coreRow,
          storage_path: storagePath,
          thumbnail_path: thumbnailPath,
          file_size_bytes: selectedFile?.size || null,
          mime_type: selectedFile?.type || null,
          upload_status: 'ready',
          uploaded_at: new Date().toISOString(),
        });
        // Databases that have not run the media-metadata migration lack these optional columns.
        if (error && /column|schema cache/i.test(error.message)) {
          ({ error } = await supabase.from('channel_videos').insert(coreRow));
        }
        if (error) {
          // Do not leave an orphaned file in storage when the video record could not be saved.
          if (storagePath) await supabase.storage.from('channel-video').remove([storagePath]);
          throw error;
        }
        toast({ title: 'Video Uploaded', description: `"${formTitle}" has been added to ${channelName}` });
      }

      setUploadProgress(100);
      resetForm();
      fetchVideos();
    } catch (err: unknown) {
      const message = getErrorMessage(err);
      setUploadError(message);
      toast({ title: 'Upload Failed', description: message, variant: 'destructive' });
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDelete = async (video: ChannelVideo) => {
    if (!confirm(`Delete "${video.title}"? This will permanently remove the video and its storage files.`)) return;
    try {
      // Try to delete the video file from storage
      if (video.video_url) {
        const urlParts = video.video_url.split('/channel-video/');
        if (urlParts.length > 1) {
          const filePath = decodeURIComponent(urlParts[1]);
          await supabase.storage.from('channel-video').remove([filePath]);
        }
      }
      // Try to delete the thumbnail from storage
      if (video.thumbnail_url) {
        const thumbParts = video.thumbnail_url.split('/channel-video/');
        if (thumbParts.length > 1) {
          const thumbPath = decodeURIComponent(thumbParts[1]);
          await supabase.storage.from('channel-video').remove([thumbPath]);
        }
      }
      // Delete from playlist items first
      await supabase.from('channel_playlist_items').delete().eq('video_id', video.id);
      // Delete the video record
      const { error } = await supabase.from('channel_videos').delete().eq('id', video.id);
      if (error) throw error;
      toast({ title: 'Video Deleted', description: `"${video.title}" has been permanently removed.` });
      fetchVideos();
      if (playingVideo?.id === video.id) setPlayingVideo(null);
    } catch (err: any) {
      toast({ title: 'Delete Failed', description: err.message, variant: 'destructive' });
    }
  };

  // ─── Multi-select helpers ──────────────────────────────────────────────
  const toggleSelectVideo = (videoId: string) => {
    setSelectedVideos(prev => {
      const next = new Set(prev);
      if (next.has(videoId)) next.delete(videoId); else next.add(videoId);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedVideos(new Set(filteredVideos.map(v => v.id)));
  };

  const deselectAll = () => setSelectedVideos(new Set());

  const handleBulkDelete = async () => {
    if (selectedVideos.size === 0) return;
    if (!confirm(`Delete ${selectedVideos.size} video${selectedVideos.size > 1 ? 's' : ''}? This will permanently remove the files from storage.`)) return;
    setBulkDeleting(true);
    let deleted = 0;
    for (const videoId of selectedVideos) {
      const video = videos.find(v => v.id === videoId);
      if (!video) continue;
      try {
        // Delete storage files
        if (video.video_url) {
          const urlParts = video.video_url.split('/channel-video/');
          if (urlParts.length > 1) await supabase.storage.from('channel-video').remove([decodeURIComponent(urlParts[1])]);
        }
        if (video.thumbnail_url) {
          const thumbParts = video.thumbnail_url.split('/channel-video/');
          if (thumbParts.length > 1) await supabase.storage.from('channel-video').remove([decodeURIComponent(thumbParts[1])]);
        }
        await supabase.from('channel_playlist_items').delete().eq('video_id', videoId);
        const { error } = await supabase.from('channel_videos').delete().eq('id', videoId);
        if (!error) deleted++;
      } catch (err) {
        console.error(`Failed to delete video ${videoId}:`, err);
      }
    }
    toast({ title: `${deleted} Video${deleted > 1 ? 's' : ''} Deleted`, description: `Permanently removed ${deleted} video${deleted > 1 ? 's' : ''} and their storage files.` });
    setSelectedVideos(new Set());
    setSelectMode(false);
    setBulkDeleting(false);
    if (playingVideo && selectedVideos.has(playingVideo.id)) setPlayingVideo(null);
    fetchVideos();
  };



  const handleEdit = (video: ChannelVideo) => {
    setEditingVideo(video);
    setFormTitle(video.title);
    setFormDesc(video.description || '');
    setFormCategory(video.category);
    setFormVideoUrl(video.video_url);
    setFormThumbnail(video.thumbnail_url || '');
    setShowUploadModal(true);
  };

  const incrementViewCount = async (video: ChannelVideo) => {
    await supabase.from('channel_videos').update({ view_count: (video.view_count || 0) + 1 }).eq('id', video.id);
  };

  const handleVideoDuration = async (videoId: string, duration: number) => {
    const durationSec = Math.round(duration);
    const video = videos.find(v => v.id === videoId);
    if (video && (!video.duration || video.duration === 0) && durationSec > 0) {
      await supabase.from('channel_videos').update({ duration: durationSec }).eq('id', videoId);
    }
  };

  // Playlist management
  const handleCreatePlaylist = async () => {
    if (!playlistName.trim()) return;
    setSavingPlaylist(true);
    try {
      const { error } = await supabase.from('channel_playlists').insert({
        channel_id: channelId,
        title: playlistName.trim(),
        description: playlistDesc.trim() || null,
        is_public: playlistPublic,
        created_by: user?.email || 'Unknown',
      });
      if (error) throw error;
      toast({ title: 'Playlist Created', description: `"${playlistName}" has been created.` });
      setPlaylistName(''); setPlaylistDesc(''); setShowCreatePlaylist(false);
      fetchPlaylists();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSavingPlaylist(false);
    }
  };

  const handleAddToPlaylist = async (playlistId: string, videoId: string) => {
    try {
      const isInPlaylist = playlistItems[playlistId]?.includes(videoId);
      if (isInPlaylist) {
        await supabase.from('channel_playlist_items').delete()
          .eq('playlist_id', playlistId).eq('video_id', videoId);
        toast({ title: 'Removed from playlist' });
      } else {
        const position = (playlistItems[playlistId]?.length || 0);
        await supabase.from('channel_playlist_items').insert({
          playlist_id: playlistId,
          video_id: videoId,
          position,
        });
        toast({ title: 'Added to playlist' });
      }
      fetchPlaylists();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
    setShowAddToPlaylist(null);
  };

  const handleDeletePlaylist = async (playlistId: string) => {
    if (!confirm('Delete this playlist?')) return;
    await supabase.from('channel_playlist_items').delete().eq('playlist_id', playlistId);
    await supabase.from('channel_playlists').delete().eq('id', playlistId);
    toast({ title: 'Playlist Deleted' });
    fetchPlaylists();
  };

  const handleToggleFeatured = async (video: ChannelVideo) => {
    await supabase.from('channel_videos').update({ is_featured: !video.is_featured }).eq('id', video.id);
    fetchVideos();
    toast({ title: video.is_featured ? 'Unfeatured' : 'Featured' });
  };

  // Navigate between videos
  const playNextVideo = () => {
    if (!playingVideo) return;
    const idx = filteredVideos.findIndex(v => v.id === playingVideo.id);
    if (idx >= 0 && idx < filteredVideos.length - 1) {
      const next = filteredVideos[idx + 1];
      setPlayingVideo(next);
      incrementViewCount(next);
    }
  };

  const playPrevVideo = () => {
    if (!playingVideo) return;
    const idx = filteredVideos.findIndex(v => v.id === playingVideo.id);
    if (idx > 0) {
      const prev = filteredVideos[idx - 1];
      setPlayingVideo(prev);
      incrementViewCount(prev);
    }
  };

  const originVideos = videos.filter(v => selectedOrigin === 'all' || getVideoOrigin(v) === selectedOrigin);
  const originCounts = VIDEO_ORIGINS.reduce((acc, origin) => {
    acc[origin.value] = origin.value === 'all' ? videos.length : videos.filter(v => getVideoOrigin(v) === origin.value).length;
    return acc;
  }, {} as Record<string, number>);

  const filteredVideos = originVideos
    .filter(v => selectedCategory === 'all' || v.category === selectedCategory)
    .filter(v => !searchQuery || v.title.toLowerCase().includes(searchQuery.toLowerCase()) || (v.description || '').toLowerCase().includes(searchQuery.toLowerCase()));

  const categoryCounts = VIDEO_CATEGORIES.reduce((acc, cat) => {
    acc[cat.value] = cat.value === 'all' ? originVideos.length : originVideos.filter(v => v.category === cat.value).length;
    return acc;
  }, {} as Record<string, number>);

  const formatDuration = (seconds: number) => {
    if (!seconds) return '';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const currentPlayingIndex = playingVideo ? filteredVideos.findIndex(v => v.id === playingVideo.id) : -1;
  const hasNextVideo = currentPlayingIndex >= 0 && currentPlayingIndex < filteredVideos.length - 1;
  const hasPrevVideo = currentPlayingIndex > 0;
  const upNextVideos = playingVideo && currentPlayingIndex >= 0
    ? [...filteredVideos.slice(currentPlayingIndex + 1), ...filteredVideos.slice(0, currentPlayingIndex)].slice(0, 10)
    : [];

  return (
    <div>
      {/* Video Player */}
      {playingVideo && (
        <div className="mb-8">
          <div className="flex flex-col lg:flex-row gap-4 lg:items-start">
            <div className="flex-1 min-w-0">
              <VideoPlayer
                src={playingVideo.video_url}
                title={playingVideo.title}
                poster={playingVideo.thumbnail_url ? getOptimizedImageUrl(playingVideo.thumbnail_url) : undefined}
                autoPlay
                onClose={() => setPlayingVideo(null)}
                onEnded={playNextVideo}
                onDurationLoaded={(dur) => handleVideoDuration(playingVideo.id, dur)}
                showSkipButtons
                onSkipNext={playNextVideo}
                onSkipPrev={playPrevVideo}
                hasNext={hasNextVideo}
                hasPrev={hasPrevVideo}
                className="w-full aspect-video rounded-2xl max-h-[calc(100vh-7rem)]"
              />
              <div className="mt-4">
                <h3 className="text-xl font-bold text-white">{playingVideo.title}</h3>
                {playingVideo.description && <p className="text-gray-400 text-sm mt-1">{playingVideo.description}</p>}
                <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                  <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {playingVideo.view_count} views</span>
                  <span className="capitalize flex items-center gap-1">
                    {(() => { const cat = VIDEO_CATEGORIES.find(c => c.value === playingVideo.category); return cat ? <cat.icon className={`w-3 h-3 ${cat.color}`} /> : null; })()}
                    {playingVideo.category}
                  </span>
                  <span>{new Date(playingVideo.created_at).toLocaleDateString()}</span>
                  {playingVideo.duration > 0 && (
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {formatDuration(playingVideo.duration)}</span>
                  )}
                </div>
                {isOwner && (
                  <div className="flex items-center gap-2 mt-3">
                    <button
                      onClick={() => handleEdit(playingVideo)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:text-white transition-colors"
                    >
                      <Image className="w-3.5 h-3.5" /> Update Thumbnail
                    </button>
                    <button
                      onClick={() => handleDelete(playingVideo)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/15 text-red-400 text-xs font-medium border border-red-500/30 hover:bg-red-500/25 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Video
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:w-80 xl:w-96 2xl:w-[26rem] shrink-0 lg:sticky lg:top-20">
              <div className="rounded-2xl bg-gray-900/70 border border-gray-800/60 p-3">
                <h4 className="text-sm font-bold text-white mb-3">Up next</h4>
                {upNextVideos.length === 0 ? (
                  <p className="text-xs text-gray-500">No other videos in this filtered list.</p>
                ) : (
                  <div className="space-y-2 max-h-[60vh] lg:max-h-[calc(100vh-11rem)] overflow-y-auto pr-1">
                    {upNextVideos.map((video, idx) => (
                      <button
                        key={video.id}
                        onClick={() => { setPlayingVideo(video); incrementViewCount(video); }}
                        className="w-full flex items-start gap-2 p-2 rounded-xl bg-gray-800/50 hover:bg-gray-800 text-left transition-colors"
                      >
                        <div className="relative w-24 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-gray-700">
                          {video.thumbnail_url ? (
                            <img src={getOptimizedImageUrl(video.thumbnail_url)} alt={video.title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-purple-500/20 to-indigo-600/20">
                              <Play className="w-4 h-4 text-gray-400" />
                            </div>
                          )}
                          {video.duration > 0 && (
                            <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/70 text-[9px] text-white font-mono">
                              {formatDuration(video.duration)}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-white line-clamp-2">{video.title}</p>
                          <p className="text-[10px] text-gray-500 mt-1">#{idx + 1} in queue</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Header with Tabs */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-fit max-w-full items-center gap-1 overflow-x-auto scrollbar-hide p-1 rounded-xl bg-gray-900/80 border border-gray-800/50">
          <button
            onClick={() => setActiveTab('videos')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === 'videos' ? 'bg-purple-500/15 text-purple-400' : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            <FolderOpen className="w-4 h-4" /> Videos
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${activeTab === 'videos' ? 'bg-purple-500/20 text-purple-400' : 'bg-gray-800 text-gray-500'}`}>
              {videos.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('playlists')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === 'playlists' ? 'bg-purple-500/15 text-purple-400' : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            <List className="w-4 h-4" /> Playlists
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${activeTab === 'playlists' ? 'bg-purple-500/20 text-purple-400' : 'bg-gray-800 text-gray-500'}`}>
              {playlists.length}
            </span>
          </button>
        </div>
        {isOwner && (
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'videos' && videos.length > 0 && (
              <button
                onClick={() => { setSelectMode(!selectMode); if (selectMode) deselectAll(); }}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                  selectMode ? 'bg-red-500/15 text-red-400 border border-red-500/30' : 'bg-gray-800 text-gray-400 hover:text-white border border-gray-700/50'
                }`}
              >
                {selectMode ? <XCircle className="w-4 h-4" /> : <CheckSquare className="w-4 h-4" />}
                {selectMode ? 'Cancel' : 'Select'}
              </button>
            )}
            {activeTab === 'videos' && (
              <button
                onClick={() => { resetForm(); setShowUploadModal(true); }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all"
              >
                <Upload className="w-4 h-4" /> Upload Video
              </button>
            )}
            {activeTab === 'playlists' && (
              <button
                onClick={() => setShowCreatePlaylist(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all"
              >
                <FolderPlus className="w-4 h-4" /> New Playlist
              </button>
            )}
          </div>
        )}
      </div>

      {/* Multi-select action bar */}
      {selectMode && (
        <div className="flex items-center justify-between mb-4 p-3 rounded-xl bg-red-500/5 border border-red-500/20">
          <div className="flex items-center gap-3">
            <button onClick={selectedVideos.size === filteredVideos.length ? deselectAll : selectAllFiltered}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:text-white transition-colors">
              {selectedVideos.size === filteredVideos.length ? <Square className="w-3.5 h-3.5" /> : <CheckSquare className="w-3.5 h-3.5" />}
              {selectedVideos.size === filteredVideos.length ? 'Deselect All' : 'Select All'}
            </button>
            <span className="text-xs text-gray-400">
              {selectedVideos.size} of {filteredVideos.length} selected
            </span>
          </div>
          <button onClick={handleBulkDelete} disabled={selectedVideos.size === 0 || bulkDeleting}
            className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-red-500/15 text-red-400 text-xs font-semibold border border-red-500/30 hover:bg-red-500/25 transition-colors disabled:opacity-50">
            {bulkDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            Delete {selectedVideos.size > 0 ? `(${selectedVideos.size})` : ''}
          </button>
        </div>
      )}

      {/* Videos Tab */}
      {activeTab === 'videos' && (
        <>
          {/* Source Tabs: live stream recordings vs uploaded videos */}
          <div className="mb-3 flex max-w-full items-center gap-2 overflow-x-auto scrollbar-hide">
            {VIDEO_ORIGINS.map((origin) => (
              <button
                key={origin.value}
                onClick={() => { setSelectedOrigin(origin.value); setSelectedCategory('all'); }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide whitespace-nowrap transition-all ${
                  selectedOrigin === origin.value
                    ? origin.value === 'stream'
                      ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                      : 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
                    : 'bg-gray-900/60 text-gray-500 border border-gray-800/50 hover:text-white'
                }`}
              >
                {origin.label}
                <span className="text-[10px] opacity-70">({originCounts[origin.value]})</span>
              </button>
            ))}
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-4 scrollbar-hide">
            {VIDEO_CATEGORIES.filter(c => c.value === 'all' || categoryCounts[c.value] > 0).map((cat) => (
              <button
                key={cat.value}
                onClick={() => setSelectedCategory(cat.value)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedCategory === cat.value
                    ? `${cat.bg} ${cat.color} border ${cat.border}`
                    : 'bg-gray-900/60 text-gray-500 border border-gray-800/50 hover:text-white'
                }`}
              >
                <cat.icon className="w-3.5 h-3.5" />
                {cat.label}
                {categoryCounts[cat.value] > 0 && (
                  <span className="ml-1 text-[10px] opacity-70">({categoryCounts[cat.value]})</span>
                )}
              </button>
            ))}
          </div>

          {/* Search */}
          {videos.length > 3 && (
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search videos..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-purple-500/50"
              />
            </div>
          )}

          {/* Video Grid */}
          {loading ? (
            <div className="flex items-center justify-center py-16"><Loader2 className="w-8 h-8 text-purple-400 animate-spin" /></div>
          ) : filteredVideos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Video className="w-12 h-12 text-gray-600 mb-4" />
              <h3 className="text-lg font-bold text-white mb-2">{videos.length === 0 ? 'No Videos Yet' : 'No Matching Videos'}</h3>
              <p className="text-gray-400 text-sm max-w-md">
                {videos.length === 0 ? 'Upload your first video to start building your channel library.' : 'Try a different category or search term.'}
              </p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredVideos.map((video) => {
                const cat = VIDEO_CATEGORIES.find(c => c.value === video.category) || VIDEO_CATEGORIES[VIDEO_CATEGORIES.length - 1];
                const isCurrentlyPlaying = playingVideo?.id === video.id;
                const isSelected = selectedVideos.has(video.id);
                return (
                  <div
                    key={video.id}
                    className={`group rounded-xl overflow-hidden bg-gray-900/60 border transition-all hover:-translate-y-0.5 ${
                      isSelected ? 'border-red-500/50 ring-1 ring-red-500/30' :
                      isCurrentlyPlaying ? 'border-purple-500/50 ring-1 ring-purple-500/30' : 'border-gray-800/50 hover:border-purple-500/30'
                    }`}
                  >
                    {/* Thumbnail / Play */}
                    <div
                      className="relative aspect-video bg-gray-800/50 cursor-pointer overflow-hidden"
                      onClick={() => {
                        if (selectMode) { toggleSelectVideo(video.id); return; }
                        setPlayingVideo(video); incrementViewCount(video);
                      }}
                    >
                      {/* Select checkbox overlay */}
                      {selectMode && (
                        <div className="absolute top-2 right-2 z-20">
                          <div className={`w-6 h-6 rounded-md flex items-center justify-center transition-all ${isSelected ? 'bg-red-500 text-white' : 'bg-black/50 backdrop-blur-sm border border-white/30 text-white/60'}`}>
                            {isSelected ? <Check className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                          </div>
                        </div>
                      )}

                      {video.thumbnail_url ? (
                        <img src={getOptimizedImageUrl(video.thumbnail_url)} alt={video.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-purple-500/10 to-indigo-600/10">
                          <Play className="w-12 h-12 text-gray-600" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all flex items-center justify-center">
                        <div className="w-12 h-12 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all scale-75 group-hover:scale-100 border border-white/20">
                          {isCurrentlyPlaying ? (
                            <div className="flex items-center gap-0.5">
                              <div className="w-1 h-4 bg-purple-400 rounded-full animate-pulse" />
                              <div className="w-1 h-3 bg-purple-400 rounded-full animate-pulse" style={{ animationDelay: '0.2s' }} />
                              <div className="w-1 h-5 bg-purple-400 rounded-full animate-pulse" style={{ animationDelay: '0.4s' }} />
                            </div>
                          ) : (
                            <Play className="w-5 h-5 text-white ml-0.5" />
                          )}
                        </div>
                      </div>
                      {video.duration > 0 && (
                        <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/70 text-[10px] text-white font-mono">
                          {formatDuration(video.duration)}
                        </div>
                      )}
                      <div className="absolute bottom-2 left-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase text-white ${getVideoOrigin(video) === 'stream' ? 'bg-red-500/90' : 'bg-purple-600/90'}`}>
                          {getVideoOrigin(video) === 'stream' ? 'Stream' : 'Uploads'}
                        </span>
                      </div>
                      <div className="absolute top-2 left-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${cat.bg} ${cat.color} border ${cat.border}`}>
                          {video.category}
                        </span>
                      </div>
                      {video.is_featured && (
                        <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px] font-bold border border-amber-500/30">
                          FEATURED
                        </div>
                      )}
                      {isCurrentlyPlaying && (
                        <div className="absolute bottom-0 left-0 right-0 h-1 bg-purple-500" />
                      )}
                    </div>

                    <div className="p-3">
                      <h4 className="text-sm font-semibold text-white truncate group-hover:text-purple-400 transition-colors">{video.title}</h4>
                      {video.description && <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{video.description}</p>}
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center gap-3 text-[10px] text-gray-500">
                          <span className="flex items-center gap-0.5"><Eye className="w-3 h-3" /> {video.view_count}</span>
                          <span>{new Date(video.created_at).toLocaleDateString()}</span>
                        </div>
                        {isOwner && (
                          <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <div className="relative">
                              <button
                                onClick={(e) => { e.stopPropagation(); setShowAddToPlaylist(showAddToPlaylist === video.id ? null : video.id); }}
                                className="p-1 rounded text-gray-500 hover:text-purple-400"
                                title="Add to playlist"
                              >
                                <ListPlus className="w-3.5 h-3.5" />
                              </button>
                              {showAddToPlaylist === video.id && playlists.length > 0 && (
                                <div className="absolute bottom-full right-0 mb-1 w-48 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl z-30 overflow-hidden">
                                  <div className="px-3 py-2 border-b border-gray-800 text-[10px] font-bold text-gray-400 uppercase">Add to Playlist</div>
                                  {playlists.map((pl) => {
                                    const isIn = playlistItems[pl.id]?.includes(video.id);
                                    return (
                                      <button
                                        key={pl.id}
                                        onClick={(e) => { e.stopPropagation(); handleAddToPlaylist(pl.id, video.id); }}
                                        className={`w-full flex items-center gap-2 px-3 py-2 text-left text-xs transition-colors ${isIn ? 'bg-purple-500/10 text-purple-400' : 'text-gray-300 hover:bg-gray-800'}`}
                                      >
                                        {isIn ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                        <span className="truncate">{pl.title}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                            <button onClick={(e) => { e.stopPropagation(); handleToggleFeatured(video); }} className={`p-1 rounded ${video.is_featured ? 'text-amber-400' : 'text-gray-500 hover:text-amber-400'}`}>
                              <Star className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleEdit(video); }}
                              className="p-1 rounded text-gray-500 hover:text-cyan-400"
                              title="Update thumbnail"
                            >
                              <Image className="w-3 h-3" />
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); handleEdit(video); }} className="p-1 rounded text-gray-500 hover:text-white"><Edit3 className="w-3 h-3" /></button>
                            <button onClick={(e) => { e.stopPropagation(); handleDelete(video); }} className="p-1 rounded text-gray-500 hover:text-red-400"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Playlists Tab */}
      {activeTab === 'playlists' && (
        <div>
          {playlists.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <List className="w-12 h-12 text-gray-600 mb-4" />
              <h3 className="text-lg font-bold text-white mb-2">No Playlists Yet</h3>
              <p className="text-gray-400 text-sm max-w-md mb-4">Create playlists to organize your videos for viewers.</p>
              {isOwner && (
                <button
                  onClick={() => setShowCreatePlaylist(true)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-500/15 text-purple-400 text-sm font-semibold hover:bg-purple-500/25 transition-colors"
                >
                  <FolderPlus className="w-4 h-4" /> Create Playlist
                </button>
              )}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {playlists.map((pl) => (
                <div key={pl.id} className="group rounded-xl overflow-hidden bg-gray-900/60 border border-gray-800/50 hover:border-purple-500/30 transition-all hover:-translate-y-0.5">
                  <div className="relative aspect-video bg-gradient-to-br from-purple-500/10 to-indigo-600/10 flex items-center justify-center">
                    {pl.thumbnail_url ? (
                      <img src={pl.thumbnail_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <List className="w-10 h-10 text-gray-600" />
                    )}
                    <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 text-[10px] text-white font-medium">
                      {pl.video_count} videos
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-white truncate group-hover:text-purple-400 transition-colors">{pl.title}</h4>
                      {isOwner && (
                        <button onClick={() => handleDeletePlaylist(pl.id)} className="p-1 rounded text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    {pl.description && <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{pl.description}</p>}
                    <div className="flex items-center gap-2 mt-2 text-[10px] text-gray-500">
                      {pl.is_public ? <Eye className="w-3 h-3" /> : <X className="w-3 h-3" />}
                      <span>{pl.is_public ? 'Public' : 'Private'}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-gray-800/50">
              <h3 className="text-lg font-bold text-white">{editingVideo ? 'Edit Video' : 'Upload Video'}</h3>
              <button onClick={resetForm} className="p-2 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              {!editingVideo && (
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Video File</label>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-gray-700 rounded-xl p-8 text-center cursor-pointer hover:border-purple-500/50 transition-colors"
                  >
                    {selectedFile ? (
                      <div>
                        <Film className="w-8 h-8 text-purple-400 mx-auto mb-2" />
                        <p className="text-sm text-white font-medium">{selectedFile.name}</p>
                        <p className="text-xs text-gray-500 mt-1">{(selectedFile.size / (1024 * 1024)).toFixed(1)} MB</p>
                      </div>
                    ) : (
                      <div>
                        <Upload className="w-8 h-8 text-gray-500 mx-auto mb-2" />
                        <p className="text-sm text-gray-400">Click to select a video file</p>
                        <p className="text-xs text-gray-600 mt-1">MP4, WebM, MOV up to 2GB</p>
                      </div>
                    )}
                  </div>
                  <input ref={fileInputRef} type="file" accept="video/*" className="hidden" onChange={handleFileSelect} />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">{editingVideo ? 'Video URL' : 'Or paste Video URL'}</label>
                <input type="url" value={formVideoUrl} onChange={(e) => setFormVideoUrl(e.target.value)}
                  placeholder="https://example.com/video.mp4"
                  className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500/50" />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Title *</label>
                <input type="text" value={formTitle} onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Video title"
                  className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500/50" />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Description</label>
                <textarea value={formDesc} onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Describe the video..." rows={2}
                  className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500/50 resize-none" />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Category</label>
                <div className="grid grid-cols-3 gap-2">
                  {VIDEO_CATEGORIES.filter(c => c.value !== 'all').map((cat) => (
                    <button
                      key={cat.value}
                      onClick={() => setFormCategory(cat.value)}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                        formCategory === cat.value
                          ? `${cat.bg} ${cat.color} border ${cat.border}`
                          : 'bg-gray-800/60 text-gray-400 border border-gray-700/50 hover:text-white'
                      }`}
                    >
                      <cat.icon className="w-3.5 h-3.5" />
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Thumbnail / Poster (optional)</label>
                {/* Thumbnail preview */}
                {(formThumbnail || thumbnailFile) && (
                  <div className="relative mb-2 rounded-lg overflow-hidden w-full aspect-video bg-gray-800">
                    <img
                      src={thumbnailFile ? URL.createObjectURL(thumbnailFile) : getOptimizedImageUrl(formThumbnail)}
                      alt="Thumbnail preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => { setFormThumbnail(''); setThumbnailFile(null); }}
                      className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 flex items-center justify-center text-white hover:bg-red-500/80 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div className="flex flex-col gap-2">
                  <div className="flex gap-2">
                    <input type="url" value={formThumbnail} onChange={(e) => { setFormThumbnail(e.target.value); setThumbnailFile(null); }}
                      placeholder="Paste image URL..."
                      className="flex-1 px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500/50" />
                    <button
                      type="button"
                      onClick={() => thumbnailFileRef.current?.click()}
                      className="px-3 py-2.5 rounded-lg bg-gray-800 border border-gray-700/50 text-gray-400 hover:text-white hover:border-purple-500/50 transition-colors text-xs font-medium whitespace-nowrap"
                      title="Upload image file"
                    >
                      <Upload className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    ref={thumbnailFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        if (!file.type.startsWith('image/')) {
                          toast({ title: 'Invalid file', description: 'Please select an image file.', variant: 'destructive' });
                          return;
                        }
                        if (file.size > 10 * 1024 * 1024) {
                          toast({ title: 'File too large', description: 'Thumbnail must be under 10MB.', variant: 'destructive' });
                          return;
                        }
                        setThumbnailFile(file);
                        setFormThumbnail('');
                      }
                    }}
                  />
                  {thumbnailFile && (
                    <div className="flex items-center justify-between rounded-lg border border-gray-700/50 bg-gray-800/50 px-3 py-2 text-sm text-gray-300">
                      <span className="truncate">{thumbnailFile.name}</span>
                      <span className="ml-2 text-xs text-gray-500">{(thumbnailFile.size / 1024 / 1024).toFixed(1)} MB</span>
                    </div>
                  )}
                </div>
                <p className="text-[10px] text-gray-500 mt-1">Paste an image URL or upload from your device</p>
              </div>

              {uploading && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-gray-400">Uploading...</span>
                    <span className="text-xs text-purple-400 font-mono">{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-purple-500 to-indigo-500 transition-all duration-300 rounded-full" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}

              {uploadError && (
                <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  Upload failed: {uploadError}
                </p>
              )}

              <div className="flex gap-3 pt-2">
                <button onClick={resetForm} disabled={uploading} className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 hover:text-white transition-colors disabled:opacity-50">Cancel</button>
                <button onClick={handleUpload} disabled={uploading}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg disabled:opacity-50">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {uploading ? 'Uploading...' : editingVideo ? 'Update' : 'Upload'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Playlist Modal */}
      {showCreatePlaylist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between p-6 border-b border-gray-800/50">
              <h3 className="text-lg font-bold text-white flex items-center gap-2"><FolderPlus className="w-5 h-5 text-purple-400" /> New Playlist</h3>
              <button onClick={() => setShowCreatePlaylist(false)} className="p-2 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Playlist Name *</label>
                <input type="text" value={playlistName} onChange={(e) => setPlaylistName(e.target.value)}
                  placeholder="e.g. Sunday Services 2026"
                  className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500/50" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Description</label>
                <textarea value={playlistDesc} onChange={(e) => setPlaylistDesc(e.target.value)}
                  placeholder="Describe the playlist..." rows={2}
                  className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500/50 resize-none" />
              </div>
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={playlistPublic} onChange={(e) => setPlaylistPublic(e.target.checked)} className="accent-purple-500 w-4 h-4" />
                <span className="text-sm text-gray-300">Public playlist</span>
              </label>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowCreatePlaylist(false)} className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 hover:text-white transition-colors">Cancel</button>
                <button onClick={handleCreatePlaylist} disabled={savingPlaylist || !playlistName.trim()}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg disabled:opacity-50">
                  {savingPlaylist ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Create
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChannelVideoManager;
