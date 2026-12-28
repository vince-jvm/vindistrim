import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { toast } from '@/components/ui/use-toast';
import { BroadcasterPeerManager, WebRTCStats } from '@/lib/webrtc';
import { StreamRecorder, RecordingState } from '@/lib/recorder';
import { CameraSourceManager, CameraSource, CameraSourceType } from '@/lib/camera-manager';
import { supabase } from '@/lib/supabase';

export type ViewType =
  | 'home'
  | 'live-streams'
  | 'schedule'
  | 'highlights'
  | 'channels'
  | 'tv-channels'
  | 'recordings'
  | 'clips'
  | 'dashboard'
  | 'player-development'
  | 'events'
  | 'viewer'
  | 'analytics'
  | 'ads'
  | 'admin'
  | 'admin-dashboard'
  | 'admin-education'
  | 'admin-ad-usage'
  | 'admin-users'
  | 'admin-subscriptions'
  | 'admin-stores'
  | 'admin-channels'
  | 'admin-rooms'
  | 'admin-orders'
  | 'admin-payments'
  | 'admin-donations'
  | 'admin-billing'
  | 'admin-branding'
  | 'admin-security'
  | 'admin-privacy-policy'
  | 'music-maker'
  | 'ai-marketing'
  | 'ai-marketing-agent'
  | 'ai-seller-hunter'
  | 'previous-streams'
  | 'channel-viewer'
  | 'interactive-service'
  | 'tithes'
  | 'prayer-requests'
  | 'sermon-notes'
  | 'members'
  | 'do-list'
  | 'vision-board'
  | 'ad-manager'
  | 'estore'
  | 'give-online'
  | 'checkout'
  | 'store-admin'
  | 'my-orders'
  | 'stream-analytics'
  | 'notifications'
  | 'subscription'
  | 'my-channels'
  | 'ad-analytics'
  | 'account-settings'
  | 'store-office'
  | 'education-student'
  | 'education-teacher'
  | 'teacher-admin'
  | 'school-management'
  | 'admin-usage'
  | 'vindi-edu';











export interface GoLivePreFill {
  title?: string;
  description?: string;
  sportType?: string;
  venue?: string;
  scheduledStreamId?: string;
}

export interface LiveStreamRecordingMetadata {
  title?: string;
  description?: string;
  sport_type?: string;
  resolution?: string;
  venue?: string;
  channelId?: string;
}




export interface StreamEvent {
  id: string;
  event_type: string;
  team: string;
  player_name: string;
  minute: number;
  confidence: number;
  timestamp: string;
  ai_detected: boolean;
}

export interface Stream {
  id: string;
  title: string;
  status: 'live' | 'offline' | 'paused' | 'ended' | 'scheduled';
  viewer_count: number;
  camera_type: string;
  sport_type: string;
  start_time: string;
  venue?: string;
  description?: string;
  thumbnail_url?: string;
}

export interface Ad {
  id: string;
  sponsor_name: string;
  trigger_event: string;
  duration: number;
  impressions: number;
  clicks: number;
  revenue: number;
  is_active: boolean;
}

export interface ScoreboardSettings {
  enabled: boolean;
  teamA: string;
  teamB: string;
  scoreA: number;
  scoreB: number;
  matchTime: string;
  period: string;
  sport: string;
}

export interface BannerSettings {
  enabled: boolean;
  text: string;
  subtext: string;
  style: 'default' | 'breaking' | 'info' | 'sponsor' | 'scripture';
}


export interface LogoSettings {
  enabled: boolean;
  url: string;
  size: 'small' | 'medium' | 'large';
  opacity: number;
}

export interface BibleSettings {
  enabled: boolean;
  verseRef: string;
  verseText: string;
  version: string;
  copyright: string;
  theme: 'classic' | 'dark' | 'royal' | 'nature' | 'fire';
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  position: 'top' | 'center' | 'bottom';
}

export interface OverlaySettings {
  scoreboard: ScoreboardSettings;
  banner: BannerSettings;
  logo: LogoSettings;
  bible: BibleSettings;
}

