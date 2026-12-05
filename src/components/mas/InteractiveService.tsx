import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { supabase } from '@/lib/supabase';
import { isNativeMobileApp, registerMobilePushToken } from '@/lib/mobile-push';
import DirectMessages from '@/components/mas/DirectMessages';
import DirectCalls from '@/components/mas/DirectCalls';
import ServiceChat from '@/components/mas/ServiceChat';
import ParticipantTile from '@/components/mas/ParticipantTile';
import {
  LiveKitInteractiveRoom,
  InteractiveParticipant,
} from '@/lib/livekit';
import { RoomEvent } from 'livekit-client';


import {
  Video, Users, Link2, Copy, Check, Mail, Phone, Plus, Smartphone, DollarSign, Bell, BellRing,
  X, Loader2, Share2, ExternalLink, Calendar, Clock,
  Mic, MicOff, VideoOff, Monitor, MessageSquare, Hand,
  Globe, Shield, Settings, ChevronRight, BookOpen, Heart,
  Send, Eye, AlertCircle, UserX, Volume2, VolumeX, Camera,
  ScreenShare, PhoneCall, RefreshCw, Maximize2, Minimize2,
  Wifi, WifiOff, Radio, Zap, ServerCrash, ChevronLeft,
  PanelRightClose, PanelRightOpen, Circle, StopCircle,
  SlidersHorizontal, MonitorSpeaker, Image, Upload, Music2, Play, Pause, Pencil, Save, Trash2,
  Search, UserRound
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { getOptimizedImageUrl } from '@/lib/media-proxy';
import { localVideoStorage, type LocalVideoFile } from '@/lib/localVideoStorage';
import {
  downloadRecording,
  makeRecordingFileName,
  openRecordingFile,
  type RecordingFileSink,
} from '@/lib/recording-file';
import { getSiteOrigin } from '@/lib/site';
import { getStreamThumbnailValidationError, uploadRoomImage } from '@/lib/stream-thumbnail';
import { getVisitorLocation } from '@/lib/site-visitor-tracking';
import QRCode from 'qrcode';

interface ServiceRoom {
  id: string;
  room_code: string;
  title: string;
  description: string;
  host_id: string;
  host_name: string;
  host_email: string;
  service_type: string;
  scheduled_time: string;
  join_link: string;
  max_participants: number;
  is_active: boolean;
  is_permanent?: boolean;
  live_session_id?: string | null;
  participant_count: number;
  waiting_room_enabled: boolean;
  is_recording: boolean;
  donations_enabled: boolean;
  created_at: string;
  event_poster?: string | null;
  room_banner?: string | null;
}

interface PrayerRequest {
  id: string;
  user_id: string | null;
  room_code: string | null;
  name: string;
  request_text: string;
  is_urgent: boolean;
  status: string;
  created_at: string;
  prayed_at?: string | null;
  prayed_by?: string | null;
}

const serviceTypes = [
  { value: 'church-service', label: 'Town Hall', icon: <BookOpen className="w-5 h-5" />, gradient: 'from-purple-500 to-indigo-600', color: 'text-purple-400' },
  { value: 'online-service', label: 'Webinar', icon: <Globe className="w-5 h-5" />, gradient: 'from-cyan-500 to-blue-600', color: 'text-cyan-400' },
  { value: 'prophetic-service', label: 'Product Launch', icon: <Heart className="w-5 h-5" />, gradient: 'from-amber-500 to-orange-600', color: 'text-amber-400' },
  { value: 'meeting', label: 'Team Meeting', icon: <Users className="w-5 h-5" />, gradient: 'from-emerald-500 to-teal-600', color: 'text-emerald-400' },
];


const generateRoomCode = () => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const segments = [3, 4, 3].map(len =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
  );
  return segments.join('-');
};

const normalizePermanentRoomId = (value: string) => {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
};

const getValidUuidOrNull = (value?: string | null) => {
  if (typeof value !== 'string') return null;
  return /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(value)
    ? value
    : null;
};

