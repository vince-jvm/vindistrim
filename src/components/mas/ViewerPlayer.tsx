import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { useNetwork } from '@/hooks/useNetwork';
import { supabase } from '@/lib/supabase';
import { trackStreamView } from '@/lib/view-tracking';
import {
  Play, Pause, Maximize, Minimize, Volume2, VolumeX, Settings,
  MessageSquare, Send, Eye, Clock, Zap, Share2,
  Heart, X, Wifi, ArrowLeft, MapPin, Camera,
  Monitor, Smartphone, Tv, Radio, Loader2, VideoOff, Signal, Scissors,
  BookOpen, ExternalLink, SkipBack, SkipForward, RotateCcw, Square

} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { getSiteOrigin } from '@/lib/site';
import { ScoreboardOverlay, BannerOverlay, LogoOverlay } from '@/components/mas/StreamOverlays';
import { BibleVerseOverlay } from '@/components/mas/BibleOverlay';
import { ViewerPeerManager } from '@/lib/webrtc';
import LiveChat from '@/components/mas/LiveChat';
import ClipCreator from '@/components/mas/ClipCreator';
import VideoPlayer from '@/components/mas/VideoPlayer';
import VideoTrimModal from '@/components/mas/VideoTrimModal';

const qualityOptions = ['Auto', '1080p', '720p', '480p', '360p'] as const;
const RTMP_HLS_BASE = (import.meta.env.VITE_RTMP_HLS_BASE || 'https://139.162.128.115/hls').replace(/\/+$/, '');
type ViewerVideoQuality = (typeof qualityOptions)[number];

interface RtmpHlsController {
  destroy: () => void;
  startLoad: () => void;
  recoverMediaError: () => void;
  loadSource: (source: string) => void;
  attachMedia: (media: HTMLMediaElement) => void;
  levels: Array<{ height: number }>;
  currentLevel: number;
  on: (event: string, callback: (...args: unknown[]) => void) => void;
}

interface RtmpHlsConstructor {
  new (options: {
    enableWorker: boolean;
    lowLatencyMode: boolean;
    liveSyncDurationCount: number;
    maxBufferLength: number;
    backBufferLength: number;
    capLevelToPlayerSize: boolean;
    startLevel: number;
  }): RtmpHlsController;
  isSupported: () => boolean;
  Events: { MANIFEST_PARSED: string; ERROR: string };
}

function getHlsLevelForQuality(hls: RtmpHlsController, quality: ViewerVideoQuality): number | null {
  if (quality === 'Auto') return -1;
  if (hls.levels.length === 0) return null;

  const targetHeight = Number.parseInt(quality, 10);
  const levelsAtOrBelowTarget = hls.levels
    .map((level, index) => ({ index, height: level.height }))
    .filter((level) => level.height <= targetHeight)
    .sort((a, b) => b.height - a.height);

  if (levelsAtOrBelowTarget.length > 0) return levelsAtOrBelowTarget[0].index;

  return hls.levels.reduce(
    (lowest, level, index, levels) => level.height < levels[lowest].height ? index : lowest,
    0,
  );
}

interface StreamData {
  id: string;
  title: string;
  status: string;
  sport_type: string;
  camera_type: string;
  rtmp_stream_key?: string | null;
  viewer_count: number;
  venue: string | null;
  description: string | null;
  start_time: string;
  channel_id: string | null;
  user_id?: string | null;
  recording_url?: string | null;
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
  is_active: boolean;
  impressions: number;
  clicks: number;
  schedule_type?: string;
  schedule_times?: any;
}


interface DbAd {
  id: string;
  sponsor_name: string;
  ad_title: string;
  ad_text: string;
  image_url: string;
  cta_url: string;
  cta_text: string;
  background_color: string;
  trigger_events: string[];
  duration: number;
}


