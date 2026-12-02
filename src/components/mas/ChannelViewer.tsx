import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { trackStreamView } from '@/lib/view-tracking';
import { getSiteOrigin } from '@/lib/site';
import {
  Tv, ArrowLeft, Play, Eye, Clock, Radio, MapPin, Users,
  Loader2, RefreshCw, Signal, Camera, Monitor, Smartphone,
  Globe, Hash, Zap, VideoOff, Film, Calendar, Filter,
  ChevronDown, Search, X, Bell, BellOff, Settings, Edit3,
  Image, Upload, Save, Check, Heart, List, ChevronRight,
  Share2, Code, Copy, ExternalLink, Trash2
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import ChannelVideoManager from './ChannelVideoManager';
import PlaylistPlayer from '@/components/moc/PlaylistPlayer';

interface ChannelData {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  banner_url: string | null;
  sport_type: string;
  is_active: boolean;
  viewer_count: number;
  total_views?: number;
  user_id?: string | null;
}

interface ChannelStream {
  id: string;
  title: string;
  status: string;
  sport_type: string;
  camera_type: string;
  viewer_count: number;
  total_views?: number;
  venue: string | null;
  description: string | null;
  start_time: string;
  channel_id: string | null;
  thumbnail_url?: string | null;
}

interface PlaylistInfo {
  id: string;
  title: string;
  description: string | null;
  thumbnail_url: string | null;
  is_public: boolean;
  video_count?: number;
}

type StreamFilter = 'all' | 'live' | 'ended' | 'scheduled';

const getElapsedTime = (startTime: string) => {
  const diff = Date.now() - new Date(startTime).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  return `${minutes}m`;
};

const formatDate = (dateStr: string) => new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const formatTime = (dateStr: string) => new Date(dateStr).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

const getCameraIcon = (type: string) => {
  switch (type) {
    case 'phone': return <Smartphone className="w-3.5 h-3.5" />;
    case 'webcam': return <Monitor className="w-3.5 h-3.5" />;
    case 'screen': return <Tv className="w-3.5 h-3.5" />;
    default: return <Camera className="w-3.5 h-3.5" />;
  }
};

const statusColors: Record<string, { bg: string; text: string; border: string; label: string }> = {
  live: { bg: 'bg-red-500/15', text: 'text-red-400', border: 'border-red-500/30', label: 'LIVE' },
  ended: { bg: 'bg-gray-700/30', text: 'text-gray-400', border: 'border-gray-600/30', label: 'ENDED' },
  offline: { bg: 'bg-gray-700/30', text: 'text-gray-400', border: 'border-gray-600/30', label: 'OFFLINE' },
  scheduled: { bg: 'bg-blue-500/15', text: 'text-blue-400', border: 'border-blue-500/30', label: 'SCHEDULED' },
  paused: { bg: 'bg-amber-500/15', text: 'text-amber-400', border: 'border-amber-500/30', label: 'PAUSED' },
};

const ChannelViewer: React.FC = () => {
  const { activeChannelId, activeChannelSlug, setCurrentView, setActiveStreamId, setActiveChannelId, isStreaming, liveStreamId } = useAppContext();
  const { user, profile, isAuthenticated } = useAuth();
  const [channel, setChannel] = useState<ChannelData | null>(null);
  const [allStreams, setAllStreams] = useState<ChannelStream[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<StreamFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Subscribe state
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [subscriberCount, setSubscriberCount] = useState(0);
  const [subscribing, setSubscribing] = useState(false);
  const [showNotifyPrefs, setShowNotifyPrefs] = useState(false);
  const [notifyLive, setNotifyLive] = useState(true);
  const [notifyVideos, setNotifyVideos] = useState(true);
  const [notifySchedule, setNotifySchedule] = useState(true);

  // Channel settings
  const [showSettings, setShowSettings] = useState(false);
  const [settingsName, setSettingsName] = useState('');
  const [settingsDesc, setSettingsDesc] = useState('');
  const [settingsLogo, setSettingsLogo] = useState('');
  const [settingsBanner, setSettingsBanner] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const streamThumbInputRef = useRef<HTMLInputElement>(null);
  const [editingThumbStreamId, setEditingThumbStreamId] = useState<string | null>(null);

  // Embed modal
  const [showEmbedModal, setShowEmbedModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Playlists
  const [playlists, setPlaylists] = useState<PlaylistInfo[]>([]);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [channelVideoCount, setChannelVideoCount] = useState<number>(0);

  const isOwner = isAuthenticated && !!user?.id && channel?.user_id === user.id;
  const isPlatformAdmin = isAuthenticated && (profile?.role === 'admin' || !!profile?.is_admin);
  const canManageVideos = isOwner || isPlatformAdmin;

  const fetchChannel = useCallback(async () => {
    try {
      let query = supabase.from('tv_channels').select('*');
      if (activeChannelId) query = query.eq('id', activeChannelId);
      else if (activeChannelSlug) query = query.eq('slug', activeChannelSlug);
      else { setLoading(false); return; }

      const { data, error } = await query.single();
      if (error) throw error;
      setChannel(data);

      // Fetch streams
      const { data: streamData } = await supabase
        .from('streams')
        .select('*')
        .eq('channel_id', data.id)
        .order('start_time', { ascending: false });

      const { data: assignedData } = await supabase
        .from('channel_streams')
        .select('stream_id')
        .eq('channel_id', data.id);

      let allStreamIds = new Set((streamData || []).map((s: any) => s.id));
      if (assignedData && assignedData.length > 0) {
        const assignedIds = assignedData.map((a: any) => a.stream_id).filter((id: string) => !allStreamIds.has(id));
        if (assignedIds.length > 0) {
          const { data: extraStreams } = await supabase.from('streams').select('*').in('id', assignedIds);
          if (extraStreams) streamData?.push(...extraStreams);
        }
      }

      if (isStreaming && liveStreamId && liveStreamId.startsWith('local_')) {
        streamData?.unshift({
          id: liveStreamId, title: 'My Live Stream', status: 'live',
          sport_type: data.sport_type || 'football', camera_type: 'webcam',
          viewer_count: 0, venue: null, description: null,
          start_time: new Date().toISOString(), channel_id: data.id,
        });
      }

      // Mark old 'live' streams as 'ended' if they haven't been updated recently (failsafe)
      const now = new Date();
      const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
      const processedStreamData = (streamData || []).map(stream => {
        if (stream.status === 'live' && new Date(stream.start_time) < fiveMinutesAgo) {
          // If a stream has been 'live' for more than 5 minutes without updates, mark it as ended
          return { ...stream, status: 'ended' as const };
        }
        return stream;
      });

      const sorted = processedStreamData.sort((a: ChannelStream, b: ChannelStream) => {
        if (a.status === 'live' && b.status !== 'live') return -1;
        if (a.status !== 'live' && b.status === 'live') return 1;
        return new Date(b.start_time).getTime() - new Date(a.start_time).getTime();
      });
      setAllStreams(sorted);

      // Fetch subscriber count
      const { count } = await supabase
        .from('channel_subscriptions')
        .select('id', { count: 'exact', head: true })
        .eq('channel_id', data.id);
      setSubscriberCount(count || 0);

      // Check if current user is subscribed
      if (user?.id) {
        const { data: sub } = await supabase
          .from('channel_subscriptions')
          .select('*')
          .eq('channel_id', data.id)
          .eq('user_id', user.id)
          .maybeSingle();
        if (sub) {
          setIsSubscribed(true);
          setNotifyLive(sub.notify_live);
          setNotifyVideos(sub.notify_videos);
          setNotifySchedule(sub.notify_schedule);
        }
      }

      const { count: videoCount } = await supabase
        .from('channel_videos')
        .select('id', { count: 'exact', head: true })
        .eq('channel_id', data.id);
      setChannelVideoCount(videoCount || 0);

      // Fetch playlists
      const { data: playlistData } = await supabase
        .from('channel_playlists')
        .select('*')
        .eq('channel_id', data.id)
        .order('created_at', { ascending: false });

      if (playlistData) {
        // Get video counts for each playlist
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
      }
    } catch (err) {
      console.error('Error fetching channel:', err);
    } finally {
      setLoading(false);
    }
  }, [activeChannelId, activeChannelSlug, isStreaming, liveStreamId, user?.id]);

  useEffect(() => {
    fetchChannel();
    const interval = setInterval(fetchChannel, 15000);
    
    // Subscribe to real-time stream updates
    const streamSubscription = supabase
      .channel('stream-updates')
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'streams',
        filter: `channel_id=eq.${channel?.id || ''}`,
      }, (payload) => {
        console.log('Stream updated:', payload);
        fetchChannel(); // Refresh data when streams are updated
      })
      .subscribe();

    return () => {
      clearInterval(interval);
      streamSubscription.unsubscribe();
    };
  }, [fetchChannel, channel?.id]);

  // Subscribe/Unsubscribe
  const handleSubscribe = async () => {
    if (!isAuthenticated || !user?.id) {
      toast({ title: 'Sign in required', description: 'Please sign in to subscribe to channels.' });
      return;
    }
    if (!channel) return;
    setSubscribing(true);
    try {
      if (isSubscribed) {
        const { error } = await supabase.from('channel_subscriptions').delete()
          .eq('channel_id', channel.id).eq('user_id', user.id);
        if (error) throw error;

        setIsSubscribed(false);
        setSubscriberCount(prev => Math.max(0, prev - 1));
        toast({ title: 'Unsubscribed', description: `You will no longer receive notifications from ${channel.name}.` });
      } else {
        // Upsert makes this operation idempotent in case a row already exists.
        const { error } = await supabase.from('channel_subscriptions').upsert(
          {
            channel_id: channel.id,
            user_id: user.id,
            notify_live: notifyLive,
            notify_videos: notifyVideos,
            notify_schedule: notifySchedule,
          },
          { onConflict: 'channel_id,user_id' }
        );
        if (error) throw error;

        setIsSubscribed(true);
        setSubscriberCount(prev => prev + 1);
        toast({ title: 'Subscribed!', description: `You'll be notified when ${channel.name} goes live.` });
      }
    } catch (err: any) {
      console.error('Channel subscribe update failed:', err);
      toast({ title: 'Error', description: err?.message || 'Failed to update subscription' });
    } finally {
      setSubscribing(false);
    }
  };

  // Update notification preferences
  const handleUpdateNotifyPrefs = async () => {
    if (!user?.id || !channel) return;
    try {
      const { error } = await supabase.from('channel_subscriptions').upsert(
        {
          channel_id: channel.id,
          user_id: user.id,
          notify_live: notifyLive,
          notify_videos: notifyVideos,
          notify_schedule: notifySchedule,
        },
        { onConflict: 'channel_id,user_id' }
      );
      if (error) throw error;

      toast({ title: 'Preferences Updated' });
      setShowNotifyPrefs(false);
    } catch (err: any) {
      console.error('Failed updating channel notification preferences:', err);
      toast({ title: 'Error', description: err?.message || 'Failed to update preferences.' });
    }
  };

  // Embed functions
  const copyToClipboard = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
      toast({ title: 'Copied!', description: `${field} copied to clipboard` });
    } catch (err) {
      toast({ title: 'Copy Failed', description: 'Could not copy to clipboard' });
    }
  };

  const getEmbedUrl = (channel: ChannelData) => `${getSiteOrigin()}/light/channel/${channel.slug}`;
  const getIframeCode = (channel: ChannelData) => `<iframe src="${getEmbedUrl(channel)}" width="100%" height="500" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen style="border: none; border-radius: 12px;"></iframe>`;
  const getDirectLink = (channel: ChannelData) => `${getSiteOrigin()}/channels/${channel.slug}`;

  const getInviteText = (channel: ChannelData) => `Come watch ${channel.name} with me`;

  const getInviteTargets = (channel: ChannelData) => {
    const url = encodeURIComponent(getDirectLink(channel));
    const text = encodeURIComponent(getInviteText(channel));
    return [
      { label: 'WhatsApp', href: `https://wa.me/?text=${text}%20${url}` },
      { label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${url}` },
      { label: 'X (Twitter)', href: `https://twitter.com/intent/tweet?text=${text}&url=${url}` },
      { label: 'Telegram', href: `https://t.me/share/url?url=${url}&text=${text}` },
      { label: 'Email', href: `mailto:?subject=${text}&body=${text}%0A${url}` },
    ];
  };

  const handleNativeShare = async (channel: ChannelData) => {
    try {
      await navigator.share({ title: channel.name, text: getInviteText(channel), url: getDirectLink(channel) });
    } catch (err: any) {
      if (err?.name !== 'AbortError') copyToClipboard(getDirectLink(channel), 'Invite link');
    }
  };

  // Channel settings
  const openSettings = () => {
    if (!channel) return;
    setSettingsName(channel.name);
    setSettingsDesc(channel.description || '');
    setSettingsLogo(channel.logo_url || '');
    setSettingsBanner(channel.banner_url || '');
    setShowSettings(true);
  };

  const handleFileUpload = async (file: File, type: 'logo' | 'banner' | 'stream-thumb') => {
    const ext = file.name.split('.').pop();
    const fileName = `${channel?.id}/${type}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('channel-video').upload(fileName, file, { cacheControl: '3600', upsert: true });
    if (error) throw error;
    const { data: urlData } = supabase.storage.from('channel-video').getPublicUrl(fileName);
    return urlData.publicUrl;
  };

  const handleLogoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await handleFileUpload(file, 'logo');
      setSettingsLogo(url);
      toast({ title: 'Logo uploaded' });
    } catch (err: any) {
      toast({ title: 'Upload failed', description: err.message, variant: 'destructive' });
    }
  };

  const handleBannerFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await handleFileUpload(file, 'banner');
      setSettingsBanner(url);
      toast({ title: 'Banner uploaded' });
    } catch (err: any) {
      toast({ title: 'Upload failed', description: err.message, variant: 'destructive' });
    }
  };

  const handleSaveSettings = async () => {
    if (!channel) return;
    setSavingSettings(true);
    try {
      const { error } = await supabase.from('tv_channels').update({
        name: settingsName.trim(),
        description: settingsDesc.trim() || null,
        logo_url: settingsLogo.trim() || null,
        banner_url: settingsBanner.trim() || null,
        updated_at: new Date().toISOString(),
      }).eq('id', channel.id);
      if (error) throw error;
      setChannel(prev => prev ? { ...prev, name: settingsName.trim(), description: settingsDesc.trim() || null, logo_url: settingsLogo.trim() || null, banner_url: settingsBanner.trim() || null } : prev);
      toast({ title: 'Channel Updated', description: 'Your channel settings have been saved.' });
      setShowSettings(false);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteStream = async (stream: ChannelStream) => {
    if (!isOwner) return;
    if (!confirm(`Delete stream "${stream.title}"? This action cannot be undone.`)) return;

    try {
      await supabase.from('channel_streams').delete().eq('stream_id', stream.id);
      const { error } = await supabase.from('streams').delete().eq('id', stream.id);
      if (error) throw error;

      setAllStreams(prev => prev.filter(s => s.id !== stream.id));
      toast({ title: 'Stream Deleted', description: `"${stream.title}" has been removed.` });
    } catch (err: any) {
      toast({ title: 'Delete Failed', description: err.message || 'Could not delete stream.', variant: 'destructive' });
    }
  };

  const handleOpenStreamThumbUpload = (streamId: string) => {
    setEditingThumbStreamId(streamId);
    streamThumbInputRef.current?.click();
  };

  const handleStreamThumbFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const streamId = editingThumbStreamId;
    if (!file || !streamId) return;

    try {
      const url = await handleFileUpload(file, 'stream-thumb');
      const { error } = await supabase
        .from('streams')
        .update({ thumbnail_url: url, updated_at: new Date().toISOString() })
        .eq('id', streamId);
      if (error) throw error;

      setAllStreams(prev => prev.map(s => (s.id === streamId ? { ...s, thumbnail_url: url } : s)));
      toast({ title: 'Thumbnail Uploaded' });
    } catch (err: any) {
      toast({ title: 'Upload Failed', description: err.message || 'Could not upload thumbnail.', variant: 'destructive' });
    } finally {
      setEditingThumbStreamId(null);
      if (streamThumbInputRef.current) streamThumbInputRef.current.value = '';
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchChannel();
    setRefreshing(false);
    toast({ title: 'Refreshed', description: 'Channel content updated.' });
  };

  const handleWatchStream = (stream: ChannelStream) => {
    trackStreamView(stream.id, 'channel-viewer:watch', false).catch(() => {});
    setActiveStreamId(stream.id);
    setCurrentView('viewer');
    toast({ title: 'Joining Stream', description: `Watching: ${stream.title}` });
  };

  const filteredStreams = allStreams
    .filter(s => {
      if (filter === 'live') return s.status === 'live';
      if (filter === 'ended') return s.status === 'ended' || s.status === 'offline';
      if (filter === 'scheduled') return s.status === 'scheduled';
      return true;
    })
    .filter(s => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return s.title.toLowerCase().includes(q) || s.sport_type?.toLowerCase().includes(q) || s.venue?.toLowerCase().includes(q) || s.description?.toLowerCase().includes(q);
    });

  const liveStreams = allStreams.filter(s => s.status === 'live');
  const endedStreams = allStreams.filter(s => s.status === 'ended' || s.status === 'offline');
  const scheduledStreams = allStreams.filter(s => s.status === 'scheduled');

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center">
        <Loader2 className="w-10 h-10 text-purple-400 animate-spin" />
      </div>
    );
  }

  if (!channel) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex flex-col items-center justify-center">
        <Tv className="w-16 h-16 text-gray-600 mb-4" />
        <h2 className="text-xl font-bold text-white mb-2">Channel Not Found</h2>
        <p className="text-gray-400 mb-6">The channel you're looking for doesn't exist or has been removed.</p>
        <button onClick={() => setCurrentView('channels')} className="px-5 py-2.5 rounded-lg bg-purple-500/15 text-purple-400 font-medium hover:bg-purple-500/25 transition-colors">
          Back to TV Channels
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      <input
        ref={streamThumbInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleStreamThumbFileSelect}
      />

      {/* Playlist Player */}
      {activePlaylistId && (
        <PlaylistPlayer
          playlistId={activePlaylistId}
          channelId={channel.id}
          onClose={() => setActivePlaylistId(null)}
        />
      )}

      {/* Channel Banner */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0">
          {channel.banner_url ? (
            <img src={channel.banner_url} alt="" className="w-full h-full object-cover opacity-30" />
          ) : (
            <>
              <div className="absolute top-0 left-1/4 w-[500px] h-[300px] bg-purple-500/10 rounded-full blur-[120px]" />
              <div className="absolute bottom-0 right-1/4 w-[400px] h-[250px] bg-cyan-500/10 rounded-full blur-[100px]" />
            </>
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-gray-950/60 to-gray-950" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-10">
          <button onClick={() => setCurrentView('channels')} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-6 transition-colors group">
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Back to TV Channels
          </button>

          <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
            {/* Channel Logo */}
            <div className="flex-shrink-0 relative group/logo">
              {channel.logo_url ? (
                <img src={channel.logo_url} alt={channel.name} className="w-20 h-20 rounded-2xl object-contain bg-gray-800/50 border border-gray-700/50 p-2" />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center border border-white/10">
                  <Tv className="w-9 h-9 text-white" />
                </div>
              )}
              {isOwner && (
                <button onClick={openSettings} className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center text-gray-400 hover:text-white opacity-0 group-hover/logo:opacity-100 transition-all">
                  <Edit3 className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex-1">
              <div className="flex items-center gap-3 mb-2 flex-wrap">
                <h1 className="text-3xl sm:text-4xl font-bold text-white">{channel.name}</h1>
                {channel.is_active && (
                  <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Active</span>
                )}
                {liveStreams.length > 0 && (
                  <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase bg-red-500/20 text-red-400 border border-red-500/30">
                    <span className="w-1.5 h-1.5 bg-red-400 rounded-full animate-pulse" />{liveStreams.length} LIVE
                  </span>
                )}
              </div>
              <div className="flex items-center gap-4 text-sm text-gray-400 mb-2 flex-wrap">
                <span className="flex items-center gap-1.5"><Hash className="w-3.5 h-3.5 text-gray-500" /><span className="font-mono text-gray-500">{channel.slug}</span></span>
                <span className="flex items-center gap-1.5 capitalize"><Zap className="w-3.5 h-3.5 text-purple-400" />{channel.sport_type}</span>
                <span className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-cyan-400" />{subscriberCount.toLocaleString()} subscribers</span>
                <span className="flex items-center gap-1.5"><Eye className="w-3.5 h-3.5 text-gray-500" />{channel.viewer_count.toLocaleString()} viewers</span>
                <span className="flex items-center gap-1.5"><Eye className="w-3.5 h-3.5 text-purple-400" />{(channel.total_views || 0).toLocaleString()} total views</span>
              </div>
              {channel.description && <p className="text-gray-400 max-w-2xl">{channel.description}</p>}
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              {/* Subscribe Button */}
              <div className="relative">
                <button
                  onClick={handleSubscribe}
                  disabled={subscribing}
                  className={`flex items-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-all ${
                    isSubscribed
                      ? 'bg-gray-800 border border-gray-700 text-gray-300 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30'
                      : 'bg-gradient-to-r from-purple-500 to-indigo-600 text-white hover:shadow-lg hover:shadow-purple-500/25'
                  }`}
                >
                  {subscribing ? <Loader2 className="w-4 h-4 animate-spin" /> : isSubscribed ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                  {isSubscribed ? 'Subscribed' : 'Subscribe'}
                </button>
                {isSubscribed && (
                  <button
                    onClick={() => setShowNotifyPrefs(!showNotifyPrefs)}
                    className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-purple-500 text-white flex items-center justify-center text-[10px] hover:bg-purple-400"
                  >
                    <Settings className="w-3 h-3" />
                  </button>
                )}
                {/* Notification Preferences Dropdown */}
                {showNotifyPrefs && isSubscribed && (
                  <div className="absolute top-full right-0 mt-2 w-64 bg-gray-900 border border-gray-800 rounded-xl shadow-2xl z-30 p-4">
                    <h4 className="text-sm font-bold text-white mb-3">Notification Preferences</h4>
                    {[
                      { label: 'Live streams', value: notifyLive, setter: setNotifyLive },
                      { label: 'New videos', value: notifyVideos, setter: setNotifyVideos },
                      { label: 'Scheduled streams', value: notifySchedule, setter: setNotifySchedule },
                    ].map((pref) => (
                      <label key={pref.label} className="flex items-center justify-between py-2 cursor-pointer">
                        <span className="text-sm text-gray-300">{pref.label}</span>
                        <button
                          onClick={() => pref.setter(!pref.value)}
                          className={`relative w-10 h-5 rounded-full transition-colors ${pref.value ? 'bg-purple-500' : 'bg-gray-700'}`}
                        >
                          <div className="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform" style={{ transform: pref.value ? 'translateX(22px)' : 'translateX(2px)' }} />
                        </button>
                      </label>
                    ))}
                    <button onClick={handleUpdateNotifyPrefs} className="w-full mt-3 px-3 py-2 rounded-lg bg-purple-500/15 text-purple-400 text-xs font-semibold hover:bg-purple-500/25 transition-colors">
                      Save Preferences
                    </button>
                  </div>
                )}
              </div>

              {/* Invite Button */}
              <button
                onClick={() => setShowInviteModal(true)}
                className="flex items-center gap-2 px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-gray-300 text-sm font-medium hover:text-white hover:border-purple-500/50 transition-colors"
              >
                <Share2 className="w-4 h-4" /> Invite
              </button>

              {/* Embed Button */}
              <button
                onClick={() => setShowEmbedModal(true)}
                className="flex items-center gap-2 px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-gray-300 text-sm font-medium hover:text-white hover:border-cyan-500/50 transition-colors"
              >
                <Code className="w-4 h-4" /> Embed
              </button>

              {isOwner && (
                <button onClick={openSettings} className="flex items-center gap-2 px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-gray-300 text-sm font-medium hover:text-white hover:border-gray-600 transition-colors">
                  <Settings className="w-4 h-4" /> Channel Settings
                </button>
              )}

              <div className="flex items-center gap-2">
                <div className="text-center px-4 py-2 rounded-xl bg-gray-900/80 border border-gray-800/50">
                  <div className="text-xl font-bold text-red-400">{liveStreams.length}</div>
                  <div className="text-[10px] text-gray-500">Live</div>
                </div>
                <div className="text-center px-4 py-2 rounded-xl bg-gray-900/80 border border-gray-800/50">
                  <div className="text-xl font-bold text-white">{allStreams.length}</div>
                  <div className="text-[10px] text-gray-500">Videos</div>
                </div>
                <button onClick={handleRefresh} disabled={refreshing}
                  className="flex items-center gap-2 px-3 py-3 rounded-xl bg-gray-900/80 border border-gray-800/50 text-gray-400 hover:text-white transition-colors disabled:opacity-50">
                  <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="w-full px-4 sm:px-6 lg:px-8">
        <div>
          <main className="min-w-0">
            {/* Playlists Section */}
            {playlists.length > 0 && (
              <div className="mb-8">
                <div className="flex items-center gap-3 mb-4">
                  <List className="w-5 h-5 text-purple-400" />
                  <h2 className="text-lg font-bold text-white">Playlists</h2>
                  <span className="text-sm text-gray-500">({playlists.length})</span>
                </div>
                <div className="flex gap-4 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none' }}>
                  {playlists.map((pl) => (
                    <button
                      key={pl.id}
                      onClick={() => setActivePlaylistId(pl.id)}
                      className="flex-shrink-0 w-56 rounded-xl overflow-hidden bg-gray-900/60 border border-gray-800/50 hover:border-purple-500/30 transition-all hover:-translate-y-0.5 group text-left"
                    >
                      <div className="relative aspect-video bg-gradient-to-br from-purple-500/10 to-indigo-600/10 flex items-center justify-center">
                        {pl.thumbnail_url ? (
                          <img src={pl.thumbnail_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <List className="w-8 h-8 text-gray-600" />
                        )}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all flex items-center justify-center">
                          <div className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all scale-75 group-hover:scale-100 border border-white/20">
                            <Play className="w-4 h-4 text-white ml-0.5" />
                          </div>
                        </div>
                        <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 text-[10px] text-white font-medium">
                          {pl.video_count} videos
                        </div>
                      </div>
                      <div className="p-3">
                        <h4 className="text-sm font-semibold text-white truncate group-hover:text-purple-400 transition-colors">{pl.title}</h4>
                        {pl.description && <p className="text-xs text-gray-500 truncate mt-0.5">{pl.description}</p>}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-6">
              <div className="flex max-w-full items-center gap-1 overflow-x-auto scrollbar-hide p-1 rounded-xl bg-gray-900/80 border border-gray-800/50">
                {([
                  { key: 'all', label: 'All', count: allStreams.length },
                  { key: 'live', label: 'Live', count: liveStreams.length },
                  { key: 'ended', label: 'Videos', count: endedStreams.length },
                  { key: 'scheduled', label: 'Scheduled', count: scheduledStreams.length },
                ] as { key: StreamFilter; label: string; count: number }[]).map((tab) => (
                  <button key={tab.key} onClick={() => setFilter(tab.key)}
                    className={`flex flex-shrink-0 items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all ${filter === tab.key ? 'bg-purple-500/15 text-purple-400 shadow-inner' : 'text-gray-500 hover:text-gray-300'}`}>
                    {tab.label}
                    {tab.count > 0 && (
                      <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${filter === tab.key ? tab.key === 'live' ? 'bg-red-500/20 text-red-400' : 'bg-purple-500/20 text-purple-400' : 'bg-gray-800 text-gray-500'}`}>{tab.count}</span>
                    )}
                    {tab.key === 'live' && liveStreams.length > 0 && <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />}
                  </button>
                ))}
              </div>
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search videos on this channel..."
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-purple-500/50 transition-colors" />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"><X className="w-4 h-4" /></button>
                )}
              </div>
            </div>

            {/* Empty State */}
            {allStreams.length === 0 && channelVideoCount === 0 && (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <div className="w-20 h-20 rounded-2xl bg-gray-800/50 flex items-center justify-center mb-6"><VideoOff className="w-10 h-10 text-gray-600" /></div>
                <h3 className="text-xl font-bold text-white mb-2">No Videos Yet</h3>
                <p className="text-gray-400 max-w-md mb-6">There are no streams or uploaded videos on this channel yet.</p>
                <button onClick={() => setCurrentView('channels')} className="px-5 py-2.5 rounded-lg bg-purple-500/15 text-purple-400 font-medium hover:bg-purple-500/25 transition-colors">Browse Other Channels</button>
              </div>
            )}

            {allStreams.length > 0 && filteredStreams.length === 0 && (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <div className="w-20 h-20 rounded-2xl bg-gray-800/50 flex items-center justify-center mb-6"><Search className="w-10 h-10 text-gray-600" /></div>
                <h3 className="text-xl font-bold text-white mb-2">No Matching Videos</h3>
                <p className="text-gray-400 max-w-md mb-6">Try a different search term or switch filters to find videos on this channel.</p>
              </div>
            )}

            {/* Content Sections */}
            {filteredStreams.length > 0 && (
              <div className="space-y-10">
                {/* LIVE NOW */}
                {(filter === 'all' || filter === 'live') && filteredStreams.some(s => s.status === 'live') && (
                  <div>
                    <div className="flex items-center gap-3 mb-5">
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-500/15 border border-red-500/30">
                        <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                        <span className="text-sm font-bold text-red-400">LIVE NOW</span>
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {filteredStreams.filter(s => s.status === 'live').map((stream) => (
                        <StreamCard
                          key={stream.id}
                          stream={stream}
                          onWatch={handleWatchStream}
                          isOwner={isOwner}
                          onDelete={handleDeleteStream}
                          onUploadThumbnail={handleOpenStreamThumbUpload}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* VIDEOS */}
                {(filter === 'all' || filter === 'ended') && filteredStreams.filter(s => s.status === 'ended' || s.status === 'offline').length > 0 && (
                  <div>
                    <div className="flex items-center gap-3 mb-5">
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-500/15 border border-purple-500/30">
                        <Film className="w-4 h-4 text-purple-400" />
                        <span className="text-sm font-bold text-purple-400">VIDEOS</span>
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {filteredStreams.filter(s => s.status === 'ended' || s.status === 'offline').map((stream) => (
                        <StreamCard
                          key={stream.id}
                          stream={stream}
                          onWatch={handleWatchStream}
                          isOwner={isOwner}
                          onDelete={handleDeleteStream}
                          onUploadThumbnail={handleOpenStreamThumbUpload}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* SCHEDULED */}
                {(filter === 'all' || filter === 'scheduled') && filteredStreams.filter(s => s.status === 'scheduled').length > 0 && (
                  <div>
                    <div className="flex items-center gap-3 mb-5">
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/15 border border-blue-500/30">
                        <Calendar className="w-4 h-4 text-blue-400" />
                        <span className="text-sm font-bold text-blue-400">UPCOMING</span>
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {filteredStreams.filter(s => s.status === 'scheduled').map((stream) => (
                        <StreamCard
                          key={stream.id}
                          stream={stream}
                          onWatch={handleWatchStream}
                          isOwner={isOwner}
                          onDelete={handleDeleteStream}
                          onUploadThumbnail={handleOpenStreamThumbUpload}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Recorded Stream Videos now live in the Channel Video Library below, labeled "Stream" */}

            {/* Channel Video Library */}
            <div className="mt-12 pt-8 border-t border-gray-800/50">
              <ChannelVideoManager channelId={channel.id} channelName={channel.name} isOwner={canManageVideos} />
            </div>
          </main>
        </div>
      </div>

      {/* Channel Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-lg w-full shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50">
              <h3 className="text-lg font-bold text-white flex items-center gap-2"><Settings className="w-5 h-5 text-purple-400" /> Channel Settings</h3>
              <button onClick={() => setShowSettings(false)} className="p-2 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-5">
              {/* Banner Preview & Upload */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Channel Banner</label>
                <div className="relative rounded-xl overflow-hidden h-32 bg-gray-800/50 border border-gray-700/50 group cursor-pointer" onClick={() => bannerInputRef.current?.click()}>
                  {settingsBanner ? (
                    <img src={settingsBanner} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center"><Image className="w-8 h-8 text-gray-600" /></div>
                  )}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/50 transition-all flex items-center justify-center">
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-2 text-white text-sm font-medium">
                      <Upload className="w-4 h-4" /> Upload Banner
                    </div>
                  </div>
                </div>
                <input ref={bannerInputRef} type="file" accept="image/*" className="hidden" onChange={handleBannerFileSelect} />
                <input type="url" value={settingsBanner} onChange={(e) => setSettingsBanner(e.target.value)} placeholder="Or paste banner URL..."
                  className="w-full mt-2 px-3 py-2 rounded-lg bg-gray-800/60 border border-gray-700/50 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-purple-500/50" />
              </div>

              {/* Logo Preview & Upload */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Channel Logo</label>
                <div className="flex items-center gap-4">
                  <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-gray-800/50 border border-gray-700/50 group cursor-pointer flex-shrink-0" onClick={() => logoInputRef.current?.click()}>
                    {settingsLogo ? (
                      <img src={settingsLogo} alt="" className="w-full h-full object-contain p-1" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center"><Tv className="w-8 h-8 text-gray-600" /></div>
                    )}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/50 transition-all flex items-center justify-center">
                      <Upload className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  </div>
                  <div className="flex-1">
                    <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoFileSelect} />
                    <input type="url" value={settingsLogo} onChange={(e) => setSettingsLogo(e.target.value)} placeholder="Or paste logo URL..."
                      className="w-full px-3 py-2 rounded-lg bg-gray-800/60 border border-gray-700/50 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-purple-500/50" />
                  </div>
                </div>
              </div>

              {/* Channel Name */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Channel Name</label>
                <input type="text" value={settingsName} onChange={(e) => setSettingsName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500" />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Description</label>
                <textarea value={settingsDesc} onChange={(e) => setSettingsDesc(e.target.value)} rows={3}
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500 resize-none" />
              </div>
            </div>
            <div className="flex gap-3 px-6 py-4 border-t border-gray-800/50">
              <button onClick={() => setShowSettings(false)} className="flex-1 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">Cancel</button>
              <button onClick={handleSaveSettings} disabled={savingSettings}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg transition-all disabled:opacity-50">
                {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

  {/* EMBED MODAL */}
  {showEmbedModal && channel && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Code className="w-5 h-5 text-cyan-400" />
              Embed Channel
            </h3>
            <button
              onClick={() => setShowEmbedModal(false)}
              className="p-2 text-gray-500 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                <ExternalLink className="w-4 h-4 text-purple-400" />
                Direct Link
              </h4>
              <div className="p-3 rounded-xl bg-gray-800/50 border border-gray-700/50">
                <code className="text-xs text-cyan-400 font-mono break-all">{getDirectLink(channel)}</code>
              </div>
              <button
                onClick={() => copyToClipboard(getDirectLink(channel), 'Direct Link')}
                className={`mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg transition-colors ${
                  copiedField === 'Direct Link' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                }`}
              >
                {copiedField === 'Direct Link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedField === 'Direct Link' ? 'Copied!' : 'Copy Link'}
              </button>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                <Globe className="w-4 h-4 text-purple-400" />
                Embed URL
              </h4>
              <div className="p-3 rounded-xl bg-gray-800/50 border border-gray-700/50">
                <code className="text-xs text-cyan-400 font-mono break-all">{getEmbedUrl(channel)}</code>
              </div>
              <button
                onClick={() => copyToClipboard(getEmbedUrl(channel), 'Embed URL')}
                className={`mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg transition-colors ${
                  copiedField === 'Embed URL' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                }`}
              >
                {copiedField === 'Embed URL' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedField === 'Embed URL' ? 'Copied!' : 'Copy URL'}
              </button>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                <Code className="w-4 h-4 text-purple-400" />
                iframe Code
              </h4>
              <div className="p-3 rounded-xl bg-gray-800/50 border border-gray-700/50 max-h-32 overflow-y-auto">
                <code className="text-[10px] text-cyan-400 font-mono break-all">{getIframeCode(channel)}</code>
              </div>
              <button
                onClick={() => copyToClipboard(getIframeCode(channel), 'iframe Code')}
                className={`mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg transition-colors ${
                  copiedField === 'iframe Code' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                }`}
              >
                {copiedField === 'iframe Code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedField === 'iframe Code' ? 'Copied!' : 'Copy Code'}
              </button>
            </div>
          </div>

          <button
            onClick={() => setShowEmbedModal(false)}
            className="w-full mt-6 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )}

  {/* INVITE MODAL */}
  {showInviteModal && channel && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setShowInviteModal(false)}>
      <div className="bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Share2 className="w-5 h-5 text-purple-400" />
              Invite others to watch
            </h3>
            <button onClick={() => setShowInviteModal(false)} className="p-2 text-gray-500 hover:text-white transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="text-sm text-gray-400 mb-4">Anyone with this link can open <span className="text-white font-medium">{channel.name}</span> and watch.</p>

          <div className="p-3 rounded-xl bg-gray-800/50 border border-gray-700/50">
            <code className="text-xs text-cyan-400 font-mono break-all">{getDirectLink(channel)}</code>
          </div>
          <button
            onClick={() => copyToClipboard(getDirectLink(channel), 'Invite link')}
            className={`mt-2 w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg font-medium transition-colors ${
              copiedField === 'Invite link' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-purple-500/15 text-purple-300 hover:bg-purple-500/25'
            }`}
          >
            {copiedField === 'Invite link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedField === 'Invite link' ? 'Copied!' : 'Copy invite link'}
          </button>

          <div className="grid grid-cols-2 gap-2 mt-4">
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
              <button
                onClick={() => handleNativeShare(channel)}
                className="col-span-2 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold hover:shadow-lg transition-all"
              >
                <Share2 className="w-4 h-4" /> Share via your device
              </button>
            )}
            {getInviteTargets(channel).map((target) => (
              <a
                key={target.label}
                href={target.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center px-3 py-2.5 rounded-lg bg-gray-800 text-gray-200 text-sm font-medium hover:bg-gray-700 transition-colors"
              >
                {target.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  )}
    </div>
  );
};

// Stream Card Component
const StreamCard: React.FC<{
  stream: ChannelStream;
  onWatch: (s: ChannelStream) => void;
  isOwner: boolean;
  onDelete: (s: ChannelStream) => void;
  onUploadThumbnail: (streamId: string) => void;
}> = ({ stream, onWatch, isOwner, onDelete, onUploadThumbnail }) => {
  const status = statusColors[stream.status] || statusColors.ended;
  const isLive = stream.status === 'live';
  return (
    <div onClick={() => onWatch(stream)}
      className="group text-left rounded-xl overflow-hidden bg-gray-900/60 border border-gray-800/50 hover:border-purple-500/30 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/30">
      <div className="relative aspect-video bg-gradient-to-br from-gray-800 via-gray-900 to-gray-800 flex items-center justify-center overflow-hidden">
        {stream.thumbnail_url ? (
          <img src={stream.thumbnail_url} alt={stream.title} className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/10 to-indigo-600/10" />
        )}
        <div className="relative text-center px-4 z-10">
          <div className="text-lg font-bold text-white">{stream.title}</div>
        </div>
        <div className="absolute top-3 left-3">
          <div className={`flex items-center gap-1.5 px-2 py-1 rounded-md backdrop-blur-sm ${status.bg} border ${status.border}`}>
            {isLive && <span className="w-1.5 h-1.5 bg-red-400 rounded-full animate-pulse" />}
            <span className={`text-[10px] font-bold ${status.text}`}>{status.label}</span>
          </div>
        </div>
        <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2 py-1 rounded-md bg-black/60 backdrop-blur-sm">
          {isLive ? (
            <><Eye className="w-3 h-3 text-white" /><span className="text-[10px] font-medium text-white">{(stream.viewer_count || 0).toLocaleString()}</span></>
          ) : (
            <><Calendar className="w-3 h-3 text-gray-300" /><span className="text-[10px] font-medium text-gray-300">{formatDate(stream.start_time)}</span></>
          )}
        </div>
        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 px-2 py-1 rounded-md bg-black/60 backdrop-blur-sm text-gray-300">
          <Clock className="w-3 h-3" /><span className="text-[10px]">{isLive ? getElapsedTime(stream.start_time) : formatTime(stream.start_time)}</span>
        </div>
        <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-all duration-300">
          <div className="w-12 h-12 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 scale-75 group-hover:scale-100 border border-white/20">
            <Play className="w-5 h-5 text-white ml-0.5" />
          </div>
        </div>

        {isOwner && (
          <div className="absolute bottom-3 left-3 flex items-center gap-2 z-20">
            <button
              onClick={(e) => { e.stopPropagation(); onUploadThumbnail(stream.id); }}
              className="px-2 py-1 rounded-md bg-black/70 border border-white/15 text-[10px] text-cyan-300 hover:text-cyan-200 hover:border-cyan-300/40 transition-colors"
              title="Upload thumbnail"
            >
              <Upload className="w-3 h-3" />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onDelete(stream); }}
              className="px-2 py-1 rounded-md bg-black/70 border border-red-400/30 text-[10px] text-red-300 hover:text-red-200 hover:border-red-300/50 transition-colors"
              title="Delete stream"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
      <div className="p-4">
        <h3 className="text-sm font-semibold text-white group-hover:text-purple-400 transition-colors truncate mb-1.5">{stream.title}</h3>
        {stream.description && <p className="text-xs text-gray-500 line-clamp-1 mb-2">{stream.description}</p>}
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span className="flex items-center gap-1"><Eye className="w-3 h-3" />{(stream.total_views || 0).toLocaleString()} total views</span>
          <div className="flex items-center gap-1 text-gray-500">{getCameraIcon(stream.camera_type)}<span className="capitalize text-[10px]">{stream.camera_type}</span></div>
        </div>
      </div>
    </div>
  );
};

export default ChannelViewer;