const LiveRoomBadge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-1 text-[10px] font-bold text-white ${className}`} aria-label="Live now">
    <span className="relative flex h-2 w-2">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-200 opacity-75" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
    </span>
    LIVE
  </span>
);

const InteractiveService: React.FC = () => {
  const { isAuthenticated, profile, user } = useAuth();
  const { setShowAuthModal, setCurrentView } = useAppContext();

  // DB rooms
  const [activeRooms, setActiveRooms] = useState<ServiceRoom[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [liveRoomIds, setLiveRoomIds] = useState<Set<string>>(new Set());
  const [dashboardTab, setDashboardTab] = useState<'chats' | 'rooms'>('rooms');
  const [mobileUtilityTab, setMobileUtilityTab] = useState<'calls' | null>(null);
  const [dashboardSearch, setDashboardSearch] = useState('');
  const [selectedDashboardRoomId, setSelectedDashboardRoomId] = useState('');
  const [subscribedRoomIds, setSubscribedRoomIds] = useState<Set<string>>(new Set());
  const [updatingRoomSubscriptionId, setUpdatingRoomSubscriptionId] = useState<string | null>(null);
  const isMobileApp = isNativeMobileApp();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState<ServiceRoom | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<ServiceRoom | null>(null);
  const [joinLink, setJoinLink] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Form state
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formServiceType, setFormServiceType] = useState('church-service');
  const [formScheduledTime, setFormScheduledTime] = useState('');
  const [formMaxParticipants, setFormMaxParticipants] = useState(100);
  const [formWaitingRoom, setFormWaitingRoom] = useState(false);
  const [formPermanentRoom, setFormPermanentRoom] = useState(false);
  const [formPermanentRoomId, setFormPermanentRoomId] = useState('');
  const [formEventPoster, setFormEventPoster] = useState<File | null>(null);
  const [formRoomBanner, setFormRoomBanner] = useState<File | null>(null);
  const [formEventPosterUrl, setFormEventPosterUrl] = useState<string | null>(null);
  const [formRoomBannerUrl, setFormRoomBannerUrl] = useState<string | null>(null);
  const [eventPosterPreview, setEventPosterPreview] = useState('');
  const [roomBannerPreview, setRoomBannerPreview] = useState('');
  const eventPosterInputRef = useRef<HTMLInputElement>(null);
  const roomBannerInputRef = useRef<HTMLInputElement>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!formEventPoster) {
      setEventPosterPreview('');
      return;
    }

    const previewUrl = URL.createObjectURL(formEventPoster);
    setEventPosterPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [formEventPoster]);

  useEffect(() => {
    if (!formRoomBanner) {
      setRoomBannerPreview('');
      return;
    }

    const previewUrl = URL.createObjectURL(formRoomBanner);
    setRoomBannerPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [formRoomBanner]);

  // Active service state
  const [inService, setInService] = useState(false);
  const [activeRoom, setActiveRoom] = useState<ServiceRoom | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [videoOn, setVideoOn] = useState(true);
  const [handRaised, setHandRaised] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [chatOpen, setChatOpen] = useState(false); // collapsed by default on mobile
  const [showPrayerFeed, setShowPrayerFeed] = useState(false);
  const [updatingDonationSetting, setUpdatingDonationSetting] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hostVideoSize, setHostVideoSize] = useState<'small' | 'fit' | 'fill'>('fit');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [recordingLogoName, setRecordingLogoName] = useState('');
  const [backgroundMusicName, setBackgroundMusicName] = useState('');
  const [backgroundMusicUrl, setBackgroundMusicUrl] = useState('');
  const [backgroundMusicPlaying, setBackgroundMusicPlaying] = useState(false);
  const [backgroundMusicVolume, setBackgroundMusicVolume] = useState(0.25);
  const [systemAudioSharing, setSystemAudioSharing] = useState(false);
  const [showBackgroundMusicControls, setShowBackgroundMusicControls] = useState(false);
  const [meetingDuration, setMeetingDuration] = useState(0);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [focusedParticipantId, setFocusedParticipantId] = useState<string | null>(null);

  // Lobby state
  const [inLobby, setInLobby] = useState(false);
  const [lobbyRoom, setLobbyRoom] = useState<ServiceRoom | null>(null);
  const [lobbyIsHost, setLobbyIsHost] = useState(false);
  const [lobbyDisplayName, setLobbyDisplayName] = useState('');
  const [lobbyStream, setLobbyStream] = useState<MediaStream | null>(null);
  const [lobbyMicOn, setLobbyMicOn] = useState(true);
  const [lobbyVideoOn, setLobbyVideoOn] = useState(true);
  const [lobbyAudioLevel, setLobbyAudioLevel] = useState(0);
  const [lobbyDevices, setLobbyDevices] = useState<{ video: MediaDeviceInfo[]; audio: MediaDeviceInfo[] }>({ video: [], audio: [] });
  const [lobbySelectedVideo, setLobbySelectedVideo] = useState('');
  const [lobbySelectedAudio, setLobbySelectedAudio] = useState('');
  const [lobbyCameraSource, setLobbyCameraSource] = useState<'computer' | 'phone'>('computer');
  const [phoneSessionId, setPhoneSessionId] = useState<string | null>(null);
  const [phoneQrCode, setPhoneQrCode] = useState('');
  const [phoneConnectionStatus, setPhoneConnectionStatus] = useState<'idle' | 'preparing' | 'waiting' | 'connected' | 'error'>('idle');
  const [phoneConnectionError, setPhoneConnectionError] = useState('');
  const [lobbyPreviewReady, setLobbyPreviewReady] = useState(false);
  const [lobbyPermissionError, setLobbyPermissionError] = useState<string | null>(null);
  const [lobbyPermissionStatus, setLobbyPermissionStatus] = useState<'unknown' | 'prompt' | 'granted' | 'denied'>('unknown');
  const lobbyVideoRef = useRef<HTMLVideoElement>(null);
  const phonePcRef = useRef<RTCPeerConnection | null>(null);
  const phoneChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const phoneRemoteStreamRef = useRef<MediaStream | null>(null);
  const phoneSessionGenerationRef = useRef(0);
  const audioAnalyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioAnimRef = useRef<number | null>(null);

  // ─── Attach lobby stream to video ref AND set up audio analyser ─────────
  useEffect(() => {
    if (!lobbyStream || !inLobby) return;
    const video = lobbyVideoRef.current;
    let playTimeout: ReturnType<typeof setTimeout> | undefined;
    if (video) {
      video.srcObject = lobbyStream;
      playTimeout = setTimeout(() => {
        if (!video.isConnected || video.srcObject !== lobbyStream) return;
        void video.play().catch(error => {
          if (error instanceof Error && error.name === 'AbortError') return;
          console.warn('Could not autoplay video:', error);
        });
      }, 100);
    }
    // Set up audio level meter for the lobby mic indicator
    if (audioAnimRef.current) cancelAnimationFrame(audioAnimRef.current);
    if (audioContextRef.current) { try { audioContextRef.current.close(); } catch {} }
    try {
      const audioCtx = new AudioContext();
      audioContextRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(lobbyStream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      audioAnalyserRef.current = analyser;
      const updateLevel = () => {
        if (!audioAnalyserRef.current) return;
        const data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setLobbyAudioLevel(Math.min(100, (avg / 128) * 100));
        audioAnimRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();
    } catch {}
    // Enumerate devices after getting stream
    navigator.mediaDevices.enumerateDevices().then(devices => {
      setLobbyDevices({
        video: devices.filter(d => d.kind === 'videoinput'),
        audio: devices.filter(d => d.kind === 'audioinput'),
      });
    }).catch(() => {});

    return () => {
      if (playTimeout !== undefined) clearTimeout(playTimeout);
    };
  }, [lobbyStream, inLobby]);



  // LiveKit state
  const lkRoomRef = useRef<LiveKitInteractiveRoom | null>(null);
  const [lkParticipants, setLkParticipants] = useState<InteractiveParticipant[]>([]);
  const [connectionState, setConnectionState] = useState<string>('disconnected');
  const [connecting, setConnecting] = useState(false);
  const roomPresenceRef = useRef<{ roomId: string; sessionId: string } | null>(null);
  const roomPresenceHeartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopRoomPresence = useCallback(async () => {
    const presence = roomPresenceRef.current;
    roomPresenceRef.current = null;
    if (roomPresenceHeartbeatRef.current) {
      clearInterval(roomPresenceHeartbeatRef.current);
      roomPresenceHeartbeatRef.current = null;
    }
    if (!presence) return;

    try {
      const { error } = await supabase.rpc('track_interactive_service_participant', {
        p_room_id: presence.roomId,
        p_session_id: presence.sessionId,
        p_action: 'left',
      });
      if (error) console.error('[InteractiveService] Could not close room presence:', error);
    } catch (error) {
      console.error('[InteractiveService] Could not close room presence:', error);
    }
  }, []);

  const startRoomPresence = useCallback(async (roomId: string) => {
    await stopRoomPresence();
    const presence = { roomId, sessionId: crypto.randomUUID() };
    roomPresenceRef.current = presence;

    try {
      const location = await getVisitorLocation();
      if (roomPresenceRef.current?.sessionId !== presence.sessionId) return;

      const { error } = await supabase.rpc('track_interactive_service_participant', {
        p_room_id: presence.roomId,
        p_session_id: presence.sessionId,
        p_action: 'joined',
        p_country: location.country || null,
        p_region: location.region || null,
        p_city: location.city || null,
      });
      if (error) throw error;

      if (roomPresenceRef.current?.sessionId !== presence.sessionId) {
        await supabase.rpc('track_interactive_service_participant', {
          p_room_id: presence.roomId,
          p_session_id: presence.sessionId,
          p_action: 'left',
        });
        return;
      }

      roomPresenceHeartbeatRef.current = setInterval(() => {
        void supabase.rpc('track_interactive_service_participant', {
          p_room_id: presence.roomId,
          p_session_id: presence.sessionId,
          p_action: 'heartbeat',
        }).then(({ error: heartbeatError }) => {
          if (!heartbeatError) return;
          console.error('[InteractiveService] Room presence heartbeat failed:', heartbeatError);
          if (roomPresenceRef.current?.sessionId !== presence.sessionId) return;
          if (roomPresenceHeartbeatRef.current) clearInterval(roomPresenceHeartbeatRef.current);
          roomPresenceHeartbeatRef.current = null;
        }).catch((heartbeatError: unknown) => {
          console.error('[InteractiveService] Room presence heartbeat failed:', heartbeatError);
          if (roomPresenceRef.current?.sessionId !== presence.sessionId) return;
          if (roomPresenceHeartbeatRef.current) clearInterval(roomPresenceHeartbeatRef.current);
          roomPresenceHeartbeatRef.current = null;
        });
      }, 20000);
    } catch (error) {
      if (roomPresenceRef.current?.sessionId === presence.sessionId) {
        roomPresenceRef.current = null;
      }
      console.error('[InteractiveService] Could not record room presence:', error);
      toast({
        title: 'Meeting analytics unavailable',
        description: 'Live participant totals and locations may not appear until the latest database migration is applied.',
        variant: 'destructive',
      });
    }
  }, [stopRoomPresence]);

  // Recording timer
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const meetingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const localRecordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingFileSinkRef = useRef<RecordingFileSink | null>(null);
  const recordingFileNameRef = useRef('');
  const recordingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recordingFrameRef = useRef<number | null>(null);
  const recordingAudioContextRef = useRef<AudioContext | null>(null);
  const recordingAudioDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const recordingVideosRef = useRef(new Map<string, { track: MediaStreamTrack; element: HTMLVideoElement }>());
  const recordingLogoRef = useRef<HTMLImageElement | null>(null);
  const recordingLogoUrlRef = useRef('');
  const recordingLogoLoadRef = useRef(0);
  const recordingAudioSourcesRef = useRef(new Map<string, { track: MediaStreamTrack; source: MediaStreamAudioSourceNode }>());
  const recordingLogoInputRef = useRef<HTMLInputElement>(null);
  const backgroundMusicInputRef = useRef<HTMLInputElement>(null);
  const backgroundMusicAudioRef = useRef<HTMLAudioElement>(null);
  const backgroundMusicUrlRef = useRef('');
  const backgroundMusicContextRef = useRef<AudioContext | null>(null);
  const backgroundMusicSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const backgroundMusicGainRef = useRef<GainNode | null>(null);
  const backgroundMusicDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);

  const serviceContainerRef = useRef<HTMLDivElement>(null);

  const handleRecordingLogoChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      toast({
        title: 'Logo Not Added',
        description: 'Choose a PNG, JPEG, or WebP image smaller than 5 MB.',
        variant: 'destructive',
      });
      return;
    }

    const loadId = ++recordingLogoLoadRef.current;
    const url = URL.createObjectURL(file);
    const image = document.createElement('img');
    image.onload = () => {
      if (loadId !== recordingLogoLoadRef.current) {
        URL.revokeObjectURL(url);
        return;
      }

      if (recordingLogoUrlRef.current) URL.revokeObjectURL(recordingLogoUrlRef.current);
      recordingLogoRef.current = image;
      recordingLogoUrlRef.current = url;
      setRecordingLogoName(file.name);
      toast({ title: 'Recording Logo Added', description: 'The logo will appear in the saved video.' });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      if (loadId === recordingLogoLoadRef.current) {
        toast({ title: 'Logo Not Added', description: 'The selected image could not be loaded.', variant: 'destructive' });
      }
    };
    image.src = url;
  }, []);

  const handleRemoveRecordingLogo = useCallback(() => {
    recordingLogoLoadRef.current += 1;
    recordingLogoRef.current = null;
    if (recordingLogoUrlRef.current) URL.revokeObjectURL(recordingLogoUrlRef.current);
    recordingLogoUrlRef.current = '';
    setRecordingLogoName('');
  }, []);

  // Prayer requests
  const [prayerRequests, setPrayerRequests] = useState<PrayerRequest[]>([]);
  const [prayerName, setPrayerName] = useState('');
  const [prayerText, setPrayerText] = useState('');
  const [prayerUrgent, setPrayerUrgent] = useState(false);
  const [pendingPrayerCount, setPendingPrayerCount] = useState(0);
  const [displayedPrayer, setDisplayedPrayer] = useState<PrayerRequest | null>(null);
  const [editingPrayerId, setEditingPrayerId] = useState<string | null>(null);
  const [editingPrayerText, setEditingPrayerText] = useState('');
  const [savingPrayerId, setSavingPrayerId] = useState<string | null>(null);

  // ─── Fetch active rooms from DB ───────────────────────────────────────
  const fetchLiveRoomIds = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_live_interactive_service_room_ids');
    if (error) {
      console.error('Could not refresh live room indicators:', error);
      setLiveRoomIds(new Set());
      return;
    }
    setLiveRoomIds(new Set((data || []).map((row) => row.room_id)));
  }, []);

  const fetchActiveRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const { data, error } = await supabase
        .from('interactive_service_rooms')
        .select('*')
        .or('is_active.eq.true,is_permanent.eq.true')
        .order('created_at', { ascending: false });
      if (data) {
        setActiveRooms(data);
        setActiveRoom(current => current ? data.find(room => room.id === current.id) || current : current);
      }
      if (error) console.error('Error fetching rooms:', error);
    } catch (err) { console.error(err); }
    setLoadingRooms(false);
    void fetchLiveRoomIds();
  }, [fetchLiveRoomIds]);

  useEffect(() => { fetchActiveRooms(); }, [fetchActiveRooms]);

  useEffect(() => {
    const refreshVisibleLiveRooms = () => {
      if (document.visibilityState === 'visible') void fetchLiveRoomIds();
    };
    const intervalId = window.setInterval(refreshVisibleLiveRooms, 20000);
    document.addEventListener('visibilitychange', refreshVisibleLiveRooms);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refreshVisibleLiveRooms);
    };
  }, [fetchLiveRoomIds]);

  useEffect(() => {
    setDashboardTab(isAuthenticated ? 'chats' : 'rooms');
  }, [isAuthenticated]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'calls') {
      setDashboardTab('chats');
      setMobileUtilityTab('calls');
    } else if (params.get('tab') === 'chats') {
      setDashboardTab('chats');
    }
  }, []);

  useEffect(() => {
    setSubscribedRoomIds(new Set());
    if (!user?.id) {
      return;
    }

    let cancelled = false;
    const loadRoomSubscriptions = async () => {
      const { data, error } = await supabase
        .from('interactive_service_room_subscriptions')
        .select('room_id')
        .eq('user_id', user.id);

      if (error) {
        console.error('Could not load permanent room subscriptions:', error);
        return;
      }

      if (!cancelled) {
        setSubscribedRoomIds(new Set((data || []).map((subscription) => subscription.room_id)));
      }
    };

    void loadRoomSubscriptions();
    return () => { cancelled = true; };
  }, [user?.id]);

  const handleToggleRoomSubscription = useCallback(async (room: ServiceRoom) => {
    if (!user?.id) {
      setShowAuthModal(true);
      return;
    }

    setUpdatingRoomSubscriptionId(room.id);
    try {
      if (subscribedRoomIds.has(room.id)) {
        const { error } = await supabase
          .from('interactive_service_room_subscriptions')
          .delete()
          .eq('room_id', room.id)
          .eq('user_id', user.id);
        if (error) throw error;

        setSubscribedRoomIds((current) => {
          const next = new Set(current);
          next.delete(room.id);
          return next;
        });
        toast({
          title: isMobileApp ? 'Room alerts turned off' : 'Room subscription removed',
          description: `You have unsubscribed from ${room.title}.`,
        });
      } else {
        if (isMobileApp) await registerMobilePushToken(user.id);
        const { error } = await supabase
          .from('interactive_service_room_subscriptions')
          .upsert({ room_id: room.id, user_id: user.id }, { onConflict: 'room_id,user_id' });
        if (error) throw error;

        setSubscribedRoomIds((current) => new Set(current).add(room.id));
        toast({
          title: isMobileApp ? 'Room alerts enabled' : 'Room subscription saved',
          description: isMobileApp
            ? `We will notify you on this device when ${room.title} goes live.`
            : `Your subscription to ${room.title} is saved. Push alerts are available in the mobile app.`,
        });
      }
    } catch (error) {
      console.error('Could not update permanent room notifications:', error);
      toast({
        title: 'Could not update room alerts',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setUpdatingRoomSubscriptionId(null);
    }
  }, [isMobileApp, setShowAuthModal, subscribedRoomIds, user?.id]);

  // ─── Handle pending join room from deep link / share link ─────────────
  useEffect(() => {
    const pendingRoom = sessionStorage.getItem('pending_join_room');
    if (!pendingRoom) return;
    sessionStorage.removeItem('pending_join_room');

    // Try to find the room in DB and auto-join
    const autoJoin = async () => {
      const pendingTab = sessionStorage.getItem('pending_join_tab');
      sessionStorage.removeItem('pending_join_tab');
      const { data: dbRoom } = await supabase
        .from('interactive_service_rooms')
        .select('*')
        .eq('room_code', pendingRoom)
        .single();

      if (dbRoom) {
        const isMyRoom = dbRoom.host_id === user?.id;
        setLobbyRoom(dbRoom);
        setLobbyIsHost(isMyRoom);
        setLobbyDisplayName(profile?.name || '');
        setInLobby(true);
        if (pendingTab === 'chat' || pendingTab === 'prayers') {
          setChatOpen(true);
          setShowPrayerFeed(pendingTab === 'prayers');
        }
        // Do not auto-request camera/microphone on auto-join.
        // Browsers often block getUserMedia prompts unless triggered by a user gesture.
        toast({ title: 'Room Found', description: `Joining "${dbRoom.title}"...` });
      } else {
        const room: ServiceRoom = {
          id: '', room_code: pendingRoom, title: 'Chat Room', description: '', host_id: '', host_name: '',

          host_email: '', service_type: 'church-service', scheduled_time: new Date().toISOString(),
          join_link: `${getSiteOrigin()}/join/${pendingRoom}`, max_participants: 100,
          is_active: true, participant_count: 0, waiting_room_enabled: false, is_recording: false,
          donations_enabled: false, created_at: new Date().toISOString(),
        };
        setLobbyRoom(room);
        setLobbyIsHost(false);
        setLobbyDisplayName(profile?.name || '');
        setInLobby(true);
        if (pendingTab === 'chat' || pendingTab === 'prayers') {
          setChatOpen(true);
          setShowPrayerFeed(pendingTab === 'prayers');
        }
        toast({ title: 'Joining Room', description: `Connecting to room ${pendingRoom}...` });
      }
    };
    autoJoin();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile]);


  // ─── Real-time subscription to rooms ──────────────────────────────────
  useEffect(() => {
    const channel = supabase
      .channel('interactive-rooms')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'interactive_service_rooms' }, () => {
        fetchActiveRooms();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchActiveRooms]);


  // ─── Lobby: enumerate devices ─────────────────────────────────────────
  const enumerateDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setLobbyDevices({
        video: devices.filter(d => d.kind === 'videoinput'),
        audio: devices.filter(d => d.kind === 'audioinput'),
      });
      const videoInputs = devices.filter(d => d.kind === 'videoinput');
      const audioInputs = devices.filter(d => d.kind === 'audioinput');
      setLobbySelectedVideo(current => current && videoInputs.some(device => device.deviceId === current) ? current : '');
      setLobbySelectedAudio(current => current && audioInputs.some(device => device.deviceId === current) ? current : '');
    } catch (err) { console.warn('Cannot enumerate devices:', err); }
  }, []);

  // ─── Lobby: start camera preview ─────────────────────────────────────
  const startLobbyPreview = useCallback(async (videoDeviceId?: string, audioDeviceId?: string) => {
    const cleanupOnFailure = () => {
      if (lobbyStream) {
        lobbyStream.getTracks().forEach(t => t.stop());
      }
      setLobbyStream(null);
      setLobbyPreviewReady(false);
      if (audioAnimRef.current) cancelAnimationFrame(audioAnimRef.current);
      if (audioContextRef.current) audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
      audioAnalyserRef.current = null;
      setLobbyAudioLevel(0);
    };

    const getUserMediaWithTimeout = (constraints: MediaStreamConstraints, timeoutMs = 12000): Promise<MediaStream> => {
      return new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new DOMException('Camera access timed out.', 'TimeoutError')), timeoutMs);
        navigator.mediaDevices.getUserMedia(constraints)
          .then(stream => { clearTimeout(timer); resolve(stream); })
          .catch(err => { clearTimeout(timer); reject(err); });
      });
    };

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Browser does not support camera or microphone access.');
      }

      if (lobbyStream) {
        lobbyStream.getTracks().forEach(t => t.stop());
        setLobbyStream(null);
      }

      const constraints: MediaStreamConstraints = {
        video: videoDeviceId ? { deviceId: { exact: videoDeviceId } } : true,
        audio: audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true,
      };

      let stream: MediaStream;
      try {
        stream = await getUserMediaWithTimeout(constraints);
      } catch (initialErr: any) {
        if (initialErr?.name === 'NotAllowedError' || initialErr?.name === 'SecurityError') {
          throw initialErr;
        }
        console.warn('Lobby preview selected device failed, retrying default devices', initialErr);
        stream = await getUserMediaWithTimeout({ video: true, audio: true });
      }

      setLobbyStream(stream);
      setLobbyPreviewReady(true);
      setLobbyPermissionStatus('granted');
      setLobbyPermissionError(null);
      if (lobbyVideoRef.current) {
        lobbyVideoRef.current.srcObject = stream;
        lobbyVideoRef.current.play().catch(() => {});
      }

      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
      }
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length > 0) {
        const audioCtx = new AudioContext();
        audioContextRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        audioAnalyserRef.current = analyser;

        const updateLevel = () => {
          if (!audioAnalyserRef.current) return;
          const data = new Uint8Array(analyser.frequencyBinCount);
          analyser.getByteFrequencyData(data);
          const avg = data.reduce((a, b) => a + b, 0) / data.length;
          setLobbyAudioLevel(Math.min(100, (avg / 128) * 100));
          audioAnimRef.current = requestAnimationFrame(updateLevel);
        };
        updateLevel();
      } else {
        audioAnalyserRef.current = null;
        audioContextRef.current = null;
        setLobbyAudioLevel(0);
      }

      setLobbyMicOn(stream.getAudioTracks().some(track => track.enabled));
      setLobbyVideoOn(stream.getVideoTracks().some(track => track.enabled));
      await enumerateDevices();
      return stream;
    } catch (err: any) {
      console.error('Lobby preview error:', err);
      cleanupOnFailure();
      const permissionDenied = ['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(err?.name);
      setLobbyPermissionStatus(permissionDenied ? 'denied' : 'unknown');
      const message = permissionDenied
        ? 'Camera and microphone access was blocked. To reset it, open this site\'s permissions from the browser address bar and set Camera and Microphone to Allow (or reset the blocked permissions). Reload this page, then retry permission.'
        : err?.name === 'NotFoundError'
          ? 'No camera or microphone were found. Connect devices and try again.'
          : err?.name === 'NotReadableError'
            ? 'Camera or microphone is in use by another application. Close the other app and try again.'
            : err.message || 'Could not access camera/microphone.';
      setLobbyPermissionError(message);
      toast({ title: 'Camera Error', description: message, variant: 'destructive' });
      throw err;
    }
  }, [lobbyStream, enumerateDevices]);

  const stopLobbyPreview = useCallback(() => {
    if (lobbyStream) {
      lobbyStream.getTracks().forEach(t => t.stop());
      setLobbyStream(null);
    }
    setLobbyPreviewReady(false);
    setLobbyPermissionError(null);
    if (audioAnimRef.current) cancelAnimationFrame(audioAnimRef.current);
    if (audioContextRef.current) audioContextRef.current.close().catch(() => {});
    audioAnalyserRef.current = null;
    audioContextRef.current = null;
    setLobbyAudioLevel(0);
  }, [lobbyStream]);

  const requestLobbyMediaAccess = useCallback(async (videoDeviceId?: string, audioDeviceId?: string) => {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      const message = !window.isSecureContext
        ? 'Camera and microphone access requires HTTPS (or localhost). Open this service from a secure URL.'
        : 'Your browser does not support camera or microphone access.';
      toast({ title: 'Browser Unsupported', description: message, variant: 'destructive' });
      setLobbyPermissionError(message);
      return;
    }

    setLobbyPermissionError(null);
    toast({
      title: 'Camera and microphone access required',
      description: 'Please allow access when the browser prompt appears so you can preview before joining.',
    });
    return startLobbyPreview(videoDeviceId, audioDeviceId);
  }, [startLobbyPreview]);

  const stopLobbyPhoneCameraSession = useCallback(() => {
    phoneSessionGenerationRef.current += 1;
    phonePcRef.current?.close();
    phonePcRef.current = null;
    phoneRemoteStreamRef.current?.getTracks().forEach(track => track.stop());
    if (phoneChannelRef.current) {
      void supabase.removeChannel(phoneChannelRef.current);
      phoneChannelRef.current = null;
    }
    phoneRemoteStreamRef.current = null;
    setPhoneSessionId(null);
    setPhoneQrCode('');
    setPhoneConnectionStatus('idle');
    setPhoneConnectionError('');
  }, []);

  const startLobbyPhoneCameraSession = useCallback(async () => {
    stopLobbyPhoneCameraSession();
    const generation = phoneSessionGenerationRef.current;
    stopLobbyPreview();
    setLobbyPermissionError(null);
    setLobbyPreviewReady(false);
    setPhoneConnectionStatus('preparing');
    setPhoneConnectionError('');

    if (!window.isSecureContext) {
      setPhoneConnectionStatus('error');
      setPhoneConnectionError('Phone camera pairing requires HTTPS (or localhost). Open the meeting from a secure URL.');
      return;
    }

    const sessionId = crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const cameraUrl = `${getSiteOrigin()}/camera/${sessionId}`;
    const pendingIceCandidates: RTCIceCandidateInit[] = [];

    try {
      const qrCode = await QRCode.toDataURL(cameraUrl, {
        errorCorrectionLevel: 'M',
        margin: 1,
        width: 240,
      });
      if (generation !== phoneSessionGenerationRef.current) return;
      setPhoneSessionId(sessionId);

      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      });
      phonePcRef.current = pc;

      const channel = supabase.channel(`lan-camera-${sessionId}`, {
        config: { broadcast: { self: false } },
      });
      phoneChannelRef.current = channel;

      pc.onicecandidate = ({ candidate }) => {
        if (!candidate || generation !== phoneSessionGenerationRef.current) return;
        void channel.send({
          type: 'broadcast',
          event: 'ice-candidate',
          payload: { candidate: candidate.toJSON(), from: 'broadcaster' },
        }).then((status) => {
          if (status !== 'ok') throw new Error('Could not send a phone camera network candidate.');
        }).catch((error: unknown) => {
          setPhoneConnectionStatus('error');
          setPhoneConnectionError(error instanceof Error ? error.message : 'Phone camera signaling failed.');
        });
      };

      pc.ontrack = (event) => {
        if (generation !== phoneSessionGenerationRef.current) return;
        const stream = event.streams[0] || phoneRemoteStreamRef.current || new MediaStream();
        if (!event.streams[0] && !stream.getTracks().includes(event.track)) {
          stream.addTrack(event.track);
        }
        phoneRemoteStreamRef.current = stream;
        if (!stream.getVideoTracks().some(track => track.readyState === 'live')) return;

        setLobbyStream(stream);
        setLobbyPreviewReady(true);
        setLobbyPermissionStatus('granted');
        setLobbyPermissionError(null);
        setLobbyMicOn(stream.getAudioTracks().some(track => track.enabled));
        setLobbyVideoOn(true);
        setPhoneConnectionStatus('connected');
        setPhoneConnectionError('');
      };

      pc.onconnectionstatechange = () => {
        if (generation !== phoneSessionGenerationRef.current) return;
        if (pc.connectionState === 'failed') {
          setPhoneConnectionStatus('error');
          setPhoneConnectionError('The phone connection failed. Reconnect the phone camera and try again.');
          setLobbyPreviewReady(false);
        } else if (pc.connectionState === 'disconnected') {
          setPhoneConnectionStatus('waiting');
          setPhoneConnectionError('The phone camera disconnected. Reconnect it to continue.');
          setLobbyPreviewReady(false);
        }
      };

      channel
        .on('broadcast', { event: 'offer' }, async ({ payload }) => {
          if (generation !== phoneSessionGenerationRef.current) return;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            for (const candidate of pendingIceCandidates.splice(0)) {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            const response = await channel.send({
              type: 'broadcast',
              event: 'answer',
              payload: { sdp: pc.localDescription },
            });
            if (response !== 'ok') throw new Error('Could not send the phone camera connection response.');
          } catch (error: unknown) {
            setPhoneConnectionStatus('error');
            setPhoneConnectionError(error instanceof Error ? error.message : 'Could not connect to the phone camera.');
            setLobbyPreviewReady(false);
          }
        })
        .on('broadcast', { event: 'ice-candidate' }, async ({ payload }) => {
          if (generation !== phoneSessionGenerationRef.current || payload.from === 'broadcaster' || !payload.candidate) return;
          try {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
            } else {
              pendingIceCandidates.push(payload.candidate);
            }
          } catch (error: unknown) {
            setPhoneConnectionStatus('error');
            setPhoneConnectionError(error instanceof Error ? error.message : 'Could not add a phone camera network candidate.');
            setLobbyPreviewReady(false);
          }
        })
        .subscribe((status) => {
          if (generation !== phoneSessionGenerationRef.current) return;
          if (status === 'SUBSCRIBED') {
            setPhoneQrCode(qrCode);
            setPhoneConnectionStatus('waiting');
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            setPhoneConnectionStatus('error');
            setPhoneConnectionError(`Phone camera signaling is unavailable (${status}).`);
          }
        });
    } catch (error: unknown) {
      if (generation !== phoneSessionGenerationRef.current) return;
      stopLobbyPhoneCameraSession();
      setPhoneConnectionStatus('error');
      setPhoneConnectionError(error instanceof Error ? error.message : 'Could not prepare the phone camera connection.');
    }
  }, [stopLobbyPhoneCameraSession, stopLobbyPreview]);

  const handleLobbyCameraSourceChange = useCallback((source: 'computer' | 'phone') => {
    setLobbyCameraSource(source);
    if (source === 'phone') {
      void startLobbyPhoneCameraSession();
      return;
    }
    stopLobbyPhoneCameraSession();
    stopLobbyPreview();
  }, [startLobbyPhoneCameraSession, stopLobbyPhoneCameraSession, stopLobbyPreview]);

  const handleRequestLobbyMedia = useCallback(() => {
    if (lobbyCameraSource === 'phone') return;
    void requestLobbyMediaAccess(lobbySelectedVideo || undefined, lobbySelectedAudio || undefined).catch(() => {});
  }, [lobbyCameraSource, lobbySelectedAudio, lobbySelectedVideo, requestLobbyMediaAccess]);

  useEffect(() => {
    if (!inLobby) return;
    const handleDeviceChange = () => { void enumerateDevices(); };
    void enumerateDevices();
    navigator.mediaDevices?.addEventListener('devicechange', handleDeviceChange);
    return () => navigator.mediaDevices?.removeEventListener('devicechange', handleDeviceChange);
  }, [inLobby, enumerateDevices]);

  const toggleLobbyMic = useCallback(() => {
    if (lobbyStream) {
      lobbyStream.getAudioTracks().forEach(t => { t.enabled = !t.enabled; });
      setLobbyMicOn(prev => !prev);
    }
  }, [lobbyStream]);

  const toggleLobbyVideo = useCallback(() => {
    if (lobbyStream) {
      lobbyStream.getVideoTracks().forEach(t => { t.enabled = !t.enabled; });
      setLobbyVideoOn(prev => !prev);
    }
  }, [lobbyStream]);

  // ─── LiveKit Connection ───────────────────────────────────────────────
  const connectToLiveKit = useCallback(
    async (roomCode: string, hostMode: boolean, previewStream?: MediaStream, roomId?: string) => {
      setConnecting(true);
      setConnectionState('connecting');
      try {
        const identity = user?.id || `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const displayName = lobbyDisplayName || profile?.name || (hostMode ? 'Host' : 'Participant');
        const roomName = `service-${roomCode}`;

        if (lkRoomRef.current) {
          await lkRoomRef.current.disconnect();
          lkRoomRef.current = null;
        }

        const lkRoom = new LiveKitInteractiveRoom(roomName, identity, displayName, hostMode, {
          onParticipantsChanged: (participants) => setLkParticipants([...participants]),
          onConnectionStateChange: (state) => {
            setConnectionState(state);
            if (state === 'connected') setConnecting(false);
          },
          onError: (error) => {
            console.error('[InteractiveService] LiveKit error:', error);
            toast({ title: 'Connection Error', description: error, variant: 'destructive' });
            setConnecting(false);
          },
          onReconnecting: () => {
            setConnectionState('reconnecting');
            toast({ title: 'Reconnecting...', description: 'Attempting to reconnect to the service.' });
          },
          onReconnected: () => {
            setConnectionState('connected');
            toast({ title: 'Reconnected', description: 'Successfully reconnected to the service.' });
          },
          onLocalTrackPublished: () => {},
        });

        lkRoomRef.current = lkRoom;
        await lkRoom.connect();

        // Prefer publishing from the exact lobby stream so selected devices carry over.
        let stream: MediaStream | null = null;
        const sourceStream = previewStream || lobbyStream;
        if (sourceStream) {
          const publishStream = sourceStream.clone();
          await lkRoom.publishExistingStream(publishStream);
          stream = publishStream;
        } else {
          stream = await lkRoom.publishCamera(lobbySelectedVideo || undefined, lobbySelectedAudio || undefined);
        }

        // After local tracks are published, we can stop the lobby preview devices.
        stopLobbyPreview();
        if (roomId) void startRoomPresence(roomId);
        if (stream) {
          setMicOn(stream.getAudioTracks().some(track => track.enabled));
          setVideoOn(stream.getVideoTracks().some(track => track.enabled));
          toast({ title: hostMode ? 'Service Started' : 'Joined Service', description: 'Connected via LiveKit SFU.' });
        } else {
          setVideoOn(false);
          toast({ title: hostMode ? 'Service Started' : 'Joined Service', description: 'Connected. Camera access failed — you can retry.' });
        }

        // Update participant count in DB
        if (roomId) {
          const { error: participantCountError } = await supabase.from('interactive_service_rooms')
            .update({ participant_count: lkRoom.getParticipantCount() })
            .eq('id', roomId);
          if (participantCountError) {
            console.error('[InteractiveService] Could not update room participant count:', participantCountError);
          }
        }

        setConnecting(false);
      } catch (err: any) {
        console.error('[InteractiveService] Failed to connect:', err);
        setConnecting(false);
        setConnectionState('disconnected');
        const errorMsg = err?.message || err?.toString() || 'Could not connect to interactive service';
        toast({ title: 'Connection Failed', description: errorMsg, variant: 'destructive' });
      }
    },
    [user, profile, lobbyDisplayName, stopLobbyPreview, lobbyStream, lobbySelectedVideo, lobbySelectedAudio, startRoomPresence]
  );

  // ─── Toggle mic/video via LiveKit ─────────────────────────────────────
  const toggleMic = useCallback(async () => {
    if (!lkRoomRef.current) return;
    try {
      const enabled = await lkRoomRef.current.toggleMic();
      setMicOn(enabled);
    } catch (error) {
      console.error('[InteractiveService] Could not toggle microphone:', error);
      toast({
        title: 'Microphone unavailable',
        description: error instanceof Error ? error.message : 'Could not change microphone state.',
        variant: 'destructive',
      });
    }
  }, []);

  const toggleVideo = useCallback(async () => {
    if (!lkRoomRef.current) return;
    try {
      const enabled = await lkRoomRef.current.toggleVideo();
      setVideoOn(enabled);
    } catch (error) {
      console.error('[InteractiveService] Could not toggle camera:', error);
      toast({
        title: 'Camera unavailable',
        description: error instanceof Error ? error.message : 'Could not change camera state.',
        variant: 'destructive',
      });
    }
  }, []);

  const stopBackgroundMusic = useCallback(async (clearSelection = false) => {
    try {
      await lkRoomRef.current?.stopBackgroundMusic();
    } catch (error) {
      console.error('[InteractiveService] Could not stop background music track:', error);
    }

    const audio = backgroundMusicAudioRef.current;
    if (audio) {
      audio.pause();
      if (clearSelection) {
        audio.removeAttribute('src');
        audio.load();
      }
    }
    setBackgroundMusicPlaying(false);
    if (!clearSelection && backgroundMusicGainRef.current) {
      backgroundMusicGainRef.current.gain.setTargetAtTime(
        0,
        backgroundMusicGainRef.current.context.currentTime,
        0.02,
      );
    }

    if (clearSelection) {
      backgroundMusicSourceRef.current?.disconnect();
      backgroundMusicSourceRef.current = null;
      backgroundMusicGainRef.current?.disconnect();
      backgroundMusicGainRef.current = null;
      backgroundMusicDestinationRef.current?.stream.getTracks().forEach(track => track.stop());
      backgroundMusicDestinationRef.current = null;
      const audioContext = backgroundMusicContextRef.current;
      backgroundMusicContextRef.current = null;
      if (audioContext && audioContext.state !== 'closed') {
        await audioContext.close();
      }
      if (backgroundMusicUrlRef.current) URL.revokeObjectURL(backgroundMusicUrlRef.current);
      backgroundMusicUrlRef.current = '';
      setBackgroundMusicUrl('');
      setBackgroundMusicName('');
    }
  }, []);

  const handleBackgroundMusicFile = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    if (!file.type.startsWith('audio/')) {
      toast({ title: 'Choose an audio file', description: 'Select an MP3, WAV, OGG, or another supported audio file.', variant: 'destructive' });
      return;
    }

    await stopBackgroundMusic(true);
    const url = URL.createObjectURL(file);
    backgroundMusicUrlRef.current = url;
    setBackgroundMusicUrl(url);
    setBackgroundMusicName(file.name);
    if (backgroundMusicAudioRef.current) {
      backgroundMusicAudioRef.current.src = url;
      backgroundMusicAudioRef.current.load();
    }
  }, [stopBackgroundMusic]);

  const toggleBackgroundMusic = useCallback(async () => {
    if (!isHost) return;
    if (backgroundMusicPlaying) {
      await stopBackgroundMusic();
      return;
    }
    if (!backgroundMusicUrl || !backgroundMusicAudioRef.current || !lkRoomRef.current) {
      toast({ title: 'Choose music first', description: 'Select an audio file before playing background music.' });
      return;
    }

    try {
      const audio = backgroundMusicAudioRef.current;
      if (!backgroundMusicContextRef.current) {
        const context = new AudioContext();
        const source = context.createMediaElementSource(audio);
        const gain = context.createGain();
        const destination = context.createMediaStreamDestination();
        gain.gain.value = backgroundMusicVolume;
        source.connect(gain);
        gain.connect(context.destination);
        gain.connect(destination);
        backgroundMusicContextRef.current = context;
        backgroundMusicSourceRef.current = source;
        backgroundMusicGainRef.current = gain;
        backgroundMusicDestinationRef.current = destination;
      }

      const context = backgroundMusicContextRef.current;
      const destination = backgroundMusicDestinationRef.current;
      if (!context || !destination) throw new Error('Background music audio is not ready.');
      await context.resume();
      backgroundMusicGainRef.current?.gain.setTargetAtTime(
        backgroundMusicVolume,
        context.currentTime,
        0.02,
      );
      audio.loop = true;
      await audio.play();
      await lkRoomRef.current.publishBackgroundMusic(destination.stream.getAudioTracks()[0]);
      setBackgroundMusicPlaying(true);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      console.error('[InteractiveService] Could not play background music:', error);
      await stopBackgroundMusic();
      toast({
        title: 'Background Music Failed',
        description: error instanceof Error ? error.message : 'Could not play music in this room.',
        variant: 'destructive',
      });
    }
  }, [isHost, backgroundMusicPlaying, backgroundMusicUrl, backgroundMusicVolume, stopBackgroundMusic]);

  const handleBackgroundMusicVolume = useCallback((volume: number) => {
    setBackgroundMusicVolume(volume);
    if (backgroundMusicGainRef.current) {
      backgroundMusicGainRef.current.gain.setTargetAtTime(
        volume,
        backgroundMusicGainRef.current.context.currentTime,
        0.02,
      );
    }
  }, []);

  const toggleSystemAudio = useCallback(async () => {
    if (!isHost || !lkRoomRef.current) return;
    if (systemAudioSharing) {
      await lkRoomRef.current.stopSystemAudio();
      setSystemAudioSharing(false);
      return;
    }
    if (backgroundMusicPlaying) await stopBackgroundMusic();
    try {
      await lkRoomRef.current.publishSystemAudio(() => setSystemAudioSharing(false));
      const shared = lkRoomRef.current.getRoom().localParticipant.audioTrackPublications;
      const active = Array.from(shared.values()).some(pub => pub.source === 'screen_share_audio');
      setSystemAudioSharing(active);
      if (active) {
        toast({ title: 'Sharing computer sound', description: 'Everyone in the room now hears what plays on your computer (YouTube, music players, videos).' });
      }
    } catch (error) {
      setSystemAudioSharing(false);
      toast({
        title: 'Could not share computer sound',
        description: error instanceof Error ? error.message : 'Sound capture failed.',
        variant: 'destructive',
      });
    }
  }, [isHost, systemAudioSharing, backgroundMusicPlaying, stopBackgroundMusic]);

  const startScreenShare = useCallback(async () => {
    if (!lkRoomRef.current) return;
    try {
      const stream = await lkRoomRef.current.publishScreenShare();
      if (stream) {
        setIsScreenSharing(true);
        stream.getVideoTracks()[0]?.addEventListener('ended', () => setIsScreenSharing(false));
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') toast({ title: 'Screen Share Failed', description: err?.message });
    }
  }, []);

  const stopScreenShare = useCallback(async () => {
    if (!lkRoomRef.current) return;
    try { await lkRoomRef.current.stopScreenShare(); } catch {}
    setIsScreenSharing(false);
  }, []);

  const handleMuteParticipant = useCallback(async (identity: string) => {
    if (!lkRoomRef.current) return;
    try { await lkRoomRef.current.muteParticipant(identity); toast({ title: 'Mute Sent' }); } catch {}
  }, []);

  const handleToggleParticipantAudio = useCallback(async (identity: string, enabled: boolean) => {
    if (!lkRoomRef.current) return;
    try {
      await lkRoomRef.current.setParticipantAudioEnabled(identity, enabled);
      toast({ title: enabled ? 'Mic Enabled' : 'Mic Muted', description: 'The participant will receive the change immediately.' });
    } catch {}
  }, []);

  const handleToggleParticipantVideo = useCallback(async (identity: string, enabled: boolean) => {
    if (!lkRoomRef.current) return;
    try {
      await lkRoomRef.current.setParticipantVideoEnabled(identity, enabled);
      toast({ title: enabled ? 'Camera Enabled' : 'Camera Disabled', description: 'The participant will receive the change immediately.' });
    } catch {}
  }, []);

  const handleRemoveParticipant = useCallback((identity: string) => {
    toast({ title: 'Remove Participant', description: 'Server-side kick requires admin API.' });
  }, []);

  const syncRecordingParticipants = useCallback((participants: InteractiveParticipant[]) => {
    const activeVideoTracks = new Set<string>();
    const activeAudioTracks = new Set<string>();

    participants.forEach((participant) => {
      const videoTracks = [
        {
          key: `camera:${participant.identity}`,
          track: participant.isHost && !participant.isVideoOff
            ? participant.videoTrack?.mediaStreamTrack
            : undefined,
        },
        {
          key: `screen:${participant.identity}`,
          track: participant.screenShareTrack?.mediaStreamTrack,
        },
      ];
      videoTracks.forEach(({ key, track }) => {
        if (track?.readyState !== 'live') return;

        activeVideoTracks.add(key);
        const existing = recordingVideosRef.current.get(key);
        if (existing?.track === track) return;
        if (existing) {
          existing.element.pause();
          existing.element.srcObject = null;
        }
        const element = document.createElement('video');
        element.muted = true;
        element.playsInline = true;
        element.srcObject = new MediaStream([track]);
        void element.play().catch((error: unknown) => {
          console.warn('Could not start a meeting video track in the recording:', error);
        });
        recordingVideosRef.current.set(key, { track, element });
      });

      const audioTracks = [
        !participant.isMuted ? participant.audioTrack?.mediaStreamTrack : undefined,
        participant.backgroundMusicTrack?.mediaStreamTrack,
        participant.screenShareAudioTrack?.mediaStreamTrack,
      ];
      audioTracks.forEach((audioTrack, index) => {
        const key = index === 0 ? participant.identity : `${participant.identity}:${index === 1 ? 'background-music' : 'shared-audio'}`;
        if (audioTrack?.readyState !== 'live') return;

        activeAudioTracks.add(key);
        const existing = recordingAudioSourcesRef.current.get(key);
        if (!existing || existing.track !== audioTrack) {
          existing?.source.disconnect();
          const audioContext = recordingAudioContextRef.current;
          const destination = recordingAudioDestinationRef.current;
          if (audioContext && destination) {
            const source = audioContext.createMediaStreamSource(new MediaStream([audioTrack]));
            source.connect(destination);
            recordingAudioSourcesRef.current.set(key, { track: audioTrack, source });
          }
        }
      });
    });

    recordingVideosRef.current.forEach((video, identity) => {
      if (!activeVideoTracks.has(identity)) {
        video.element.pause();
        video.element.srcObject = null;
        recordingVideosRef.current.delete(identity);
      }
    });

    recordingAudioSourcesRef.current.forEach((audio, identity) => {
      if (!activeAudioTracks.has(identity)) {
        audio.source.disconnect();
        recordingAudioSourcesRef.current.delete(identity);
      }
    });
  }, []);

  const stopRecordingComposition = useCallback(() => {
    if (recordingFrameRef.current !== null) {
      cancelAnimationFrame(recordingFrameRef.current);
      recordingFrameRef.current = null;
    }
    recordingVideosRef.current.forEach(({ element }) => {
      element.pause();
      element.srcObject = null;
    });
    recordingVideosRef.current.clear();
    recordingAudioSourcesRef.current.forEach(({ source }) => source.disconnect());
    recordingAudioSourcesRef.current.clear();
    recordingAudioDestinationRef.current = null;

    const audioContext = recordingAudioContextRef.current;
    recordingAudioContextRef.current = null;
    if (audioContext && audioContext.state !== 'closed') {
      void audioContext.close().catch((error: unknown) => {
        console.error('Could not close the meeting recording audio context:', error);
      });
    }

    if (localRecordingStreamRef.current) {
      localRecordingStreamRef.current.getTracks().forEach(track => track.stop());
      localRecordingStreamRef.current = null;
    }
    recordingCanvasRef.current = null;
  }, []);

  useEffect(() => {
    if (isRecording) syncRecordingParticipants(lkParticipants);
  }, [isRecording, lkParticipants, syncRecordingParticipants]);

  // ─── Recording ────────────────────────────────────────────────────────
  const toggleRecording = useCallback(async () => {
    if (isRecording) {
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
      if (!recorder || recorder.state === 'inactive') {
        stopRecordingComposition();
      }

      setIsRecording(false);
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      if (activeRoom?.id) {
        await supabase.from('interactive_service_rooms').update({ is_recording: false }).eq('id', activeRoom.id);
      }
      toast({ title: 'Recording Stopped', description: 'Finishing the recording and saving the file...' });
    } else {
      if (!isHost) {
        toast({ title: 'Host only', description: 'Only host can start recording.' });
        return;
      }

      if (!lkParticipants.some(participant => participant.videoTrack || participant.screenShareTrack || participant.audioTrack)) {
        toast({ title: 'No meeting media', description: 'Wait for video, screen sharing, or audio to connect before recording.', variant: 'destructive' });
        return;
      }

      const hasVideoSource = lkParticipants.some(participant => {
        const cameraTrack = participant.isHost && !participant.isVideoOff
          ? participant.videoTrack?.mediaStreamTrack
          : undefined;
        const screenTrack = participant.screenShareTrack?.mediaStreamTrack;
        return cameraTrack?.readyState === 'live' || screenTrack?.readyState === 'live';
      });
      if (!hasVideoSource) {
        toast({
          title: 'Video Required',
          description: 'Turn on the host camera or start a screen share before recording.',
          variant: 'destructive',
        });
        return;
      }

      try {
        // Must run first: the save dialog only opens while the click that started recording is still fresh.
        recordingFileNameRef.current = makeRecordingFileName(activeRoom?.title || 'Meeting');
        recordingFileSinkRef.current = await openRecordingFile(recordingFileNameRef.current);
        if (!recordingFileSinkRef.current) {
          toast({
            title: 'No save location chosen',
            description: 'The recording will download to your Downloads folder when you stop it.',
          });
        }

        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const context = canvas.getContext('2d', { alpha: false });
        if (!context || typeof canvas.captureStream !== 'function') {
          throw new Error('This browser does not support meeting recording.');
        }

        const canvasStream = canvas.captureStream(30);
        const audioContext = new AudioContext();
        const audioDestination = audioContext.createMediaStreamDestination();
        recordingCanvasRef.current = canvas;
        recordingAudioContextRef.current = audioContext;
        recordingAudioDestinationRef.current = audioDestination;
        syncRecordingParticipants(lkParticipants);
        await audioContext.resume();

        const recordingStream = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...audioDestination.stream.getAudioTracks(),
        ]);
        localRecordingStreamRef.current = recordingStream;
        recordingChunksRef.current = [];

        const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
            ? 'video/webm;codecs=vp8,opus'
            : 'video/webm';
        const recorder = new MediaRecorder(recordingStream, {
          mimeType: preferredMime,
          videoBitsPerSecond: 4_500_000,
          audioBitsPerSecond: 192_000,
        });
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            recordingChunksRef.current.push(event.data);
            recordingFileSinkRef.current?.write(event.data);
          }
        };

        recorder.onstop = async () => {
          const sink = recordingFileSinkRef.current;
          recordingFileSinkRef.current = null;
          const filename = recordingFileNameRef.current || makeRecordingFileName(activeRoom?.title || 'Meeting');
          try {
            const blob = new Blob(recordingChunksRef.current, { type: preferredMime });
            if (blob.size === 0) {
              await sink?.abort();
              toast({ title: 'Save Failed', description: 'The recording was empty. Try recording again.', variant: 'destructive' });
              return;
            }

            // Save a real file first so the video lands in the folder the user chose (Videos by default).
            let savedFileName: string | null = null;
            if (sink) {
              try {
                await sink.close();
                savedFileName = sink.name;
              } catch (fileError) {
                console.error('Could not write the recording to the chosen file:', fileError);
              }
            }
            if (!savedFileName) {
              downloadRecording(blob, filename);
            }

            const recordingId = `service-recording-${Date.now()}`;
            const file: LocalVideoFile = {
              id: recordingId,
              filename: `${recordingId}.webm`,
              blob,
              size: blob.size,
              mimeType: preferredMime,
              createdAt: new Date(),
              metadata: {
                title: `${activeRoom?.title || 'Service'} Recording`,
                description: `Recorded meeting from room ${activeRoom?.room_code || 'unknown'}`,
                resolution: '720p',
                channelId: activeRoom?.room_code || 'interactive-service',
                userId: user?.id || undefined,
              },
            };

            let libraryError: string | null = null;
            try {
              await localVideoStorage.saveVideo(file);
            } catch (err) {
              libraryError = err instanceof Error ? err.message : 'Could not add it to the in-app library.';
            }

            toast({
              title: 'Recording Saved',
              description: savedFileName
                ? `Saved as "${savedFileName}" in the folder you chose.${libraryError ? ' (It could not be added to the in-app library.)' : ''}`
                : `Your recording was downloaded as "${filename}" (check your Downloads folder).${libraryError ? ' (It could not be added to the in-app library.)' : ''}`,
            });
          } catch (err) {
            const message = err instanceof Error ? err.message : 'Could not save recording locally.';
            toast({ title: 'Save Failed', description: message, variant: 'destructive' });
          } finally {
            recordingChunksRef.current = [];
            mediaRecorderRef.current = null;
            stopRecordingComposition();
          }
        };

        let lastDrawTime = 0;
        const drawFrame = (timestamp: number) => {
          const activeCanvas = recordingCanvasRef.current;
          const drawContext = activeCanvas?.getContext('2d');
          if (!activeCanvas || !drawContext) return;
          if (timestamp - lastDrawTime < 1000 / 30) {
            recordingFrameRef.current = requestAnimationFrame(drawFrame);
            return;
          }
          lastDrawTime = timestamp;

          drawContext.fillStyle = '#111827';
          drawContext.fillRect(0, 0, activeCanvas.width, activeCanvas.height);
          const entries = Array.from(recordingVideosRef.current.entries());
          const hostIdentity = lkParticipants.find(participant => participant.isHost)?.identity;
          const screenShare = entries.find(([key]) => key === `screen:${hostIdentity}`)
            || entries.find(([key]) => key.startsWith('screen:'));
          const usableScreenShare = screenShare?.[1].element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
            && screenShare[1].element.videoWidth > 0
            ? screenShare
            : undefined;
          const camera = hostIdentity ? recordingVideosRef.current.get(`camera:${hostIdentity}`) : undefined;
          const primaryVideo = usableScreenShare?.[1].element || camera?.element;
          if (primaryVideo && primaryVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && primaryVideo.videoWidth > 0) {
            const isScreenShare = Boolean(usableScreenShare);
            const scale = isScreenShare
              ? Math.min(activeCanvas.width / primaryVideo.videoWidth, activeCanvas.height / primaryVideo.videoHeight)
              : Math.max(activeCanvas.width / primaryVideo.videoWidth, activeCanvas.height / primaryVideo.videoHeight);
            const width = primaryVideo.videoWidth * scale;
            const height = primaryVideo.videoHeight * scale;
            try {
              drawContext.drawImage(primaryVideo, (activeCanvas.width - width) / 2, (activeCanvas.height - height) / 2, width, height);
            } catch (error) {
              console.warn('Could not draw the meeting video into the recording:', error);
            }

            if (isScreenShare && camera?.element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && camera.element.videoWidth > 0) {
              const insetWidth = 256;
              const insetHeight = 144;
              const insetX = activeCanvas.width - insetWidth - 24;
              const insetY = activeCanvas.height - insetHeight - 24;
              const cameraScale = Math.max(insetWidth / camera.element.videoWidth, insetHeight / camera.element.videoHeight);
              const cameraWidth = camera.element.videoWidth * cameraScale;
              const cameraHeight = camera.element.videoHeight * cameraScale;
              drawContext.save();
              try {
                drawContext.beginPath();
                drawContext.rect(insetX, insetY, insetWidth, insetHeight);
                drawContext.clip();
                drawContext.fillStyle = '#000000';
                drawContext.fillRect(insetX, insetY, insetWidth, insetHeight);
                drawContext.drawImage(
                  camera.element,
                  insetX + (insetWidth - cameraWidth) / 2,
                  insetY + (insetHeight - cameraHeight) / 2,
                  cameraWidth,
                  cameraHeight,
                );
              } catch (error) {
                console.warn('Could not draw the host camera inset into the meeting recording:', error);
              } finally {
                drawContext.restore();
              }
            }
          } else {
            drawContext.fillStyle = '#ffffff';
            drawContext.font = '24px sans-serif';
            drawContext.textAlign = 'center';
            drawContext.fillText('Meeting video unavailable', activeCanvas.width / 2, activeCanvas.height / 2);
            drawContext.textAlign = 'start';
          }

          const logo = recordingLogoRef.current;
          if (logo?.complete && logo.naturalWidth > 0) {
            const padding = 32;
            const scale = Math.min(1, (activeCanvas.width * 0.18) / logo.naturalWidth, (activeCanvas.height * 0.18) / logo.naturalHeight);
            const width = logo.naturalWidth * scale;
            const height = logo.naturalHeight * scale;
            drawContext.globalAlpha = 0.9;
            try {
              drawContext.drawImage(logo, activeCanvas.width - width - padding, padding, width, height);
            } catch (error) {
              console.warn('Could not draw the recording logo:', error);
            } finally {
              drawContext.globalAlpha = 1;
            }
          }

          recordingFrameRef.current = requestAnimationFrame(drawFrame);
        };

        recorder.start(1000);
        recordingFrameRef.current = requestAnimationFrame(drawFrame);
        setIsRecording(true);
        setRecordingDuration(0);
        recordingTimerRef.current = setInterval(() => setRecordingDuration(prev => prev + 1), 1000);
        if (activeRoom?.id) {
          const { error } = await supabase.from('interactive_service_rooms').update({ is_recording: true }).eq('id', activeRoom.id);
          if (error) console.error('Could not update the meeting recording status:', error);
        }
        toast({ title: 'Recording Started', description: recordingFileSinkRef.current ? `Recording to "${recordingFileSinkRef.current.name}".` : 'Meeting video and audio are being recorded.' });
      } catch (error) {
        stopRecordingComposition();
        void recordingFileSinkRef.current?.abort();
        recordingFileSinkRef.current = null;
        const message = error instanceof Error ? error.message : 'Could not start meeting recording.';
        toast({ title: 'Recording Failed', description: message, variant: 'destructive' });
      }
    }
  }, [isRecording, activeRoom, isHost, user?.id, lkParticipants, syncRecordingParticipants, stopRecordingComposition]);

  const formatRecordingTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const formatElapsedTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600).toString().padStart(2, '0');
    const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  // ─── Fullscreen ───────────────────────────────────────────────────────
  const toggleFullscreen = useCallback(() => {
    if (!serviceContainerRef.current) return;
    if (!document.fullscreenElement) {
      serviceContainerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  }, []);

  // ─── Leave service ────────────────────────────────────────────────────
  const handleLeaveService = useCallback(async () => {
    await stopBackgroundMusic(true);
    await stopRoomPresence();
    if (lkRoomRef.current) {
      await lkRoomRef.current.disconnect();
      lkRoomRef.current = null;
    }
    stopLobbyPhoneCameraSession();
    // Mark room inactive if host
    if (isHost && activeRoom?.id) {
      await supabase.from('interactive_service_rooms').update({ is_active: false, participant_count: 0 }).eq('id', activeRoom.id);
    }
    if (isRecording && recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    if (meetingTimerRef.current) {
      clearInterval(meetingTimerRef.current);
      meetingTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingComposition();
    }
    setLkParticipants([]);
    setConnectionState('disconnected');
    setInService(false);
    setActiveRoomView('standard');
    setActiveRoom(null);
    setIsHost(false);
    setDisplayedPrayer(null);
    setIsScreenSharing(false);
    setIsRecording(false);
    setRecordingDuration(0);
    setMeetingDuration(0);
    setUnreadChatCount(0);
    setFocusedParticipantId(null);
    setVideoOn(true);
    setMicOn(true);
    setConnecting(false);
    setLobbyCameraSource('computer');
    toast({ title: 'Left Chat Room', description: 'You have left the chat room.' });

  }, [isHost, activeRoom, isRecording, stopLobbyPhoneCameraSession, stopRecordingComposition, stopBackgroundMusic, stopRoomPresence]);

  // ─── Cleanup on unmount ───────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (lkRoomRef.current) { lkRoomRef.current.disconnect().catch(() => {}); lkRoomRef.current = null; }
      void stopRoomPresence();
      void stopBackgroundMusic(true);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (meetingTimerRef.current) clearInterval(meetingTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        stopRecordingComposition();
      }
      recordingLogoLoadRef.current += 1;
      if (recordingLogoUrlRef.current) URL.revokeObjectURL(recordingLogoUrlRef.current);
      stopLobbyPreview();
      phonePcRef.current?.close();
      if (phoneChannelRef.current) void supabase.removeChannel(phoneChannelRef.current);
      phoneRemoteStreamRef.current?.getTracks().forEach(track => track.stop());
    };
  }, [stopRecordingComposition, stopBackgroundMusic, stopRoomPresence]);

  // ─── Listen for data messages ─────────────────────────────────────────
  useEffect(() => {
    if (!lkRoomRef.current || !inService) return;
    const room = lkRoomRef.current.getRoom();
    const handleDataReceived = async (payload: Uint8Array) => {
      try {
        const message = JSON.parse(new TextDecoder().decode(payload));
        const currentUserId = user?.id || '';
        if (message.type === 'room-moderation' && message.target === currentUserId) {
          await lkRoomRef.current?.handleModerationAction(message);

          if (message.action === 'mute-audio') {
            setMicOn(false);
            toast({ title: 'Microphone muted', description: 'The host muted your microphone.' });
          } else if (message.action === 'unmute-audio') {
            setMicOn(true);
            toast({ title: 'Microphone unmuted', description: 'The host enabled your microphone.' });
          } else if (message.action === 'mute-video') {
            setVideoOn(false);
            toast({ title: 'Camera disabled', description: 'The host turned off your camera.' });
          } else if (message.action === 'unmute-video') {
            setVideoOn(true);
            toast({ title: 'Camera enabled', description: 'The host turned on your camera.' });
          }
        }
      } catch {}
    };
    room.on(RoomEvent.DataReceived, handleDataReceived);
    return () => { room.off(RoomEvent.DataReceived, handleDataReceived); };
  }, [inService, user]);

  // ─── Room prayer request subscription ─────────────────────────────────
  useEffect(() => {
    if (!inService || !activeRoom?.room_code) return;
    const roomCode = activeRoom.room_code;
    const loadPrayers = async () => {
      const { data, error } = await supabase
        .from('prayer_requests')
        .select('*')
        .eq('room_code', roomCode)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) {
        console.error('Could not load room prayer requests:', error);
        return;
      }
      if (data) {
        setPrayerRequests(data as PrayerRequest[]);
        setPendingPrayerCount(data.filter((prayer) => prayer.status === 'pending').length);
      }
    };
    void loadPrayers();
    const channel = supabase.channel(`prayer-feed:${roomCode}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'prayer_requests',
        filter: `room_code=eq.${roomCode}`,
      }, () => {
        void loadPrayers();
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'prayer_requests',
        filter: `room_code=eq.${roomCode}`,
      }, (payload) => {
        const updated = payload.new as PrayerRequest;
        setPrayerRequests((current) => current.map((prayer) => prayer.id === updated.id ? updated : prayer));
        void loadPrayers();
      })
      .on('postgres_changes', {
        event: 'DELETE',
        schema: 'public',
        table: 'prayer_requests',
        filter: `room_code=eq.${roomCode}`,
      }, (payload) => {
        const deleted = payload.old as PrayerRequest;
        setPrayerRequests((current) => current.filter((prayer) => prayer.id !== deleted.id));
        void loadPrayers();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [inService, activeRoom?.room_code]);

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedField(field);
      toast({ title: 'Copied!' });
      setTimeout(() => setCopiedField(null), 2000);
    });
  };

  const handleToggleDonations = async () => {
    if (!isHost || !activeRoom?.id || !user?.id || activeRoom.host_id !== user.id) {
      toast({
        title: 'Unable to update giving',
        description: 'Only the host of a saved room can change its donation setting.',
        variant: 'destructive',
      });
      return;
    }

    const donationsEnabled = !activeRoom.donations_enabled;
    setUpdatingDonationSetting(true);
    try {
      const { data, error } = await supabase
        .from('interactive_service_rooms')
        .update({ donations_enabled: donationsEnabled })
        .eq('id', activeRoom.id)
        .eq('host_id', user.id)
        .select('*')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('Room not found or host permission was denied.');

      const updatedRoom = data as ServiceRoom;
      setActiveRoom(updatedRoom);
      setActiveRooms(current => current.map(room => room.id === updatedRoom.id ? updatedRoom : room));
      toast({
        title: donationsEnabled ? 'Giving enabled' : 'Giving disabled',
        description: donationsEnabled
          ? 'Participants can now open the donation options.'
          : 'Participants can no longer open the donation options.',
      });
    } catch (error) {
      console.error('[InteractiveService] Could not update room donation setting:', error);
      toast({
        title: 'Unable to update giving',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setUpdatingDonationSetting(false);
    }
  };

  const handleEditRoom = (room: ServiceRoom) => {
    setEditingRoom(room);
    setFormTitle(room.title || '');
    setFormDescription(room.description || '');
    setFormServiceType(room.service_type || 'church-service');
    if (room.scheduled_time) {
      const scheduledDate = new Date(room.scheduled_time);
      scheduledDate.setMinutes(scheduledDate.getMinutes() - scheduledDate.getTimezoneOffset());
      setFormScheduledTime(scheduledDate.toISOString().slice(0, 16));
    } else {
      setFormScheduledTime('');
    }
    setFormMaxParticipants(room.max_participants || 100);
    setFormWaitingRoom(Boolean(room.waiting_room_enabled));
    setFormPermanentRoom(Boolean(room.is_permanent));
    setFormPermanentRoomId(room.room_code);
    setFormEventPoster(null);
    setFormRoomBanner(null);
    setFormEventPosterUrl(room.event_poster || null);
    setFormRoomBannerUrl(room.room_banner || null);
    if (eventPosterInputRef.current) eventPosterInputRef.current.value = '';
    if (roomBannerInputRef.current) roomBannerInputRef.current.value = '';
    setShowCreateModal(true);
  };

  const handleCloseRoomModal = () => {
    setShowCreateModal(false);
    setEditingRoom(null);
    setFormTitle('');
    setFormDescription('');
    setFormServiceType('church-service');
    setFormScheduledTime('');
    setFormMaxParticipants(100);
    setFormWaitingRoom(false);
    setFormPermanentRoom(false);
    setFormPermanentRoomId('');
    setFormEventPoster(null);
    setFormRoomBanner(null);
    setFormEventPosterUrl(null);
    setFormRoomBannerUrl(null);
    if (eventPosterInputRef.current) eventPosterInputRef.current.value = '';
    if (roomBannerInputRef.current) roomBannerInputRef.current.value = '';
  };

  const handleCreateRoom = useCallback(async () => {
    if (!formTitle.trim()) { toast({ title: 'Error', description: 'Service title is required.' }); return; }

    for (const [label, file] of [['Event Poster', formEventPoster], ['Room Banner', formRoomBanner]] as const) {
      if (!file) continue;
      const validationError = getStreamThumbnailValidationError(file);
      if (validationError) {
        toast({ title: `Invalid ${label}`, description: validationError, variant: 'destructive' });
        return;
      }
    }

    setCreating(true);
    const normalizedPermanentRoomId = formPermanentRoom ? normalizePermanentRoomId(formPermanentRoomId) : '';
    if (formPermanentRoom && normalizedPermanentRoomId.length < 3) {
      toast({
        title: 'Permanent Room ID Required',
        description: 'Enter at least 3 characters using letters, numbers, or hyphens.',
        variant: 'destructive',
      });
      setCreating(false);
      return;
    }

    const roomCode = formPermanentRoom ? normalizedPermanentRoomId : generateRoomCode();
    const joinUrl = `${getSiteOrigin()}/join/${roomCode}`;
    const validHostId = getValidUuidOrNull(profile?.id) ?? getValidUuidOrNull(user?.id);

    try {
      const [eventPosterUrl, roomBannerUrl] = await Promise.all([
        formEventPoster ? uploadRoomImage(formEventPoster, user?.id || '') : Promise.resolve(formEventPosterUrl),
        formRoomBanner ? uploadRoomImage(formRoomBanner, user?.id || '') : Promise.resolve(formRoomBannerUrl),
      ]);
      let dbRoom: ServiceRoom | null = null;

      if (editingRoom) {
        const ownerId = [getValidUuidOrNull(user?.id), getValidUuidOrNull(profile?.id)]
          .find(id => id === editingRoom.host_id);
        if (!ownerId) {
          throw new Error('Only the room owner can edit this room.');
        }

        const { data: updatedRoom, error } = await supabase
          .from('interactive_service_rooms')
          .update({
            title: formTitle.trim(),
            description: formDescription.trim(),
            service_type: formServiceType,
            scheduled_time: formScheduledTime || new Date().toISOString(),
            max_participants: formMaxParticipants,
            waiting_room_enabled: formWaitingRoom,
            event_poster: eventPosterUrl,
            room_banner: roomBannerUrl,
          })
          .eq('id', editingRoom.id)
          .eq('host_id', ownerId)
          .select('*')
          .maybeSingle();

        if (error) throw error;
        if (!updatedRoom) throw new Error('Room not found or you do not own it.');
        dbRoom = updatedRoom as ServiceRoom;
        const savedRoom = dbRoom;
        setActiveRooms(current => current.map(room => room.id === savedRoom.id ? savedRoom : room));
        setActiveRoom(current => current?.id === savedRoom.id ? savedRoom : current);
        toast({ title: 'Room Updated', description: 'Your room details and images have been saved.' });
      } else if (formPermanentRoom) {
        const { data: existingRoom } = await supabase
          .from('interactive_service_rooms')
          .select('*')
          .eq('room_code', roomCode)
          .maybeSingle();

        if (existingRoom) {
          if (existingRoom.host_id && existingRoom.host_id !== user?.id) {
            throw new Error('This permanent room ID is already in use. Choose another one.');
          }

          const { data: updatedRoom, error: updateError } = await supabase
            .from('interactive_service_rooms')
            .update({
              title: formTitle.trim(),
              description: formDescription.trim(),
              host_id: validHostId,
              host_name: profile?.name || 'Host',
              host_email: profile?.email || '',
              service_type: formServiceType,
              scheduled_time: formScheduledTime || new Date().toISOString(),
              max_participants: formMaxParticipants,
              is_permanent: true,
              join_link: joinUrl,
              waiting_room_enabled: formWaitingRoom,
              event_poster: eventPosterUrl ?? existingRoom.event_poster ?? null,
              room_banner: roomBannerUrl ?? existingRoom.room_banner ?? null,
            })
            .eq('id', existingRoom.id)
            .select('*')
            .single();

          if (updateError) throw updateError;
          dbRoom = updatedRoom as ServiceRoom;
        }
      }

      if (!dbRoom) {
        const roomId = crypto.randomUUID();
        const { data: createdRoom, error } = await supabase.from('interactive_service_rooms').insert({
          id: roomId,
          room_code: roomCode,
          title: formTitle.trim(),
          description: formDescription.trim(),
          host_id: validHostId,
          host_name: profile?.name || 'Host',
          host_email: profile?.email || '',
          service_type: formServiceType,
          scheduled_time: formScheduledTime || new Date().toISOString(),
          max_participants: formMaxParticipants,
          is_active: !formPermanentRoom,
          is_permanent: formPermanentRoom,
          join_link: joinUrl,
          waiting_room_enabled: formWaitingRoom,
          event_poster: eventPosterUrl,
          room_banner: roomBannerUrl,
        }).select('*').single();

        if (error) throw error;
        dbRoom = createdRoom as ServiceRoom;
      }



      if (!dbRoom) throw new Error('Failed to create room');

      setShowCreateModal(false);
      setFormTitle('');
      setFormDescription('');
      setFormServiceType('church-service');
      setFormScheduledTime('');
      setFormMaxParticipants(100);
      setFormWaitingRoom(false);
      setFormPermanentRoom(false);
      setFormPermanentRoomId('');
      setFormEventPoster(null);
      setFormRoomBanner(null);
      setFormEventPosterUrl(null);
      setFormRoomBannerUrl(null);
      setEditingRoom(null);
      if (eventPosterInputRef.current) eventPosterInputRef.current.value = '';
      if (roomBannerInputRef.current) roomBannerInputRef.current.value = '';

      if (!editingRoom) {
        setLobbyRoom(dbRoom);
        setLobbyIsHost(true);
        setLobbyDisplayName(profile?.name || 'Host');
        setInLobby(true);
      }
    } catch (err: any) {
      console.error(editingRoom ? 'Update room error:' : 'Create room error:', err);
      toast({ title: 'Error', description: err.message || (editingRoom ? 'Failed to update room.' : 'Failed to create room.') });
    }
    setCreating(false);
  }, [editingRoom, formTitle, formDescription, formServiceType, formScheduledTime, formMaxParticipants, formWaitingRoom, formPermanentRoom, formPermanentRoomId, formEventPoster, formRoomBanner, formEventPosterUrl, formRoomBannerUrl, profile, user]);


  // ─── Join from lobby ──────────────────────────────────────────────────
  const handleJoinFromLobby = useCallback(async () => {
    if (!lobbyRoom) return;

    let previewStream = lobbyStream;
    if (lobbyIsHost && lobbyCameraSource === 'phone') {
      const hasLivePhoneVideo = previewStream?.getVideoTracks().some(track => track.readyState === 'live');
      if (phoneConnectionStatus !== 'connected' || !hasLivePhoneVideo) {
        toast({
          title: 'Phone camera not connected',
          description: 'Scan the QR code and wait for the phone camera preview before starting the meeting.',
          variant: 'destructive',
        });
        return;
      }
    }

    let startedLiveSessionId: string | null = null;
    try {
      if (!previewStream) {
        previewStream = await requestLobbyMediaAccess(lobbySelectedVideo || undefined, lobbySelectedAudio || undefined);
      }
    } catch (error) {
      console.error('[InteractiveService] Could not prepare the lobby camera:', error);
      return;
    }

    setInLobby(false);
    setActiveRoom(lobbyRoom);
    setIsHost(lobbyIsHost);
    setInService(true);

    try {
      if (lobbyIsHost && lobbyRoom.id) {
        if (lobbyRoom.is_permanent) {
          const nextLiveSessionId = crypto.randomUUID();
          let startedRoom: { id: string } | null = null;

          if (!lobbyRoom.is_active) {
            const { data, error } = await supabase
              .from('interactive_service_rooms')
              .update({ is_active: true, live_session_id: nextLiveSessionId })
              .eq('id', lobbyRoom.id)
              .eq('is_active', false)
              .select('id')
              .maybeSingle();
            if (error) throw error;
            startedRoom = data;
          } else if (!lobbyRoom.live_session_id && lobbyRoom.participant_count === 0) {
            const { data, error } = await supabase
              .from('interactive_service_rooms')
              .update({ live_session_id: nextLiveSessionId })
              .eq('id', lobbyRoom.id)
              .eq('is_active', true)
              .is('live_session_id', null)
              .eq('participant_count', 0)
              .select('id')
              .maybeSingle();
            if (error) throw error;
            startedRoom = data;
          }

          if (startedRoom) startedLiveSessionId = nextLiveSessionId;
        } else {
          const { error } = await supabase
            .from('interactive_service_rooms')
            .update({ is_active: true })
            .eq('id', lobbyRoom.id);
          if (error) throw error;
        }
      }
      await connectToLiveKit(lobbyRoom.room_code, lobbyIsHost, previewStream || undefined, lobbyRoom.id || undefined);

      if (startedLiveSessionId) {
        try {
          const { data, error } = await supabase.functions.invoke('notify-permanent-room-subscribers', {
            body: { roomId: lobbyRoom.id, liveSessionId: startedLiveSessionId },
          });
          if (error) throw error;
          if (data?.failed > 0) {
            toast({
              title: 'Meeting is live',
              description: `Some subscribers could not be notified (${data.sent} sent, ${data.failed} failed).`,
              variant: 'destructive',
            });
          }
        } catch (notificationError) {
          console.error('Could not notify permanent room subscribers:', notificationError);
          toast({
            title: 'Meeting is live, but alerts failed',
            description: notificationError instanceof Error ? notificationError.message : 'Room subscribers could not be notified.',
            variant: 'destructive',
          });
        }
      }
    } catch (error: unknown) {
      console.error('[InteractiveService] Could not start the meeting:', error);
      if (startedLiveSessionId && lobbyRoom.id) {
        const { error: resetError } = await supabase
          .from('interactive_service_rooms')
          .update({ is_active: false, participant_count: 0 })
          .eq('id', lobbyRoom.id)
          .eq('live_session_id', startedLiveSessionId);
        if (resetError) console.error('[InteractiveService] Could not reset the failed room start:', resetError);
      }
      setInService(false);
      setInLobby(true);
      toast({
        title: 'Meeting failed to start',
        description: error instanceof Error ? error.message : 'Could not connect to the meeting room.',
        variant: 'destructive',
      });
    }
  }, [lobbyRoom, lobbyIsHost, lobbyCameraSource, phoneConnectionStatus, lobbyStream, connectToLiveKit, lobbySelectedVideo, lobbySelectedAudio, requestLobbyMediaAccess]);

  // ─── Cancel lobby ─────────────────────────────────────────────────────
  const handleCancelLobby = useCallback(() => {
    stopLobbyPreview();
    stopLobbyPhoneCameraSession();
    setLobbyCameraSource('computer');
    setInLobby(false);
    setLobbyRoom(null);
  }, [stopLobbyPreview, stopLobbyPhoneCameraSession]);

  // ─── Join Service as Participant ──────────────────────────────────────
  const handleJoinService = useCallback(async () => {
    if (!joinLink.trim()) { toast({ title: 'Error', description: 'Please enter a service link or room code.' }); return; }
    let roomCode = joinLink.trim();
    const match = roomCode.match(/\/join\/([a-z0-9-]+)/);
    if (match) roomCode = match[1];

    // Try to find room in DB
    const { data: dbRoom } = await supabase.from('interactive_service_rooms').select('*').eq('room_code', roomCode).maybeSingle();

    const room: ServiceRoom = dbRoom || {
      id: '', room_code: roomCode, title: 'Chat Room', description: '', host_id: '', host_name: '', host_email: '', service_type: 'church-service', scheduled_time: new Date().toISOString(),

      join_link: `${getSiteOrigin()}/join/${roomCode}`, max_participants: 100,
      is_active: true, participant_count: 0, waiting_room_enabled: false, is_recording: false,
      donations_enabled: false, created_at: new Date().toISOString(),
    };

    setShowJoinModal(false);
    setLobbyRoom(room);
    setLobbyIsHost(false);
    setLobbyDisplayName(profile?.name || '');
    setInLobby(true);
  }, [joinLink, profile]);

  // ─── Join active room from discovery ──────────────────────────────────
  const handleJoinActiveRoom = useCallback(async (room: ServiceRoom, asHost: boolean) => {
    setLobbyRoom(room);
    setLobbyIsHost(asHost);
    setLobbyDisplayName(profile?.name || '');
    setInLobby(true);
  }, [profile]);


  const handleSubmitPrayer = async () => {
    if (!user?.id) {
      setShowAuthModal(true);
      return;
    }
    if (!prayerText.trim() || !activeRoom?.room_code || savingPrayerId) return;

    try {
      const { data, error } = await supabase.from('prayer_requests').insert({
        user_id: user.id,
        room_code: activeRoom.room_code,
        name: prayerName.trim() || profile?.name || 'Anonymous',
        request_text: prayerText.trim(),
        is_urgent: prayerUrgent,
        status: 'pending',
      }).select('id').single();
      if (error) throw error;

      setPrayerName('');
      setPrayerText('');
      setPrayerUrgent(false);
      toast({
        title: 'Prayer submitted',
        description: activeRoom.is_permanent ? 'Room subscribers will be notified.' : 'Your request was shared in this room.',
      });

      if (activeRoom.is_permanent && data?.id) {
        try {
          const { error: notificationError, data: notificationData } = await supabase.functions.invoke(
            'notify-room-activity-subscribers',
            { body: { eventType: 'prayer', eventId: data.id } },
          );
          if (notificationError) throw notificationError;
          if (notificationData?.failed > 0) {
            toast({
              title: 'Prayer submitted, some alerts failed',
              description: `${notificationData.sent} subscribers notified; ${notificationData.failed} could not be reached.`,
              variant: 'destructive',
            });
          }
        } catch (notificationError) {
          console.error('Could not notify room subscribers about prayer request:', notificationError);
          toast({
            title: 'Prayer submitted, but alerts failed',
            description: notificationError instanceof Error ? notificationError.message : 'Room subscribers could not be notified.',
            variant: 'destructive',
          });
        }
      }
    } catch (error) {
      console.error('Could not submit room prayer request:', error);
      toast({
        title: 'Could not submit prayer request',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleAcceptPrayer = async (prayer: PrayerRequest) => {
    if (!user?.id || !activeRoom?.room_code) return;
    try {
      const { data, error } = await supabase
        .from('prayer_requests')
        .update({ status: 'prayed', prayed_at: new Date().toISOString(), prayed_by: user.id })
        .eq('id', prayer.id)
        .eq('room_code', activeRoom.room_code)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('This prayer request could not be updated.');
      setDisplayedPrayer(prayer);
      toast({ title: 'Prayer marked as prayed' });
    } catch (error) {
      console.error('Could not update room prayer status:', error);
      toast({
        title: 'Could not update prayer status',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleSavePrayerEdit = async (prayer: PrayerRequest) => {
    if (!user?.id || !activeRoom?.room_code || prayer.user_id !== user.id || !editingPrayerText.trim()) return;
    setSavingPrayerId(prayer.id);
    try {
      const { data, error } = await supabase
        .from('prayer_requests')
        .update({ request_text: editingPrayerText.trim() })
        .eq('id', prayer.id)
        .eq('user_id', user.id)
        .eq('room_code', activeRoom.room_code)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('This prayer request could not be updated.');
      setPrayerRequests((current) => current.map((item) => item.id === prayer.id
        ? { ...item, request_text: editingPrayerText.trim() }
        : item));
      setEditingPrayerId(null);
      setEditingPrayerText('');
      toast({ title: 'Prayer request updated' });
    } catch (error) {
      console.error('Could not edit room prayer request:', error);
      toast({
        title: 'Could not edit prayer request',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSavingPrayerId(null);
    }
  };

  const handleDeletePrayer = async (prayer: PrayerRequest) => {
    if (!user?.id || !activeRoom?.room_code) return;
    const isAuthor = prayer.user_id === user.id;
    if (!isAuthor && !isHost) return;
    try {
      const { data, error } = isAuthor
        ? await supabase
          .from('prayer_requests')
          .delete()
          .eq('id', prayer.id)
          .eq('room_code', activeRoom.room_code)
          .eq('user_id', user.id)
          .select('id')
          .maybeSingle()
        : await supabase
          .from('prayer_requests')
          .delete()
          .eq('id', prayer.id)
          .eq('room_code', activeRoom.room_code)
          .select('id')
          .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('This prayer request could not be deleted.');
      setPrayerRequests((current) => current.filter((item) => item.id !== prayer.id));
      setEditingPrayerId(null);
      toast({ title: 'Prayer request deleted' });
    } catch (error) {
      console.error('Could not delete room prayer request:', error);
      toast({
        title: 'Could not delete prayer request',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const getServiceTypeConfig = (type: string) => serviceTypes.find(s => s.value === type) || serviceTypes[0];

  const localParticipant = lkParticipants.find(p => p.isLocal);
  const totalParticipants = lkParticipants.length;
  const phoneCameraUrl = phoneSessionId && phoneQrCode ? `${getSiteOrigin()}/camera/${phoneSessionId}` : '';
  const phoneCameraReady = phoneConnectionStatus === 'connected'
    && Boolean(lobbyStream?.getVideoTracks().some(track => track.readyState === 'live'));

  useEffect(() => {
    if (!inService) return;
    setMeetingDuration(0);
    if (meetingTimerRef.current) clearInterval(meetingTimerRef.current);
    meetingTimerRef.current = setInterval(() => {
      setMeetingDuration(prev => prev + 1);
    }, 1000);

    return () => {
      if (meetingTimerRef.current) {
        clearInterval(meetingTimerRef.current);
        meetingTimerRef.current = null;
      }
    };
  }, [inService]);

  useEffect(() => {
    if (!inService || !activeRoom?.room_code) return;

    const currentChatUserId = user?.id || localStorage.getItem('mas_chat_user_id') || '';
    const channel = supabase
      .channel(`service-chat-unread:${activeRoom.room_code}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'service_chat_messages',
        filter: `room_code=eq.${activeRoom.room_code}`,
      }, (payload) => {
        const incoming = payload.new as { sender_id?: string; nickname?: string; message?: string };
        if (!incoming?.sender_id || incoming.sender_id === currentChatUserId) return;

        if (!chatOpen || showPrayerFeed) {
          setUnreadChatCount(prev => prev + 1);
          toast({
            title: `New message from ${incoming.nickname || 'participant'}`,
            description: (incoming.message || 'New chat message').slice(0, 80),
          });
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [inService, activeRoom?.room_code, chatOpen, showPrayerFeed, user?.id]);

  useEffect(() => {
    if (chatOpen && !showPrayerFeed) {
      setUnreadChatCount(0);
    }
  }, [chatOpen, showPrayerFeed]);

  useEffect(() => {
    if (!isHost || lkParticipants.length === 0) {
      setFocusedParticipantId(null);
      return;
    }

    if (focusedParticipantId && lkParticipants.some(p => p.identity === focusedParticipantId)) return;

    const hostParticipant = lkParticipants.find(p => p.isHost);
    const preferred = hostParticipant || lkParticipants[0];
    setFocusedParticipantId(preferred?.identity || null);
  }, [isHost, lkParticipants, focusedParticipantId]);

  const handleToggleParticipantFocus = useCallback((identity: string) => {
    if (!isHost) return;
    setFocusedParticipantId(prev => (prev === identity ? (lkParticipants.find((p) => p.isHost)?.identity || null) : identity));
  }, [isHost, lkParticipants]);

  const ConnectionBadge = () => {
    if (connectionState === 'connected') return <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30"><Wifi className="w-3 h-3 text-emerald-400" /><span className="text-[10px] font-bold text-emerald-400 hidden sm:inline">LiveKit SFU</span></div>;
    if (connectionState === 'connecting' || connecting) return <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-yellow-500/15 border border-yellow-500/30"><Loader2 className="w-3 h-3 text-yellow-400 animate-spin" /><span className="text-[10px] font-bold text-yellow-400 hidden sm:inline">Connecting</span></div>;
    if (connectionState === 'reconnecting') return <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-500/15 border border-orange-500/30"><RefreshCw className="w-3 h-3 text-orange-400 animate-spin" /><span className="text-[10px] font-bold text-orange-400 hidden sm:inline">Reconnecting</span></div>;
    return <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/15 border border-red-500/30"><WifiOff className="w-3 h-3 text-red-400" /><span className="text-[10px] font-bold text-red-400 hidden sm:inline">Disconnected</span></div>;
  };

  // ═══════════════════════════════════════════════════════════════════════
  // ─── LOBBY / WAITING ROOM VIEW ────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════
  if (inLobby && lobbyRoom) {
    return (
      <div className="min-h-screen bg-gray-950 pt-16 pb-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-8">
          <button onClick={handleCancelLobby} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white mb-6 transition-colors group">
            <ChevronLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Back
          </button>

          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-500/15 border border-purple-500/30 mb-4">
              <Camera className="w-4 h-4 text-purple-400" />
              <span className="text-sm font-bold text-purple-400">PRE-JOIN LOBBY</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white mb-2">{lobbyRoom.title}</h1>
            {lobbyRoom.host_name && <p className="text-gray-400">Hosted by <span className="text-white font-medium">{lobbyRoom.host_name}</span></p>}
          </div>

          {(lobbyRoom.event_poster || lobbyRoom.room_banner) && (
            <div className="relative mb-6 h-40 overflow-hidden rounded-2xl border border-gray-800 bg-gray-900">
              <img
                src={getOptimizedImageUrl(lobbyRoom.room_banner || lobbyRoom.event_poster || '')}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-gray-950/80 via-gray-950/35 to-transparent" />
              {lobbyRoom.event_poster && lobbyRoom.room_banner && (
                <img
                  src={getOptimizedImageUrl(lobbyRoom.event_poster)}
                  alt={`${lobbyRoom.title} thumbnail`}
                  className="absolute bottom-3 left-4 h-20 w-28 rounded-lg border border-white/30 object-cover shadow-lg"
                />
              )}
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-6">
            {/* Camera Preview */}
            <div className="space-y-4">
              <div className="relative rounded-2xl overflow-hidden bg-gray-900 border border-gray-800/50 aspect-video">
                <video 
                  ref={lobbyVideoRef} 
                  muted 
                  playsInline 
                  controls={false}
                  className={`w-full h-full object-cover ${!lobbyVideoOn ? 'hidden' : ''}`} 
                />
                {!lobbyVideoOn && (
                  <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
                    <div className="text-center">
                      <div className="w-20 h-20 rounded-full bg-gray-800 flex items-center justify-center mx-auto mb-3">
                        <VideoOff className="w-8 h-8 text-gray-500" />
                      </div>
                      <p className="text-gray-400 text-sm">Camera Off</p>
                    </div>
                  </div>
                )}
                {!lobbyStream && lobbyCameraSource === 'phone' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900 p-6 text-center">
                    <Smartphone className="w-10 h-10 text-purple-400 mb-3" />
                    <p className="text-sm font-semibold text-white">Waiting for your phone camera</p>
                    <p className="text-xs text-gray-400 mt-1">Scan the QR code in the settings panel to preview the feed.</p>
                  </div>
                )}
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2">
                  <button onClick={toggleLobbyMic} title={lobbyMicOn ? 'Turn microphone off' : 'Turn microphone on'} aria-label={lobbyMicOn ? 'Turn microphone off' : 'Turn microphone on'} className={`p-3 rounded-xl transition-colors ${lobbyMicOn ? 'bg-gray-800/80 text-white' : 'bg-red-500/30 text-red-400'}`}>
                    {lobbyMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                  </button>
                  <button onClick={toggleLobbyVideo} title={lobbyVideoOn ? 'Turn camera off' : 'Turn camera on'} aria-label={lobbyVideoOn ? 'Turn camera off' : 'Turn camera on'} className={`p-3 rounded-xl transition-colors ${lobbyVideoOn ? 'bg-gray-800/80 text-white' : 'bg-red-500/30 text-red-400'}`}>
                    {lobbyVideoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {/* Audio Level Meter */}
              <div className="p-4 rounded-xl bg-gray-900/80 border border-gray-800/50">
                <div className="flex items-center gap-3 mb-2">
                  <Mic className="w-4 h-4 text-purple-400" />
                  <span className="text-sm font-medium text-white">
                    {lobbyCameraSource === 'phone' ? 'Phone Microphone Level' : 'Microphone Level'}
                  </span>
                </div>
                <div className="h-3 rounded-full bg-gray-800 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-green-400 transition-all duration-75" style={{ width: `${lobbyAudioLevel}%` }} />
                </div>
                <p className="text-xs text-gray-500 mt-1">{lobbyAudioLevel > 5 ? 'Microphone is working' : 'Speak to test your microphone'}</p>
              </div>
            </div>

            {/* Settings Panel */}
            <div className="space-y-4">
              <div className="p-5 rounded-xl bg-gray-900/80 border border-gray-800/50 space-y-4">
                <h3 className="text-sm font-bold text-white">Your Settings</h3>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Display Name</label>
                  <input type="text" value={lobbyDisplayName} onChange={e => setLobbyDisplayName(e.target.value)} placeholder="Enter your name..."
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-purple-500" />
                </div>

                {lobbyIsHost && (
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Camera source</label>
                    <select
                      value={lobbyCameraSource}
                      onChange={e => handleLobbyCameraSourceChange(e.target.value === 'phone' ? 'phone' : 'computer')}
                      className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500 [color-scheme:dark]"
                    >
                      <option value="computer">Computer camera</option>
                      <option value="phone">External phone camera (QR code)</option>
                    </select>
                  </div>
                )}

                {lobbyIsHost && lobbyCameraSource === 'phone' && (
                  <div className="rounded-xl border border-purple-500/25 bg-purple-500/5 p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Smartphone className="w-4 h-4 text-purple-400" />
                      <h4 className="text-sm font-semibold text-white">Connect phone camera</h4>
                    </div>
                    <p className="text-xs text-gray-400 mb-3">
                      Scan this code with your phone, allow camera and microphone access, then check the live preview.
                    </p>
                    {phoneQrCode && !phoneCameraReady && (
                      <div className="w-fit rounded-lg bg-white p-2 mx-auto mb-3">
                        <img src={phoneQrCode} alt="Scan to connect your phone camera" className="w-44 h-44" />
                      </div>
                    )}
                    {phoneConnectionStatus === 'preparing' && (
                      <div className="flex items-center justify-center gap-2 text-xs text-purple-300 mb-3">
                        <Loader2 className="w-4 h-4 animate-spin" /> Preparing secure connection...
                      </div>
                    )}
                    {phoneConnectionStatus === 'waiting' && (
                      <div className="flex items-center justify-center gap-2 text-xs text-purple-300 mb-3">
                        <Loader2 className="w-4 h-4 animate-spin" /> Waiting for your phone to connect...
                      </div>
                    )}
                    {phoneCameraReady && (
                      <div className="flex items-center gap-2 text-sm text-emerald-400 mb-3">
                        <Check className="w-4 h-4" /> Phone camera connected — preview is live.
                      </div>
                    )}
                    {phoneConnectionError && (
                      <p role="alert" className="text-xs text-rose-300 mb-3">{phoneConnectionError}</p>
                    )}
                    {phoneCameraUrl && (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-gray-950 border border-gray-700 font-mono text-[10px] text-purple-300 break-all">
                          {phoneCameraUrl}
                        </div>
                        <button
                          onClick={() => copyToClipboard(phoneCameraUrl, 'phone-camera-link')}
                          className="p-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-purple-300"
                          title="Copy phone camera link"
                          aria-label="Copy phone camera link"
                        >
                          {copiedField === 'phone-camera-link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    )}
                    {phoneConnectionStatus === 'error' && (
                      <button
                        onClick={() => void startLobbyPhoneCameraSession()}
                        className="mt-3 inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-200 text-xs font-semibold hover:bg-purple-500/25"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Create a new phone link
                      </button>
                    )}
                  </div>
                )}

                {lobbyCameraSource === 'computer' && lobbyDevices.video.length > 0 && (
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Camera</label>
                    <select value={lobbySelectedVideo} onChange={e => { setLobbySelectedVideo(e.target.value); startLobbyPreview(e.target.value, lobbySelectedAudio); }}
                      className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500 [color-scheme:dark]">
                      <option value="">Default Camera</option>
                      {lobbyDevices.video.map(d => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${d.deviceId.slice(0, 8)}`}</option>)}
                    </select>
                  </div>
                )}

                {lobbyCameraSource === 'computer' && lobbyDevices.audio.length > 0 && (
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Microphone</label>
                    <select value={lobbySelectedAudio} onChange={e => { setLobbySelectedAudio(e.target.value); startLobbyPreview(lobbySelectedVideo, e.target.value); }}
                      className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500 [color-scheme:dark]">
                      <option value="">Default Microphone</option>
                      {lobbyDevices.audio.map(d => <option key={d.deviceId} value={d.deviceId}>{d.label || `Mic ${d.deviceId.slice(0, 8)}`}</option>)}
                    </select>
                    <p className="text-[11px] text-gray-500 mt-1">
                      Bluetooth headset microphones appear here when connected and enabled in your computer's sound settings.
                    </p>
                  </div>
                )}
              </div>

              {/* Room Info */}
              <div className="p-5 rounded-xl bg-gray-900/80 border border-gray-800/50">
                <div className="flex items-center gap-3 mb-3">
                  <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${getServiceTypeConfig(lobbyRoom.service_type).gradient} flex items-center justify-center text-white`}>
                    {getServiceTypeConfig(lobbyRoom.service_type).icon}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">{lobbyRoom.title}</p>
                    <p className="text-xs text-gray-500">{getServiceTypeConfig(lobbyRoom.service_type).label}</p>
                  </div>
                </div>
                {lobbyRoom.description && <p className="text-xs text-gray-400 mb-3">{lobbyRoom.description}</p>}
                <div className="flex items-center gap-3 text-xs text-gray-500">
                  <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Max {lobbyRoom.max_participants}</span>
                  <span className="flex items-center gap-1"><Radio className="w-3.5 h-3.5" /> LiveKit SFU</span>
                </div>
              </div>

              {lobbyCameraSource === 'computer' && (!lobbyStream || lobbyPermissionError) && (
                <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-100">
                  <p className="mb-2">
                    {lobbyPermissionError
                      ? lobbyPermissionError
                      : lobbyPermissionStatus === 'granted'
                        ? 'Camera and microphone access is already allowed. The browser will not show another prompt.'
                        : 'Click Allow in the browser prompt to enable both your camera and microphone.'}
                  </p>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:gap-3 gap-2">
                    {lobbyPermissionStatus !== 'denied' && (
                      <button onClick={handleRequestLobbyMedia}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500 text-white text-sm font-semibold hover:bg-rose-400 transition">
                        <Camera className="w-4 h-4" /> Allow camera and microphone
                      </button>
                    )}
                    {lobbyPermissionError && (
                      <button onClick={handleRequestLobbyMedia}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 text-white text-sm font-semibold hover:bg-white/15 transition">
                        <RefreshCw className="w-4 h-4" />
                        {lobbyPermissionStatus === 'denied' ? 'I updated permissions — retry' : 'Retry permission'}
                      </button>
                    )}
                  </div>
                </div>
              )}
              <button onClick={handleJoinFromLobby} disabled={!lobbyDisplayName.trim() || (lobbyIsHost && lobbyCameraSource === 'phone' && !phoneCameraReady)}
                className="w-full flex items-center justify-center gap-3 px-6 py-4 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-bold text-lg hover:shadow-2xl hover:shadow-purple-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                <Video className="w-5 h-5" /> {lobbyIsHost ? 'Start Meeting' : 'Join Now'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════
  // ─── ACTIVE SERVICE VIEW ──────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════
  if (inService) {
    const streamId = activeRoom?.room_code || 'service-default';
    const hostParticipant = lkParticipants.find(participant => participant.isHost) || lkParticipants[0];
    const featuredParticipant = isHost
      ? lkParticipants.find(participant => participant.identity === focusedParticipantId) || hostParticipant
      : hostParticipant;
    const otherParticipants = lkParticipants.filter(participant => participant.identity !== featuredParticipant?.identity);
    return (
      <div ref={serviceContainerRef} className="relative isolate h-dvh overflow-hidden bg-gray-950 pt-16">
        <audio ref={backgroundMusicAudioRef} src={backgroundMusicUrl || undefined} loop preload="metadata" className="hidden" />
        {activeRoom?.room_banner && (
          <div className="pointer-events-none absolute inset-x-0 top-16 bottom-0 z-0 overflow-hidden" aria-hidden="true">
            <img
              src={getOptimizedImageUrl(activeRoom.room_banner)}
              alt=""
              className="h-full w-full object-cover object-top opacity-35"
            />
            <div
              className="absolute inset-0"
              style={{ background: 'linear-gradient(to bottom, rgba(3, 7, 18, 0.35) 0%, rgba(3, 7, 18, 0.62) 52%, #030712 100%)' }}
            />
          </div>
        )}
        <div className="relative z-10 flex h-[calc(100dvh-4rem)] min-h-0 flex-col">
          {/* Service Header */}
          <div className="flex flex-shrink-0 items-center justify-between px-3 sm:px-4 py-2.5 bg-gray-900/80 border-b border-gray-800/50 gap-2 flex-wrap sm:flex-nowrap">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/15 border border-red-500/30 flex-shrink-0">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
                <span className="text-[10px] font-bold text-red-400">LIVE</span>
              </div>
              <ConnectionBadge />
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex-shrink-0">
                <Clock className="w-3 h-3 text-cyan-400" />
                <span className="text-[10px] font-bold text-cyan-300">TIME {formatElapsedTime(meetingDuration)}</span>
              </div>
              {isRecording && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/15 border border-red-500/30 flex-shrink-0">
                  <Circle className="w-2.5 h-2.5 text-red-500 fill-red-500 animate-pulse" />
                  <span className="text-[10px] font-bold text-red-400">REC {formatRecordingTime(recordingDuration)}</span>
                </div>
              )}
              <span className="text-sm font-medium text-white truncate hidden sm:inline">{activeRoom?.title}</span>
              {isHost && <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/15 text-purple-400 border border-purple-500/30 hidden sm:inline">HOST</span>}
            </div>
            <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
              <div className="flex items-center gap-1.5 text-xs text-gray-400">
                <Users className="w-3.5 h-3.5" />
                <span>{totalParticipants}</span>
              </div>
              {isHost && (
                <button onClick={toggleRecording} title="Record meeting video, including active screen shares" className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${isRecording ? 'bg-red-500/15 text-red-400 border border-red-500/30' : 'bg-gray-800 text-gray-400 hover:text-white'}`}>
                  {isRecording ? <StopCircle className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{isRecording ? 'Stop Rec' : 'Record'}</span>
                </button>
              )}
              {isHost && (
                <>
                  <input
                    ref={recordingLogoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleRecordingLogoChange}
                    className="hidden"
                    aria-label="Choose a logo for the recording"
                  />
                  <button
                    onClick={() => recordingLogoInputRef.current?.click()}
                    title={recordingLogoName ? `Change recording logo (${recordingLogoName})` : 'Add a logo to the recording'}
                    aria-label={recordingLogoName ? 'Change recording logo' : 'Add a logo to the recording'}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${recordingLogoName ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30' : 'bg-gray-800 text-gray-400 hover:text-white'}`}
                  >
                    <Image className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{recordingLogoName ? 'Change logo' : 'Add logo'}</span>
                  </button>
                  {recordingLogoName && (
                    <button
                      onClick={handleRemoveRecordingLogo}
                      title="Remove logo from the recording"
                      aria-label="Remove logo from the recording"
                      className="p-1.5 rounded-lg bg-gray-800 text-gray-400 hover:text-white transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}
              <button onClick={() => setChatOpen(!chatOpen)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${chatOpen ? 'bg-purple-500/15 text-purple-400 border border-purple-500/30' : 'bg-gray-800 text-gray-400 hover:text-white'}`}>
                {chatOpen ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">Chat</span>
                {unreadChatCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">{Math.min(unreadChatCount, 99)}</span>
                )}
              </button>
              {isHost && activeRoom?.id && (
                <button
                  type="button"
                  onClick={() => void handleToggleDonations()}
                  disabled={updatingDonationSetting}
                  aria-pressed={activeRoom.donations_enabled}
                  title={activeRoom.donations_enabled ? 'Disable participant donations' : 'Enable participant donations'}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:cursor-wait disabled:opacity-60 ${
                    activeRoom.donations_enabled
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-gray-800 text-gray-400 hover:text-white'
                  }`}
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {updatingDonationSetting
                      ? 'Saving...'
                      : activeRoom.donations_enabled ? 'Giving On' : 'Enable Giving'}
                  </span>
                </button>
              )}
              {activeRoom?.donations_enabled && (
                <a
                  href="/?view=give-online"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open donation options in a new tab"
                  title="Open donation options in a new tab"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs font-medium hover:bg-emerald-500/25 transition-colors"
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>Give</span>
                </a>
              )}
              {activeRoom && (
                <button onClick={() => { setSelectedRoom(activeRoom); setShowShareModal(true); }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-800 text-gray-400 text-xs font-medium hover:text-white transition-colors">
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button onClick={toggleFullscreen} className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-800 text-gray-400 text-xs font-medium hover:text-white transition-colors">
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button onClick={handleLeaveService} className="px-3 py-1.5 rounded-lg bg-red-500/15 text-red-400 text-xs font-medium border border-red-500/30 hover:bg-red-500/25 transition-colors">
                Leave
              </button>
            </div>
          </div>

          {/* Prayer Overlay */}
          {displayedPrayer && (
            <div className="absolute top-24 left-1/2 -translate-x-1/2 z-30 w-full max-w-lg animate-in fade-in slide-in-from-top-4">
              <div className="mx-4 p-4 rounded-2xl bg-gradient-to-r from-purple-500/20 to-indigo-500/20 border border-purple-500/30 backdrop-blur-xl shadow-2xl">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2"><Hand className="w-4 h-4 text-purple-400" /><span className="text-xs font-bold text-purple-400">PRAYER REQUEST</span></div>
                  <button onClick={() => setDisplayedPrayer(null)} className="p-1 text-gray-400 hover:text-white"><X className="w-4 h-4" /></button>
                </div>
                <p className="text-white font-medium">{displayedPrayer.request_text}</p>
                <p className="text-xs text-gray-400 mt-2">— {displayedPrayer.name}</p>
              </div>
            </div>
          )}

          {/* Main Content */}
          <div className="flex min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain lg:overflow-hidden">
            {/* Video Grid */}
            <div className="min-w-0 flex-1 p-3 sm:p-4">
              {(connecting || connectionState === 'connecting') && lkParticipants.length === 0 && (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center">
                    <div className="w-20 h-20 rounded-full bg-purple-500/10 flex items-center justify-center mx-auto mb-6"><Loader2 className="w-10 h-10 text-purple-400 animate-spin" /></div>
                    <h3 className="text-xl font-bold text-white mb-2">Connecting to LiveKit</h3>
                    <p className="text-sm text-gray-400 max-w-sm">Establishing a secure connection...</p>
                  </div>
                </div>
              )}

              {connectionState === 'disconnected' && !connecting && lkParticipants.length === 0 && inService && (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center">
                    <div className="w-20 h-20 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-6"><ServerCrash className="w-10 h-10 text-red-400" /></div>
                    <h3 className="text-xl font-bold text-white mb-2">Connection Lost</h3>
                    <p className="text-sm text-gray-400 max-w-sm mb-6">The connection was lost. Please try reconnecting.</p>
                    <div className="flex items-center justify-center gap-3">
                      <button onClick={() => activeRoom && connectToLiveKit(activeRoom.room_code, isHost)} className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold"><RefreshCw className="w-4 h-4" /> Reconnect</button>
                      <button onClick={handleLeaveService} className="px-6 py-3 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700">Leave</button>
                    </div>
                  </div>
                </div>
              )}

              {lkParticipants.length > 0 && featuredParticipant && (
                <div className="grid min-w-0 gap-3 lg:h-full lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                    <div className="relative flex aspect-[4/3] min-w-0 items-center justify-center lg:aspect-auto lg:h-full lg:min-h-0">
                      <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-white/10 bg-gray-950/80 p-1 shadow-lg backdrop-blur">
                        <button
                          type="button"
                          onClick={() => setHostVideoSize('small')}
                          title="Minimize host video"
                          aria-label="Minimize host video"
                          aria-pressed={hostVideoSize === 'small'}
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${hostVideoSize === 'small' ? 'bg-purple-500/25 text-purple-200' : 'text-gray-400 hover:bg-white/10 hover:text-white'}`}
                        >
                          Small
                        </button>
                        <button
                          type="button"
                          onClick={() => setHostVideoSize('fit')}
                          title="Fit host video to screen"
                          aria-label="Fit host video to screen"
                          aria-pressed={hostVideoSize === 'fit'}
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${hostVideoSize === 'fit' ? 'bg-purple-500/25 text-purple-200' : 'text-gray-400 hover:bg-white/10 hover:text-white'}`}
                        >
                          Fit
                        </button>
                        <button
                          type="button"
                          onClick={() => setHostVideoSize('fill')}
                          title="Fill available video area"
                          aria-label="Fill available video area"
                          aria-pressed={hostVideoSize === 'fill'}
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${hostVideoSize === 'fill' ? 'bg-purple-500/25 text-purple-200' : 'text-gray-400 hover:bg-white/10 hover:text-white'}`}
                        >
                          Fill
                        </button>
                      </div>
                      <ParticipantTile
                        key={featuredParticipant.identity}
                        participant={featuredParticipant}
                        isLarge
                        largeSize={hostVideoSize}
                        isFocused
                        isCurrentUserHost={isHost}
                        onMuteParticipant={handleMuteParticipant}
                        onToggleParticipantAudio={handleToggleParticipantAudio}
                        onToggleParticipantVideo={handleToggleParticipantVideo}
                        onRemoveParticipant={handleRemoveParticipant}
                        handRaised={featuredParticipant.isLocal ? handRaised : false}
                        onToggleFocus={isHost ? handleToggleParticipantFocus : undefined}
                      />
                    </div>
                    <div className="min-w-0 rounded-2xl bg-gray-900/40 border border-gray-800/60 p-2.5 lg:min-h-0 lg:overflow-y-auto">
                      <div className="mb-2 px-1 text-[10px] uppercase tracking-wide text-gray-500">Participants ({lkParticipants.length})</div>
                      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] content-start gap-2">
                        {otherParticipants.map((participant) => (
                          <ParticipantTile
                            key={participant.identity}
                            participant={participant}
                            isCurrentUserHost={isHost}
                            isFocused={false}
                            onMuteParticipant={handleMuteParticipant}
                            onToggleParticipantAudio={handleToggleParticipantAudio}
                            onToggleParticipantVideo={handleToggleParticipantVideo}
                            onRemoveParticipant={handleRemoveParticipant}
                            handRaised={participant.isLocal ? handRaised : false}
                            onToggleFocus={isHost ? handleToggleParticipantFocus : undefined}
                          />
                        ))}
                      </div>
                    </div>
                </div>
              )}
            </div>

            {/* Collapsible Right Sidebar: Chat / Prayer Feed */}
            <div className={`border-l border-gray-800/50 flex flex-col min-h-0 transition-all duration-300 ${
              chatOpen ? 'w-full sm:w-80 fixed sm:relative inset-x-0 top-16 bottom-0 sm:inset-auto z-40 sm:z-auto bg-gray-950 sm:bg-gray-900/50' : 'w-0 overflow-hidden'
            }`}>
              {chatOpen && (
                <>
                  {/* Tab switcher */}
                  <div className="flex border-b border-gray-800/50 flex-shrink-0">
                    <button onClick={() => setShowPrayerFeed(false)}
                      className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold transition-colors ${!showPrayerFeed ? 'text-purple-400 border-b-2 border-purple-500' : 'text-gray-500 hover:text-gray-300'}`}>
                      <MessageSquare className="w-3.5 h-3.5" /> Chat
                    </button>
                    <button onClick={() => setShowPrayerFeed(true)}
                      className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold transition-colors relative ${showPrayerFeed ? 'text-amber-400 border-b-2 border-amber-500' : 'text-gray-500 hover:text-gray-300'}`}>
                      <Hand className="w-3.5 h-3.5" /> Prayers
                      {pendingPrayerCount > 0 && <span className="w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">{pendingPrayerCount}</span>}
                    </button>
                    <button onClick={() => setChatOpen(false)} className="px-3 text-gray-500 hover:text-white sm:hidden">
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {!showPrayerFeed && (
                    <ServiceChat
                      roomCode={streamId}
                      isHost={isHost}
                      notifySubscribers={Boolean(activeRoom?.is_permanent)}
                      isVisible={chatOpen && !showPrayerFeed}
                      onUnreadChange={(count) => setUnreadChatCount(count)}
                      className="flex-1 min-h-0 rounded-none border-0"
                    />

                  )}

                  {showPrayerFeed && (
                    <div className="flex-1 min-h-0 flex flex-col">
                      <div className="flex-1 overflow-y-auto p-3 space-y-2">
                        {prayerRequests.length === 0 ? (
                          <div className="text-center py-8"><Hand className="w-8 h-8 text-gray-700 mx-auto mb-2" /><p className="text-xs text-gray-500">No prayer requests yet</p></div>
                        ) : prayerRequests.map(prayer => (
                          <div key={prayer.id} className={`p-3 rounded-xl border transition-all ${prayer.status === 'pending' ? 'bg-amber-500/5 border-amber-500/20' : 'bg-gray-800/30 border-gray-700/30'}`}>
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-white">{prayer.name}</span>
                                {prayer.is_urgent && <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-500/15 text-red-400 border border-red-500/30">URGENT</span>}
                              </div>
                              <span className="text-[10px] text-gray-600">{new Date(prayer.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                            {editingPrayerId === prayer.id ? (
                              <textarea
                                value={editingPrayerText}
                                onChange={(event) => setEditingPrayerText(event.target.value.slice(0, 1000))}
                                maxLength={1000}
                                rows={3}
                                className="mb-2 w-full resize-none rounded-lg border border-gray-700 bg-gray-800 px-2.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                                aria-label="Edit prayer request"
                              />
                            ) : (
                              <p className="text-xs text-gray-300 leading-relaxed mb-2">{prayer.request_text}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5">
                              {editingPrayerId === prayer.id ? (
                                <>
                                  <button
                                    onClick={() => { void handleSavePrayerEdit(prayer); }}
                                    disabled={!editingPrayerText.trim() || savingPrayerId === prayer.id}
                                    className="flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50"
                                  >
                                    {savingPrayerId === prayer.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                                    Save
                                  </button>
                                  <button
                                    onClick={() => { setEditingPrayerId(null); setEditingPrayerText(''); }}
                                    className="flex items-center gap-1 rounded-lg bg-gray-800 px-2.5 py-1.5 text-[10px] font-semibold text-gray-400 hover:text-white"
                                  >
                                    <X className="h-3 w-3" /> Cancel
                                  </button>
                                </>
                              ) : (
                                user?.id === prayer.user_id && (
                                  <button
                                    onClick={() => { setEditingPrayerId(prayer.id); setEditingPrayerText(prayer.request_text); }}
                                    className="flex items-center gap-1 rounded-lg bg-cyan-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-cyan-300 hover:bg-cyan-500/20"
                                  >
                                    <Pencil className="h-3 w-3" /> Edit
                                  </button>
                                )
                              )}
                              {isHost && prayer.status === 'pending' && (
                                <button onClick={() => { void handleAcceptPrayer(prayer); }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-500/15 text-purple-400 text-[10px] font-semibold border border-purple-500/30 hover:bg-purple-500/25 transition-colors">
                                  <Eye className="w-3 h-3" /> Display
                                </button>
                              )}
                              {(user?.id === prayer.user_id || isHost) && editingPrayerId !== prayer.id && (
                                <button
                                  onClick={() => { void handleDeletePrayer(prayer); }}
                                  className="flex items-center gap-1 rounded-lg bg-red-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-red-400 hover:bg-red-500/20"
                                >
                                  <Trash2 className="h-3 w-3" /> Delete
                                </button>
                              )}
                            </div>
                            {prayer.status === 'prayed' && <span className="text-[10px] text-emerald-400 flex items-center gap-1"><Check className="w-3 h-3" /> Prayed</span>}
                          </div>
                        ))}
                      </div>
                      <div className="p-3 border-t border-gray-800/50 space-y-2">
                        <input type="text" value={prayerName} onChange={e => setPrayerName(e.target.value)} placeholder="Your name (optional)"
                          className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-amber-500" />
                        <div className="flex gap-2">
                          <input type="text" value={prayerText} onChange={e => setPrayerText(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSubmitPrayer()}
                            placeholder="Type your prayer request..." className="flex-1 px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-amber-500" />
                          <button onClick={handleSubmitPrayer} disabled={!prayerText.trim()} className="p-2 rounded-lg bg-amber-500 text-white hover:bg-amber-600 transition-colors disabled:opacity-50"><Send className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Controls Bar */}
          <div className="flex flex-shrink-0 items-center justify-start gap-2 overflow-x-auto border-t border-gray-800/50 bg-gray-900/95 px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:justify-center sm:gap-3 sm:px-4 [&>*]:shrink-0">
            <button onClick={toggleMic} title={micOn ? 'Turn microphone off' : 'Turn microphone on'} aria-label={micOn ? 'Turn microphone off' : 'Turn microphone on'} className={`p-2.5 sm:p-3 rounded-xl transition-colors ${micOn ? 'bg-gray-800 text-white hover:bg-gray-700' : 'bg-red-500/20 text-red-400 border border-red-500/30'}`}>
              {micOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
            </button>
            <button onClick={toggleVideo} title={videoOn ? 'Turn camera off' : 'Turn camera on'} aria-label={videoOn ? 'Turn camera off' : 'Turn camera on'} className={`p-2.5 sm:p-3 rounded-xl transition-colors ${videoOn ? 'bg-gray-800 text-white hover:bg-gray-700' : 'bg-red-500/20 text-red-400 border border-red-500/30'}`}>
              {videoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
            </button>
            <button
              onClick={isScreenSharing ? stopScreenShare : startScreenShare}
              title={isScreenSharing ? 'Stop Screen Sharing' : 'Start Screen Sharing'}
              className={`p-2.5 sm:p-3 rounded-xl transition-colors ${isScreenSharing ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' : 'bg-gray-800 text-white hover:bg-gray-700'}`}
            >
              <Monitor className="w-5 h-5" />
            </button>
            {isHost && (
              <button
                onClick={() => void toggleSystemAudio()}
                title={systemAudioSharing ? 'Stop sharing computer sound' : 'Share computer sound (YouTube, music players, videos) with everyone'}
                aria-label={systemAudioSharing ? 'Stop sharing computer sound' : 'Share computer sound'}
                className={`p-2.5 sm:p-3 rounded-xl transition-colors ${systemAudioSharing ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-gray-800 text-white hover:bg-gray-700'}`}
              >
                <MonitorSpeaker className="w-5 h-5" />
              </button>
            )}
            {isHost && (
              <div className="flex items-center gap-1.5 rounded-xl bg-gray-800 px-2 py-1.5">
                <input
                  ref={backgroundMusicInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleBackgroundMusicFile}
                  className="hidden"
                  aria-label="Choose background music"
                />
                <button
                  onClick={() => backgroundMusicInputRef.current?.click()}
                  title={backgroundMusicName ? `Choose music (${backgroundMusicName})` : 'Choose background music'}
                  aria-label="Choose background music"
                  className="p-1 text-cyan-300 hover:text-white"
                >
                  <Music2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => void toggleBackgroundMusic()}
                  disabled={!backgroundMusicUrl}
                  title={backgroundMusicPlaying ? 'Pause background music for everyone' : 'Play background music for everyone'}
                  aria-label={backgroundMusicPlaying ? 'Pause background music' : 'Play background music'}
                  className="p-1 text-white hover:text-cyan-300 disabled:text-gray-600"
                >
                  {backgroundMusicPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={backgroundMusicVolume}
                  onChange={(event) => handleBackgroundMusicVolume(Number(event.target.value))}
                  aria-label="Background music volume"
                  title={`Background music volume ${Math.round(backgroundMusicVolume * 100)}%`}
                  className="w-14 accent-cyan-400"
                />
              </div>
            )}
            <button onClick={() => { setHandRaised(!handRaised); toast({ title: handRaised ? 'Hand Lowered' : 'Hand Raised' }); }}
              className={`p-2.5 sm:p-3 rounded-xl transition-colors ${handRaised ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'bg-gray-800 text-white hover:bg-gray-700'}`}>
              <Hand className="w-5 h-5" />
            </button>
            <button onClick={() => setChatOpen(!chatOpen)} className={`sm:hidden p-2.5 rounded-xl transition-colors ${chatOpen ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' : 'bg-gray-800 text-white hover:bg-gray-700'}`}>
              <div className="relative">
                <MessageSquare className="w-5 h-5" />
                {unreadChatCount > 0 && (
                  <span className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">{Math.min(unreadChatCount, 99)}</span>
                )}
              </div>
            </button>
            <button onClick={handleLeaveService} className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-red-500 text-white font-semibold hover:bg-red-600 transition-colors text-sm">
              Leave
            </button>
          </div>
        </div>

        {/* Share Modal */}
        {showShareModal && selectedRoom && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-md w-full shadow-2xl">
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50">
                <h3 className="text-lg font-bold text-white">Share Service Invite</h3>
                <button onClick={() => setShowShareModal(false)} className="p-2 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Invite Link</label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 p-3 rounded-xl bg-gray-800/50 border border-gray-700/50"><code className="text-xs text-purple-400 font-mono break-all">{selectedRoom.join_link}</code></div>
                    <button onClick={() => copyToClipboard(selectedRoom.join_link, 'join-link')} className={`p-2.5 rounded-xl transition-colors ${copiedField === 'join-link' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}>
                      {copiedField === 'join-link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Room Code</label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 p-3 rounded-xl bg-gray-800/50 border border-gray-700/50"><code className="text-xs text-cyan-400 font-mono">{selectedRoom.room_code}</code></div>
                    <button onClick={() => copyToClipboard(selectedRoom.room_code, 'room-code')} className={`p-2.5 rounded-xl transition-colors ${copiedField === 'room-code' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}>
                      {copiedField === 'room-code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <a href={`mailto:?subject=${encodeURIComponent(`Join ${selectedRoom.title} - Vindi Stream`)}&body=${encodeURIComponent(`Join: ${selectedRoom.join_link}\nCode: ${selectedRoom.room_code}`)}`}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg transition-all">
                  <Mail className="w-4 h-4" /> Share via Email
                </a>
                <a href={`https://wa.me/?text=${encodeURIComponent(`Join "${selectedRoom.title}" on Vindi Stream: ${selectedRoom.join_link}`)}`} target="_blank" rel="noopener noreferrer"
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600/20 text-emerald-400 font-semibold border border-emerald-500/30 hover:bg-emerald-600/30 transition-all">
                  <PhoneCall className="w-4 h-4" /> Share on WhatsApp
                </a>
                {/* Embed Code */}
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Embed Code (for websites)</label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 p-3 rounded-xl bg-gray-800/50 border border-gray-700/50 max-h-20 overflow-y-auto">
                      <code className="text-[10px] text-amber-400 font-mono break-all">{`<iframe src="${selectedRoom.join_link}" width="100%" height="600" frameborder="0" allow="camera;microphone;display-capture" allowfullscreen></iframe>`}</code>
                    </div>
                    <button onClick={() => copyToClipboard(`<iframe src="${selectedRoom.join_link}" width="100%" height="600" frameborder="0" allow="camera;microphone;display-capture" allowfullscreen></iframe>`, 'embed-code')} className={`p-2.5 rounded-xl transition-colors flex-shrink-0 ${copiedField === 'embed-code' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}>
                      {copiedField === 'embed-code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-gray-600 mt-1">Paste this code into any website to embed the service</p>
                </div>
              </div>
              <div className="px-6 py-4 border-t border-gray-800/50">
                <button onClick={() => setShowShareModal(false)} className="w-full px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">Close</button>
              </div>
            </div>
          </div>
        )}

      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════
  // ─── DISCOVERY VIEW ───────────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════
  const selectedDashboardRoom = activeRooms.find((room) => room.id === selectedDashboardRoomId)
    || activeRooms[0]
    || null;
  const matchingDashboardRooms = activeRooms.filter((room) => {
    const query = dashboardSearch.trim().toLowerCase();
    return !query || [room.title, room.host_name, room.description, room.service_type]
      .some((value) => value?.toLowerCase().includes(query));
  });
  const popularRooms = [...matchingDashboardRooms]
    .sort((a, b) => b.participant_count - a.participant_count)
    .slice(0, 5);
  const handleDashboardTabChange = (tab: 'chats' | 'rooms') => {
    if (tab === 'chats' && !isAuthenticated) {
      setShowAuthModal(true);
      return;
    }
    setMobileUtilityTab(null);
    setDashboardTab(tab);
  };
  const handleMobileNavigation = (destination: 'chats' | 'rooms' | 'calls' | 'profile') => {
    if (destination === 'chats' || destination === 'rooms') {
      handleDashboardTabChange(destination);
      return;
    }
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }
    if (destination === 'calls') {
      setMobileUtilityTab('calls');
      return;
    }
    setMobileUtilityTab(null);
    setCurrentView('account-settings');
  };
  const callsPageOpen = isMobileApp && mobileUtilityTab === 'calls';

  return (
    <div className="h-dvh overflow-hidden bg-slate-100 pt-16">
      <div className="flex h-[calc(100dvh-4rem)] min-h-0 w-full flex-col overflow-hidden border-y border-slate-200 bg-white">
        <div className={`grid min-h-0 flex-1 grid-cols-1 ${dashboardTab === 'chats' ? 'xl:grid-cols-[176px_minmax(0,1fr)_292px]' : 'xl:grid-cols-[176px_280px_minmax(0,1fr)_292px] xl:grid-rows-1'}`}>
          <aside className="hidden flex-col bg-[#0b245c] px-4 py-5 text-white xl:flex">
            <nav className="space-y-2" aria-label="Messaging navigation">
              <button
                type="button"
                onClick={() => handleDashboardTabChange('chats')}
                title={isAuthenticated ? 'Private chats' : 'Sign in to use private chats'}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors ${dashboardTab === 'chats' ? 'bg-blue-600 text-white shadow-lg shadow-blue-950/20' : 'text-blue-100 hover:bg-white/10'}`}
              >
                <MessageSquare className="h-4 w-4" /> Chats
              </button>
              <button
                type="button"
                onClick={() => setDashboardTab('rooms')}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors ${dashboardTab === 'rooms' ? 'bg-blue-600 text-white shadow-lg shadow-blue-950/20' : 'text-blue-100 hover:bg-white/10'}`}
              >
                <Users className="h-4 w-4" /> Rooms
              </button>
            </nav>
            <div className="mt-auto rounded-2xl bg-white/10 p-3">
              <p className="text-xs font-semibold">Host a room</p>
              <p className="mt-1 text-[10px] leading-relaxed text-blue-100">Bring your community together for a live conversation.</p>
              <button
                type="button"
                onClick={() => {
                  if (!isAuthenticated) { setShowAuthModal(true); return; }
                  handleCloseRoomModal();
                  setShowCreateModal(true);
                }}
                className="mt-3 w-full rounded-lg bg-amber-400 px-2 py-2 text-[11px] font-bold text-slate-900 transition-colors hover:bg-amber-300"
              >
                Create a room
              </button>
            </div>
          </aside>

          <aside className={dashboardTab === 'chats' ? 'hidden' : 'hidden min-h-0 flex-col border-b border-slate-200 bg-white xl:flex xl:border-b-0 xl:border-r'}>
            <div className="flex items-center justify-between px-4 pb-3 pt-4 sm:px-5">
              <div>
                <h1 className="text-lg font-bold text-slate-900">Rooms</h1>
                <p className="mt-0.5 text-xs text-slate-500">{activeRooms.length} available room{activeRooms.length === 1 ? '' : 's'}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isAuthenticated) { setShowAuthModal(true); return; }
                  handleCloseRoomModal();
                  setShowCreateModal(true);
                }}
                aria-label="Create a room"
                className="rounded-lg bg-blue-600 p-2 text-white transition-colors hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <label className="mx-4 mb-3 flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5 text-slate-400 sm:mx-5">
              <Search className="h-4 w-4 shrink-0" />
              <input
                value={dashboardSearch}
                onChange={(event) => setDashboardSearch(event.target.value)}
                placeholder="Search rooms..."
                className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
                aria-label="Search chat rooms"
              />
            </label>
            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 sm:px-3">
              {loadingRooms ? (
                <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
              ) : matchingDashboardRooms.length === 0 ? (
                <div className="px-3 py-8 text-center">
                  <MessageSquare className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-600">{dashboardSearch ? 'No matching rooms' : 'No rooms yet'}</p>
                  <p className="mt-1 text-xs text-slate-400">{dashboardSearch ? 'Try another search.' : 'Create a room to start chatting.'}</p>
                </div>
              ) : matchingDashboardRooms.map((room) => {
                const config = getServiceTypeConfig(room.service_type);
                const selected = selectedDashboardRoom?.id === room.id;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => setSelectedDashboardRoomId(room.id)}
                    aria-pressed={selected}
                    className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors ${selected ? 'bg-blue-50' : 'hover:bg-slate-50'}`}
                  >
                    <span className={`relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br ${config.gradient} text-white`}>
                      {(room.room_banner || room.event_poster)
                        ? <img src={getOptimizedImageUrl(room.room_banner || room.event_poster || '')} alt="" className="h-full w-full object-cover" />
                        : config.icon}
                      {liveRoomIds.has(room.id) && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-rose-600"><span className="absolute inset-0 animate-ping rounded-full bg-rose-400 opacity-75" /></span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">{room.title}</span>
                        {liveRoomIds.has(room.id) ? <LiveRoomBadge className="shrink-0 px-2 py-0.5 text-[9px]" /> : <span className="shrink-0 text-[10px] text-slate-400">Room</span>}
                      </span>
                      <span className="mt-1 block truncate text-xs text-slate-500">{room.description || `${config.label} · ${room.host_name}`}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5">
              {isAuthenticated ? 'Signed in as' : 'Browsing as'} <span className="font-semibold text-slate-700">{profile?.name || user?.email?.split('@')[0] || 'Guest'}</span>
            </div>
          </aside>

          <main className="flex min-h-0 min-w-0 flex-col bg-slate-50">
            <header className="flex min-h-[68px] items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
              {callsPageOpen ? (
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><PhoneCall className="h-4 w-4" /></span>
                  <div>
                    <h1 className="text-sm font-bold text-slate-900">Calls</h1>
                    <p className="text-xs text-slate-500">Private calls and requests</p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1 rounded-full bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => handleDashboardTabChange('chats')}
                  title={isAuthenticated ? 'Private chats' : 'Sign in to use private chats'}
                  aria-pressed={dashboardTab === 'chats'}
                  className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${dashboardTab === 'chats' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  <MessageSquare className="h-4 w-4" /> Chats
                </button>
                <button
                  type="button"
                  onClick={() => setDashboardTab('rooms')}
                  aria-pressed={dashboardTab === 'rooms'}
                  className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${dashboardTab === 'rooms' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  <Users className="h-4 w-4" /> Rooms
                </button>
              </div>
              )}
              {!callsPageOpen && <div className="flex items-center gap-2 text-xs text-slate-600 sm:gap-3">
                {liveRoomIds.size > 0 && (
                  <span className="hidden items-center gap-1.5 sm:flex">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-300 opacity-75" />
                      <span className="relative h-2 w-2 rounded-full bg-rose-600" />
                    </span>
                    Live rooms ({liveRoomIds.size})
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowJoinModal(true)}
                  className="rounded-lg border border-slate-200 px-3 py-2 font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Join via link
                </button>
              </div>}
            </header>

            {!callsPageOpen && (dashboardTab === 'chats' ? (
              <DirectMessages />
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="mb-5 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Discover rooms</h2>
                    <p className="mt-1 text-sm text-slate-500">Open to everyone: join live rooms as a guest. Sign in to create rooms or use private chats.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) { setShowAuthModal(true); return; }
                      handleCloseRoomModal();
                      setShowCreateModal(true);
                    }}
                    className="flex shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 sm:px-4 sm:text-sm"
                  >
                    <Plus className="h-4 w-4" /> Create room
                  </button>
                </div>
                {loadingRooms ? (
                  <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-blue-500" /></div>
                ) : matchingDashboardRooms.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                    <Users className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-3 text-sm font-semibold text-slate-700">{dashboardSearch ? 'No rooms match your search' : 'No rooms are available yet'}</p>
                    <p className="mt-1 text-xs text-slate-500">Create a room or try another search.</p>
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {matchingDashboardRooms.map((room) => {
                      const config = getServiceTypeConfig(room.service_type);
                      const isMyRoom = Boolean(room.host_id && (room.host_id === user?.id || room.host_id === profile?.id));
                      return (
                        <article key={room.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                          <div className="relative h-32 bg-slate-200">
                            {(room.room_banner || room.event_poster)
                              ? <img src={getOptimizedImageUrl(room.room_banner || room.event_poster || '')} alt="" className="h-full w-full object-cover" />
                              : <div className={`flex h-full items-center justify-center bg-gradient-to-br ${config.gradient} text-white`}>{config.icon}</div>}
                            {liveRoomIds.has(room.id)
                              ? <LiveRoomBadge className="absolute right-3 top-3 shadow-sm" />
                              : <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-bold text-slate-700">{room.is_permanent ? 'PERMANENT' : 'ROOM'}</span>}
                          </div>
                          <div className="p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <h3 className="truncate text-sm font-bold text-slate-900">{room.title}</h3>
                                <p className="mt-1 text-xs text-slate-500">{config.label}{room.host_name ? ` · ${room.host_name}` : ''}</p>
                              </div>
                              <span className="flex shrink-0 items-center gap-1 text-xs text-slate-500"><Users className="h-3.5 w-3.5" />{room.participant_count}</span>
                            </div>
                            {room.description && <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-500">{room.description}</p>}
                            <div className="mt-4 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => handleJoinActiveRoom(room, isMyRoom)}
                                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                              >
                                <Video className="h-4 w-4" /> {isMyRoom ? 'Rejoin as host' : 'Join room'}
                              </button>
                              {room.is_permanent && (
                                <button
                                  type="button"
                                  onClick={() => { void handleToggleRoomSubscription(room); }}
                                  disabled={updatingRoomSubscriptionId === room.id}
                                  aria-pressed={subscribedRoomIds.has(room.id)}
                                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                                >
                                  {subscribedRoomIds.has(room.id) ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                                  {subscribedRoomIds.has(room.id) ? 'Following' : 'Follow'}
                                </button>
                              )}
                              {isMyRoom && (
                                <button
                                  type="button"
                                  onClick={() => handleEditRoom(room)}
                                  aria-label={`Edit ${room.title}`}
                                  className="rounded-lg border border-slate-200 p-2.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
            <div className={`${callsPageOpen ? 'flex' : 'hidden'} min-h-0 flex-1`}>
              <DirectCalls isOpen={callsPageOpen} />
            </div>
          </main>

          <aside className="hidden min-h-0 flex-col border-l border-slate-200 bg-white xl:flex">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">Popular Rooms</h2>
                <p className="mt-1 text-xs text-slate-500">Join a community conversation</p>
              </div>
              <button type="button" onClick={() => setDashboardTab('rooms')} className="text-xs font-semibold text-blue-600 hover:text-blue-700">See all →</button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {loadingRooms ? (
                <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
              ) : popularRooms.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-slate-500">Rooms you can join will appear here.</p>
              ) : popularRooms.map((room) => {
                const config = getServiceTypeConfig(room.service_type);
                const isMyRoom = Boolean(room.host_id && (room.host_id === user?.id || room.host_id === profile?.id));
                return (
                  <article key={room.id} className="flex gap-3 rounded-xl border border-slate-100 p-2.5">
                    <div className={`flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br ${config.gradient} text-white`}>
                      {(room.room_banner || room.event_poster)
                        ? <img src={getOptimizedImageUrl(room.room_banner || room.event_poster || '')} alt="" className="h-full w-full object-cover" />
                        : config.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-xs font-bold text-slate-900">{room.title}</h3>
                      <p className="mt-1 text-[11px] text-slate-500">{room.participant_count} members</p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        {liveRoomIds.has(room.id) ? <LiveRoomBadge className="px-2 py-0.5 text-[9px]" /> : <span className="text-[10px] font-semibold text-slate-400">{config.label}</span>}
                        <button
                          type="button"
                          onClick={() => { setSelectedDashboardRoomId(room.id); handleJoinActiveRoom(room, isMyRoom); }}
                          className="rounded-full bg-blue-600 px-3 py-1 text-[10px] font-bold text-white hover:bg-blue-700"
                        >
                          Join
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            <div className="border-t border-slate-100 p-4">
              <button
                type="button"
                onClick={() => setShowJoinModal(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Link2 className="h-4 w-4" /> Join with a room link
              </button>
            </div>
          </aside>
        </div>
        {isMobileApp && (
          <nav className="flex h-[4.25rem] shrink-0 items-center justify-around border-t border-slate-200 bg-white px-2 pb-[env(safe-area-inset-bottom)]" aria-label="Messaging navigation">
            {([
              { id: 'chats', label: 'Chats', icon: MessageSquare },
              { id: 'rooms', label: 'Rooms', icon: Users },
              { id: 'calls', label: 'Calls', icon: Phone },
              { id: 'profile', label: 'Profile', icon: UserRound },
            ] as const).map(({ id, label, icon: Icon }) => {
              const active = (id === 'chats' && dashboardTab === 'chats' && !callsPageOpen)
                || (id === 'rooms' && dashboardTab === 'rooms' && !callsPageOpen)
                || (id === 'calls' && callsPageOpen);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleMobileNavigation(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-w-[4rem] flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[10px] font-semibold transition-colors ${active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  <Icon className={`h-5 w-5 ${active ? 'fill-blue-100' : ''}`} />
                  {label}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* CREATE SERVICE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-lg w-full shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center"><Video className="w-4 h-4 text-white" /></div>
                <h3 className="text-lg font-bold text-white">{editingRoom ? 'Edit Chat Room' : 'Create Chat Room'}</h3>
              </div>
              <button onClick={handleCloseRoomModal} className="p-2 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Service Title <span className="text-red-400">*</span></label>
                <input type="text" value={formTitle} onChange={e => setFormTitle(e.target.value)} placeholder="e.g. Sunday Prophetic Service"
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Description</label>
                <textarea value={formDescription} onChange={e => setFormDescription(e.target.value)} placeholder="Describe the service..." rows={2}
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500 resize-none" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-2">Service Type</label>
                <div className="grid grid-cols-3 gap-2">
                  {serviceTypes.map((type) => (
                    <button key={type.value} onClick={() => setFormServiceType(type.value)}
                      className={`flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all ${
                        formServiceType === type.value ? `bg-purple-500/10 border-purple-500/40 ${type.color}` : 'bg-gray-800/40 border-gray-700/50 text-gray-400 hover:border-gray-600'
                      }`}>
                      {type.icon}
                      <span className="text-[10px] font-semibold text-center leading-tight">{type.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Schedule (optional)</label>
                  <input type="datetime-local" value={formScheduledTime} onChange={e => setFormScheduledTime(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500 [color-scheme:dark]" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Max Participants</label>
                  <input type="number" min={2} max={500} value={formMaxParticipants} onChange={e => setFormMaxParticipants(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500" />
                </div>
              </div>
              <label className="flex items-center gap-3 p-3 rounded-xl bg-gray-800/40 border border-gray-700/50 cursor-pointer hover:border-purple-500/30 transition-colors">
                <input type="checkbox" checked={formWaitingRoom} onChange={e => setFormWaitingRoom(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-purple-500 focus:ring-purple-500" />
                <div>
                  <span className="text-sm font-medium text-white">Enable Waiting Room</span>
                  <p className="text-xs text-gray-500">Participants must be admitted by the host</p>
                </div>
              </label>

              {editingRoom ? (
                <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3">
                  <p className="text-sm font-medium text-cyan-300">{editingRoom.is_permanent ? 'Permanent room' : 'Live room'}</p>
                  {editingRoom.is_permanent && <p className="mt-1 text-xs text-gray-400">Room ID: {editingRoom.room_code} (cannot be changed)</p>}
                </div>
              ) : (
                <label className="flex items-center gap-3 p-3 rounded-xl bg-gray-800/40 border border-gray-700/50 cursor-pointer hover:border-purple-500/30 transition-colors">
                  <input
                    type="checkbox"
                    checked={formPermanentRoom}
                    onChange={e => setFormPermanentRoom(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-purple-500 focus:ring-purple-500"
                  />
                  <div>
                    <span className="text-sm font-medium text-white">Create Permanent Room Link</span>
                    <p className="text-xs text-gray-500">Use one reusable room ID and link every time you host.</p>
                  </div>
                </label>
              )}

              {!editingRoom && formPermanentRoom && (
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Permanent Room ID</label>
                  <input
                    type="text"
                    value={formPermanentRoomId}
                    onChange={e => setFormPermanentRoomId(normalizePermanentRoomId(e.target.value))}
                    placeholder="e.g. my-business-weekly-room"
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500"
                  />
                  <p className="text-[10px] text-gray-500 mt-1">Your reusable link: {getSiteOrigin()}/join/{formPermanentRoomId || 'your-room-id'}</p>
                </div>
              )}

              {/* Event Poster / Thumbnail */}
              <div>
                <label className="block text-sm text-gray-400 mb-1 flex items-center gap-1.5"><Image className="w-3.5 h-3.5" /> Event Poster / Thumbnail</label>
                {(eventPosterPreview || formEventPosterUrl) && (
                  <div className="relative mb-2 rounded-xl overflow-hidden w-full aspect-video bg-gray-800">
                    <img src={eventPosterPreview || getOptimizedImageUrl(formEventPosterUrl || '')} alt="Event poster preview" className="w-full h-full object-cover" />
                    <button type="button" onClick={() => {
                      setFormEventPoster(null);
                      setFormEventPosterUrl(null);
                      if (eventPosterInputRef.current) eventPosterInputRef.current.value = '';
                    }}
                      className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 flex items-center justify-center text-white hover:bg-red-500/80 transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <input
                  ref={eventPosterInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={event => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    const validationError = getStreamThumbnailValidationError(file);
                    if (validationError) {
                      toast({ title: 'Invalid Event Poster', description: validationError, variant: 'destructive' });
                      event.target.value = '';
                      return;
                    }
                    setFormEventPoster(file);
                  }}
                />
                <button type="button" onClick={() => eventPosterInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-700 bg-gray-800 px-4 py-2.5 text-sm text-gray-300 transition-colors hover:border-purple-500 hover:text-white">
                  <Upload className="w-4 h-4" />
                  {formEventPoster ? 'Choose a different image' : 'Choose image from computer'}
                </button>
                <p className="text-[10px] text-gray-500 mt-1">Displayed on the service card and lobby screen</p>
              </div>

              {/* Room Banner */}
              <div>
                <label className="block text-sm text-gray-400 mb-1 flex items-center gap-1.5"><Image className="w-3.5 h-3.5" /> Room Banner</label>
                {(roomBannerPreview || formRoomBannerUrl) && (
                  <div className="relative mb-2 rounded-xl overflow-hidden w-full h-24 bg-gray-800">
                    <img src={roomBannerPreview || getOptimizedImageUrl(formRoomBannerUrl || '')} alt="Room banner preview" className="w-full h-full object-cover" />
                    <button type="button" onClick={() => {
                      setFormRoomBanner(null);
                      setFormRoomBannerUrl(null);
                      if (roomBannerInputRef.current) roomBannerInputRef.current.value = '';
                    }}
                      className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 flex items-center justify-center text-white hover:bg-red-500/80 transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <input
                  ref={roomBannerInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={event => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    const validationError = getStreamThumbnailValidationError(file);
                    if (validationError) {
                      toast({ title: 'Invalid Room Banner', description: validationError, variant: 'destructive' });
                      event.target.value = '';
                      return;
                    }
                    setFormRoomBanner(file);
                  }}
                />
                <button type="button" onClick={() => roomBannerInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-700 bg-gray-800 px-4 py-2.5 text-sm text-gray-300 transition-colors hover:border-purple-500 hover:text-white">
                  <Upload className="w-4 h-4" />
                  {formRoomBanner ? 'Choose a different image' : 'Choose image from computer'}
                </button>
                <p className="text-[10px] text-gray-500 mt-1">Wide banner shown at the top of the room (16:5 ratio works best)</p>
              </div>
              <div className="p-4 rounded-xl bg-cyan-500/5 border border-cyan-500/20">
                <div className="flex items-start gap-3">
                  <Radio className="w-5 h-5 text-cyan-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-cyan-400 mb-1">Powered by LiveKit SFU</p>
                    <p className="text-xs text-gray-400 leading-relaxed">Supports adaptive bitrate, simulcast, auto-reconnection, and scales to hundreds of participants.</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex gap-3 px-6 py-4 border-t border-gray-800/50">
              <button onClick={handleCloseRoomModal} className="flex-1 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">Cancel</button>
              <button onClick={handleCreateRoom} disabled={creating}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all disabled:opacity-50">
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4" />}
                {editingRoom ? 'Save Changes' : 'Create Meeting'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* JOIN SERVICE MODAL */}
      {showJoinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-md w-full shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50">
              <h3 className="text-lg font-bold text-white">Join Chat Room</h3>
              <button onClick={() => setShowJoinModal(false)} className="p-2 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Service Link or Room Code</label>
                <input type="text" value={joinLink} onChange={e => setJoinLink(e.target.value)} placeholder="Paste link or enter code (e.g. abc-1234-xyz)..."
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500" />
              </div>
            </div>
            <div className="flex gap-3 px-6 py-4 border-t border-gray-800/50">
              <button onClick={() => setShowJoinModal(false)} className="flex-1 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">Cancel</button>
              <button onClick={handleJoinService} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all">
                <Video className="w-4 h-4" /> Join Meeting
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InteractiveService;
