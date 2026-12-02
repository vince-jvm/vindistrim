import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { getLiveKitToken } from '@/lib/livekit';
import { trackStreamView, trackVideoView } from '@/lib/view-tracking';
import VideoPlayer from '@/components/mas/VideoPlayer';
import VideoTrimModal from '@/components/mas/VideoTrimModal';
import { Room, RoomEvent, Track, RemoteTrack, RemoteTrackPublication } from 'livekit-client';
import { getSiteOrigin } from '@/lib/site';

const LIVEKIT_URL = 'wss://moc-tv-bfhwa7x3.livekit.cloud';
const SQUEEZE_BACK_WIDTH = '30%';
const SQUEEZE_BACK_VIDEO_WIDTH = '70%';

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

interface QueueVideo {
  id: string;
  source: 'stream' | 'upload';
  source_id: string;
  title: string;
  description?: string;
  thumbnail_url?: string;
  playback_url: string;
  ended_at?: string;
}

interface PlaybackVideo {
  id: string;
  title: string;
  description?: string;
  thumbnail_url?: string;
  playback_url: string;
}

const EmbedStreamPlayer: React.FC = () => {
  const { streamId } = useParams<{ streamId: string }>();
  const [stream, setStream] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewerCount, setViewerCount] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [volume, setVolume] = useState(80);
  const [showControls, setShowControls] = useState(true);
  const [channelAds, setChannelAds] = useState<ChannelAd[]>([]);
  const [activeChannelAd, setActiveChannelAd] = useState<ChannelAd | null>(null);
  const [channelAdTimer, setChannelAdTimer] = useState(0);
  const [showChannelAd, setShowChannelAd] = useState(false);
  const [squeezeBack, setSqueezeBack] = useState(false);
  const [queueVideos, setQueueVideos] = useState<QueueVideo[]>([]);
  const [activeQueueVideo, setActiveQueueVideo] = useState<QueueVideo | null>(null);
  const [hasVideoTrack, setHasVideoTrack] = useState(false);
  const [showReconnectAction, setShowReconnectAction] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [autoReconnectCount, setAutoReconnectCount] = useState(0);
  const [trimTarget, setTrimTarget] = useState<PlaybackVideo | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<Room | null>(null);
  const controlsTimer = useRef<any>(null);
  const channelAdIndexRef = useRef(0);
  const channelAdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRefreshIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const connectedStreamIdRef = useRef<string | null>(null);
  const endedPlayback = stream?.status !== 'live' && stream?.recording_url
    ? {
        id: `ended-${stream.id}`,
        title: stream.title,
        description: stream.description,
        thumbnail_url: stream.thumbnail_url,
        playback_url: stream.recording_url,
      }
    : null;
  const activePlayback: PlaybackVideo | null = activeQueueVideo
    ? {
        id: activeQueueVideo.id,
        title: activeQueueVideo.title,
        description: activeQueueVideo.description,
        thumbnail_url: activeQueueVideo.thumbnail_url,
        playback_url: activeQueueVideo.playback_url,
      }
    : endedPlayback;

  const handleStreamStatus = (nextStream: any) => {
    if (!nextStream) return;

    const nextStatus = nextStream.status;
    setViewerCount(nextStream.viewer_count || 0);
    setStream((prev: any) => ({ ...(prev || {}), ...nextStream }));

    if (nextStatus === 'live' && !activeQueueVideo) {
      const isAlreadyConnectedToStream = !!roomRef.current && connectedStreamIdRef.current === nextStream.id;
      if (!isAlreadyConnectedToStream) {
        connectToRoom(nextStream.id);
      }
      return;
    }

    if (nextStatus !== 'live') {
      if (roomRef.current) {
        roomRef.current.disconnect();
        roomRef.current = null;
      }
      connectedStreamIdRef.current = null;
      setHasVideoTrack(false);
      setShowChannelAd(false);
      setSqueezeBack(false);
    }
  };

  useEffect(() => {
    if (!streamId) return;

    let unmounted = false;

    const fetchStream = async () => {
      const { data, error: err } = await supabase
        .from('streams')
        .select('*')
        .eq('id', streamId)
        .single();

      if (unmounted) return;

      if (err || !data) {
        setError('Stream not found');
        setLoading(false);
        return;
      }

      setError('');
      setStream(data);
      setViewerCount(data.viewer_count || 0);
      setLoading(false);

      if (data.channel_id) {
        fetchChannelAds(data.channel_id);
        fetchQueueVideos(data.channel_id, data.id);
      }

      handleStreamStatus(data);
    };

    fetchStream();

    // Fallback refresh so stream appears/disappears without manual page refresh.
    streamRefreshIntervalRef.current = setInterval(fetchStream, 12000);

    // Real-time viewer count
    const sub = supabase.channel(`embed-stream-${streamId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'streams', filter: `id=eq.${streamId}` },
        (payload: any) => {
          handleStreamStatus(payload.new);
        })
      .subscribe();

    return () => {
      unmounted = true;
      supabase.removeChannel(sub);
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
  }, [streamId, activeQueueVideo]);

  useEffect(() => {
    if (!stream?.id) return;
    trackStreamView(stream.id, 'embed-stream-player:stream', true).catch(() => {});
  }, [stream?.id]);

  useEffect(() => {
    if (!activeQueueVideo?.id) return;
    if (activeQueueVideo.source === 'stream') {
      trackStreamView(activeQueueVideo.source_id, 'embed-stream-player:queue-stream', true).catch(() => {});
      return;
    }
    trackVideoView(activeQueueVideo.source_id, 'embed-stream-player:queue-upload', true).catch(() => {});
  }, [activeQueueVideo?.id, activeQueueVideo?.source, activeQueueVideo?.source_id]);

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
      }
    } catch (err) {
      console.warn('[EmbedStreamPlayer] Failed to fetch channel ads:', err);
    }
  };

  const fetchQueueVideos = async (channelId: string, currentStreamId: string) => {
    try {
      const [{ data: streamRows }, { data: uploadRows }] = await Promise.all([
        supabase
          .from('streams')
          .select('id,title,description,thumbnail_url,recording_url,ended_at,start_time')
          .eq('channel_id', channelId)
          .neq('id', currentStreamId)
          .not('recording_url', 'is', null)
          .order('ended_at', { ascending: false })
          .order('start_time', { ascending: false })
          .limit(12),
        supabase
          .from('channel_videos')
          .select('id,title,description,thumbnail_url,video_url,created_at')
          .eq('channel_id', channelId)
          .order('created_at', { ascending: false })
          .limit(12),
      ]);

      const replayStreams: QueueVideo[] = (streamRows || [])
        .filter((s: any) => !!s.recording_url)
        .map((s: any) => ({
          id: `stream-${s.id}`,
          source: 'stream',
          source_id: s.id,
          title: s.title,
          description: s.description,
          thumbnail_url: s.thumbnail_url,
          playback_url: s.recording_url,
          ended_at: s.ended_at || s.start_time,
        }));

      const uploads: QueueVideo[] = (uploadRows || [])
        .filter((v: any) => !!v.video_url)
        .map((v: any) => ({
          id: `upload-${v.id}`,
          source: 'upload',
          source_id: v.id,
          title: v.title,
          description: v.description,
          thumbnail_url: v.thumbnail_url,
          playback_url: v.video_url,
          ended_at: v.created_at,
        }));

      const merged = [...replayStreams, ...uploads]
        .sort((a, b) => new Date(b.ended_at || 0).getTime() - new Date(a.ended_at || 0).getTime())
        .slice(0, 16);

      setQueueVideos(merged);
    } catch (err) {
      console.warn('[EmbedStreamPlayer] Failed to fetch queue videos:', err);
    }
  };

  useEffect(() => {
    if (!stream || stream.status === 'live' || !!endedPlayback || !!activeQueueVideo || queueVideos.length === 0) {
      return;
    }

    // If live ended and there is no direct stream recording URL, auto-fallback to first playable queue item.
    setActiveQueueVideo(queueVideos[0]);
    setHasVideoTrack(true);
  }, [stream, endedPlayback, activeQueueVideo, queueVideos]);

  useEffect(() => {
    if (channelAds.length === 0) return;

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
  }, [channelAds]);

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

  const handleChannelAdClick = async () => {
    if (!activeChannelAd?.ad_link) return;
    window.open(activeChannelAd.ad_link, '_blank');
    try {
      await supabase.from('ad_listings').update({ clicks: (activeChannelAd.clicks || 0) + 1 }).eq('id', activeChannelAd.id);
    } catch {
      // Best-effort click tracking.
    }
  };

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

  const connectToRoom = async (sid: string) => {
    try {
      setIsReconnecting(true);
      setHasVideoTrack(false);
      const tokenData = await getLiveKitToken({
        roomName: `stream-${sid}`,
        identity: `embed-viewer-${Date.now()}`,
        name: 'Embed Viewer',
        role: 'viewer',
        metadata: { streamId: sid, role: 'viewer' },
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
        setStream((prev: any) => (prev ? { ...prev, status: 'offline' } : prev));
        connectedStreamIdRef.current = null;
        setHasVideoTrack(false);
      });

      await room.connect(tokenData.url || LIVEKIT_URL, tokenData.token);
      connectedStreamIdRef.current = sid;

      room.remoteParticipants.forEach((participant) => {
        participant.trackPublications.forEach((publication) => {
          if (publication.track) {
            attachRemoteTrack(publication.track as RemoteTrack);
          }
        });
      });
    } catch (err) {
      console.error('Failed to connect to stream:', err);
    } finally {
      setIsReconnecting(false);
    }
  };

  useEffect(() => {
    setAutoReconnectCount(0);
    setShowReconnectAction(false);
  }, [stream?.id]);

  useEffect(() => {
    if (!stream || stream.status !== 'live' || !!activeQueueVideo || hasVideoTrack) {
      setShowReconnectAction(false);
      return;
    }

    const showReconnectTimer = setTimeout(() => {
      setShowReconnectAction(true);
    }, 9000);

    const autoRetryTimer = autoReconnectCount < 1
      ? setTimeout(() => {
          setAutoReconnectCount((prev) => prev + 1);
          connectToRoom(stream.id);
        }, 7000)
      : null;

    return () => {
      clearTimeout(showReconnectTimer);
      if (autoRetryTimer) clearTimeout(autoRetryTimer);
    };
  }, [stream, activeQueueVideo, hasVideoTrack, autoReconnectCount]);

  const handleReconnect = async () => {
    if (!stream || stream.status !== 'live') return;
    await connectToRoom(stream.id);
  };

  const playQueueVideo = async (video: QueueVideo) => {
    if (!video.playback_url) return;

    if (roomRef.current) {
      roomRef.current.disconnect();
      roomRef.current = null;
    }
    connectedStreamIdRef.current = null;

    setActiveQueueVideo(video);
    setShowChannelAd(false);
    setSqueezeBack(false);
    setHasVideoTrack(true);
    setIsPlaying(true);
  };

  const switchBackToLive = async () => {
    if (!stream || stream.status !== 'live') return;

    setActiveQueueVideo(null);
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.src = '';
      videoRef.current.load();
    }
    await connectToRoom(stream.id);
  };

  const togglePlay = () => {
    if (videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play();
        setIsPlaying(true);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !videoRef.current.muted;
      setIsMuted(!isMuted);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val / 100;
      setIsMuted(val === 0);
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
    if (controlsTimer.current) clearTimeout(controlsTimer.current);
    controlsTimer.current = setTimeout(() => setShowControls(false), 3000);
  };

  const origin = getSiteOrigin();

  if (loading) {
    return (
      <div className="w-full h-screen bg-gray-950 flex items-center justify-center">
        <div className="w-10 h-10 border-3 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !stream) {
    return (
      <div className="w-full h-screen bg-gray-950 flex flex-col items-center justify-center text-white">
        <svg className="w-16 h-16 text-gray-600 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
        </svg>
        <p className="text-gray-400 text-lg">Stream not available</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full min-h-screen bg-gray-950 flex flex-col"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setShowControls(false)}
    >
      {/* ── Unified player card: video + overlays + controls + metadata ── */}
      <div className="w-full bg-gray-900 border-b border-white/10 overflow-hidden flex-shrink-0">

        {/* Video area */}
        <div className="relative w-full bg-black overflow-hidden" style={{ aspectRatio: '16 / 9', minHeight: '300px', maxHeight: '60vh' }}>
          <div
            className="h-full transition-all duration-500 ease-out"
            style={{ width: squeezeBack ? SQUEEZE_BACK_VIDEO_WIDTH : '100%' }}
          >
            {activePlayback ? (
              <VideoPlayer
                src={activePlayback.playback_url}
                title={activePlayback.title}
                poster={activePlayback.thumbnail_url || undefined}
                autoPlay
                className="w-full h-full"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                poster={stream.thumbnail_url || undefined}
                className="w-full h-full bg-black object-contain"
                onClick={togglePlay}
              />
            )}
          </div>

          {/* Ad overlays */}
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

          {/* Waiting overlay */}
          {stream.status === 'live' && !activeQueueVideo && !hasVideoTrack && (
            <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center z-20">
              <div className="w-10 h-10 border-3 border-purple-500 border-t-transparent rounded-full animate-spin mb-4" />
              <p className="text-white text-lg font-semibold">Waiting for video feed...</p>
              <p className="text-gray-400 text-sm mt-1">The stream is live, connecting to camera...</p>
              {showReconnectAction && (
                <button
                  onClick={handleReconnect}
                  disabled={isReconnecting}
                  className="mt-4 px-4 py-2 rounded-lg bg-purple-600 text-white text-sm font-semibold hover:bg-purple-500 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {isReconnecting ? 'Reconnecting...' : 'Reconnect'}
                </button>
              )}
            </div>
          )}

          {/* Stream ended overlay */}
          {stream.status === 'ended' && !activePlayback && (
            <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center z-20">
              <svg className="w-16 h-16 text-gray-500 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 9.563C9 9.252 9.252 9 9.563 9h4.874c.311 0 .563.252.563.563v4.874c0 .311-.252.563-.563.563H9.564A.562.562 0 019 14.437V9.564z" />
              </svg>
              <p className="text-white text-xl font-bold mb-2">Stream Ended</p>
              <a href={origin} target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:text-purple-300 text-sm">Watch more on Vindi Stream</a>
            </div>
          )}

          {/* Top badge + viewer count */}
          {!activePlayback && (
            <div className={`absolute top-0 left-0 right-0 p-3 flex items-center justify-between z-10 transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0'}`}>
            <div className="flex items-center gap-2">
              {stream.status === 'live' ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600/90 backdrop-blur-sm">
                  <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                  <span className="text-xs font-bold text-white tracking-wide">LIVE</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-700/90 backdrop-blur-sm">
                  <span className="w-1.5 h-1.5 bg-gray-300 rounded-full" />
                  <span className="text-xs font-bold text-white tracking-wide">OFFLINE</span>
                </div>
              )}
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm">
                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                <span className="text-xs font-medium text-white">{viewerCount.toLocaleString()}</span>
              </div>
            </div>
            </div>
          )}

          {/* Bottom controls */}
          {!activePlayback && (
            <div className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3 z-10 transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0'}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button onClick={togglePlay} className="w-9 h-9 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center hover:bg-white/20 transition-colors">
                  {isPlaying ? (
                    <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24"><path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" /></svg>
                  ) : (
                    <svg className="w-4 h-4 text-white ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
                  )}
                </button>
                <button onClick={toggleMute} className="w-7 h-7 rounded-full flex items-center justify-center text-white/80 hover:text-white transition-colors">
                  {isMuted || volume === 0 ? (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" /></svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg>
                  )}
                </button>
                <input type="range" min="0" max="100" value={isMuted ? 0 : volume} onChange={handleVolumeChange} className="w-16 h-1 accent-purple-500 cursor-pointer" />
              </div>
              <div className="flex items-center gap-2">
                <a href={origin} target="_blank" rel="noopener noreferrer" className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600/80 backdrop-blur-sm text-white text-xs font-semibold hover:bg-purple-500 transition-colors">
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                  Vindi Stream
                </a>
                <button onClick={toggleFullscreen} className="w-9 h-9 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center hover:bg-white/20 transition-colors">
                  {isFullscreen ? (
                    <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" /></svg>
                  ) : (
                    <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" /></svg>
                  )}
                </button>
              </div>
            </div>
            </div>
          )}
        </div>

        {/* Stream metadata — same card, below the video */}
        <div className="px-4 sm:px-5 py-4 border-t border-white/10">
          <div className="flex flex-col gap-2">
            <h2 className="text-base sm:text-lg font-bold text-white leading-tight">{activePlayback?.title || stream.title}</h2>
            {(activePlayback?.description || stream.description) && (
              <p className="text-sm text-gray-400">{activePlayback?.description || stream.description}</p>
            )}
            {activePlayback?.playback_url && (
              <div>
                <button
                  onClick={() => setTrimTarget(activePlayback)}
                  className="px-3 py-1.5 rounded-lg bg-gray-800 text-cyan-400 text-xs font-semibold hover:bg-gray-700 transition-colors"
                >
                  Trim This Video
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-300 mt-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                {activeQueueVideo ? 'Replay' : `${viewerCount.toLocaleString()} watching`}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                {new Date(activeQueueVideo?.ended_at || stream.start_time).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Up Next / Queue ── */}
      <div className="flex-1 px-4 sm:px-6 py-4 sm:py-5 border-t border-white/10 overflow-y-auto">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="text-sm sm:text-base font-semibold text-white">Up Next</h2>
          {activeQueueVideo && stream.status === 'live' && (
            <button
              onClick={switchBackToLive}
              className="px-3 py-1.5 rounded-lg bg-purple-600/80 text-white text-xs font-semibold hover:bg-purple-500 transition-colors"
            >
              Return To Live
            </button>
          )}
        </div>

        {queueVideos.length === 0 ? (
          <p className="text-xs sm:text-sm text-gray-400">No queued replays available yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {queueVideos.map((video) => (
              <button
                key={video.id}
                onClick={() => playQueueVideo(video)}
                className={`text-left rounded-xl overflow-hidden border transition-all duration-200 ${activeQueueVideo?.id === video.id ? 'border-purple-400 bg-purple-500/10' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'}`}
              >
                <div className="aspect-video bg-black/60">
                  {video.thumbnail_url ? (
                    <img src={video.thumbnail_url} alt={video.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-gray-800 to-gray-900" />
                  )}
                </div>
                <div className="p-3">
                  <p className="text-xs sm:text-sm font-semibold text-white line-clamp-2">{video.title}</p>
                  {video.description && <p className="text-[11px] text-gray-400 mt-1 line-clamp-2">{video.description}</p>}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!video.playback_url) return;
                      setTrimTarget({
                        id: video.id,
                        title: video.title,
                        description: video.description,
                        thumbnail_url: video.thumbnail_url,
                        playback_url: video.playback_url,
                      });
                    }}
                    disabled={!video.playback_url}
                    className="mt-2 px-2.5 py-1 rounded-md bg-gray-800 text-cyan-400 text-[11px] font-semibold hover:bg-gray-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                  >
                    Trim
                  </button>
                  <p className="text-[10px] text-gray-500 mt-2">{video.source === 'stream' ? 'Recorded stream' : 'Uploaded video'}</p>
                </div>
              </button>
            ))}
          </div>
        )}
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

export default EmbedStreamPlayer;
