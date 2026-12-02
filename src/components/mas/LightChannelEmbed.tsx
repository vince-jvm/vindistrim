import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { getLiveKitToken } from '@/lib/livekit';
import { trackStreamView, trackVideoView } from '@/lib/view-tracking';
import VideoPlayer from '@/components/mas/VideoPlayer';
import VideoTrimModal from '@/components/mas/VideoTrimModal';
import { ScoreboardOverlay, BannerOverlay, LogoOverlay } from '@/components/mas/StreamOverlays';
import { BibleVerseOverlay } from '@/components/mas/BibleOverlay';
import type { OverlaySettings } from '@/contexts/AppContext';
import { Room, RoomEvent, Track, RemoteTrack, RemoteTrackPublication } from 'livekit-client';
import {
  Play, Pause, Volume2, VolumeX, Maximize, Loader2, VideoOff,
  Eye, Users, Clock, AlertCircle, Radio
} from 'lucide-react';

const LIVEKIT_URL = 'wss://moc-tv-bfhwa7x3.livekit.cloud';
const SQUEEZE_BACK_WIDTH = '30%';
const SQUEEZE_BACK_VIDEO_WIDTH = '70%';

const defaultOverlaySettings: OverlaySettings = {
  scoreboard: {
    enabled: false,
    teamA: 'Home',
    teamB: 'Away',
    scoreA: 0,
    scoreB: 0,
    matchTime: '00:00',
    period: '1st Half',
    sport: 'football',
  },
  banner: {
    enabled: false,
    text: '',
    subtext: '',
    style: 'default',
  },
  logo: {
    enabled: false,
    url: 'https://d64gsuwffb70l.cloudfront.net/69aab68fae6132bcd5aa4179_1772800971535_379d934c.jpg',
    size: 'medium',
    opacity: 90,
  },
  bible: {
    enabled: false,
    verseRef: '',
    verseText: '',
    version: 'KJV',
    copyright: '',
    theme: 'classic',
    fontSize: 'md',
    position: 'bottom',
  },
};

const normalizeOverlaySettings = (settings: Partial<OverlaySettings> | null | undefined): OverlaySettings => ({
  scoreboard: {
    ...defaultOverlaySettings.scoreboard,
    ...(settings?.scoreboard || {}),
  },
  banner: {
    ...defaultOverlaySettings.banner,
    ...(settings?.banner || {}),
  },
  logo: {
    ...defaultOverlaySettings.logo,
    ...(settings?.logo || {}),
  },
  bible: {
    ...defaultOverlaySettings.bible,
    ...(settings?.bible || {}),
  },
});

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
}

interface ChannelStream {
  id: string;
  title: string;
  status: string;
  sport_type: string;
  camera_type: string;
  viewer_count: number;
  venue: string | null;
  description: string | null;
  start_time: string;
  ended_at?: string | null;
  channel_id: string | null;
  recording_url?: string | null;
  thumbnail_url?: string | null;
}

interface ChannelVideo {
  id: string;
  title: string;
  description?: string | null;
  video_url: string;
  thumbnail_url?: string | null;
  view_count?: number;
  created_at: string;
}

interface ChannelPoster {
  id: string;
  title: string;
  description?: string | null;
  image_url: string;
  event_date?: string | null;
  event_location?: string | null;
  created_at: string;
}

interface PlaybackItem {
  id: string;
  title: string;
  description?: string | null;
  thumbnail_url?: string | null;
  playback_url: string;
}

interface RecentPlaybackItem extends PlaybackItem {
  endedAt: string;
  source: 'stream' | 'video';
}

interface ChannelAd {
  id: string;
  ad_title: string;
  ad_description: string;
  ad_image_url: string;
  ad_link: string;
  advertiser_name: string;
  display_mode: 'overlay' | 'squeeze-back' | 'bottom-screen';
  duration_seconds: number;
  schedule_type?: string;
  schedule_times?: any;
  impressions?: number;
  clicks?: number;
}

const streamStatusMeta: Record<string, { label: string; badge: string; icon: string }> = {
  live: { label: 'Live now', badge: 'bg-red-500/20 text-red-200 border-red-400/30', icon: 'LIVE' },
  ended: { label: 'Ended', badge: 'bg-gray-500/20 text-gray-100 border-white/15', icon: 'ENDED' },
  offline: { label: 'Offline', badge: 'bg-gray-500/20 text-gray-100 border-white/15', icon: 'OFFLINE' },
  scheduled: { label: 'Scheduled', badge: 'bg-blue-500/20 text-blue-100 border-blue-300/30', icon: 'SCHEDULED' },
};