interface AppContextType {
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  currentView: ViewType;
  setCurrentView: (view: ViewType) => void;
  isStreaming: boolean;
  setIsStreaming: (val: boolean) => void;
  viewerCount: number;
  setViewerCount: (val: number | ((prev: number) => number)) => void;
  events: StreamEvent[];
  addEvent: (event: StreamEvent) => void;
  selectedCamera: string;
  setSelectedCamera: (cam: string) => void;
  streamHealth: number;
  setStreamHealth: (val: number | ((prev: number) => number)) => void;
  chatMessages: { user: string; message: string; time: string }[];
  addChatMessage: (user: string, message: string) => void;
  showAuthModal: boolean;
  setShowAuthModal: (val: boolean) => void;
  activeStreamId: string | null;
  setActiveStreamId: (id: string | null) => void;
  showGoLiveModal: boolean;
  setShowGoLiveModal: (val: boolean) => void;
  // Live stream media
  liveMediaStream: MediaStream | null;
  setLiveMediaStream: (stream: MediaStream | null) => void;
  liveStreamId: string | null;
  setLiveStreamId: (id: string | null) => void;
  liveStreamMetadata: LiveStreamRecordingMetadata | null;
  setLiveStreamMetadata: (metadata: LiveStreamRecordingMetadata | null) => void;
  stopLiveStream: () => void;
  // Overlay settings
  overlaySettings: OverlaySettings;
  setOverlaySettings: (settings: OverlaySettings) => void;
  updateScoreboard: (updates: Partial<ScoreboardSettings>) => void;
  updateBanner: (updates: Partial<BannerSettings>) => void;
  updateLogo: (updates: Partial<LogoSettings>) => void;
  updateBible: (updates: Partial<BibleSettings>) => void;
  // WebRTC
  broadcasterPeerManager: React.MutableRefObject<BroadcasterPeerManager | null>;
  webrtcViewerCount: number;
  setWebrtcViewerCount: (val: number) => void;
  webrtcStats: WebRTCStats | null;
  setWebrtcStats: (stats: WebRTCStats | null) => void;
  startBroadcasting: (streamId: string, stream: MediaStream) => Promise<void>;
  stopBroadcasting: () => Promise<void>;
  // Recording
  recorderRef: React.MutableRefObject<StreamRecorder | null>;
  recordingState: RecordingState;
  startRecording: (metadata?: { title?: string; description?: string; sport_type?: string; resolution?: string; venue?: string; channelId?: string }) => Promise<void>;
  stopRecording: () => Promise<void>;
  pauseRecording: () => void;
  resumeRecording: () => void;
  // Multi-Camera
  cameraManagerRef: React.MutableRefObject<CameraSourceManager | null>;
  cameraSources: CameraSource[];
  activeSourceId: string | null;
  initCameraManager: (primaryStream: MediaStream, sourceType?: CameraSourceType) => void;
  switchCamera: (slotId: string) => void;
  connectCameraSource: (slotId: string, type: CameraSourceType, deviceId?: string) => Promise<void>;
  disconnectCameraSource: (slotId: string) => void;
  // Go Live Pre-fill (from scheduled streams)
  // Go Live Pre-fill (from scheduled streams)
  goLivePreFill: GoLivePreFill | null;
  setGoLivePreFill: (data: GoLivePreFill | null) => void;
  // Channel viewer
  activeChannelId: string | null;
  setActiveChannelId: (id: string | null) => void;
  activeChannelSlug: string | null;
  setActiveChannelSlug: (slug: string | null) => void;
  // Clip viewer
  activeClipId: string | null;
  setActiveClipId: (id: string | null) => void;
}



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

const defaultRecordingState: RecordingState = {
  isRecording: false,
  isPaused: false,
  recordingId: null,
  duration: 0,
  segmentCount: 0,
  totalSize: 0,
  status: 'idle',
  error: null,
  localFileId: null,
  localFileUrl: null,
  gdriveUrl: null,
  gdriveFileId: null,
};

const AppContext = createContext<AppContextType>({} as AppContextType);