const ViewerPlayer: React.FC = () => {
  const {
    events, viewerCount,
    activeStreamId, setActiveStreamId, setCurrentView,
    liveMediaStream, liveStreamId, isStreaming, overlaySettings, setOverlaySettings
  } = useAppContext();

  const { user } = useAuth();
  const { network, preferences, preferencesReady } = useNetwork();
  const useReducedVideoQuality = preferences.dataSaver || network.mode === 'slow' || network.mode === 'unstable';
  const shouldAutoplay = preferencesReady && preferences.autoplayVideo && !useReducedVideoQuality;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(80);
  const volumeRef = useRef(80);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showChat, setShowChat] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1024);
  const [quality, setQuality] = useState<ViewerVideoQuality>('Auto');
  const [showQuality, setShowQuality] = useState(false);
  const qualityRef = useRef<ViewerVideoQuality>('Auto');
  const [showAd, setShowAd] = useState(false);
  const [adTimer, setAdTimer] = useState(0);
  const [adDuration, setAdDuration] = useState(15);
  const [currentDbAd, setCurrentDbAd] = useState<DbAd | null>(null);
  const [liked, setLiked] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const playerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastEventIdRef = useRef<string | null>(null);

  // WebRTC viewer state
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
    const [rtmpHlsError, setRtmpHlsError] = useState<string | null>(null);
  const [rtmpHlsAttempt, setRtmpHlsAttempt] = useState(0);
    const rtmpHlsRef = useRef<RtmpHlsController | null>(null);
  const [webrtcState, setWebrtcState] = useState<string>('new');
  const [webrtcError, setWebrtcError] = useState<string | null>(null);
  const [livekitViewerCount, setLivekitViewerCount] = useState(0);
  const viewerPeerRef = useRef<ViewerPeerManager | null>(null);
  const shouldAutoplayRef = useRef(shouldAutoplay);
  shouldAutoplayRef.current = shouldAutoplay;

  useEffect(() => {
    const preferredQuality = preferences.videoQuality;
    const resolvedQuality = useReducedVideoQuality
      && (preferredQuality === 'Auto' || Number.parseInt(preferredQuality, 10) > 480)
      ? '480p'
      : preferredQuality;
    qualityRef.current = resolvedQuality;
    setQuality(resolvedQuality);
    viewerPeerRef.current?.setVideoQuality(resolvedQuality);
  }, [preferences.videoQuality, useReducedVideoQuality]);

  // Stream data from DB
  const [streamData, setStreamData] = useState<StreamData | null>(null);
  const [loadingStream, setLoadingStream] = useState(false);
  const [otherLiveStreams, setOtherLiveStreams] = useState<StreamData[]>([]);
  const [elapsed, setElapsed] = useState('');
  const [replayUrl, setReplayUrl] = useState<string | null>(null);
  const [showTrimModal, setShowTrimModal] = useState(false);

  // ─── Channel Ad Overlay State ─────────────────────────────────────────
  const [channelAds, setChannelAds] = useState<ChannelAd[]>([]);
  const [activeChannelAd, setActiveChannelAd] = useState<ChannelAd | null>(null);
  const [channelAdTimer, setChannelAdTimer] = useState(0);
  const [showChannelAd, setShowChannelAd] = useState(false);
  const [squeezeBack, setSqueezeBack] = useState(false);
  const channelAdIndexRef = useRef(0);
  const channelAdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const getViewerSessionId = useCallback(() => {
    const key = 'viewer_session_id_v1';
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const generated = `viewer_session_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(key, generated);
    return generated;
  }, []);


  const isOwnStream = !!(isStreaming && liveMediaStream && activeStreamId && liveStreamId && activeStreamId === liveStreamId);
  const hasLiveVideoTracks = !!(liveMediaStream && liveMediaStream.active && liveMediaStream.getVideoTracks().length > 0);
  const showLiveVideo = isOwnStream && hasLiveVideoTracks;
  const hasRemoteStream = !!(remoteStream && remoteStream.active && remoteStream.getVideoTracks().length > 0);
  const showRemoteVideo = !isOwnStream && hasRemoteStream && webrtcState === 'connected';

  const isChurchStream = (streamData?.sport_type || '').toLowerCase() === 'church';
  const replayPending = !!streamData && streamData.status !== 'live' && !replayUrl && !streamData.rtmp_stream_key;
  const isReplayMode = !!replayUrl;
  const isRtmpStream = streamData?.camera_type === 'external' && !!streamData.rtmp_stream_key;
  const rtmpHlsUrl = isRtmpStream && streamData?.rtmp_stream_key
    ? `${RTMP_HLS_BASE}/live/${encodeURIComponent(streamData.rtmp_stream_key)}.m3u8`
    : null;
  const showRtmpHls = !isOwnStream && !isReplayMode && isRtmpStream && streamData?.status === 'live' && !!rtmpHlsUrl;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldAutoplay) return;
    if (!(showLiveVideo || showRemoteVideo || showRtmpHls) || !video.paused) return;
    void video.play()
      .then(() => setVideoReady(true))
      .catch(() => {
        video.muted = true;
        void video.play().then(() => setVideoReady(true)).catch(() => {});
      });
  }, [shouldAutoplay, showLiveVideo, showRemoteVideo, showRtmpHls]);

  // WebRTC VIEWER CONNECTION
  useEffect(() => {
      if (!activeStreamId || isOwnStream || isRtmpStream) return;
    let isStale = false;
    setWebrtcState('connecting');
    setWebrtcError(null);
    setRemoteStream(null);
    setVideoReady(false);

    const manager = new ViewerPeerManager(activeStreamId, {
      onRemoteStream: (stream) => {
        if (isStale) return;
        setRemoteStream(stream);
        setWebrtcState('connected');
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.muted = false;
          if (shouldAutoplayRef.current) videoRef.current.play()
            .then(() => setVideoReady(true))
            .catch(() => {
              if (videoRef.current) {
                videoRef.current.muted = true;
                videoRef.current.play().then(() => setVideoReady(true)).catch(() => {});
              }
            });
        }
        toast({ title: 'Connected via WebRTC', description: 'Receiving live video feed from broadcaster.' });
      },
      onConnectionStateChange: (state) => {
        if (isStale) return;
        setWebrtcState(state);
      },
      onError: (error) => {
        if (isStale) return;
        if (/abort handler called|aborted|aborterror/i.test(error)) {
          return;
        }
        setWebrtcError(error);
      },
      onViewerCountChange: (count) => {
        if (isStale) return;
        setLivekitViewerCount(Math.max(0, count));
      },
    });

    manager.setVideoQuality(qualityRef.current);
    viewerPeerRef.current = manager;
    manager.connect().catch((err) => {
      if (isStale) return;
      const msg = err?.message || 'Failed to establish WebRTC connection';
      if (/abort handler called|aborted|aborterror/i.test(msg)) {
        return;
      }
      setWebrtcError(msg);
      setWebrtcState('failed');
      console.error('[ViewerPlayer] Connection failed:', msg);
    });

    return () => {
      isStale = true;
      manager.disconnect();
      viewerPeerRef.current = null;
      setRemoteStream(null);
      setLivekitViewerCount(0);
      setWebrtcState('new');
      setWebrtcError(null);
    };
  }, [activeStreamId, isOwnStream, isRtmpStream]);

  useEffect(() => {
    const video = videoRef.current;
    if (!showRtmpHls || !video || !rtmpHlsUrl) return;
    let cancelled = false;
    let networkRetryCount = 0;
    let mediaRecoveryCount = 0;
    let networkRetryTimer: ReturnType<typeof setTimeout> | null = null;
    setVideoReady(false);
    setRtmpHlsError(null);

    const playWithAudioFallback = async () => {
      if (!shouldAutoplay) return;
      video.volume = volumeRef.current / 100;
      video.muted = false;
      try {
        await video.play();
        if (!cancelled) setIsMuted(false);
      } catch {
        if (cancelled) return;
        video.muted = true;
        setIsMuted(true);
        try {
          await video.play();
        } catch (error) {
          if (!cancelled) setRtmpHlsError(error instanceof Error ? error.message : 'Could not start HLS playback.');
        }
      }
    };

    const attachHls = async () => {
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = rtmpHlsUrl;
        video.load();
        await playWithAudioFallback();
        return;
      }
      const browserWindow = window as Window & { Hls?: RtmpHlsConstructor };
      if (!browserWindow.Hls) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.7/dist/hls.min.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('HLS playback library failed to load.'));
          document.head.appendChild(script);
        });
      }
      if (cancelled) return;
      const Hls = browserWindow.Hls;
      if (!Hls?.isSupported()) throw new Error('This browser cannot play the RTMP HLS stream.');
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        liveSyncDurationCount: 3,
        maxBufferLength: 30,
        backBufferLength: 30,
        capLevelToPlayerSize: false,
        startLevel: -1,
      });
      rtmpHlsRef.current = hls;
      hls.loadSource(rtmpHlsUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (cancelled) return;
        const selectedLevel = getHlsLevelForQuality(hls, qualityRef.current);
        if (selectedLevel !== null) hls.currentLevel = selectedLevel;
        void playWithAudioFallback();
      });
      hls.on(Hls.Events.ERROR, (_event: unknown, rawData: unknown) => {
        const data = rawData as { fatal?: boolean; details?: string; type?: string; response?: { code?: number } };
        if (data.fatal && !cancelled) {
          if (data.type === 'networkError') {
            if (networkRetryCount < 3) {
              networkRetryCount += 1;
              networkRetryTimer = setTimeout(() => hls.startLoad(), networkRetryCount * 1000);
              return;
            }
            const status = data.response?.code ? ` (HTTP ${data.response.code})` : '';
            setRtmpHlsError(`The HLS playlist or media segments could not be loaded${status}. Verify the encoder is connected and the server is producing HLS output, then retry.`);
            return;
          }
          if (data.type === 'mediaError' && mediaRecoveryCount < 2) {
            mediaRecoveryCount += 1;
            hls.recoverMediaError();
            return;
          }
          const reason = data.details || data.type;
          setRtmpHlsError(reason ? `HLS playback failed: ${reason}. Confirm the encoder outputs H.264 video and AAC audio.` : 'The RTMP HLS playlist is not reachable yet.');
        }
      });
    };

    void attachHls().catch((error) => {
      if (!cancelled) setRtmpHlsError(error instanceof Error ? error.message : 'RTMP playback failed.');
    });
    return () => {
      cancelled = true;
      if (networkRetryTimer) clearTimeout(networkRetryTimer);
      rtmpHlsRef.current?.destroy();
      rtmpHlsRef.current = null;
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [rtmpHlsUrl, showRtmpHls, rtmpHlsAttempt, quality, shouldAutoplay]);

  // ─── AI-triggered ad display from DB — direct table query ───
  useEffect(() => {
    if (events.length === 0) return;
    const latestEvent = events[0];
    if (latestEvent.id === lastEventIdRef.current) return;
    lastEventIdRef.current = latestEvent.id;

    // Fetch matching ad from DB for this event type — direct query
    const fetchAdForEvent = async () => {
      try {
        const { data, error } = await supabase
          .from('advertisements')
          .select('*')
          .eq('is_active', true)
          .order('priority', { ascending: false })
          .limit(10);

        if (error) throw error;
        if (!data || data.length === 0) return;

        // Find an ad that matches the event type
        const matchingAd = data.find((ad: any) =>
          (ad.trigger_events || []).includes(latestEvent.event_type) ||
          (ad.trigger_events || []).includes('any')
        );

        if (matchingAd) {
          setCurrentDbAd(matchingAd);
          const dur = matchingAd.duration || 15;
          setAdDuration(dur);
          setAdTimer(dur);
          setShowAd(true);

          // Record impression
          await supabase
            .from('advertisements')
            .update({ impressions: (matchingAd.impressions || 0) + 1 })
            .eq('id', matchingAd.id);
        }
      } catch (err) {
        console.warn('[AdTrigger] Failed to fetch ad:', err);
      }
    };
    fetchAdForEvent();
  }, [events, activeStreamId]);


  // Attach live media stream
  const attachStream = useCallback(() => {
    if (!videoRef.current || !liveMediaStream) return;
    try {
      if (videoRef.current.srcObject !== liveMediaStream) videoRef.current.srcObject = liveMediaStream;
      videoRef.current.muted = true;
      if (!shouldAutoplay) return;
      videoRef.current.play().then(() => setVideoReady(true)).catch(() => {
        if (videoRef.current) { videoRef.current.muted = true; videoRef.current.play().then(() => setVideoReady(true)).catch(() => {}); }
      });
    } catch (err) { console.error('Error attaching stream:', err); }
  }, [liveMediaStream, shouldAutoplay]);

  useEffect(() => {
    if (showLiveVideo) { const timer = setTimeout(attachStream, 100); return () => clearTimeout(timer); }
  }, [showLiveVideo, attachStream, activeStreamId]);

  useEffect(() => {
    if (showLiveVideo && videoRef.current && liveMediaStream) attachStream();
  }, [showLiveVideo, liveMediaStream, attachStream]);

  useEffect(() => {
    if (!showLiveVideo) return;
    const checkInterval = setInterval(() => {
      if (videoRef.current && liveMediaStream && (!videoRef.current.srcObject || (shouldAutoplay && videoRef.current.paused))) attachStream();
    }, 2000);
    return () => clearInterval(checkInterval);
  }, [showLiveVideo, liveMediaStream, attachStream, shouldAutoplay]);

  // Fetch stream data + real-time viewer count subscription
  useEffect(() => {
    if (!activeStreamId || activeStreamId.startsWith('local_')) return;
    setLoadingStream(true);
    setStreamData(null);
    void Promise.resolve(
      supabase.from('streams').select('*').eq('id', activeStreamId).single().then(({ data }) => {
        if (data) setStreamData(data);
      }),
    ).finally(() => setLoadingStream(false));

    // Register as viewer
    const viewerId = getViewerSessionId();
    supabase.from('stream_viewers').delete().eq('stream_id', activeStreamId).eq('viewer_id', viewerId).then(() => {});
    supabase.from('stream_viewers').insert({ stream_id: activeStreamId, viewer_id: viewerId }).then(() => {});
    trackStreamView(activeStreamId, 'viewer-player', false).catch(() => {});

    // Real-time subscription to stream updates (viewer_count changes)
    const channel = supabase
      .channel(`stream-viewer-${activeStreamId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'streams',
        filter: `id=eq.${activeStreamId}`,
      }, (payload) => {
        const updated = payload.new as any;
        setStreamData(prev => prev ? { ...prev, ...updated } : updated);
        if (updated?.status && updated.status !== 'live') {
          setShowChannelAd(false);
          setSqueezeBack(false);
          setRemoteStream(null);
          setWebrtcState('new');
          setWebrtcError(null);
          
          if (updated?.recording_url) {
            setReplayUrl(updated.recording_url);
            toast({ title: 'Stream Ended', description: 'Replay is available. Now playing recording.' });
          } else if (updated?.rtmp_stream_key) {
            setActiveStreamId(null);
            setCurrentView('channels');
            toast({ title: 'Stream Ended', description: 'This RTMP stream does not have a replay recording.' });
          } else {
            toast({ title: 'Saving replay', description: 'The stream is being saved to Supabase. Playback will start here when it is ready.' });
          }
        }
      })
      .subscribe();

    // Cleanup: remove viewer and unsubscribe
    return () => {
      supabase.from('stream_viewers').delete().eq('stream_id', activeStreamId).eq('viewer_id', viewerId).then(() => {});
      supabase.removeChannel(channel);
    };
  }, [activeStreamId, setActiveStreamId, setCurrentView, getViewerSessionId]);

  // Overlay fallback: poll DB so viewers still receive overlays even if realtime channel delivery is delayed.
  useEffect(() => {
    if (!activeStreamId || activeStreamId.startsWith('local_')) return;

    const syncOverlayFromDb = async () => {
      try {
        const { data } = await supabase
          .from('stream_overlays')
          .select('overlay_settings')
          .eq('stream_id', activeStreamId)
          .maybeSingle();

        const settings = data?.overlay_settings as any;
        if (settings?.scoreboard && settings?.banner && settings?.logo && settings?.bible) {
          setOverlaySettings(settings);
        }
      } catch {
        // Best-effort fallback; ignore transient polling failures.
      }
    };

    syncOverlayFromDb();
    const interval = setInterval(syncOverlayFromDb, 2000);
    return () => clearInterval(interval);
  }, [activeStreamId, setOverlaySettings]);

  useEffect(() => {
    const fetchOtherLiveStreams = () => {
      supabase.from('streams').select('*').eq('status', 'live').neq('id', activeStreamId || '').order('viewer_count', { ascending: false }).limit(6)
        .then(({ data }) => setOtherLiveStreams(data || []));
    };

    fetchOtherLiveStreams();
    const interval = setInterval(fetchOtherLiveStreams, 10000);
    return () => clearInterval(interval);
  }, [activeStreamId]);

  useEffect(() => {
    const updateReplayUrl = async () => {
      // If stream is live, no replay URL
      if (streamData?.status === 'live') {
        setReplayUrl(null);
        return;
      }

      if (streamData?.status && streamData.status !== 'live') {
        const nextReplayUrl = streamData.recording_url || null;
        if (nextReplayUrl) {
          setReplayUrl(nextReplayUrl);
        }
      }
    };

    updateReplayUrl();
  }, [streamData]);

  useEffect(() => {
    const startTime = streamData?.start_time;
    if (!startTime) return;
    const update = () => {
      const diff = Date.now() - new Date(startTime).getTime();
      const minutes = Math.floor(diff / 60000);
      const hours = Math.floor(minutes / 60);
      setElapsed(hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`);
    };
    update();
    const interval = setInterval(update, 30000);
    return () => clearInterval(interval);
  }, [streamData?.start_time]);

  // ─── Channel Ad System: Fetch & Rotate ────────────────────────────────
  useEffect(() => {
    const channelId = streamData?.channel_id;
    if (!channelId) return;
    const fetchChannelAds = async () => {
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
          setChannelAds(data);
          channelAdIndexRef.current = 0;
        }
      } catch (err) { console.warn('[ChannelAds] fetch error:', err); }
    };
    fetchChannelAds();
    return () => {
      if (channelAdIntervalRef.current) clearInterval(channelAdIntervalRef.current);
    };
  }, [streamData?.channel_id]);

  // Show channel ads on rotation — respects schedule_type settings
  useEffect(() => {
    if (channelAds.length === 0) return;

    // Separate ads by schedule type
    const alwaysAds = channelAds.filter(a => !a.schedule_type || a.schedule_type === 'always');
    const intervalAds = channelAds.filter(a => a.schedule_type === 'interval');
    const allAutoAds = [...alwaysAds, ...intervalAds];

    if (allAutoAds.length === 0) return;

    const showNextAd = () => {
      if (showAd) return; // Don't overlap with AI-triggered ads
      const ad = allAutoAds[channelAdIndexRef.current % allAutoAds.length];
      setActiveChannelAd(ad);
      setChannelAdTimer(ad.duration_seconds || 15);
      setShowChannelAd(true);
      setSqueezeBack(ad.display_mode === 'squeeze-back');
      // Record impression
      supabase.from('ad_listings').update({ impressions: ((ad as any).impressions || 0) + 1 }).eq('id', ad.id).then(() => {});
      channelAdIndexRef.current++;
    };

    // Determine interval: use the shortest interval ad's setting, or default
    const getIntervalMs = () => {
      if (intervalAds.length > 0) {
        const minInterval = Math.min(...intervalAds.map(a => (a as any).schedule_times?.interval_minutes || 10));
        return minInterval * 60 * 1000;
      }
      // For 'always' ads, show every 90 seconds
      return 90000;
    };

    const intervalMs = getIntervalMs();
    // Show first ad after 10 seconds
    const initialDelay = setTimeout(showNextAd, 10000);
    const interval = setInterval(showNextAd, intervalMs);
    channelAdIntervalRef.current = interval;
    return () => { clearTimeout(initialDelay); clearInterval(interval); };
  }, [channelAds, showAd]);


  // Channel ad countdown
  useEffect(() => {
    if (!showChannelAd || channelAdTimer <= 0) return;
    const interval = setInterval(() => {
      setChannelAdTimer(prev => {
        if (prev <= 1) { setShowChannelAd(false); setSqueezeBack(false); return 0; }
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
    } catch {}
  };

  // Ad countdown (AI-triggered ads)
  useEffect(() => {
    if (!showAd || adTimer <= 0) return;
    const interval = setInterval(() => {
      setAdTimer(prev => { if (prev <= 1) { setShowAd(false); return 0; } return prev - 1; });
    }, 1000);
    return () => clearInterval(interval);
  }, [showAd, adTimer]);


  useEffect(() => {
    const video = videoRef.current as (HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }) | null;
    const syncFullscreenState = () => {
      setIsFullscreen(Boolean(document.fullscreenElement || video?.webkitDisplayingFullscreen));
    };

    document.addEventListener('fullscreenchange', syncFullscreenState);
    video?.addEventListener('webkitbeginfullscreen', syncFullscreenState);
    video?.addEventListener('webkitendfullscreen', syncFullscreenState);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreenState);
      video?.removeEventListener('webkitbeginfullscreen', syncFullscreenState);
      video?.removeEventListener('webkitendfullscreen', syncFullscreenState);
    };
  }, [isReplayMode]);

  const toggleFullscreen = async () => {
    const player = playerRef.current;
    const video = videoRef.current as (HTMLVideoElement & {
      webkitDisplayingFullscreen?: boolean;
      webkitEnterFullscreen?: () => void;
      webkitExitFullscreen?: () => void;
    }) | null;
    if (!player) return;

    if (document.fullscreenElement) {
      await document.exitFullscreen?.();
      return;
    }
    if (video?.webkitDisplayingFullscreen) {
      video.webkitExitFullscreen?.();
      return;
    }

    try {
      if (player.requestFullscreen) {
        await player.requestFullscreen();
      } else if (video?.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      }
    } catch {
      video?.webkitEnterFullscreen?.();
    }
  };

  const handleAdClick = async () => {
    if (currentDbAd?.cta_url) {
      window.open(currentDbAd.cta_url, '_blank');
      // Record click — direct table update
      try {
        await supabase
          .from('advertisements')
          .update({ clicks: ((currentDbAd as any).clicks || 0) + 1 })
          .eq('id', currentDbAd.id);
      } catch {}
    }
  };


  const handleShare = async (platform: string) => {
    if (!activeStreamId) {
      toast({ title: 'Unable to share', description: 'No video is currently selected.', variant: 'destructive' });
      setShowShare(false);
      return;
    }

    const url = `${getSiteOrigin()}/watch/${encodeURIComponent(activeStreamId)}`;
    const title = streamData?.title || 'Watch this video on Vindistream';
    const text = `Watch ${title} on Vindistream`;

    try {
      if (platform === 'Copy Link') {
        await navigator.clipboard.writeText(url);
        toast({ title: 'Link copied', description: 'Video link copied to clipboard.' });
      } else {
        const shareUrl = platform === 'Twitter'
          ? `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`
          : platform === 'Facebook'
            ? `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`
            : `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
        window.open(shareUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (error) {
      console.error('Unable to share video:', error);
      toast({ title: 'Share failed', description: 'Could not create or copy the video link.', variant: 'destructive' });
    } finally {
      setShowShare(false);
    }
  };
  const handleSwitchStream = (stream: StreamData) => { setActiveStreamId(stream.id); setVideoReady(false); };
  const handleTogglePlay = () => {
    if (videoRef.current && (showLiveVideo || showRemoteVideo || showRtmpHls)) { if (isPlaying) videoRef.current.pause(); else videoRef.current.play().catch(() => {}); }
    setIsPlaying(!isPlaying);
  };
  const handleSeek = (event: React.MouseEvent<HTMLDivElement>) => {
    const video = videoRef.current;
    if (!video) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));

    if (Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = ratio * video.duration;
      return;
    }

    if (video.seekable && video.seekable.length > 0) {
      const start = video.seekable.start(0);
      const end = video.seekable.end(0);
      video.currentTime = start + ratio * (end - start);
    }
  };

  const seekBy = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    const target = video.currentTime + seconds;
    if (Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = Math.max(0, Math.min(video.duration, target));
    } else if (video.seekable && video.seekable.length > 0) {
      const start = video.seekable.start(0);
      const end = video.seekable.end(0);
      video.currentTime = Math.max(start, Math.min(end, target));
    }
  };

  const handleStopPlayback = () => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    if (Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = 0;
    }
    setIsPlaying(false);
  };

  const handleReplay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = 0;
    }
    video.play().catch(() => {});
    setIsPlaying(true);
  };

  const handlePlaybackRateChange = () => {
    const rates = [0.5, 1, 1.25, 1.5, 2];
    const currentIdx = rates.indexOf(playbackRate);
    const next = rates[(currentIdx + 1) % rates.length];
    setPlaybackRate(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };
  const handleToggleMute = () => { if (videoRef.current) videoRef.current.muted = !isMuted; setIsMuted(!isMuted); };
  const handleVolumeChange = (val: number) => { volumeRef.current = val; setVolume(val); setIsMuted(val === 0); if (videoRef.current) { videoRef.current.volume = val / 100; videoRef.current.muted = val === 0; } };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTimeUpdate = () => {
      setCurrentTime(video.currentTime || 0);
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
      setIsPlaying(!video.paused);
    };

    const onLoadedMetadata = () => {
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
    };

    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('loadedmetadata', onLoadedMetadata);
    video.addEventListener('durationchange', onLoadedMetadata);
    video.addEventListener('play', onTimeUpdate);
    video.addEventListener('pause', onTimeUpdate);

    return () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
      video.removeEventListener('durationchange', onLoadedMetadata);
      video.removeEventListener('play', onTimeUpdate);
      video.removeEventListener('pause', onTimeUpdate);
    };
  }, [activeStreamId, showLiveVideo, showRemoteVideo]);

  const displayCurrentTime = Number.isFinite(currentTime) ? currentTime : 0;
  const displayDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progressPercent = displayDuration > 0 ? Math.min(100, (displayCurrentTime / displayDuration) * 100) : 0;
  const formatPlayerTime = (seconds: number) => {
    const safe = Math.max(0, Math.floor(seconds));
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const displayTitle = streamData?.title || 'Live Stream';
  const displayViewers = Math.max(streamData?.viewer_count ?? 0, viewerCount ?? 0, livekitViewerCount);
  const displayVenue = streamData?.venue || '';
  const displaySport = streamData?.sport_type || 'football';

  const getTeams = (title: string) => {
    const matchPart = title.includes(': ') ? title.split(': ')[1] : title;
    const teams = matchPart.split(' vs ');
    return teams.length === 2 ? teams : [title, ''];
  };
  const [teamA, teamB] = getTeams(displayTitle);
  const leagueName = displayTitle.includes(': ') ? displayTitle.split(': ')[0] : displaySport;

  // Event label for ad overlay
  const latestEventLabel = events.length > 0
    ? events[0].event_type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
    : 'Event';

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-8 px-4 lg:px-6">
      <div className="max-w-[1920px] mx-auto">
        <button onClick={() => setCurrentView('channels')} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-4 transition-colors group">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Back to TV Channels

        </button>

        {loadingStream && !isOwnStream && (
          <div className="flex items-center justify-center py-24"><Loader2 className="w-8 h-8 text-cyan-400 animate-spin" /></div>
        )}

        {(!loadingStream || isOwnStream) && (
          <div className="flex flex-col lg:flex-row gap-6">
            {/* Main Player */}
            <div className="flex-1 space-y-4">
              <div ref={playerRef} className="relative rounded-2xl overflow-hidden bg-black border border-gray-800/50 group">
                <div className="relative aspect-video bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900">
                  {isReplayMode ? (
                    <VideoPlayer
                      src={replayUrl || ''}
                      title={`${displayTitle} (Replay)`}
                      autoPlay={shouldAutoplay}
                      className="absolute inset-0 w-full h-full z-[3]"
                    />
                  ) : (
                    <video ref={videoRef} autoPlay={shouldAutoplay} playsInline muted={isMuted}
                      className={`absolute inset-0 w-full h-full object-cover z-[1] transition-opacity duration-300 ${(showLiveVideo && videoReady) || showRemoteVideo || (showRtmpHls && videoReady) ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                      onPlaying={() => setVideoReady(true)} onLoadedData={() => setVideoReady(true)}
                      onError={(event) => {
                        if (showRtmpHls) {
                          setRtmpHlsError(event.currentTarget.error?.message || 'The HLS stream could not be decoded. Check the encoder video format and retry.');
                        }
                      }} />
                  )}

                  {!isReplayMode && showLiveVideo && !videoReady && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center z-[2]">
                      <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mb-3" /><p className="text-sm text-gray-400">Loading your live stream...</p>
                    </div>
                  )}

                  {!isReplayMode && showRtmpHls && !videoReady && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center z-[2] bg-gray-900/80">
                      {rtmpHlsError ? <><p className="max-w-sm px-4 text-center text-sm text-gray-300">{rtmpHlsError}</p><button onClick={() => { setRtmpHlsError(null); setRtmpHlsAttempt((attempt) => attempt + 1); }} className="mt-3 px-4 py-2 text-xs font-medium text-white bg-cyan-700 hover:bg-cyan-600">Retry HLS</button></> : <><Loader2 className="w-9 h-9 text-cyan-400 animate-spin mb-3" /><p className="text-sm text-gray-300">Connecting to RTMP stream...</p></>}
                    </div>
                  )}

                  {!isReplayMode && !isRtmpStream && !isOwnStream && activeStreamId && webrtcState === 'connecting' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center z-[2] bg-gray-900/80">
                      <Signal className="w-12 h-12 text-cyan-400 animate-pulse mb-4" />
                      <p className="text-sm font-medium text-white mb-1">Connecting via LiveKit SFU...</p>
                      <p className="text-xs text-gray-400">Establishing secure connection to broadcast server</p>
                    </div>
                  )}

                  {!isReplayMode && !isRtmpStream && !isOwnStream && webrtcError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center z-[2] bg-gray-900/80">
                      <VideoOff className="w-12 h-12 text-red-400 mb-4" />
                      <p className="text-sm font-medium text-white mb-1">Connection Failed</p>
                      <p className="text-xs text-gray-400 text-center max-w-xs mb-4">{webrtcError}</p>
                      <button
                        onClick={() => {
                          if (!activeStreamId) return;
                          setWebrtcError(null);
                          setWebrtcState('new');
                          setRemoteStream(null);
                          // Briefly clear to re-trigger the connection effect
                          const id = activeStreamId;
                          setActiveStreamId(null);
                          setTimeout(() => setActiveStreamId(id), 100);
                        }}
                        className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium rounded-lg transition-colors"
                      >
                        Retry Connection
                      </button>
                    </div>
                  )}

                  {replayPending && (
                    <div className="absolute inset-0 z-[3] flex flex-col items-center justify-center bg-gray-950/90 p-6 text-center">
                      <Loader2 className="mb-3 h-9 w-9 animate-spin text-cyan-400" />
                      <p className="text-sm font-medium text-white">Saving this stream replay to Supabase</p>
                      <p className="mt-1 text-xs text-gray-400">Playback will start automatically when the upload finishes.</p>
                      <button
                        onClick={() => { setActiveStreamId(null); setCurrentView('channels'); }}
                        className="mt-4 rounded-lg bg-gray-800 px-3 py-2 text-xs text-gray-300 hover:bg-gray-700"
                      >
                        Back to channels
                      </button>
                    </div>
                  )}

                  {/* Removed "LiveKit SFU Connected" banner - was taking up screen space on mobile */}


                  {/* Placeholder when no video */}
                  {!isReplayMode && !showLiveVideo && !showRemoteVideo && !showRtmpHls && (

                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="absolute inset-0 overflow-hidden">
                        <div className={`absolute inset-0 ${isChurchStream ? 'bg-gradient-to-br from-amber-950 via-gray-900 to-amber-950' : 'bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900'}`} />
                        {!isChurchStream && (
                          <div className="absolute inset-0 opacity-10">
                            <div className="absolute top-1/2 left-0 right-0 h-px bg-white/30" />
                            <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/30" />
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-32 border border-white/20 rounded-full" />
                          </div>
                        )}
                        {isChurchStream && (
                          <div className="absolute inset-0 opacity-5">
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48">
                              <svg viewBox="0 0 100 100" className="w-full h-full text-amber-300" fill="currentColor">
                                <rect x="42" y="10" width="16" height="80" rx="2" />
                                <rect x="20" y="32" width="60" height="16" rx="2" />
                              </svg>
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="relative text-center space-y-4 z-10">
                        {isChurchStream ? (
                          <div className="space-y-3">
                            <div className="w-20 h-20 mx-auto rounded-full bg-amber-500/20 border border-amber-500/30 flex items-center justify-center">
                              <BookOpen className="w-10 h-10 text-amber-400" />
                            </div>
                            <div className="text-3xl sm:text-4xl font-bold text-white">{displayTitle}</div>
                            {displayVenue && <div className="text-sm text-amber-400/80 flex items-center justify-center gap-1.5"><MapPin className="w-4 h-4" />{displayVenue}</div>}
                            <div className="text-sm text-gray-500">Church Service Live Stream</div>
                          </div>
                        ) : teamB ? (
                          <div className="flex items-center justify-center gap-8">
                            <div className="text-right"><div className="text-3xl sm:text-5xl font-bold text-white">{teamA}</div><div className="text-sm text-gray-400 mt-1">Home</div></div>
                            <div className="px-6 py-3 rounded-xl bg-gray-800/80 border border-gray-700/50"><div className="text-4xl sm:text-6xl font-bold text-white tracking-wider">VS</div><div className="text-center text-sm text-red-400 font-medium mt-1"><span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />LIVE</span></div></div>
                            <div className="text-left"><div className="text-3xl sm:text-5xl font-bold text-white">{teamB}</div><div className="text-sm text-gray-400 mt-1">Away</div></div>
                          </div>
                        ) : (
                          <div className="text-3xl sm:text-5xl font-bold text-white">{displayTitle}</div>
                        )}
                        {!isChurchStream && <div className="text-sm text-gray-500">{leagueName}{displayVenue ? ` — ${displayVenue}` : ''}</div>}
                      </div>
                    </div>
                  )}

                  {!isReplayMode && <ScoreboardOverlay />}
                  {!isReplayMode && <BannerOverlay />}
                  {!isReplayMode && <LogoOverlay />}
                  {!isReplayMode && (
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
                  )}

                  {!isReplayMode && isOwnStream && !overlaySettings.scoreboard.enabled && (
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 rounded-full bg-cyan-500/20 border border-cyan-500/40 backdrop-blur-sm">
                      <Camera className="w-4 h-4 text-cyan-400" /><span className="text-xs font-semibold text-cyan-400">Your Live Stream</span>
                    </div>
                  )}

                  {/* LIVE badge + Venue + Viewers */}
                  {!isReplayMode && !overlaySettings.scoreboard.enabled && (
                    <div className="absolute top-4 left-4 flex items-center gap-2 z-10">
                      <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg backdrop-blur-sm ${isChurchStream ? 'bg-amber-500/90' : 'bg-red-500/90'}`}>
                        <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                        <span className="text-xs font-bold text-white">LIVE</span>
                      </div>
                      {displayVenue && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/60 backdrop-blur-sm">
                          <MapPin className="w-3.5 h-3.5 text-white/80" />
                          <span className="text-xs text-white font-medium">{displayVenue}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/60 backdrop-blur-sm">
                        <Eye className="w-3.5 h-3.5 text-white" />
                        <span className="text-xs text-white">{displayViewers.toLocaleString()}</span>
                      </div>
                    </div>
                  )}

                  {/* ─── Ad Overlay (from DB) ─── */}
                  {!isReplayMode && showAd && currentDbAd && (
                    <div className="absolute inset-0 bg-black/85 flex items-center justify-center z-30 animate-fadeIn">
                      <div className="text-center space-y-5 max-w-lg px-6">
                        {/* Event label */}
                        <div className="flex items-center justify-center gap-3 mb-2">
                          <div className="h-px flex-1 bg-gradient-to-r from-transparent to-yellow-500/50" />
                          <div className="px-4 py-1.5 rounded-full bg-yellow-500/20 border border-yellow-500/40">
                            <span className="text-sm font-bold text-yellow-400 tracking-wider uppercase">{latestEventLabel}</span>
                          </div>
                          <div className="h-px flex-1 bg-gradient-to-l from-transparent to-yellow-500/50" />
                        </div>

                        {/* Ad content */}
                        <div className={`w-40 h-40 mx-auto rounded-3xl bg-gradient-to-br ${currentDbAd.background_color || 'from-cyan-500 to-blue-600'} flex items-center justify-center shadow-2xl overflow-hidden`}>
                          {currentDbAd.image_url ? (
                            <img src={currentDbAd.image_url} alt={currentDbAd.sponsor_name} className="w-full h-full object-cover"
                              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                          ) : (
                            <span className="text-3xl font-black text-white tracking-wider">{currentDbAd.sponsor_name}</span>
                          )}
                        </div>

                        <div>
                          <p className="text-white text-xl font-bold">{currentDbAd.ad_title || currentDbAd.sponsor_name}</p>
                          {currentDbAd.ad_text && <p className="text-gray-400 text-sm mt-1">{currentDbAd.ad_text}</p>}
                          <p className="text-gray-500 text-xs mt-1">Sponsored by {currentDbAd.sponsor_name}</p>
                        </div>

                        {/* Progress bar */}
                        <div className="flex items-center justify-center gap-3">
                          <div className="h-1.5 w-48 rounded-full bg-gray-700 overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-1000 ease-linear rounded-full"
                              style={{ width: `${((adDuration - adTimer) / adDuration) * 100}%` }} />
                          </div>
                          <span className="text-xs text-gray-400 font-mono w-8">{adTimer}s</span>
                        </div>

                        {/* CTA + Skip */}
                        <div className="flex items-center justify-center gap-3">
                          {currentDbAd.cta_url && (
                            <button onClick={handleAdClick}
                              className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all flex items-center gap-2">
                              {currentDbAd.cta_text || 'Learn More'} <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {adTimer <= Math.max(5, Math.floor(adDuration * 0.3)) && (
                            <button onClick={() => setShowAd(false)}
                              className="px-6 py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/20 transition-colors border border-white/10">
                              Skip Ad
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ─── Channel Ad Overlays (from ad_listings) ─── */}
                  {!isReplayMode && showChannelAd && activeChannelAd && !showAd && (
                    <>
                      {/* OVERLAY MODE */}
                      {activeChannelAd.display_mode === 'overlay' && (
                        <div className="absolute inset-x-4 top-1/3 z-25 animate-in fade-in slide-in-from-top-2 duration-500 cursor-pointer" onClick={handleChannelAdClick}>
                          <div className="p-3 rounded-xl bg-black/60 backdrop-blur-md border border-white/10">
                            <div className="flex items-center gap-3">
                              {activeChannelAd.ad_image_url && <img src={activeChannelAd.ad_image_url} alt="" className="w-14 h-14 rounded-lg object-cover flex-shrink-0" />}
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-bold text-white truncate">{activeChannelAd.ad_title}</p>
                                {activeChannelAd.ad_description && <p className="text-xs text-gray-300 truncate">{activeChannelAd.ad_description}</p>}
                                <p className="text-[10px] text-gray-500 mt-0.5">Sponsored by {activeChannelAd.advertiser_name}</p>
                              </div>
                              <div className="flex flex-col items-end gap-1 flex-shrink-0">
                                <span className="text-[10px] text-gray-400 font-mono">{channelAdTimer}s</span>
                                <button onClick={(e) => { e.stopPropagation(); setShowChannelAd(false); setSqueezeBack(false); }} className="p-1 text-gray-400 hover:text-white"><X className="w-3.5 h-3.5" /></button>
                              </div>
                            </div>
                            <div className="h-0.5 mt-2 rounded-full bg-gray-700 overflow-hidden">
                              <div className="h-full bg-orange-400 transition-all duration-1000" style={{ width: `${((activeChannelAd.duration_seconds - channelAdTimer) / activeChannelAd.duration_seconds) * 100}%` }} />
                            </div>
                          </div>
                        </div>
                      )}
                      {/* SQUEEZE-BACK MODE — LEFT SIDE, adaptive width */}
                      {activeChannelAd.display_mode === 'squeeze-back' && (
                        <div className="absolute left-0 top-0 bottom-0 w-[30%] sm:w-[28%] md:w-[25%] lg:w-[22%] min-w-[140px] max-w-[280px] z-25 animate-in slide-in-from-left duration-500 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-3 sm:p-4 cursor-pointer border-r border-white/10" onClick={handleChannelAdClick}>
                          {activeChannelAd.ad_image_url && <img src={activeChannelAd.ad_image_url} alt="" className="w-full max-h-24 sm:max-h-32 rounded-xl object-cover mb-3" />}
                          <p className="text-xs sm:text-sm font-bold text-white text-center leading-tight">{activeChannelAd.ad_title}</p>
                          {activeChannelAd.ad_description && <p className="text-[10px] sm:text-xs text-gray-400 text-center mt-1 line-clamp-2">{activeChannelAd.ad_description}</p>}
                          <p className="text-[9px] sm:text-[10px] text-gray-500 mt-2">Sponsored</p>
                          {activeChannelAd.ad_link && <span className="mt-2 px-2 sm:px-3 py-1 rounded-lg bg-orange-500/20 text-orange-400 text-[9px] sm:text-[10px] font-semibold">Learn More</span>}
                          <div className="absolute top-2 left-2 flex items-center gap-2">
                            <span className="text-[9px] sm:text-[10px] text-gray-500 font-mono">{channelAdTimer}s</span>
                            <button onClick={(e) => { e.stopPropagation(); setShowChannelAd(false); setSqueezeBack(false); }} className="p-1 text-gray-500 hover:text-white"><X className="w-3 h-3" /></button>
                          </div>
                          {/* Progress bar at bottom */}
                          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gray-700 overflow-hidden">
                            <div className="h-full bg-orange-400 transition-all duration-1000" style={{ width: `${((activeChannelAd.duration_seconds - channelAdTimer) / activeChannelAd.duration_seconds) * 100}%` }} />
                          </div>
                        </div>
                      )}
                      {/* BOTTOM-SCREEN MODE */}
                      {activeChannelAd.display_mode === 'bottom-screen' && (
                        <div className="absolute bottom-12 inset-x-0 z-25 animate-in slide-in-from-bottom duration-500 cursor-pointer" onClick={handleChannelAdClick}>
                          <div className="mx-2 p-2.5 rounded-xl bg-black/80 backdrop-blur-md border border-white/10">
                            <div className="flex items-center gap-3">
                              {activeChannelAd.ad_image_url && <img src={activeChannelAd.ad_image_url} alt="" className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />}
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-bold text-white truncate">{activeChannelAd.ad_title}</p>
                                <p className="text-[10px] text-gray-400 truncate">{activeChannelAd.advertiser_name} · Sponsored</p>
                              </div>
                              {activeChannelAd.ad_link && <span className="px-2.5 py-1 rounded-lg bg-orange-500 text-white text-[10px] font-bold flex-shrink-0">Visit</span>}
                              <button onClick={(e) => { e.stopPropagation(); setShowChannelAd(false); setSqueezeBack(false); }} className="p-1 text-gray-500 hover:text-white flex-shrink-0"><X className="w-3.5 h-3.5" /></button>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}


                  {/* Player Controls */}

                  {!isReplayMode && (
                  <div className="absolute bottom-0 left-0 right-0 p-3 sm:p-4 bg-gradient-to-t from-black/90 via-black/50 to-transparent opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-300 z-20">
                    <div className="mb-3">
                      <div className="h-1 w-full rounded-full bg-white/20 cursor-pointer" onClick={handleSeek}>
                        <div className="h-full rounded-full bg-red-500 relative" style={{ width: `${progressPercent}%` }}>
                          <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-red-500 rounded-full shadow-lg" />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <button onClick={handleTogglePlay} className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer">{isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}</button>
                        <button onClick={() => seekBy(-10)} className="hidden sm:inline-flex p-2 rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer" title="Back 10s"><SkipBack className="w-5 h-5" /></button>
                        <button onClick={() => seekBy(10)} className="hidden sm:inline-flex p-2 rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer" title="Forward 10s"><SkipForward className="w-5 h-5" /></button>
                        <button onClick={handleStopPlayback} className="hidden sm:inline-flex p-2 rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer" title="Stop"><Square className="w-4 h-4" /></button>
                        <button onClick={handleReplay} className="hidden sm:inline-flex p-2 rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer" title="Replay"><RotateCcw className="w-4 h-4" /></button>
                        <div className="flex items-center gap-2">
                          <button onClick={handleToggleMute} className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer">{isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}</button>
                          <input type="range" min={0} max={100} value={isMuted ? 0 : volume} onChange={(e) => handleVolumeChange(Number(e.target.value))} className="hidden sm:block w-20 accent-white h-1 cursor-pointer" />
                        </div>
                        <button onClick={handlePlaybackRateChange} className="hidden sm:inline-flex px-2 py-1 rounded text-xs text-gray-300 font-mono hover:bg-white/10 cursor-pointer">{playbackRate}x</button>
                        <span className="text-xs text-gray-300 font-mono">{formatPlayerTime(displayCurrentTime)} / {displayDuration > 0 ? formatPlayerTime(displayDuration) : 'LIVE'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="relative hidden sm:block">
                          <button onClick={() => setShowQuality(!showQuality)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-white text-xs hover:bg-white/10 transition-colors cursor-pointer"><Settings className="w-4 h-4" /> {quality}</button>
                          {showQuality && (
                            <div className="absolute bottom-full right-0 mb-2 bg-gray-900 border border-gray-700 rounded-lg overflow-hidden shadow-xl">
                              {(useReducedVideoQuality ? ['480p', '360p'] as const : qualityOptions).map(q => (<button key={q} onClick={() => {
                                qualityRef.current = q;
                                setQuality(q);
                                viewerPeerRef.current?.setVideoQuality(q);
                                const hls = rtmpHlsRef.current;
                                if (hls) {
                                  const level = getHlsLevelForQuality(hls, q);
                                  if (level !== null) hls.currentLevel = level;
                                }
                                setShowQuality(false);
                              }} className={`block w-full px-4 py-2 text-left text-sm transition-colors cursor-pointer ${quality === q ? 'bg-cyan-500/15 text-cyan-400' : 'text-gray-300 hover:bg-gray-800'}`}>{q}</button>))}
                            </div>
                          )}
                        </div>
                        <button onClick={toggleFullscreen} className="p-2 rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer" title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}>{isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}</button>
                      </div>
                    </div>
                  </div>
                  )}
                </div>
              </div>

              {/* Below Player */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    {isChurchStream && <BookOpen className="w-5 h-5 text-amber-400" />}
                    {displayTitle}
                  </h2>
                  <div className="flex flex-wrap items-center gap-4 mt-1 text-sm text-gray-400">
                    <span className="flex items-center gap-1"><Eye className="w-4 h-4" /> {isReplayMode ? 'Replay' : `${displayViewers.toLocaleString()} watching`}</span>
                    {elapsed && <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> Started {elapsed} ago</span>}
                    <span className="flex items-center gap-1"><Wifi className="w-4 h-4" /> {quality}</span>
                    {displayVenue && <span className="flex items-center gap-1"><MapPin className="w-4 h-4" /> {displayVenue}</span>}
                    <span className={`px-2 py-0.5 rounded text-xs font-medium capitalize ${isChurchStream ? 'bg-amber-500/15 text-amber-400' : 'bg-cyan-500/15 text-cyan-400'}`}>{displaySport}</span>
                    {isOwnStream && <span className="flex items-center gap-1 text-cyan-400"><Camera className="w-4 h-4" /> Your Stream</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => { setLiked(!liked); toast({ title: liked ? 'Removed from favorites' : 'Added to favorites' }); }}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg border transition-all ${liked ? 'bg-red-500/15 border-red-500/30 text-red-400' : 'bg-gray-800 border-gray-700 text-gray-400 hover:text-white'}`}>
                    <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} /> {liked ? 'Liked' : 'Like'}
                  </button>
                  {isReplayMode && replayUrl && (
                    <button
                      onClick={() => setShowTrimModal(true)}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-cyan-400 hover:text-cyan-300 transition-colors"
                    >
                      <Scissors className="w-4 h-4" /> Trim Video
                    </button>
                  )}
                  <div className="relative">
                    <button onClick={() => setShowShare(!showShare)} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-white transition-colors"><Share2 className="w-4 h-4" /> Share</button>
                    {showShare && (
                      <div className="absolute top-full right-0 mt-2 bg-gray-900 border border-gray-700 rounded-xl p-2 shadow-xl z-20 min-w-[160px]">
                        {['Twitter', 'Facebook', 'WhatsApp', 'Copy Link'].map(p => (<button key={p} onClick={() => void handleShare(p)} className="block w-full px-3 py-2 text-left text-sm text-gray-300 hover:bg-gray-800 rounded-lg transition-colors">{p}</button>))}
                      </div>
                    )}
                  </div>
                  <button onClick={() => setShowChat(!showChat)} className="lg:hidden flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-white transition-colors">
                    <MessageSquare className="w-4 h-4" /> Chat
                  </button>
                </div>
              </div>

              {/* Other Live Streams */}
              {otherLiveStreams.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">More Live Streams</h3>
                    <button onClick={() => setCurrentView('channels')} className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors">View All Channels</button>

                  </div>
                  <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {otherLiveStreams.slice(0, 3).map((stream) => {
                      const isChurch = stream.sport_type === 'church';
                      const matchPart = stream.title.includes(': ') ? stream.title.split(': ')[1] : stream.title;
                      const teams = matchPart.split(' vs ');
                      const startDiff = Date.now() - new Date(stream.start_time).getTime();
                      const mins = Math.floor(startDiff / 60000);
                      return (
                        <button key={stream.id} onClick={() => handleSwitchStream(stream)} className="text-left p-4 rounded-xl bg-gray-900/60 border border-gray-800/50 hover:border-cyan-500/30 transition-all group/card">
                          <div className={`aspect-video rounded-lg mb-3 flex items-center justify-center relative overflow-hidden ${isChurch ? 'bg-gradient-to-br from-amber-950 to-gray-900' : 'bg-gradient-to-br from-gray-800 to-gray-900'}`}>
                            {isChurch ? (
                              <div className="text-center">
                                <BookOpen className="w-8 h-8 text-amber-400/50 mx-auto mb-1" />
                                <span className="text-sm font-bold text-white">{stream.title}</span>
                              </div>
                            ) : teams.length === 2 ? (
                              <div className="text-center"><div className="text-xs text-gray-500 mb-1">{stream.sport_type}</div><div className="flex items-center gap-2"><span className="text-sm font-bold text-white">{teams[0]}</span><span className="text-xs text-gray-500">vs</span><span className="text-sm font-bold text-white">{teams[1]}</span></div></div>
                            ) : (<span className="text-sm font-bold text-white">{stream.title}</span>)}
                            <div className="absolute top-2 left-2 flex items-center gap-1">
                              <div className={`flex items-center gap-1 px-2 py-0.5 rounded ${isChurch ? 'bg-amber-500/90' : 'bg-red-500/90'}`}>
                                <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                                <span className="text-[10px] font-bold text-white">{mins}'</span>
                              </div>
                              {stream.venue && (
                                <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-black/60 backdrop-blur-sm">
                                  <MapPin className="w-2.5 h-2.5 text-white/70" />
                                  <span className="text-[10px] text-white/80 max-w-[80px] truncate">{stream.venue}</span>
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="text-sm font-medium text-white group-hover/card:text-cyan-400 transition-colors truncate">{stream.title}</div>
                          <div className="flex items-center justify-between mt-1">
                            <span className={`text-xs capitalize ${isChurch ? 'text-amber-400' : 'text-gray-500'}`}>{stream.sport_type}</span>
                            <span className="text-xs text-gray-500 flex items-center gap-1"><Eye className="w-3 h-3" />{(stream.viewer_count || 0).toLocaleString()}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Recent Events */}
              {!isChurchStream && (
                <div>
                  <h3 className="text-sm font-semibold text-gray-400 mb-3 uppercase tracking-wider">Match Events</h3>
                  <div className="flex gap-3 overflow-x-auto pb-2">
                    {events.slice(0, 6).map((event, i) => (
                      <div key={i} className={`flex-shrink-0 px-4 py-3 rounded-xl border ${event.event_type === 'goal' ? 'bg-emerald-500/10 border-emerald-500/20' : event.event_type === 'yellow_card' ? 'bg-yellow-500/10 border-yellow-500/20' : event.event_type === 'red_card' ? 'bg-red-500/10 border-red-500/20' : event.event_type === 'penalty' ? 'bg-orange-500/10 border-orange-500/20' : event.event_type === 'free_kick' ? 'bg-sky-500/10 border-sky-500/20' : 'bg-gray-800/50 border-gray-700/50'}`}>
                        <div className="text-xs font-bold text-gray-300">{event.minute}'</div>
                        <div className="text-sm font-medium text-white mt-0.5">{event.event_type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}</div>
                        <div className="text-xs text-gray-400">{event.team} {event.player_name && `- ${event.player_name}`}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Chat Sidebar */}
            {showChat && (
              <div className="fixed inset-x-0 top-16 bottom-0 z-40 bg-gray-950 lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:w-80 lg:flex-shrink-0">
                <div className="h-full lg:sticky lg:top-20 lg:h-[calc(100vh-6rem)]">
                  {activeStreamId ? (
                    <LiveChat
                      streamId={activeStreamId}
                      isBroadcaster={isOwnStream}
                      onClose={() => setShowChat(false)}
                      showCloseButton={true}
                      className="h-full rounded-none lg:rounded-2xl"
                    />
                  ) : (
                    <div className="h-full rounded-2xl bg-gray-900/80 border border-gray-800/50 flex items-center justify-center">
                      <p className="text-sm text-gray-500">No stream selected</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {isReplayMode && replayUrl && (
        <VideoTrimModal
          isOpen={showTrimModal}
          src={replayUrl}
          title={displayTitle}
          onClose={() => setShowTrimModal(false)}
        />
      )}
    </div>
  );
};

export default ViewerPlayer;