const LightChannelEmbed: React.FC = () => {
  const { channelSlug } = useParams<{ channelSlug: string }>();
  const [channel, setChannel] = useState<ChannelData | null>(null);
  const [currentStream, setCurrentStream] = useState<ChannelStream | null>(null);
  const [archivedStreams, setArchivedStreams] = useState<ChannelStream[]>([]);
  const [channelVideos, setChannelVideos] = useState<ChannelVideo[]>([]);
  const [channelPosters, setChannelPosters] = useState<ChannelPoster[]>([]);
  const [selectedRecording, setSelectedRecording] = useState<PlaybackItem | null>(null);
  const [channelAds, setChannelAds] = useState<ChannelAd[]>([]);
  const [activeChannelAd, setActiveChannelAd] = useState<ChannelAd | null>(null);
  const [channelAdTimer, setChannelAdTimer] = useState(0);
  const [showChannelAd, setShowChannelAd] = useState(false);
  const [squeezeBack, setSqueezeBack] = useState(false);
  const [overlaySettings, setOverlaySettings] = useState<OverlaySettings>(defaultOverlaySettings);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [volume, setVolume] = useState(80);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [hasVideoTrack, setHasVideoTrack] = useState(false);
  const [trimTarget, setTrimTarget] = useState<PlaybackItem | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<Room | null>(null);
  const controlsTimer = useRef<any>(null);
  const channelAdIndexRef = useRef(0);
  const channelAdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRefreshIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const connectedStreamIdRef = useRef<string | null>(null);


  useEffect(() => {
    if (!channelSlug) return;
    const fetchChannel = async () => {
      const { data, error: err } = await supabase
        .from('tv_channels')
        .select('*')
        .eq('slug', channelSlug)
        .single();
      if (err || !data) {
        setError('Channel not found');
        setLoading(false);
        return;
      }
      setChannel(data);

      await syncLiveStreamStatus(data.id);

      // Fetch recent recordings with a playback URL regardless of status.
      const { data: pastStreams, error: pastErr } = await supabase
        .from('streams')
        .select('*')
        .eq('channel_id', data.id)
        .not('recording_url', 'is', null)
        .order('ended_at', { ascending: false })
        .order('start_time', { ascending: false })
        .limit(12);

      if (!pastErr && pastStreams) {
        setArchivedStreams(pastStreams as ChannelStream[]);
      }

      // fetch uploaded channel videos
      const { data: uploadedVideos, error: uploadedErr } = await supabase
        .from('channel_videos')
        .select('id,title,description,video_url,thumbnail_url,view_count,created_at')
        .eq('channel_id', data.id)
        .order('created_at', { ascending: false })
        .limit(12);

      if (!uploadedErr && uploadedVideos) {
        setChannelVideos(uploadedVideos as ChannelVideo[]);
      }

      // fetch channel posters / announcements
      const { data: posters, error: posterErr } = await supabase
        .from('channel_image_posts')
        .select('id,title,description,image_url,event_date,event_location,created_at')
        .eq('channel_id', data.id)
        .order('created_at', { ascending: false })
        .limit(12);

      if (!posterErr && posters) {
        setChannelPosters(posters as ChannelPoster[]);
      }

      if (data.id) {
        fetchChannelAds(data.id);
        if (streamRefreshIntervalRef.current) {
          clearInterval(streamRefreshIntervalRef.current);
        }
        streamRefreshIntervalRef.current = setInterval(() => {
          syncLiveStreamStatus(data.id);
        }, 12000);
      }

      setLoading(false);
    };
    fetchChannel();

    return () => {
      if (roomRef.current) {
        roomRef.current.disconnect();
        roomRef.current = null;
      }
      connectedStreamIdRef.current = null;
      if (channelAdIntervalRef.current) {
        clearInterval(channelAdIntervalRef.current);
      }
      if (streamRefreshIntervalRef.current) {
        clearInterval(streamRefreshIntervalRef.current);
      }
    };
  }, [channelSlug, selectedRecording]);

  const fetchChannelAds = async (channelId: string) => {
    try {
      const now = new Date().toISOString().split('T')[0];
      const { data } = await supabase
        .from('ad_listings')
        .select('*')
        .eq('channel_id', channelId)
        .eq('is_active', true)
        .or(`start_date.is.null,start_date.lte.${now}`)
        .or(`end_date.is.null,end_date.gte.${now}`);

      if (data && data.length > 0) {
        setChannelAds(data as ChannelAd[]);
        channelAdIndexRef.current = 0;
      } else {
        setChannelAds([]);
      }
    } catch (err) {
      console.warn('[LightChannelEmbed] Failed to fetch channel ads:', err);
    }
  };

  useEffect(() => {
    if (channelAds.length === 0 || !currentStream || selectedRecording) {
      setShowChannelAd(false);
      setSqueezeBack(false);
      if (channelAdIntervalRef.current) {
        clearInterval(channelAdIntervalRef.current);
      }
      return;
    }

    const alwaysAds = channelAds.filter((a) => !a.schedule_type || a.schedule_type === 'always');
    const intervalAds = channelAds.filter((a) => a.schedule_type === 'interval');
    const allAutoAds = [...alwaysAds, ...intervalAds];
    if (allAutoAds.length === 0) return;

    const showNextAd = () => {
      const ad = allAutoAds[channelAdIndexRef.current % allAutoAds.length];
      setActiveChannelAd(ad);
      setChannelAdTimer(ad.duration_seconds || 15);
      setShowChannelAd(true);
      setSqueezeBack(ad.display_mode === 'squeeze-back');
      supabase.from('ad_listings').update({ impressions: (ad.impressions || 0) + 1 }).eq('id', ad.id).then(() => {});
      channelAdIndexRef.current++;
    };

    const getIntervalMs = () => {
      if (intervalAds.length > 0) {
        const minInterval = Math.min(...intervalAds.map((a) => (a as any).schedule_times?.interval_minutes || 10));
        return minInterval * 60 * 1000;
      }
      return 90000;
    };

    const initialDelay = setTimeout(showNextAd, 10000);
    const interval = setInterval(showNextAd, getIntervalMs());
    channelAdIntervalRef.current = interval;

    return () => {
      clearTimeout(initialDelay);
      clearInterval(interval);
    };
  }, [channelAds, currentStream, selectedRecording]);

  useEffect(() => {
    if (!showChannelAd || channelAdTimer <= 0) return;
    const interval = setInterval(() => {
      setChannelAdTimer((prev) => {
        if (prev <= 1) {
          setShowChannelAd(false);
          setSqueezeBack(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [showChannelAd, channelAdTimer]);

  useEffect(() => {
    if (!currentStream?.id || !!selectedRecording || currentStream.status !== 'live') {
      setOverlaySettings(defaultOverlaySettings);
      return;
    }

    let isCancelled = false;

    const syncOverlayFromDb = async () => {
      try {
        const { data } = await supabase
          .from('stream_overlays')
          .select('overlay_settings')
          .eq('stream_id', currentStream.id)
          .maybeSingle();

        if (isCancelled) return;
        setOverlaySettings(normalizeOverlaySettings((data?.overlay_settings as Partial<OverlaySettings>) || null));
      } catch {
        // Best-effort sync for embed overlays.
      }
    };

    syncOverlayFromDb();
    const interval = setInterval(syncOverlayFromDb, 2000);

    return () => {
      isCancelled = true;
      clearInterval(interval);
    };
  }, [currentStream?.id, currentStream?.status, selectedRecording]);

  const handleChannelAdClick = async () => {
    if (!activeChannelAd?.ad_link) return;
    window.open(activeChannelAd.ad_link, '_blank');
    try {
      await supabase.from('ad_listings').update({ clicks: (activeChannelAd.clicks || 0) + 1 }).eq('id', activeChannelAd.id);
    } catch {
      // Best-effort click tracking.
    }
  };

  const selectRecording = (stream: ChannelStream) => {
    if (!stream.recording_url) return;

    if (roomRef.current) {
      roomRef.current.disconnect();
      roomRef.current = null;
    }
    setSelectedRecording({
      id: `stream-${stream.id}`,
      title: stream.title,
      description: stream.description,
      thumbnail_url: stream.thumbnail_url,
      playback_url: stream.recording_url || '',
    });
    trackStreamView(stream.id, 'light-channel-embed:recording', true).catch(() => {});
    setCurrentStream(null);
    setError('');
  };

  const selectUploadedVideo = (video: ChannelVideo) => {
    if (roomRef.current) {
      roomRef.current.disconnect();
      roomRef.current = null;
    }
    setSelectedRecording({
      id: `video-${video.id}`,
      title: video.title,
      description: video.description,
      thumbnail_url: video.thumbnail_url,
      playback_url: video.video_url,
    });
    trackVideoView(video.id, 'light-channel-embed:video', true).catch(() => {});
    setCurrentStream(null);
    setError('');
  };

  const clearSelectedRecording = () => {
    setSelectedRecording(null);
    if (currentStream?.id && currentStream.status === 'live') {
      connectToStream(currentStream.id);
    }
  };

  const bannerStatus = currentStream
    ? (streamStatusMeta[currentStream.status] || streamStatusMeta.live)
    : streamStatusMeta.offline;

  const playableArchivedStreams = archivedStreams.filter((s) => !!s.recording_url?.trim());

  const availablePlaybackItems: PlaybackItem[] = [
    ...playableArchivedStreams
      .map((s) => ({
        id: `stream-${s.id}`,
        title: s.title,
        description: s.description,
        thumbnail_url: s.thumbnail_url,
        playback_url: s.recording_url || '',
      })),
    ...channelVideos.map((v) => ({
      id: `video-${v.id}`,
      title: v.title,
      description: v.description,
      thumbnail_url: v.thumbnail_url,
      playback_url: v.video_url,
    })),
  ];

  const upNextItems = availablePlaybackItems
    .filter((item) => item.playback_url && item.id !== selectedRecording?.id)
    .slice(0, 12);

  const recentOnDemandItems: RecentPlaybackItem[] = [
    ...playableArchivedStreams.map((s) => ({
      id: `stream-${s.id}`,
      title: s.title,
      description: s.description,
      thumbnail_url: s.thumbnail_url,
      playback_url: s.recording_url || '',
      endedAt: s.ended_at || s.start_time,
      source: 'stream' as const,
    })),
    ...channelVideos
      .filter((v) => !!v.video_url?.trim())
      .map((v) => ({
        id: `video-${v.id}`,
        title: v.title,
        description: v.description,
        thumbnail_url: v.thumbnail_url,
        playback_url: v.video_url,
        endedAt: v.created_at,
        source: 'video' as const,
      })),
  ]
    .sort((a, b) => new Date(b.endedAt).getTime() - new Date(a.endedAt).getTime())
    .slice(0, 18);

  const openPlaybackItem = (item: PlaybackItem) => {
    if (roomRef.current) {
      roomRef.current.disconnect();
      roomRef.current = null;
    }
    setSelectedRecording(item);
    if (item.id.startsWith('stream-')) {
      trackStreamView(item.id.replace('stream-', ''), 'light-channel-embed:up-next-stream', true).catch(() => {});
    }
    if (item.id.startsWith('video-')) {
      trackVideoView(item.id.replace('video-', ''), 'light-channel-embed:up-next-video', true).catch(() => {});
    }
    setCurrentStream(null);
    setError('');
  };

  useEffect(() => {
    if (!currentStream?.id || !!selectedRecording) return;
    trackStreamView(currentStream.id, 'light-channel-embed:live', true).catch(() => {});
  }, [currentStream?.id, selectedRecording]);

  const attachRemoteTrack = (track: RemoteTrack) => {
    if (!videoRef.current) return;

    if (track.kind === Track.Kind.Video) {
      track.attach(videoRef.current);
      setHasVideoTrack(true);

      videoRef.current.play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          if (!videoRef.current) return;
          videoRef.current.muted = true;
          setIsMuted(true);
          videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
        });
      return;
    }

    if (track.kind === Track.Kind.Audio) {
      track.attach(videoRef.current);
    }
  };

  const connectToStream = async (streamId: string) => {
    try {
      setHasVideoTrack(false);
      const tokenData = await getLiveKitToken({
        roomName: `stream-${streamId}`,
        identity: `embed-viewer-${Date.now()}`,
        name: 'Light Embed Viewer',
        role: 'viewer',
        metadata: { streamId, role: 'viewer' },
      });

      if (!tokenData?.token) {
        setError('Failed to load stream');
        return;
      }

      if (roomRef.current) {
        roomRef.current.disconnect();
      }
      connectedStreamIdRef.current = null;

      const room = new Room();
      roomRef.current = room;

      room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _publication: RemoteTrackPublication) => {
        attachRemoteTrack(track);
      });

      room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        track.detach().forEach((el) => el.remove());
        if (track.kind === Track.Kind.Video) {
          setHasVideoTrack(false);
        }
      });

      room.on(RoomEvent.Disconnected, () => {
        setCurrentStream((prev) => (prev ? { ...prev, status: 'offline' } : prev));
        connectedStreamIdRef.current = null;
        setHasVideoTrack(false);
      });

      await room.connect(tokenData.url || LIVEKIT_URL, tokenData.token);
      connectedStreamIdRef.current = streamId;

      room.remoteParticipants.forEach((participant) => {
        participant.trackPublications.forEach((publication) => {
          if (publication.track) {
            attachRemoteTrack(publication.track as RemoteTrack);
          }
        });
      });
    } catch (err) {
      console.error('Failed to connect to stream:', err);
      setError('Failed to load stream');
    }
  };

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;

    const requestFullscreen = async () => {
      if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
        return;
      }

      const videoEl = videoRef.current as any;
      if (videoEl?.webkitEnterFullscreen) {
        videoEl.webkitEnterFullscreen();
      }
    };

    if (!document.fullscreenElement) {
      requestFullscreen().catch(() => {});
      return;
    }

    document.exitFullscreen?.().catch(() => {});
  };

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange' as any, syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange' as any, syncFullscreen);
    };
  }, []);

  const handleMouseMove = () => {
    setShowControls(true);
    clearTimeout(controlsTimer.current);
    controlsTimer.current = setTimeout(() => setShowControls(false), 3000);
  };

  const syncLiveStreamStatus = async (channelId: string) => {
    const { data: streams, error: streamErr } = await supabase
      .from('streams')
      .select('*')
      .eq('channel_id', channelId)
      .eq('status', 'live')
      .order('start_time', { ascending: false })
      .limit(1);

    if (streamErr) return;

    if (streams && streams.length > 0) {
      const liveStream = streams[0] as ChannelStream;
      setCurrentStream(liveStream);
      setError('');

      if (!selectedRecording) {
        const isAlreadyConnected = !!roomRef.current && connectedStreamIdRef.current === liveStream.id;
        if (!isAlreadyConnected) {
          connectToStream(liveStream.id);
        }
      }
      return;
    }

    if (roomRef.current) {
      roomRef.current.disconnect();
      roomRef.current = null;
    }
    connectedStreamIdRef.current = null;
    setHasVideoTrack(false);
    setCurrentStream(null);
  };


  if (loading) {
    return (
      <div className="w-full h-screen bg-black flex items-center justify-center">
        <div className="text-center text-white">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4" />
          <p>Loading channel...</p>
        </div>
      </div>
    );
  }

  if (!channel) {
    return (
      <div className="w-full h-screen bg-black flex items-center justify-center">
        <div className="text-center text-white">
          <AlertCircle className="w-12 h-12 mx-auto mb-4 text-red-500" />
          <h2 className="text-xl font-bold mb-2">Channel Not Available</h2>
          <p className="text-gray-400">Channel not found</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-screen bg-black relative overflow-y-auto overflow-x-hidden"
      style={{ WebkitOverflowScrolling: 'touch' }}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setShowControls(false)}
    >
      {/* Channel banner fills full width, with  overlay and top-left logo */}
      <div className="absolute inset-x-0 top-0 h-52 sm:h-64 md:h-72 lg:h-80 overflow-hidden">
        {channel?.banner_url ? (
          <img src={channel.banner_url} alt="Channel banner" className="w-full h-full object-cover object-center" />
        ) : (
          <div className="w-full h-full bg-gradient-to-r from-purple-700 via-indigo-700 to-cyan-700" />
        )}
        <div className="absolute inset-0 bg-black/35" />
        <div className="absolute inset-0 px-4 sm:px-6 lg:px-8 py-3 sm:py-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {channel.logo_url ? (
                <img src={channel.logo_url} alt={channel.name} className="w-14 h-14 rounded-lg border-2 border-white/70 object-cover" />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-gray-900/60 border-2 border-white/70 flex items-center justify-center">
                  <VideoOff className="w-6 h-6 text-white" />
                </div>
              )}
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white leading-tight">{channel.name || 'Live TV'}</h1>
                <p className="text-xs sm:text-sm text-gray-100/85 uppercase tracking-wider">{channel.sport_type || 'church-service'}</p>
              </div>
            </div>
          </div>
          <div className="bg-black/30 rounded-xl px-4 py-3 border border-white/10 backdrop-blur-sm max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-gray-100">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-semibold ${bannerStatus.badge}`}>
                {currentStream?.status === 'live' ? <Radio className="w-3.5 h-3.5" /> : null}
                {bannerStatus.icon}
              </span>
              <span className="px-3 py-1.5 rounded-full bg-white/10">{channel.viewer_count || 0} viewers</span>
              <span className="px-3 py-1.5 rounded-full bg-white/10">{channel.total_views || 0} total views</span>
              <span className="px-3 py-1.5 rounded-full bg-white/10">{channel.sport_type || 'church-service'}</span>
              {currentStream?.title && (
                <span className="px-3 py-1.5 rounded-full bg-white/10 truncate max-w-full">{currentStream.title}</span>
              )}
            </div>
            {channel.description && (
              <p className="mt-2 text-sm sm:text-base text-white/90 font-medium">{channel.description}</p>
            )}
          </div>
        </div>
      </div>

      {/* Content wrapper (below banner) */}
      <div className="pt-52 sm:pt-64 md:pt-72 lg:pt-80">
        {(selectedRecording || currentStream) && (
          <div className="w-full bg-gray-950 px-4 py-4 border-t border-white/5">
            <div className="flex flex-col xl:flex-row gap-4 xl:items-start">
              <div className="flex-1 min-w-0">
                {selectedRecording ? (
                  <div className="relative w-full aspect-video min-h-[220px] sm:min-h-[300px] max-h-[70vh]">
                    <VideoPlayer
                      src={selectedRecording.playback_url || ''}
                      title={selectedRecording.title}
                      poster={selectedRecording.thumbnail_url || undefined}
                      autoPlay
                      onClose={clearSelectedRecording}
                      className="w-full h-full"
                    />
                  </div>
                ) : (
                  <div className="rounded-2xl border border-gray-800 bg-gray-900/80 overflow-hidden">
                    <div className="relative overflow-hidden w-full aspect-video min-h-[220px] sm:min-h-[300px] max-h-[70vh]">
                      <div
                        className="h-full transition-all duration-500 ease-out"
                        style={{ width: squeezeBack ? SQUEEZE_BACK_VIDEO_WIDTH : '100%' }}
                      >
                        <video
                          ref={videoRef}
                          className="w-full h-full object-contain"
                          autoPlay
                          muted={isMuted}
                          playsInline
                        />
                      </div>

                      {!selectedRecording && currentStream?.status === 'live' && !hasVideoTrack && (
                        <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center z-20">
                          <Loader2 className="w-10 h-10 text-white animate-spin mb-3" />
                          <p className="text-white text-base sm:text-lg font-semibold">Waiting for live video...</p>
                          <p className="text-gray-400 text-xs sm:text-sm mt-1">Live stream is active, video feed will appear shortly.</p>
                        </div>
                      )}

                      {!selectedRecording && currentStream?.status === 'live' && (
                        <>
                          <ScoreboardOverlay settings={overlaySettings.scoreboard} />
                          <BannerOverlay settings={overlaySettings.banner} />
                          <LogoOverlay settings={overlaySettings.logo} />
                          <BibleVerseOverlay
                            isVisible={overlaySettings.bible.enabled}
                            verseRef={overlaySettings.bible.verseRef}
                            verseText={overlaySettings.bible.verseText}
                            version={overlaySettings.bible.version}
                            copyright={overlaySettings.bible.copyright}
                            theme={overlaySettings.bible.theme}
                            fontSize={overlaySettings.bible.fontSize}
                            position={overlaySettings.bible.position}
                          />
                        </>
                      )}

                      {showChannelAd && activeChannelAd && (
                        <>
                          {activeChannelAd.display_mode === 'overlay' && (
                            <div className="absolute inset-x-4 top-1/3 z-30 animate-in fade-in slide-in-from-top-2 duration-500 cursor-pointer" onClick={handleChannelAdClick}>
                              <div className="mx-auto max-w-xl bg-black/85 backdrop-blur-md border border-white/15 rounded-xl overflow-hidden shadow-2xl">
                                <div className="p-3 flex items-center gap-3">
                                  {activeChannelAd.ad_image_url && <img src={activeChannelAd.ad_image_url} alt="" className="w-14 h-14 rounded-lg object-cover flex-shrink-0" />}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold text-white truncate">{activeChannelAd.ad_title}</p>
                                    {activeChannelAd.ad_description && <p className="text-xs text-gray-300 truncate">{activeChannelAd.ad_description}</p>}
                                    <p className="text-[10px] text-gray-500 mt-0.5">Sponsored by {activeChannelAd.advertiser_name}</p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-mono text-orange-400">{channelAdTimer}s</span>
                                    <button onClick={(e) => { e.stopPropagation(); setShowChannelAd(false); setSqueezeBack(false); }} className="p-1 text-gray-400 hover:text-white">
                                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                    </button>
                                  </div>
                                </div>
                                <div className="h-1 bg-gray-800">
                                  <div className="h-full bg-orange-400 transition-all duration-1000" style={{ width: `${((activeChannelAd.duration_seconds - channelAdTimer) / activeChannelAd.duration_seconds) * 100}%` }} />
                                </div>
                              </div>
                            </div>
                          )}

                          {activeChannelAd.display_mode === 'squeeze-back' && (
                            <div
                              className="absolute right-0 top-0 bottom-0 z-30 animate-in slide-in-from-right duration-500 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-3 sm:p-4 cursor-pointer border-l border-white/10"
                              style={{ width: SQUEEZE_BACK_WIDTH, minWidth: '110px', maxWidth: '320px' }}
                              onClick={handleChannelAdClick}
                            >
                              {activeChannelAd.ad_image_url && <img src={activeChannelAd.ad_image_url} alt="" className="w-full max-h-24 sm:max-h-32 rounded-xl object-cover mb-3" />}
                              <p className="text-xs sm:text-sm font-bold text-white text-center leading-tight">{activeChannelAd.ad_title}</p>
                              {activeChannelAd.ad_description && <p className="text-[10px] sm:text-xs text-gray-400 text-center mt-1 line-clamp-2">{activeChannelAd.ad_description}</p>}
                              <p className="text-[9px] text-gray-500 mt-1">Sponsored by {activeChannelAd.advertiser_name}</p>
                              {activeChannelAd.ad_link && <span className="mt-2 px-2 sm:px-3 py-1 rounded-lg bg-orange-500/20 text-orange-400 text-[9px] sm:text-[10px] font-semibold">Learn More</span>}
                              <div className="absolute bottom-2 left-2 right-2">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-[10px] text-orange-400 font-mono">{channelAdTimer}s</span>
                                  <button onClick={(e) => { e.stopPropagation(); setShowChannelAd(false); setSqueezeBack(false); }} className="p-1 text-gray-500 hover:text-white">
                                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                  </button>
                                </div>
                                <div className="h-0.5 bg-gray-700 rounded-full overflow-hidden">
                                  <div className="h-full bg-orange-400 transition-all duration-1000" style={{ width: `${((activeChannelAd.duration_seconds - channelAdTimer) / activeChannelAd.duration_seconds) * 100}%` }} />
                                </div>
                              </div>
                            </div>
                          )}

                          {activeChannelAd.display_mode === 'bottom-screen' && (
                            <div className="absolute bottom-12 inset-x-0 z-30 animate-in slide-in-from-bottom duration-500 cursor-pointer" onClick={handleChannelAdClick}>
                              <div className="mx-2 sm:mx-4 bg-black/92 backdrop-blur-md border border-white/10 rounded-xl p-2 sm:p-3 flex items-center gap-2 sm:gap-3 shadow-xl">
                                {activeChannelAd.ad_image_url && <img src={activeChannelAd.ad_image_url} alt="" className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />}
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-bold text-white truncate">{activeChannelAd.ad_title}</p>
                                  <p className="text-[10px] text-gray-400 truncate">{activeChannelAd.advertiser_name} · Sponsored</p>
                                </div>
                                <span className="text-[10px] font-mono text-orange-400">{channelAdTimer}s</span>
                                {activeChannelAd.ad_link && <span className="px-2.5 py-1 rounded-lg bg-orange-500 text-white text-[10px] font-bold flex-shrink-0">Visit</span>}
                                <button onClick={(e) => { e.stopPropagation(); setShowChannelAd(false); setSqueezeBack(false); }} className="p-1 text-gray-500 hover:text-white flex-shrink-0">
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {showControls && currentStream && (
                        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4 z-10">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
                              <button
                                onClick={togglePlay}
                                className="p-2 rounded-full bg-white/20 hover:bg-white/30 transition-colors"
                              >
                                {isPlaying ? <Pause className="w-6 h-6 text-white" /> : <Play className="w-6 h-6 text-white" />}
                              </button>
                              <button
                                onClick={toggleMute}
                                className="p-2 rounded-full bg-white/20 hover:bg-white/30 transition-colors"
                              >
                                {isMuted ? <VolumeX className="w-6 h-6 text-white" /> : <Volume2 className="w-6 h-6 text-white" />}
                              </button>
                            </div>
                            <button
                              onClick={toggleFullscreen}
                              className="p-2 rounded-full bg-white/20 hover:bg-white/30 transition-colors"
                            >
                              <Maximize className="w-6 h-6 text-white" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {currentStream && (
                      <div className="p-4 sm:p-5 border-t border-white/10">
                        <div className="flex flex-col gap-3">
                          <div>
                            <h3 className="text-xl font-bold text-white">{currentStream.title}</h3>
                            {currentStream.description && (
                              <p className="text-sm text-gray-400 mt-1">{currentStream.description}</p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-300">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
                              <Eye className="w-3.5 h-3.5" /> {currentStream.viewer_count || 0} watching
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
                              <Clock className="w-3.5 h-3.5" /> Started {new Date(currentStream.start_time).toLocaleString()}
                            </span>
                            {currentStream.venue && (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
                                <Users className="w-3.5 h-3.5" /> {currentStream.venue}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="xl:w-80 2xl:w-96 shrink-0">
                <div className="rounded-2xl bg-gray-900/70 border border-gray-800/60 p-3">
                  <h4 className="text-sm font-bold text-white mb-3">Up next</h4>
                  {upNextItems.length === 0 ? (
                    <p className="text-xs text-gray-500">No other videos available yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                      {upNextItems.map((item, idx) => (
                        <button
                          key={item.id}
                          onClick={() => openPlaybackItem(item)}
                          className="w-full flex items-start gap-2 p-2 rounded-xl bg-gray-800/50 hover:bg-gray-800 text-left transition-colors"
                        >
                          <div className="relative w-24 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-gray-700">
                            {item.thumbnail_url ? (
                              <img src={item.thumbnail_url} alt={item.title} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-purple-500/20 to-indigo-600/20">
                                <Play className="w-4 h-4 text-gray-400" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-white line-clamp-2">{item.title}</p>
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

        <div className="w-full bg-gray-950 px-4 py-6 border-t border-white/5">
          <h2 className="text-lg font-semibold text-white mb-3">Recent on-demand videos</h2>
          {recentOnDemandItems.length === 0 ? (
            <p className="text-sm text-gray-400">No past videos available yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {recentOnDemandItems.map((item) => (
                <div key={item.id} className="group border border-gray-800 rounded-xl overflow-hidden bg-gray-900/80 shadow-sm">
                  <div className="relative h-40 bg-gray-700">
                    {item.thumbnail_url ? (
                      <img src={item.thumbnail_url} alt={item.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-purple-700 to-indigo-800">
                        <Play className="w-10 h-10 text-white/80" />
                      </div>
                    )}
                    <span className={`absolute top-2 left-2 px-2 py-1 text-[10px] rounded-md text-white uppercase ${item.source === 'stream' ? 'bg-red-600/90' : 'bg-cyan-600/90'}`}>
                      {item.source === 'stream' ? 'Ended' : 'Upload'}
                    </span>
                  </div>
                  <div className="p-4">
                    <h3 className="text-sm font-semibold text-white truncate mb-1">{item.title}</h3>
                    <p className="text-xs text-gray-400 line-clamp-2 mb-3">{item.description || (item.source === 'stream' ? 'Recorded replay of this channel' : 'Uploaded channel video')}</p>
                    <button
                      onClick={() => openPlaybackItem(item)}
                      className="w-full px-3 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-indigo-500 to-purple-500 text-white hover:opacity-90"
                    >
                      Watch Video
                    </button>
                    {item.playback_url && (
                      <button
                        onClick={() => setTrimTarget({
                          id: item.id,
                          title: item.title,
                          description: item.description,
                          thumbnail_url: item.thumbnail_url,
                          playback_url: item.playback_url,
                        })}
                        className="w-full mt-2 px-3 py-2 text-xs font-semibold rounded-lg bg-gray-800 text-cyan-400 hover:bg-gray-700 transition-colors"
                      >
                        Trim Video
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="w-full bg-gray-950 px-4 py-6 border-t border-white/5">
          <h2 className="text-lg font-semibold text-white mb-3">Uploaded videos</h2>
          {channelVideos.length === 0 ? (
            <p className="text-sm text-gray-400">No uploaded videos yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {channelVideos.map((v) => (
                <div key={v.id} className="group border border-gray-800 rounded-xl overflow-hidden bg-gray-900/80 shadow-sm">
                  <div className="relative h-40 bg-gray-700">
                    {v.thumbnail_url ? (
                      <img src={v.thumbnail_url} alt={v.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-cyan-700 to-blue-800">
                        <Play className="w-10 h-10 text-white/80" />
                      </div>
                    )}
                    <span className="absolute top-2 left-2 px-2 py-1 text-[10px] rounded-md bg-cyan-600/90 text-white uppercase">Upload</span>
                  </div>
                  <div className="p-4">
                    <h3 className="text-sm font-semibold text-white truncate mb-1">{v.title}</h3>
                    <p className="text-xs text-gray-400 line-clamp-2 mb-3">{v.description || 'Uploaded channel video'}</p>
                    <div className="text-[11px] text-gray-500 mb-3">Views: {v.view_count || 0}</div>
                    <button
                      onClick={() => selectUploadedVideo(v)}
                      className="w-full px-3 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-cyan-500 to-blue-500 text-white hover:opacity-90"
                    >
                      Watch Video
                    </button>
                    <button
                      onClick={() => setTrimTarget({
                        id: `video-${v.id}`,
                        title: v.title,
                        description: v.description,
                        thumbnail_url: v.thumbnail_url,
                        playback_url: v.video_url,
                      })}
                      className="w-full mt-2 px-3 py-2 text-xs font-semibold rounded-lg bg-gray-800 text-cyan-400 hover:bg-gray-700 transition-colors"
                    >
                      Trim Video
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="w-full bg-gray-950 px-4 py-6 border-t border-white/5">
          <h2 className="text-lg font-semibold text-white mb-3">Event posters and announcements</h2>
          {channelPosters.length === 0 ? (
            <p className="text-sm text-gray-400">No posters yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {channelPosters.map((post) => (
                <div key={post.id} className="group border border-gray-800 rounded-xl overflow-hidden bg-gray-900/80 shadow-sm">
                  <div className="relative h-48 bg-gray-800">
                    <img src={post.image_url} alt={post.title} className="w-full h-full object-cover" />
                  </div>
                  <div className="p-4">
                    <h3 className="text-sm font-semibold text-white truncate mb-1">{post.title}</h3>
                    {post.description && <p className="text-xs text-gray-400 line-clamp-2 mb-2">{post.description}</p>}
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-gray-500">
                      {post.event_date && <span>{new Date(post.event_date).toLocaleString()}</span>}
                      {post.event_location && <span>• {post.event_location}</span>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {trimTarget?.playback_url && (
        <VideoTrimModal
          isOpen={!!trimTarget}
          src={trimTarget.playback_url}
          title={trimTarget.title}
          onClose={() => setTrimTarget(null)}
        />
      )}

    </div>
  );
};

export default LightChannelEmbed;