export const useAppContext = () => useContext(AppContext);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentView, setCurrentView] = useState<ViewType>(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/vindi-edu')
      ? 'vindi-edu'
      : 'home'
  );
  const [isStreaming, setIsStreaming] = useState(false);
  const [viewerCount, setViewerCount] = useState(0);
  const [selectedCamera, setSelectedCamera] = useState('webcam');
  const [streamHealth, setStreamHealth] = useState(98);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [activeStreamId, setActiveStreamId] = useState<string | null>(null);
  const [showGoLiveModal, setShowGoLiveModal] = useState(false);
  const [liveMediaStream, setLiveMediaStreamState] = useState<MediaStream | null>(null);
  const [liveStreamId, setLiveStreamId] = useState<string | null>(null);
  const [liveStreamMetadata, setLiveStreamMetadata] = useState<LiveStreamRecordingMetadata | null>(null);
  const effectiveStreamId = activeStreamId || liveStreamId;
  const [overlaySettings, setOverlaySettings] = useState<OverlaySettings>(defaultOverlaySettings);
  const [webrtcViewerCount, setWebrtcViewerCount] = useState(0);
  const [webrtcStats, setWebrtcStats] = useState<WebRTCStats | null>(null);
  const broadcasterPeerManager = useRef<BroadcasterPeerManager | null>(null);
  const streamRealtimeChannelRef = useRef<any>(null);

  // Recording state
  const recorderRef = useRef<StreamRecorder | null>(null);
  const [recordingState, setRecordingState] = useState<RecordingState>(defaultRecordingState);

  // Multi-Camera state
  const cameraManagerRef = useRef<CameraSourceManager | null>(null);
  const [cameraSources, setCameraSources] = useState<CameraSource[]>([]);
  const [activeCameraSourceId, setActiveCameraSourceId] = useState<string | null>(null);

  // Go Live pre-fill state (from scheduled streams)
  // Go Live pre-fill state (from scheduled streams)
  const [goLivePreFill, setGoLivePreFill] = useState<GoLivePreFill | null>(null);

  // Channel viewer state
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [activeChannelSlug, setActiveChannelSlug] = useState<string | null>(null);
  // Clip viewer state
  const [activeClipId, setActiveClipId] = useState<string | null>(null);

  // Events start empty - populated by AI detection during live streams
  const [events, setEvents] = useState<StreamEvent[]>([]);
  // Chat messages start empty - populated in real-time
  const [chatMessages, setChatMessages] = useState<{ user: string; message: string; time: string }[]>([]);


  // ─── URL Parameter Handling ─────────────────────────────────────────────
  // Handle deep links: ?view=viewer&stream=xxx, ?view=interactive-service&room=xxx, /join/xxx
  useEffect(() => {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    const pathname = url.pathname;

    // Handle /join/{roomCode} paths
    const joinMatch = pathname.match(/^\/join\/([a-z0-9-]+)/i);
    if (joinMatch) {
      const roomCode = joinMatch[1];
      // Store room code in sessionStorage for InteractiveService to pick up
      sessionStorage.setItem('pending_join_room', roomCode);
      const roomTab = params.get('tab');
      if (roomTab === 'chat' || roomTab === 'prayers') {
        sessionStorage.setItem('pending_join_tab', roomTab);
      } else {
        sessionStorage.removeItem('pending_join_tab');
      }
      setCurrentView('interactive-service');
      // Clean URL
      window.history.replaceState({}, '', '/');
      return;
    }

    // Handle /channels/{slug} invite links to a TV channel
    const channelMatch = pathname.match(/^\/channels\/([^/]+)/i);
    if (channelMatch) {
      setActiveChannelId(null);
      setActiveChannelSlug(decodeURIComponent(channelMatch[1]));
      setCurrentView('channel-viewer');
      window.history.replaceState({}, '', '/');
      return;
    }

    // Handle ?view=xxx query params
    const viewParam = params.get('view');
    const streamParam = params.get('stream');
    const roomParam = params.get('room');
    const clipParam = params.get('clip');

    if (viewParam === 'viewer' && streamParam) {
      setActiveStreamId(streamParam);
      setCurrentView('viewer');
      window.history.replaceState({}, '', '/');
    } else if (viewParam === 'interactive-service' && roomParam) {
      sessionStorage.setItem('pending_join_room', roomParam);
      setCurrentView('interactive-service');
      window.history.replaceState({}, '', '/');
    } else if (clipParam) {
      setActiveClipId(clipParam);
      setCurrentView('clips');
      window.history.replaceState({}, '', '/');
    } else if (viewParam) {
      const validViews: ViewType[] = [
        'home', 'live-streams', 'schedule', 'highlights', 'channels', 'recordings', 'clips', 'dashboard',
        'events', 'viewer', 'analytics', 'ads', 'admin', 'previous-streams', 'channel-viewer',
        'interactive-service', 'tithes', 'prayer-requests', 'sermon-notes', 'members', 'do-list', 'vision-board',
        'ad-manager', 'estore', 'give-online', 'checkout', 'store-admin', 'my-orders', 'stream-analytics',
        'notifications', 'subscription', 'my-channels', 'ad-analytics', 'account-settings', 'store-office',
        'ai-marketing', 'ai-marketing-agent', 'ai-seller-hunter', 'admin-dashboard', 'admin-education', 'admin-ad-usage', 'admin-users', 'admin-donations', 'music-maker',
        'education-student', 'education-teacher', 'teacher-admin', 'school-management', 'admin-usage', 'vindi-edu',
      ];
      if (validViews.includes(viewParam as ViewType)) {
        setCurrentView(viewParam as ViewType);
        const remainingParams = new URLSearchParams(params);
        remainingParams.delete('view');
        const query = remainingParams.toString();
        window.history.replaceState({}, '', `${pathname}${query ? `?${query}` : ''}${url.hash}`);
      }
    }
  }, []); // Run once on mount

  // Subscribe to stream overlay/event updates for the current stream
  useEffect(() => {
    if (!effectiveStreamId) return;

    // Load initial overlay settings from database
    supabase
      .from('stream_overlays')
      .select('overlay_settings')
      .eq('stream_id', effectiveStreamId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!error && data?.overlay_settings) {
          setOverlaySettings(normalizeOverlaySettings(data.overlay_settings));
        }
      });

    // Subscribe to real-time overlay + event updates
    const channel = supabase.channel(`stream-${effectiveStreamId}`)
      .on('broadcast', { event: 'overlay-update' }, ({ payload }) => {
        setOverlaySettings(normalizeOverlaySettings(payload as Partial<OverlaySettings>));
      })
      .on('broadcast', { event: 'stream-event' }, ({ payload }) => {
        const event = payload as StreamEvent;
        setEvents(prev => {
          if (!event?.id || prev.some(e => e.id === event.id)) return prev;
          return [event, ...prev].slice(0, 200);
        });
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'stream_overlays',
        filter: `stream_id=eq.${effectiveStreamId}`,
      }, (payload) => {
        const row = payload.new as any;
        if (row?.overlay_settings) {
          setOverlaySettings(normalizeOverlaySettings(row.overlay_settings));
        }
      })
      .subscribe();

    streamRealtimeChannelRef.current = channel;

    return () => {
      streamRealtimeChannelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [effectiveStreamId]);

  const broadcastToStream = useCallback((event: string, payload: any) => {
    const channel = streamRealtimeChannelRef.current;
    if (!channel) return;
    Promise.resolve(channel.send({ type: 'broadcast', event, payload })).catch(() => {});
  }, []);

  const persistOverlaySettings = useCallback((settings: OverlaySettings) => {
    if (!effectiveStreamId) {
      broadcastToStream('overlay-update', settings);
      return;
    }

    (async () => {
      try {
        const { error } = await supabase
          .from('stream_overlays')
          .upsert({
            stream_id: effectiveStreamId,
            overlay_settings: settings,
            updated_at: new Date().toISOString(),
          });

        if (error) {
          console.warn('[OverlaySync] Failed to persist overlay settings:', error.message || error);
        }
      } catch (err: any) {
        console.warn('[OverlaySync] Failed to persist overlay settings:', err?.message || err);
      } finally {
        // Always broadcast, even if DB persistence fails (RLS/schema issues),
        // so connected viewers still receive live overlay changes.
        broadcastToStream('overlay-update', settings);
      }
    })();
  }, [effectiveStreamId, broadcastToStream]);

  const toggleSidebar = useCallback(() => setSidebarOpen(prev => !prev), []);


  const addEvent = useCallback((event: StreamEvent) => {
    setEvents(prev => [event, ...prev]);
    broadcastToStream('stream-event', event);
    toast({
      title: `Event Detected: ${event.event_type.replace('_', ' ').toUpperCase()}`,
      description: `${event.team} - ${event.player_name || 'N/A'} (${event.minute}')`,
    });
  }, [broadcastToStream]);

  const addChatMessage = useCallback((user: string, message: string) => {
    setChatMessages(prev => [...prev, { user, message, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
  }, []);

  const setLiveMediaStream = useCallback((stream: MediaStream | null) => {
    setLiveMediaStreamState(stream);
  }, []);

  const stopLiveStream = useCallback(async () => {
    const streamIdToStop = liveStreamId;
    const cleanupErrors: string[] = [];

    // Stop capture while the source is still available; the Supabase upload continues in the background.
    if (recorderRef.current) {
      const recorder = recorderRef.current;
      try {
        const uploadCompletion = recorder.stop();
        void uploadCompletion.catch((err) => {
          console.error('Error finishing stream archive:', err);
        });
        await recorder.stopCapture();
      } catch (err) {
        console.error('Error stopping recorder:', err);
        cleanupErrors.push(err instanceof Error ? err.message : String(err));
      } finally {
        if (recorderRef.current === recorder) recorderRef.current = null;
      }
    }

    // Stop WebRTC broadcasting
    if (broadcasterPeerManager.current) {
      try {
        await broadcasterPeerManager.current.destroy();
      } catch (err) {
        console.error('Error stopping WebRTC broadcasting:', err);
        cleanupErrors.push(err instanceof Error ? err.message : String(err));
      }
      broadcasterPeerManager.current = null;
    }
    setWebrtcViewerCount(0);
    setWebrtcStats(null);

    // Destroy camera manager
    if (cameraManagerRef.current) {
      try {
        cameraManagerRef.current.destroy();
      } catch (err) {
        console.error('Error destroying camera manager:', err);
        cleanupErrors.push(err instanceof Error ? err.message : String(err));
      }
      cameraManagerRef.current = null;
    }
    setCameraSources([]);
    setActiveCameraSourceId(null);

    if (liveMediaStream) {
      try {
        liveMediaStream.getTracks().forEach(track => track.stop());
      } catch (err) {
        console.error('Error stopping live media tracks:', err);
        cleanupErrors.push(err instanceof Error ? err.message : String(err));
      }
      setLiveMediaStreamState(null);
    }

    if (streamIdToStop && !streamIdToStop.startsWith('local_')) {
      supabase
        .from('stream_viewers')
        .delete()
        .eq('stream_id', streamIdToStop)
        .then(() => {})
        .catch(() => {});
    }

    setActiveStreamId(null);
    setLiveStreamId(null);
    setLiveStreamMetadata(null);
    setIsStreaming(false);

    if (cleanupErrors.length > 0) {
      toast({
        title: 'Stream ended with cleanup warnings',
        description: cleanupErrors.join(' '),
        variant: 'destructive',
      });
    }
  }, [liveMediaStream, liveStreamId]);

  // Start WebRTC broadcasting
  const startBroadcasting = useCallback(async (streamId: string, stream: MediaStream) => {
    if (broadcasterPeerManager.current) {
      await broadcasterPeerManager.current.destroy();
    }

    const manager = new BroadcasterPeerManager(streamId, stream, {
      onPeerCountChange: (count) => {
        setWebrtcViewerCount(count);
        console.log('[AppContext] WebRTC viewer count:', count);
      },
      onStatsUpdate: (stats) => {
        setWebrtcStats(stats);
      },
      onError: (error) => {
        toast({
          title: 'Live video publishing error',
          description: error,
          variant: 'destructive',
        });
      },
    });

    broadcasterPeerManager.current = manager;
    await manager.start();
    
    console.log('[AppContext] WebRTC broadcasting started for stream:', streamId);
    toast({
      title: 'WebRTC Broadcasting Active',
      description: 'Remote viewers can now connect to your stream via peer-to-peer.',
    });
  }, []);

  // Stop WebRTC broadcasting
  const stopBroadcasting = useCallback(async () => {
    if (broadcasterPeerManager.current) {
      await broadcasterPeerManager.current.destroy();
      broadcasterPeerManager.current = null;
    }
    setWebrtcViewerCount(0);
    setWebrtcStats(null);
  }, []);

  // ─── Multi-Camera Functions ─────────────────────────────────────────────

  const initCameraManager = useCallback((primaryStream: MediaStream, sourceType: CameraSourceType = 'webcam') => {
    if (cameraManagerRef.current) {
      cameraManagerRef.current.destroy();
    }

    const manager = new CameraSourceManager({
      onSourcesChanged: (sources) => {
        setCameraSources([...sources]);
      },
      onActiveSourceChanged: (sourceId, stream) => {
        setActiveCameraSourceId(sourceId);
        setLiveMediaStreamState(stream);

        // Update WebRTC peer connections with new stream
        if (broadcasterPeerManager.current) {
          broadcasterPeerManager.current.updateStream(stream);
          console.log('[AppContext] Updated WebRTC stream for all viewers');
        }

        // Update recorder stream if recording
        // Note: MediaRecorder can't switch streams, but the new stream will be used for new segments
      },
      onError: (sourceId, error) => {
        console.error(`[AppContext] Camera source ${sourceId} error:`, error);
        toast({
          title: 'Camera Error',
          description: error,
          variant: 'destructive',
        });
      },
    });

    manager.setPrimaryStream(primaryStream, sourceType);
    cameraManagerRef.current = manager;
    setCameraSources(manager.getSources());
    setActiveCameraSourceId('slot-1');
  }, []);

  const switchCamera = useCallback((slotId: string) => {
    if (!cameraManagerRef.current) return;
    const stream = cameraManagerRef.current.switchToSource(slotId);
    if (stream) {
      toast({
        title: 'Camera Switched',
        description: `Now broadcasting from ${cameraManagerRef.current.getSources().find(s => s.id === slotId)?.label || slotId}`,
      });
    } else {
      toast({
        title: 'Cannot Switch',
        description: 'This camera source is not connected. Connect it first.',
        variant: 'destructive',
      });
    }
  }, []);

  const connectCameraSource = useCallback(async (slotId: string, type: CameraSourceType, deviceId?: string) => {
    if (!cameraManagerRef.current) return;

    try {
      switch (type) {
        case 'webcam':
        case 'external':
          await cameraManagerRef.current.connectWebcam(slotId, deviceId);
          break;
        case 'screen':
          await cameraManagerRef.current.connectScreenShare(slotId);
          break;
        case 'phone':
          throw new Error('Connect phone cameras from Device Manager using a Local Network Camera session.');
      }
      toast({
        title: 'Camera Connected',
        description: `${type === 'screen' ? 'Screen share' : type === 'phone' ? 'Phone camera' : 'Camera'} connected to ${cameraManagerRef.current.getSources().find(s => s.id === slotId)?.label || slotId}`,
      });
    } catch (err: any) {
      toast({
        title: 'Connection Failed',
        description: err.message || 'Failed to connect camera source',
        variant: 'destructive',
      });
    }
  }, []);

  const disconnectCameraSource = useCallback((slotId: string) => {
    if (!cameraManagerRef.current) return;
    cameraManagerRef.current.disconnectSource(slotId);
  }, []);

  // Recording functions
  const startRecording = useCallback(async (metadata?: { title?: string; description?: string; sport_type?: string; resolution?: string; venue?: string; channelId?: string }) => {
    if (!liveMediaStream || !liveStreamId) {
      toast({ title: 'Cannot Record', description: 'No active stream to record.' });
      return;
    }

    if (recorderRef.current) {
      if (recorderRef.current.state.isRecording || ['processing', 'saving_local', 'uploading_supabase'].includes(recorderRef.current.state.status)) {
        toast({ title: 'Already Recording', description: 'A recording is already in progress or being uploaded.' });
        return;
      }
      recorderRef.current = null;
    }

    const recorder = new StreamRecorder(
      liveMediaStream,
      liveStreamId,
      {
        title: metadata?.title || 'Stream Recording',
        description: metadata?.description,
        sport_type: metadata?.sport_type || 'football',
        resolution: metadata?.resolution || '1080p',
        venue: metadata?.venue,
        channelId: metadata?.channelId || activeChannelId || undefined,
      },
      {
        onStateChange: (state) => {
          setRecordingState({ ...state });
        },
        onSegmentSaved: (segIdx, size) => {
          console.log(`[AppContext] Segment ${segIdx} saved (${(size / 1024).toFixed(1)} KB)`);
        },
        onRecordingComplete: async (_recordingId, _localFileId, _localFileUrl, playbackUrl) => {
          toast({
            title: playbackUrl ? 'Recording Saved to Supabase' : 'Recording Saved Locally',
            description: playbackUrl
              ? 'Recording uploaded to Supabase and prepared for channel playback.'
              : 'Recording saved to your local device. You can find it in the Recordings library.',
          });

          if (liveStreamId && playbackUrl && !liveStreamId.startsWith('local_')) {
            const { error } = await supabase
              .from('streams')
              .update({ recording_url: playbackUrl })
              .eq('id', liveStreamId);
            if (error) {
              console.warn('[AppContext] Failed to persist recording_url on stream:', error.message);
              toast({
                title: 'Replay uploaded, but not linked to the stream',
                description: error.message,
                variant: 'destructive',
              });
            }
          }

        },
        onError: (error) => {
          toast({
            title: 'Recording Error',
            description: error,
            variant: 'destructive',
          });
        },
      }
    );

    recorderRef.current = recorder;
    await recorder.start();

    toast({
      title: 'Automatic Replay Recording Started',
      description: 'This stream is being recorded and will be saved to Supabase when it ends.',
    });
  }, [liveMediaStream, liveStreamId, activeChannelId]);

  useEffect(() => {
    if (!isStreaming || !liveMediaStream?.active || !liveStreamId || recorderRef.current) return;

    void startRecording(liveStreamMetadata || { title: 'Live stream replay', channelId: activeChannelId || undefined }).catch((error) => {
      console.error('[AppContext] Could not start automatic stream recording:', error);
    });
  }, [isStreaming, liveMediaStream, liveStreamId, liveStreamMetadata, activeChannelId, startRecording]);

  const stopRecording = useCallback(async () => {
    if (!recorderRef.current) return;
    await recorderRef.current.stop();
  }, []);

  const pauseRecording = useCallback(() => {
    if (!recorderRef.current) return;
    recorderRef.current.pause();
  }, []);

  const resumeRecording = useCallback(() => {
    if (!recorderRef.current) return;
    recorderRef.current.resume();
  }, []);

  const updateScoreboard = useCallback((updates: Partial<ScoreboardSettings>) => {
    setOverlaySettings(prev => {
      const newSettings = { ...prev, scoreboard: { ...prev.scoreboard, ...updates } };
      persistOverlaySettings(newSettings);
      return newSettings;
    });
  }, [persistOverlaySettings]);

  const updateBanner = useCallback((updates: Partial<BannerSettings>) => {
    setOverlaySettings(prev => {
      const newSettings = { ...prev, banner: { ...prev.banner, ...updates } };
      persistOverlaySettings(newSettings);
      return newSettings;
    });
  }, [persistOverlaySettings]);

  const updateLogo = useCallback((updates: Partial<LogoSettings>) => {
    setOverlaySettings(prev => {
      const newSettings = { ...prev, logo: { ...prev.logo, ...updates } };
      persistOverlaySettings(newSettings);
      return newSettings;
    });
  }, [persistOverlaySettings]);

  const updateBible = useCallback((updates: Partial<BibleSettings>) => {
    setOverlaySettings(prev => {
      const newSettings = { ...prev, bible: { ...prev.bible, ...updates } };
      persistOverlaySettings(newSettings);
      return newSettings;
    });
  }, [persistOverlaySettings]);

  return (
    <AppContext.Provider value={{
      sidebarOpen, toggleSidebar,
      currentView, setCurrentView,
      isStreaming, setIsStreaming,
      viewerCount, setViewerCount: setViewerCount as any,
      events, addEvent,
      selectedCamera, setSelectedCamera,
      streamHealth, setStreamHealth: setStreamHealth as any,
      chatMessages, addChatMessage,
      showAuthModal, setShowAuthModal,
      activeStreamId, setActiveStreamId,
      showGoLiveModal, setShowGoLiveModal,
      liveMediaStream, setLiveMediaStream,
      liveStreamId, setLiveStreamId,
      liveStreamMetadata, setLiveStreamMetadata,
      stopLiveStream,
      overlaySettings, setOverlaySettings,
      updateScoreboard, updateBanner, updateLogo, updateBible,
      // WebRTC
      broadcasterPeerManager,
      webrtcViewerCount, setWebrtcViewerCount,
      webrtcStats, setWebrtcStats,
      startBroadcasting, stopBroadcasting,
      // Recording
      recorderRef,
      recordingState,
      startRecording,
      stopRecording,
      pauseRecording,
      resumeRecording,
      // Multi-Camera
      cameraManagerRef,
      cameraSources,
      activeSourceId: activeCameraSourceId,
      initCameraManager,
      switchCamera,
      connectCameraSource,
      disconnectCameraSource,
      // Go Live Pre-fill
      goLivePreFill,
      setGoLivePreFill,
      // Channel viewer
      activeChannelId, setActiveChannelId,
      activeChannelSlug, setActiveChannelSlug,
    }}>
      {children}
    </AppContext.Provider>
  );
};
