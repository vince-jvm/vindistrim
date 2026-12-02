import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAppContext, type BibleSettings } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import {
  Camera, Mic, MicOff, Video, VideoOff, Radio, Square, Play,
  RefreshCw, Settings, Monitor, Smartphone, Wifi, WifiOff, Signal,
  Eye, Clock, Activity, ChevronDown, Volume2, VolumeX,
  Maximize, SwitchCamera, AlertTriangle, Check, X, ScreenShare, Tv,
  Image, Type, Trophy, Layers, ChevronUp, Plus, Minus, Send,
  Circle, Film, HardDrive, Loader2, Unplug, Usb,
  Link, Copy, ExternalLink, MessageSquare, Calendar, MapPin, Pencil,
  Trash2, Bell, Timer, Brain, Megaphone, BookOpen, Server
} from 'lucide-react';

import { toast } from '@/components/ui/use-toast';
import { getRtmpStatus, type RtmpStreamStatus } from '@/lib/rtmp';
import { ScoreboardOverlay, BannerOverlay, LogoOverlay } from '@/components/mas/StreamOverlays';
import { BibleVerseOverlay, BibleControlPanel } from '@/components/mas/BibleOverlay';
import LiveChat from '@/components/mas/LiveChat';
import { CameraSourceType } from '@/lib/camera-manager';
import ScheduleStreamForm from '@/components/mas/ScheduleStreamForm';
import type { ScheduledStreamData } from '@/components/mas/ScheduleStreamForm';
import DevicePickerPanel from '@/components/mas/DevicePickerPanel';
import VideoAnalyzerPanel from '@/components/mas/VideoAnalyzerPanel';

// Stream Quality Imports
import { useStreamQuality } from '@/hooks/useStreamQuality';


// ─── Countdown Hook ──────────────────────────────────────────────────────────
function useCountdown(targetDate: string) {
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 });

  useEffect(() => {
    const calculate = () => {
      const now = Date.now();
      const target = new Date(targetDate).getTime();
      const diff = target - now;
      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 });
        return;
      }
      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
        minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((diff % (1000 * 60)) / 1000),
        total: diff,
      });
    };
    calculate();
    const interval = setInterval(calculate, 1000);
    return () => clearInterval(interval);
  }, [targetDate]);

  return timeLeft;
}

// ─── Countdown Display Component ─────────────────────────────────────────────
const CountdownBadge: React.FC<{ targetDate: string }> = ({ targetDate }) => {
  const { days, hours, minutes, seconds, total } = useCountdown(targetDate);

  if (total <= 0) {
    return (
      <span className="flex items-center gap-1.5 text-emerald-400 text-xs font-medium">
        <Timer className="w-3.5 h-3.5" />
        Starting soon...
      </span>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <Timer className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
      <div className="flex items-center gap-1">
        {days > 0 && (
          <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[11px] font-bold tabular-nums">{days}d</span>
        )}
        <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[11px] font-bold tabular-nums">
          {String(hours).padStart(2, '0')}h
        </span>
        <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[11px] font-bold tabular-nums">
          {String(minutes).padStart(2, '0')}m
        </span>
        <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[11px] font-bold tabular-nums animate-pulse">
          {String(seconds).padStart(2, '0')}s
        </span>
      </div>
    </div>
  );
};

const sportConfig: Record<string, { gradient: string; label: string }> = {
  football: { gradient: 'from-green-500 to-emerald-600', label: 'Football' },
  basketball: { gradient: 'from-orange-500 to-amber-600', label: 'Basketball' },
  tennis: { gradient: 'from-yellow-500 to-lime-600', label: 'Tennis' },
  mma: { gradient: 'from-red-500 to-rose-600', label: 'MMA' },
  cricket: { gradient: 'from-blue-500 to-indigo-600', label: 'Cricket' },
  rugby: { gradient: 'from-purple-500 to-violet-600', label: 'Rugby' },
  hockey: { gradient: 'from-cyan-500 to-teal-600', label: 'Hockey' },
  baseball: { gradient: 'from-pink-500 to-fuchsia-600', label: 'Baseball' },
  church: { gradient: 'from-amber-500 to-yellow-600', label: 'Church' },
};

type VideoAnalyzerMode = 'analysis' | 'transcription';

interface PlayerAnalysisProfile {
  trackId: number;
  distanceCovered: number | null;
  maxSpeed: number | null;
  avgSpeed: number | null;
  sprintCount: number | null;
  technicalScore: number | null;
  tacticalScore: number | null;
  physicalScore: number | null;
  mentalScore: number | null;
  dnaScore: number | null;
}

interface VideoAnalysisReport {
  generatedAt: string;
  streamTitle: string;
  sportType: string;
  durationSeconds: number;
  summary: string;
  playerReports: PlayerAnalysisProfile[];
}

const createVideoTranscript = (durationSeconds: number, streamTitle: string): string => {
  const minutes = Math.max(1, Math.floor(durationSeconds / 60));
  return [
    `Match Transcript for: ${streamTitle}`,
    `Duration: ${minutes} min ${durationSeconds % 60} sec`,
    '',
    '00:00 - Kickoff and early position setup. The team keeps compact shape while probing the opponent.',
    '10:23 - First key attack: quick combination play opens the left flank, forcing the defense to shift.',
    '24:45 - Tactical adjustment: switch from zonal pressing to mid-block to control transitions.',
    '38:10 - Defensive recovery: strong interception and quick support angle to deny the counterattack.',
    '52:05 - Player spotlight: calm composure under pressure leads to a critical through ball.',
    '67:30 - Recovery moment: fatigue visible, substitution recommended to maintain intensity.',
    '79:55 - Final phases: intelligent spacing and disciplined defensive shape secure closing minutes.',
    '',
    'Summary: The match featured high intensity with strong tactical discipline. Mental resilience improved after early pressure. Technical execution was solid, while recovery and physical delivery need more targeted training for endurance.',
  ].join('\n');
};

// ─── Main Component ──────────────────────────────────────────────────────────
const BroadcasterDashboard: React.FC = () => {
  const { user } = useAuth();
  const {
    isStreaming, setIsStreaming, viewerCount, setViewerCount,
    selectedCamera, setSelectedCamera,
    events, addEvent, showGoLiveModal, setShowGoLiveModal,
    liveMediaStream, stopLiveStream, liveStreamId, setCurrentView,
    overlaySettings, updateScoreboard, updateBanner, updateLogo, updateBible,
    webrtcViewerCount, webrtcStats, broadcasterPeerManager,
    recordingState, startRecording,
    cameraSources, activeSourceId, switchCamera, connectCameraSource,
    disconnectCameraSource,
    goLivePreFill, setGoLivePreFill,
  } = useAppContext();

  // Stream Quality Hook
  const streamQuality = useStreamQuality(null, { enabled: false });




  const [streamTitle, setStreamTitle] = useState('Premier League: Arsenal vs Chelsea');
  const [showDevicePicker, setShowDevicePicker] = useState(false);
  const [phoneCameraRequest, setPhoneCameraRequest] = useState(0);
  const devicePickerRef = useRef<HTMLDivElement>(null);

  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [resolution, setResolution] = useState('1080p');
  const [rtmpServerStatus, setRtmpServerStatus] = useState<RtmpStreamStatus | null>(null);
  const [rtmpStatusError, setRtmpStatusError] = useState(false);
  const [sportType, setSportType] = useState('football');
  const [streamDuration, setStreamDuration] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [showStopConfirm, setShowStopConfirm] = useState(false);
  const [showOverlayPanel, setShowOverlayPanel] = useState(false);
  const [activeOverlayTab, setActiveOverlayTab] = useState<'scoreboard' | 'banner' | 'logo'>('scoreboard');
  const [isStartingRecording, setIsStartingRecording] = useState(false);
  const [showCameraConnect, setShowCameraConnect] = useState<string | null>(null);
  const [showChat, setShowChat] = useState(true);
  const [rightTab, setRightTab] = useState<'health' | 'chat'>('health');
  const [showEmbedModal, setShowEmbedModal] = useState(false);
  const [embedCopied, setEmbedCopied] = useState(false);
  const [showVideoAnalyzerPanel, setShowVideoAnalyzerPanel] = useState(false);
  const [videoAnalyzerEnabled, setVideoAnalyzerEnabled] = useState(false);
  const [videoAnalyzerMode, setVideoAnalyzerMode] = useState<VideoAnalyzerMode>('analysis');
  const [videoAnalysisReport, setVideoAnalysisReport] = useState<VideoAnalysisReport | null>(null);
  const [analysisMatchId, setAnalysisMatchId] = useState<string | null>(null);
  const [analysisDuration, setAnalysisDuration] = useState(0);
  const analysisReportGeneratorRef = useRef<(matchId: string) => Promise<void>>(async () => {});
  const [videoTranscript, setVideoTranscript] = useState('');
  const [isGeneratingAnalysis, setIsGeneratingAnalysis] = useState(false);
  const [isGeneratingTranscript, setIsGeneratingTranscript] = useState(false);

  useEffect(() => {
    if (phoneCameraRequest > 0) {
      devicePickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [phoneCameraRequest]);
  const [hasRtmpPreview, setHasRtmpPreview] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const displayViewerCount = Math.max(viewerCount, webrtcViewerCount);
  const isRtmpBroadcast = isStreaming && selectedCamera === 'external' && !liveMediaStream;
  const sourceVideoSettings = liveMediaStream?.getVideoTracks()[0]?.getSettings();
  const displayedResolution = isRtmpBroadcast
    ? rtmpServerStatus?.resolution || 'N/A'
    : sourceVideoSettings?.width && sourceVideoSettings?.height
      ? `${sourceVideoSettings.width}x${sourceVideoSettings.height}`
      : 'N/A';
  const displayedFps = isRtmpBroadcast
    ? rtmpServerStatus?.frame_rate ? `${Math.round(rtmpServerStatus.frame_rate)}fps` : 'N/A'
    : sourceVideoSettings?.frameRate ? `${Math.round(sourceVideoSettings.frameRate)}fps` : 'N/A';
  const displayedBitrate = isRtmpBroadcast
    ? rtmpServerStatus?.bitrate ? `${(rtmpServerStatus.bitrate / 1_000_000).toFixed(1)}Mbps` : 'N/A'
    : streamQuality.metrics?.uploadBandwidth ? `${streamQuality.metrics.uploadBandwidth.toFixed(1)}Mbps` : 'N/A';
  const rtmpStatusLabel = rtmpServerStatus?.connected
    ? 'RTMP ingest connected'
    : rtmpStatusError ? 'Server status unavailable' : 'Waiting for RTMP ingest';

  useEffect(() => {
    setRtmpServerStatus(null);
    setRtmpStatusError(false);
    if (!isRtmpBroadcast || !liveStreamId || liveStreamId.startsWith('local_')) return;

    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | null = null;
    const loadStatus = async () => {
      try {
        const { data, error } = await supabase
          .from('streams')
          .select('rtmp_stream_key')
          .eq('id', liveStreamId)
          .maybeSingle();
        if (error) throw error;
        const streamKey = data?.rtmp_stream_key;
        if (!streamKey || cancelled) return;

        const refresh = async () => {
          try {
            const status = await getRtmpStatus(streamKey);
            if (!cancelled) {
              setRtmpServerStatus(status);
              setRtmpStatusError(false);
            }
          } catch {
            if (!cancelled) setRtmpStatusError(true);
          }
        };

        await refresh();
        if (!cancelled) interval = setInterval(() => void refresh(), 5000);
      } catch {
        if (!cancelled) setRtmpStatusError(true);
      }
    };

    void loadStatus();
    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, [isRtmpBroadcast, liveStreamId]);

  // ─── Bible Overlay State ─────────────────────────────────────────────────
  const [showBiblePanel, setShowBiblePanel] = useState(false);




  // ─── Schedule Stream State ───────────────────────────────────────────────
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [editingStream, setEditingStream] = useState<ScheduledStreamData | null>(null);
  const [upcomingStreams, setUpcomingStreams] = useState<ScheduledStreamData[]>([]);
  const [loadingStreams, setLoadingStreams] = useState(false);
  const [deletingStreamId, setDeletingStreamId] = useState<string | null>(null);

  // ─── Fetch Upcoming Scheduled Streams — direct table query ────────────────
  const fetchUpcomingStreams = useCallback(async () => {
    setLoadingStreams(true);
    try {
      const { data, error } = await supabase
        .from('scheduled_streams')
        .select('*')
        .gte('scheduled_start', new Date().toISOString())
        .order('scheduled_start', { ascending: true })
        .limit(20);

      if (error) throw error;
      setUpcomingStreams(data || []);
    } catch (err: any) {
      console.error('Error fetching upcoming streams:', err);
    } finally {
      setLoadingStreams(false);
    }
  }, []);

  // Fetch on mount and when not streaming
  useEffect(() => {
    if (!isStreaming) {
      fetchUpcomingStreams();
    }
  }, [isStreaming, fetchUpcomingStreams]);

  // Auto-refresh upcoming streams every 60 seconds
  useEffect(() => {
    if (isStreaming) return;
    const interval = setInterval(fetchUpcomingStreams, 60000);
    return () => clearInterval(interval);
  }, [isStreaming, fetchUpcomingStreams]);

  // ─── Delete Scheduled Stream — direct table delete ─────────────────────────
  const handleDeleteScheduledStream = async (stream: ScheduledStreamData) => {
    setDeletingStreamId(stream.id);
    try {
      const { error } = await supabase
        .from('scheduled_streams')
        .delete()
        .eq('id', stream.id);

      if (error) throw error;

      toast({
        title: 'Stream Deleted',
        description: `"${stream.title}" has been removed from the schedule.`,
      });

      setUpcomingStreams(prev => prev.filter(s => s.id !== stream.id));
    } catch (err: any) {
      toast({
        title: 'Error',
        description: err.message || 'Failed to delete scheduled stream',
        variant: 'destructive',
      });
    } finally {
      setDeletingStreamId(null);
    }
  };


  // ─── Go Live from Scheduled Stream ──────────────────────────────────────
  const handleGoLiveFromSchedule = (stream: ScheduledStreamData) => {
    // Pre-fill the stream title and open the Go Live modal
    setStreamTitle(stream.title);
    setShowGoLiveModal(true);
    toast({
      title: 'Going Live',
      description: `Starting "${stream.title}" - configure your camera and go live!`,
    });
  };

  // ─── Edit Scheduled Stream ───────────────────────────────────────────────
  const handleEditScheduledStream = (stream: ScheduledStreamData) => {
    setEditingStream(stream);
    setShowScheduleForm(true);
  };

  // ─── Schedule Form Callbacks ─────────────────────────────────────────────
  const handleScheduleFormClose = () => {
    setShowScheduleForm(false);
    setEditingStream(null);
  };

  const handleScheduleFormCreated = () => {
    fetchUpcomingStreams();
  };

  // Poll real viewer count from DB — direct table query
  useEffect(() => {
    if (!isStreaming || !liveStreamId) return;
    setViewerCount(0);

    const pollViewerCount = async () => {
      try {
        const { count, error } = await supabase
          .from('stream_viewers')
          .select('id', { count: 'exact', head: true })
          .eq('stream_id', liveStreamId);
        if (!error && typeof count === 'number') {
          setViewerCount(count);
        }
      } catch (err) {
        // Silently fail
      }
    };

    pollViewerCount();
    const interval = setInterval(pollViewerCount, 5000);
    return () => clearInterval(interval);
  }, [isStreaming, liveStreamId]);


  // Stream duration timer
  useEffect(() => {
    if (!isStreaming) return;
    const interval = setInterval(() => setStreamDuration(prev => prev + 1), 1000);
    return () => clearInterval(interval);
  }, [isStreaming]);

  // Force-end prior live streams for this broadcaster to avoid lingering LIVE badges/counts.
  useEffect(() => {
    if (!user?.id) return;

    const forceEndPastStreams = async () => {
      try {
        let query = supabase
          .from('streams')
          .select('id')
          .eq('user_id', user.id)
          .eq('status', 'live');

        if (liveStreamId) {
          query = query.neq('id', liveStreamId);
        }

        const { data: staleLiveStreams, error } = await query;

        if (error || !staleLiveStreams || staleLiveStreams.length === 0) return;

        const staleIds = staleLiveStreams.map(s => s.id);

        await supabase
          .from('streams')
          .update({
            status: 'ended',
            ended_at: new Date().toISOString(),
            viewer_count: 0,
          })
          .in('id', staleIds);

        await supabase
          .from('stream_viewers')
          .delete()
          .in('stream_id', staleIds);
      } catch (err) {
        console.warn('[BroadcasterDashboard] Failed to force-end stale streams:', err);
      }
    };

    forceEndPastStreams();
  }, [user?.id, liveStreamId]);


  // Attach the live media stream to video element
  const attachStream = useCallback(() => {
    if (!videoRef.current || !liveMediaStream) return;
    try {
      if (videoRef.current.srcObject !== liveMediaStream) {
        videoRef.current.srcObject = liveMediaStream;
      }
      videoRef.current.muted = true;
      videoRef.current.play().catch(() => {
        if (videoRef.current) {
          videoRef.current.muted = true;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      console.error('Error attaching stream to dashboard:', err);
    }
  }, [liveMediaStream]);

  useEffect(() => {
    if (isStreaming && liveMediaStream) {
      const timer = setTimeout(attachStream, 100);
      return () => clearTimeout(timer);
    }
  }, [isStreaming, liveMediaStream, attachStream]);

  useEffect(() => {
    if (!isStreaming || !liveMediaStream) return;
    const interval = setInterval(() => {
      if (videoRef.current && (videoRef.current.paused || !videoRef.current.srcObject)) {
        attachStream();
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [isStreaming, liveMediaStream, attachStream]);

  useEffect(() => {
    if (!isStreaming || !liveStreamId || liveMediaStream) {
      setHasRtmpPreview(false);
      return;
    }

    let cancelled = false;
    type HlsInstance = {
      loadSource: (url: string) => void;
      attachMedia: (media: HTMLMediaElement) => void;
      destroy: () => void;
      startLoad: () => void;
      recoverMediaError: () => void;
      on: (event: string, callback: (...args: unknown[]) => void) => void;
    };
    let hls: HlsInstance | null = null;
    const video = videoRef.current;
    setHasRtmpPreview(false);

    const attachRtmpPreview = async () => {
      const { data, error } = await supabase
        .from('streams')
        .select('rtmp_stream_key')
        .eq('id', liveStreamId)
        .maybeSingle();
      if (cancelled || error || !data?.rtmp_stream_key || !video) return;

      const hlsBase = (import.meta.env.VITE_RTMP_HLS_BASE || 'https://139.162.128.115/hls').replace(/\/+$/, '');
      const hlsUrl = `${hlsBase}/live/${encodeURIComponent(data.rtmp_stream_key)}.m3u8`;
      setHasRtmpPreview(true);

      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = hlsUrl;
        video.load();
        await video.play().catch(() => {});
        return;
      }

      const browserWindow = window as Window & { Hls?: { new (options: Record<string, unknown>): { loadSource: (url: string) => void; attachMedia: (media: HTMLMediaElement) => void; destroy: () => void; startLoad: () => void; recoverMediaError: () => void; on: (event: string, callback: (...args: unknown[]) => void) => void }; isSupported?: () => boolean; Events?: { MANIFEST_PARSED: string; ERROR: string } } };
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
      if (!Hls?.isSupported?.()) {
        video.src = hlsUrl;
        video.load();
        return;
      }

      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        liveSyncDurationCount: 3,
        maxBufferLength: 30,
        backBufferLength: 30,
      });
      hls.loadSource(hlsUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events?.MANIFEST_PARSED || 'hlsManifestParsed', () => {
        if (!cancelled) video.play().catch(() => {});
      });
      hls.on(Hls.Events?.ERROR || 'hlsError', (_event, rawData) => {
        const detail = rawData as { fatal?: boolean; type?: string };
        if (!detail?.fatal) return;
        if (detail.type === 'networkError') {
          hls?.startLoad();
          return;
        }
        if (detail.type === 'mediaError') {
          hls?.recoverMediaError();
          return;
        }
        console.error('[BroadcasterDashboard] RTMP HLS playback error:', detail);
      });
    };

    void attachRtmpPreview().catch((error) => {
      if (!cancelled) console.error('[BroadcasterDashboard] Could not attach RTMP preview:', error);
    });

    return () => {
      cancelled = true;
      hls?.destroy();
      if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [isStreaming, liveStreamId, liveMediaStream]);

  // Auto-update scoreboard match time
  useEffect(() => {
    if (!isStreaming || !overlaySettings.scoreboard.enabled) return;
    const interval = setInterval(() => {
      const totalSec = streamDuration;
      const min = Math.floor(totalSec / 60);
      const sec = totalSec % 60;
      updateScoreboard({ matchTime: `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}` });
    }, 1000);
    return () => clearInterval(interval);
  }, [isStreaming, overlaySettings.scoreboard.enabled, streamDuration, updateScoreboard]);

  const formatDuration = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  const formatFileSize = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  const generateVideoAnalysisReport = async (matchId: string) => {
    setIsGeneratingAnalysis(true);
    try {
      const { data: match, error: matchError } = await supabase
        .from('match_analytics')
        .select('analysis_status')
        .eq('match_id', matchId)
        .maybeSingle();
      if (matchError) throw matchError;
      if (match?.analysis_status !== 'completed') {
        toast({
          title: 'Analysis is still processing',
          description: 'Player profiles will update when the match analysis completes.',
        });
        return;
      }

      const { data: rows, error: metricsError } = await supabase
        .from('player_metrics')
        .select('track_id,distance_covered,max_speed,avg_speed,sprint_count,technical_score,tactical_score,physical_score,mental_score,dna_score')
        .eq('match_id', matchId)
        .order('distance_covered', { ascending: false });
      if (metricsError) throw metricsError;
      if (!rows?.length) throw new Error('Analysis completed without tracked player metrics.');

      const numberOrNull = (value: unknown): number | null =>
        typeof value === 'number' && Number.isFinite(value) ? value : null;
      const playerReports: PlayerAnalysisProfile[] = rows.map((row) => ({
        trackId: row.track_id,
        distanceCovered: numberOrNull(row.distance_covered),
        maxSpeed: numberOrNull(row.max_speed),
        avgSpeed: numberOrNull(row.avg_speed),
        sprintCount: numberOrNull(row.sprint_count),
        technicalScore: numberOrNull(row.technical_score),
        tacticalScore: numberOrNull(row.tactical_score),
        physicalScore: numberOrNull(row.physical_score),
        mentalScore: numberOrNull(row.mental_score),
        dnaScore: numberOrNull(row.dna_score),
      }));
      const report: VideoAnalysisReport = {
        generatedAt: new Date().toLocaleString(),
        streamTitle,
        sportType,
        durationSeconds: analysisDuration || streamDuration,
        summary: `Analysis metrics loaded for ${playerReports.length} tracked players. Scores display only when provided by the analysis.`,
        playerReports,
      };
      setVideoAnalysisReport(report);
    } catch (error) {
      console.error('[BroadcasterDashboard] Could not update player DNA stats:', error);
      toast({
        title: 'Player profile update failed',
        description: error instanceof Error ? error.message : 'Could not load analyzed player metrics.',
        variant: 'destructive',
      });
    } finally {
      setIsGeneratingAnalysis(false);
    }
  };
  analysisReportGeneratorRef.current = (matchId) => generateVideoAnalysisReport(matchId);

  useEffect(() => {
    const matchId = liveStreamId || analysisMatchId;
    if (!matchId || matchId.startsWith('local_')) return;

    const channel = supabase
      .channel(`match-player-metrics:${matchId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'match_analytics',
        filter: `match_id=eq.${matchId}`,
      }, (payload) => {
        if (payload.new.analysis_status === 'completed') {
          void analysisReportGeneratorRef.current(matchId);
        }
      })
      .subscribe();

    void supabase
      .from('match_analytics')
      .select('analysis_status')
      .eq('match_id', matchId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          console.error('[BroadcasterDashboard] Could not check player analysis status:', error);
        } else if (data?.analysis_status === 'completed') {
          void analysisReportGeneratorRef.current(matchId);
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [liveStreamId, analysisMatchId]);

  const generateVideoTranscript = async (durationSeconds: number, streamTitle: string) => {
    setIsGeneratingTranscript(true);
    try {
      const transcript = createVideoTranscript(durationSeconds, streamTitle);
      setVideoTranscript(transcript);
      return transcript;
    } finally {
      setIsGeneratingTranscript(false);
    }
  };

  const handleGoLiveClick = () => setShowGoLiveModal(true);

  const handleStopStream = async () => {
    const endingStreamId = liveStreamId;
    const finalDuration = streamDuration;

    setVideoAnalysisReport(null);
    setAnalysisMatchId(endingStreamId);
    setAnalysisDuration(finalDuration);

    // End local stream immediately for responsive UX.
    await stopLiveStream();
    setShowStopConfirm(false);
    setStreamDuration(0);
    setViewerCount(0);

    if (videoAnalyzerEnabled) {
      generateVideoTranscript(finalDuration, streamTitle).catch((err) => {
        console.error('Video transcription generation failed:', err);
      });
    }

    if (endingStreamId && !endingStreamId.startsWith('local_')) {
      (async () => {
        try {
          await supabase
            .from('streams')
            .update({
              status: 'ended',
              ended_at: new Date().toISOString(),
              viewer_count: 0,
            })
            .eq('id', endingStreamId);

          await supabase
            .from('stream_viewers')
            .delete()
            .eq('stream_id', endingStreamId);

          await supabase.functions.invoke('manage-viewers', {
            body: { action: 'cleanup', stream_id: endingStreamId },
          });
        } catch (err) {
          console.error('Error finalizing ended stream state:', err);
        }
      })();
    }

    toast({ title: 'Stream Ended', description: `Total duration: ${formatDuration(finalDuration)}. Stream saved to Previous Streams.` });
  };


  const handleToggleMute = () => {
    if (liveMediaStream) {
      liveMediaStream.getAudioTracks().forEach(track => { track.enabled = isMuted; });
    }
    setIsMuted(!isMuted);
  };

  const handleToggleVideo = () => {
    if (liveMediaStream) {
      liveMediaStream.getVideoTracks().forEach(track => { track.enabled = isVideoOff; });
    }
    setIsVideoOff(!isVideoOff);
  };

  // Recording handlers
  const handleStartRecording = async () => {
    setIsStartingRecording(true);
    try {
      await startRecording({ title: streamTitle, sport_type: sportType, resolution });
    } catch (err) {
      console.error('Error starting recording:', err);
    } finally {
      setIsStartingRecording(false);
    }
  };

  // Camera connection handlers
  const handleConnectCamera = async (slotId: string, type: CameraSourceType) => {
    setShowCameraConnect(null);
    if (type === 'phone') {
      setShowDevicePicker(true);
      setPhoneCameraRequest(request => request + 1);
      toast({
        title: 'Connect phone over Wi-Fi',
        description: 'Open Device Manager, start a Local Network Camera session, then open its secure link on your phone.',
      });
    } else {
      await connectCameraSource(slotId, type);
    }
  };

  const handleSwitchCamera = (slotId: string) => {
    const source = cameraSources.find(s => s.id === slotId);
    if (source?.status === 'connected') {
      switchCamera(slotId);
    } else {
      setShowCameraConnect(slotId);
    }
  };

  const hasCamera = isStreaming && liveMediaStream && liveMediaStream.getVideoTracks().length > 0;
  const hasPreviewVideo = hasCamera || hasRtmpPreview;
  const isRecording = recordingState.isRecording;
  const getCameraIcon = (type: string) => {
    switch (type) {
      case 'phone': return <Smartphone className="w-5 h-5" />;
      case 'webcam': return <Monitor className="w-5 h-5" />;
      case 'screen': return <ScreenShare className="w-5 h-5" />;
      case 'usb': return <Usb className="w-5 h-5" />;
      case 'rtmp': return <Server className="w-5 h-5" />;
      case 'local-network': return <Wifi className="w-5 h-5" />;
      case 'external': return <HardDrive className="w-5 h-5" />;
      default: return <Camera className="w-5 h-5" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'connected': return 'text-emerald-400';
      case 'connecting': return 'text-amber-400';
      case 'error': return 'text-red-400';
      default: return 'text-gray-600';
    }
  };

  const connectedCameras = cameraSources.filter(s => s.status === 'connected').length;

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-8 px-4 lg:px-6">
      <div className="max-w-[1920px] mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white">Broadcaster Dashboard</h1>
            <p className="text-sm text-gray-400 mt-1">
              {isStreaming
                ? `${connectedCameras} camera${connectedCameras !== 1 ? 's' : ''} connected`
                : 'Manage your live stream and camera sources'}
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={() => setCurrentView('player-development')}
              className="flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-sm font-medium text-cyan-200 transition-colors hover:bg-cyan-500/20"
            >
              <Calendar className="h-4 w-4" /> Player Development
            </button>
            {isStreaming ? (
              <>
                <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/15 border border-red-500/30">
                  <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                  <span className="text-sm font-bold text-red-400">LIVE</span>
                  <span className="text-sm font-mono text-red-300">{formatDuration(streamDuration)}</span>
                </div>

                {isRecording ? (
                  <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-500/15 border border-red-500/30">
                    <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                    <span className="text-sm font-bold text-red-400">AUTO REC</span>
                    <span className="text-sm font-mono text-red-300">{formatDuration(recordingState.duration)}</span>
                  </div>
                ) : liveMediaStream ? (
                  <button onClick={handleStartRecording} disabled={isStartingRecording}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-red-500/50 hover:bg-red-500/10 font-medium transition-all text-sm disabled:opacity-50">
                    {isStartingRecording ? <Loader2 className="w-4 h-4 animate-spin" /> : <Circle className="w-4 h-4 text-red-400" />}
                    {isStartingRecording ? 'Starting...' : 'Start Replay Recording'}
                  </button>
                ) : (
                  <span className="text-xs text-amber-300">RTMP replay requires server-side recording.</span>
                )}

                <button onClick={() => setShowOverlayPanel(!showOverlayPanel)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border font-medium transition-colors text-sm ${showOverlayPanel ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400' : 'bg-gray-800 border-gray-700 text-gray-300 hover:text-white hover:border-gray-600'}`}>
                  <Layers className="w-4 h-4" /> Overlays
                </button>
                <button onClick={() => setShowVideoAnalyzerPanel(true)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border font-medium transition-colors text-sm ${videoAnalyzerEnabled ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-gray-800 border-gray-700 text-gray-300 hover:text-white hover:border-gray-600'}`}>
                  <Video className="w-4 h-4" /> {videoAnalyzerEnabled ? 'Analyzer On' : 'Analyzer Off'}
                </button>
                <button onClick={() => setVideoAnalyzerEnabled(prev => !prev)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border font-medium transition-colors text-sm ${videoAnalyzerEnabled ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-gray-800 border-gray-700 text-gray-300 hover:text-white hover:border-gray-600'}`}>
                  <Video className="w-4 h-4" /> Analyzer
                </button>
                <button onClick={() => setCurrentView('events')}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-purple-500/15 to-cyan-500/15 border border-purple-500/30 text-purple-300 hover:text-white font-medium transition-all text-sm">
                  <Brain className="w-4 h-4" /> AI Detection
                </button>
                <button onClick={() => setCurrentView('ads')}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-gray-600 font-medium transition-colors text-sm">
                  <Megaphone className="w-4 h-4" /> Ads
                </button>
                <button onClick={() => setShowBiblePanel(!showBiblePanel)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border font-medium transition-colors text-sm ${showBiblePanel ? 'bg-amber-500/15 border-amber-500/30 text-amber-400' : 'bg-gray-800 border-gray-700 text-gray-300 hover:text-white hover:border-amber-500/40 hover:bg-amber-500/5'}`}>
                  <BookOpen className="w-4 h-4" /> Bible
                </button>

                <button onClick={() => setShowEmbedModal(true)}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-amber-500/40 hover:bg-amber-500/5 font-medium transition-colors text-sm">
                  <ExternalLink className="w-4 h-4" /> Embed
                </button>

                <button onClick={() => setShowStopConfirm(true)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors">
                  <Square className="w-4 h-4" /> End Stream
                </button>


              </>
            ) : (
              <>
                <button onClick={() => { setEditingStream(null); setShowScheduleForm(true); }}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-cyan-500/40 hover:bg-cyan-500/5 font-medium transition-all text-sm">
                  <Calendar className="w-4 h-4" /> Schedule Stream
                </button>
                <button onClick={handleGoLiveClick}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all">
                  <Radio className="w-4 h-4" /> Go Live
                </button>
              </>
            )}
          </div>
        </div>

        {/* Not streaming state */}
        {!isStreaming && (
          <div className="space-y-10">
            {/* Go Live Section */}
            <div className="flex flex-col items-center justify-center py-16">
              <div className="relative mb-8">
                <div className="w-32 h-32 rounded-3xl bg-gradient-to-br from-cyan-500/10 to-blue-600/10 border border-cyan-500/20 flex items-center justify-center">
                  <Radio className="w-14 h-14 text-cyan-400" />
                </div>
                <div className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center">
                  <Camera className="w-4 h-4 text-gray-400" />
                </div>
              </div>
              <h2 className="text-2xl font-bold text-white mb-3">Ready to Go Live?</h2>
              <p className="text-gray-400 text-center max-w-md mb-8">
                Select your camera source, configure your stream settings, and start broadcasting to viewers worldwide.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-8 max-w-3xl w-full">
                {[
                  { type: 'webcam', icon: <Monitor className="w-6 h-6" />, label: 'Webcam', desc: 'Built-in or USB camera' },
                  { type: 'usb', icon: <Usb className="w-6 h-6" />, label: 'USB Camera', desc: 'DSLR / Capture card' },
                  { type: 'phone', icon: <Smartphone className="w-6 h-6" />, label: 'Mobile', desc: 'Phone camera via QR' },
                  { type: 'screen', icon: <ScreenShare className="w-6 h-6" />, label: 'Screen', desc: 'Share your screen' },
                  { type: 'external', icon: <Server className="w-6 h-6" />, label: 'RTMP', desc: 'Remote camera / OBS' },
                ].map((source) => (
                  <button key={source.type} onClick={() => { setSelectedCamera(source.type); setShowGoLiveModal(true); }}
                    className="group text-center p-5 rounded-xl bg-gray-900/60 border border-gray-800/50 hover:border-cyan-500/30 hover:bg-gray-900/80 transition-all duration-300">
                    <div className="w-12 h-12 mx-auto rounded-xl bg-gray-800/50 flex items-center justify-center text-gray-400 group-hover:text-cyan-400 group-hover:bg-cyan-500/10 transition-all mb-2.5">{source.icon}</div>
                    <div className="text-sm font-semibold text-white mb-0.5">{source.label}</div>
                    <div className="text-[10px] text-gray-500">{source.desc}</div>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-4">
                <button onClick={handleGoLiveClick}
                  className="flex items-center gap-3 px-10 py-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-bold text-lg hover:shadow-2xl hover:shadow-cyan-500/25 transition-all duration-300 hover:-translate-y-0.5">
                  <Radio className="w-5 h-5" /> Go Live Now
                </button>
                <button onClick={() => { setEditingStream(null); setShowScheduleForm(true); }}
                  className="flex items-center gap-3 px-8 py-4 rounded-xl bg-gray-800/60 border border-gray-700/50 text-gray-300 font-semibold text-lg hover:text-white hover:border-cyan-500/30 hover:bg-gray-800 transition-all duration-300">
                  <Calendar className="w-5 h-5" /> Schedule for Later
                </button>
              </div>
              <button onClick={() => setCurrentView('recordings')}
                className="mt-6 flex items-center gap-2 text-sm text-gray-500 hover:text-cyan-400 transition-colors">
                <Film className="w-4 h-4" /> Browse Past Recordings
              </button>
            </div>

            {/* Pre-Stream Device Scanner */}
            <div className="max-w-5xl mx-auto">
              <div className="rounded-2xl bg-gray-900/50 border border-gray-800/40 overflow-hidden mb-10">
                <div className="flex items-center justify-between px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/20 flex items-center justify-center">
                      <Usb className="w-4 h-4 text-cyan-400" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-white flex items-center gap-2">
                        Device Scanner
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-cyan-500/15 text-cyan-400">USB / Wi-Fi / RTMP</span>
                      </div>
                      <div className="text-[10px] text-gray-500">Preview and test cameras before going live</div>
                    </div>
                  </div>
                </div>
                <div className="px-5 pb-5 border-t border-gray-800/30">
                  <div className="pt-4">
                    <DevicePickerPanel expandPhoneCameraRequest={phoneCameraRequest} />
                  </div>
                </div>
              </div>
            </div>


            {/* ─── Upcoming Scheduled Streams Section ─────────────────────────── */}
            <div className="max-w-5xl mx-auto">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/20 flex items-center justify-center">
                    <Calendar className="w-4.5 h-4.5 text-cyan-400" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">Upcoming Scheduled Streams</h3>
                    <p className="text-xs text-gray-500">
                      {upcomingStreams.length} stream{upcomingStreams.length !== 1 ? 's' : ''} scheduled
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={fetchUpcomingStreams} disabled={loadingStreams}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-800/50 border border-gray-700/50 text-gray-400 text-xs font-medium hover:text-white hover:bg-gray-800 transition-all disabled:opacity-50">
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingStreams ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                  <button onClick={() => { setEditingStream(null); setShowScheduleForm(true); }}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-xs font-medium hover:bg-cyan-500/20 transition-all">
                    <Plus className="w-3.5 h-3.5" />
                    New
                  </button>
                </div>
              </div>

              {loadingStreams && upcomingStreams.length === 0 ? (
                <div className="flex items-center justify-center py-12">
                  <div className="text-center space-y-3">
                    <Loader2 className="w-8 h-8 text-cyan-400 animate-spin mx-auto" />
                    <p className="text-sm text-gray-500">Loading scheduled streams...</p>
                  </div>
                </div>
              ) : upcomingStreams.length === 0 ? (
                <div className="text-center py-12 rounded-2xl bg-gray-900/30 border border-gray-800/30">
                  <div className="w-14 h-14 rounded-2xl bg-gray-800/50 border border-gray-700/30 flex items-center justify-center mx-auto mb-4">
                    <Calendar className="w-6 h-6 text-gray-600" />
                  </div>
                  <h4 className="text-base font-semibold text-gray-300 mb-2">No Upcoming Streams</h4>
                  <p className="text-sm text-gray-500 max-w-sm mx-auto mb-5">
                    You don't have any streams scheduled yet. Plan your next broadcast to let viewers know when to tune in.
                  </p>
                  <button onClick={() => { setEditingStream(null); setShowScheduleForm(true); }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all">
                    <Calendar className="w-4 h-4" /> Schedule Your First Stream
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {upcomingStreams.map((stream) => {
                    const sport = sportConfig[stream.sport_type] || sportConfig.football;
                    const startDate = new Date(stream.scheduled_start);
                    const isDeleting = deletingStreamId === stream.id;

                    return (
                      <div key={stream.id}
                        className="group relative bg-gray-900/50 border border-gray-800/50 rounded-2xl overflow-hidden hover:border-cyan-500/20 hover:shadow-lg hover:shadow-cyan-500/5 transition-all duration-300">
                        {/* Top accent */}
                        <div className={`h-0.5 bg-gradient-to-r ${sport.gradient}`} />

                        <div className="p-5">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                            {/* Left: Stream Info */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2 flex-wrap">
                                <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-semibold uppercase bg-gradient-to-r ${sport.gradient} text-white`}>
                                  {sport.label}
                                </span>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-[10px] font-semibold">
                                  <Clock className="w-2.5 h-2.5" />
                                  Scheduled
                                </span>
                                {(stream.reminder_count ?? 0) > 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-semibold">
                                    <Bell className="w-2.5 h-2.5" />
                                    {stream.reminder_count} reminder{(stream.reminder_count ?? 0) !== 1 ? 's' : ''}
                                  </span>
                                )}
                              </div>

                              <h4 className="text-base font-bold text-white group-hover:text-cyan-400 transition-colors mb-1.5 truncate">
                                {stream.title}
                              </h4>

                              {stream.description && (
                                <p className="text-sm text-gray-500 line-clamp-1 mb-2">{stream.description}</p>
                              )}

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-gray-500">
                                <span className="flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5" />
                                  {startDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                                </span>
                                <span className="flex items-center gap-1.5">
                                  <Clock className="w-3.5 h-3.5" />
                                  {startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                                {stream.venue && (
                                  <span className="flex items-center gap-1.5">
                                    <MapPin className="w-3.5 h-3.5" />
                                    {stream.venue}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Center: Countdown */}
                            <div className="flex-shrink-0 sm:text-center">
                              <div className="text-[10px] text-gray-500 font-medium uppercase tracking-wider mb-1.5">Starts in</div>
                              <CountdownBadge targetDate={stream.scheduled_start} />
                            </div>

                            {/* Right: Actions */}
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <button
                                onClick={() => handleGoLiveFromSchedule(stream)}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all"
                              >
                                <Radio className="w-3.5 h-3.5" />
                                Go Live
                              </button>
                              <button
                                onClick={() => handleEditScheduledStream(stream)}
                                className="p-2.5 rounded-xl bg-gray-800/50 border border-gray-700/50 text-gray-400 hover:text-amber-400 hover:border-amber-500/30 hover:bg-amber-500/5 transition-all"
                                title="Edit stream"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteScheduledStream(stream)}
                                disabled={isDeleting}
                                className="p-2.5 rounded-xl bg-gray-800/50 border border-gray-700/50 text-gray-400 hover:text-red-400 hover:border-red-500/30 hover:bg-red-500/5 transition-all disabled:opacity-50"
                                title="Delete stream"
                              >
                                {isDeleting ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Trash2 className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* View Full Schedule Link */}
              {upcomingStreams.length > 0 && (
                <div className="text-center mt-6">
                  <button
                    onClick={() => setCurrentView('schedule')}
                    className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-cyan-400 transition-colors"
                  >
                    <Calendar className="w-4 h-4" />
                    View Full Schedule
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Streaming state */}
        {isStreaming && (
          <div className="grid lg:grid-cols-3 gap-6">
            {/* Main Preview */}
            <div className="lg:col-span-2 space-y-6">
              {/* Stream Title */}
              <div className="flex items-center gap-3">
                <input type="text" value={streamTitle} onChange={(e) => setStreamTitle(e.target.value)}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 transition-colors" placeholder="Enter stream title..." />
                <button onClick={() => setShowSettings(!showSettings)}
                  className="p-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-gray-400 hover:text-white hover:border-gray-700 transition-colors">
                  <Settings className="w-5 h-5" />
                </button>
              </div>

              {/* Video Preview with Overlays */}
              <div className="relative rounded-2xl overflow-hidden bg-gray-900 border border-gray-800/50 aspect-video">
                <video ref={videoRef} autoPlay muted playsInline className={`w-full h-full object-cover ${isVideoOff ? 'hidden' : ''}`} />
                {(isVideoOff || !hasPreviewVideo) && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900">
                    <VideoOff className="w-16 h-16 text-gray-700 mb-4" />
                    <p className="text-gray-500">{isVideoOff ? 'Camera is off' : 'No camera detected'}</p>
                  </div>
                )}
                <ScoreboardOverlay />
                <BannerOverlay />
                <LogoOverlay />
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


                {/* Top-left badges */}
                <div className="absolute top-4 left-4 flex items-center gap-2">
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-500/90 backdrop-blur-sm">
                    <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                    <span className="text-xs font-bold text-white">LIVE</span>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/60 backdrop-blur-sm">
                    <Eye className="w-3.5 h-3.5 text-white" />
                    <span className="text-xs font-medium text-white">{displayViewerCount.toLocaleString()}</span>
                  </div>
                  {isRecording && (
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-600/90 backdrop-blur-sm">
                      <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                      <span className="text-xs font-bold text-white">REC</span>
                    </div>
                  )}
                </div>

                {/* Active camera indicator */}
                {activeSourceId && (
                  <div className="absolute top-4 right-4 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-500/30 backdrop-blur-sm">
                    {getCameraIcon(cameraSources.find(s => s.id === activeSourceId)?.type || 'webcam')}
                    <span className="text-xs font-medium text-cyan-400">
                      {cameraSources.find(s => s.id === activeSourceId)?.label || 'Camera'}
                    </span>
                  </div>
                )}

                {/* Bottom Controls */}
                <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button onClick={handleToggleMute}
                        className={`p-2.5 rounded-lg backdrop-blur-sm transition-colors ${isMuted ? 'bg-red-500/30 text-red-400' : 'bg-white/10 text-white hover:bg-white/20'}`}>
                        {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                      </button>
                      <button onClick={handleToggleVideo}
                        className={`p-2.5 rounded-lg backdrop-blur-sm transition-colors ${isVideoOff ? 'bg-red-500/30 text-red-400' : 'bg-white/10 text-white hover:bg-white/20'}`}>
                        {isVideoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                      </button>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-gray-300">
                      <span className="font-mono">{displayedResolution}</span>
                      <span className="font-mono">{displayedFps}</span>
                      <span className="font-mono">{displayedBitrate}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Overlay Controls Panel */}
              {showOverlayPanel && (
                <div className="rounded-2xl bg-gray-900/80 border border-gray-800/50 overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-3 border-b border-gray-800/50">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-cyan-400" />
                      <span className="text-sm font-semibold text-white">Stream Overlays</span>
                    </div>
                    <button onClick={() => setShowOverlayPanel(false)} className="p-1 text-gray-500 hover:text-white transition-colors"><X className="w-4 h-4" /></button>
                  </div>
                  <div className="flex border-b border-gray-800/50">
                    {[
                      { key: 'scoreboard' as const, label: 'Scoreboard', icon: <Trophy className="w-4 h-4" /> },
                      { key: 'banner' as const, label: 'Banner', icon: <Type className="w-4 h-4" /> },
                      { key: 'logo' as const, label: 'Logo', icon: <Image className="w-4 h-4" /> },
                    ].map(tab => (
                      <button key={tab.key} onClick={() => setActiveOverlayTab(tab.key)}
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition-colors ${activeOverlayTab === tab.key ? 'text-cyan-400 border-b-2 border-cyan-400 bg-cyan-500/5' : 'text-gray-500 hover:text-gray-300'}`}>
                        {tab.icon} {tab.label}
                      </button>
                    ))}
                  </div>
                  <div className="p-5 space-y-4">
                    {activeOverlayTab === 'scoreboard' && (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-gray-300">Show Scoreboard</span>
                          <button onClick={() => updateScoreboard({ enabled: !overlaySettings.scoreboard.enabled })}
                            className={`relative w-11 h-6 rounded-full transition-colors ${overlaySettings.scoreboard.enabled ? 'bg-cyan-500' : 'bg-gray-700'}`}>
                            <div className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform" style={{ transform: overlaySettings.scoreboard.enabled ? 'translateX(22px)' : 'translateX(0)', left: '2px' }} />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div><label className="block text-xs text-gray-400 mb-1">Team A</label><input type="text" value={overlaySettings.scoreboard.teamA} onChange={(e) => updateScoreboard({ teamA: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500" /></div>
                          <div><label className="block text-xs text-gray-400 mb-1">Team B</label><input type="text" value={overlaySettings.scoreboard.teamB} onChange={(e) => updateScoreboard({ teamB: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500" /></div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div><label className="block text-xs text-gray-400 mb-1">Score A</label>
                            <div className="flex items-center gap-2">
                              <button onClick={() => updateScoreboard({ scoreA: Math.max(0, overlaySettings.scoreboard.scoreA - 1) })} className="p-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-white transition-colors"><Minus className="w-3 h-3" /></button>
                              <span className="flex-1 text-center text-xl font-bold text-white">{overlaySettings.scoreboard.scoreA}</span>
                              <button onClick={() => updateScoreboard({ scoreA: overlaySettings.scoreboard.scoreA + 1 })} className="p-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-white transition-colors"><Plus className="w-3 h-3" /></button>
                            </div>
                          </div>
                          <div><label className="block text-xs text-gray-400 mb-1">Score B</label>
                            <div className="flex items-center gap-2">
                              <button onClick={() => updateScoreboard({ scoreB: Math.max(0, overlaySettings.scoreboard.scoreB - 1) })} className="p-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-white transition-colors"><Minus className="w-3 h-3" /></button>
                              <span className="flex-1 text-center text-xl font-bold text-white">{overlaySettings.scoreboard.scoreB}</span>
                              <button onClick={() => updateScoreboard({ scoreB: overlaySettings.scoreboard.scoreB + 1 })} className="p-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-white transition-colors"><Plus className="w-3 h-3" /></button>
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                    {activeOverlayTab === 'banner' && (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-gray-300">Show Banner</span>
                          <button onClick={() => updateBanner({ enabled: !overlaySettings.banner.enabled })} className={`relative w-11 h-6 rounded-full transition-colors ${overlaySettings.banner.enabled ? 'bg-cyan-500' : 'bg-gray-700'}`}>
                            <div className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform" style={{ transform: overlaySettings.banner.enabled ? 'translateX(22px)' : 'translateX(0)', left: '2px' }} />
                          </button>
                        </div>
                        <input type="text" value={overlaySettings.banner.text} onChange={(e) => updateBanner({ text: e.target.value })} placeholder="Banner text..." className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500" />
                        <input type="text" value={overlaySettings.banner.subtext} onChange={(e) => updateBanner({ subtext: e.target.value })} placeholder="Subtitle..." className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500" />
                      </>
                    )}
                    {activeOverlayTab === 'logo' && (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-gray-300">Show Logo</span>
                          <button onClick={() => updateLogo({ enabled: !overlaySettings.logo.enabled })} className={`relative w-11 h-6 rounded-full transition-colors ${overlaySettings.logo.enabled ? 'bg-cyan-500' : 'bg-gray-700'}`}>
                            <div className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform" style={{ transform: overlaySettings.logo.enabled ? 'translateX(22px)' : 'translateX(0)', left: '2px' }} />
                          </button>
                        </div>
                        <input type="text" value={overlaySettings.logo.url} onChange={(e) => updateLogo({ url: e.target.value })} placeholder="Logo URL..." className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500" />
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Bible Control Panel */}
              {showBiblePanel && (
                <div className="rounded-2xl bg-gray-900/80 border border-amber-500/20 overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-3 border-b border-amber-500/10">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-amber-400" />
                      <span className="text-sm font-semibold text-white">Bible Display</span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/15 text-amber-400 uppercase">Multi-Version</span>
                    </div>
                    <button onClick={() => setShowBiblePanel(false)} className="p-1 text-gray-500 hover:text-white transition-colors"><X className="w-4 h-4" /></button>
                  </div>

                  <div className="p-5">
                    <BibleControlPanel
                      onShowVerse={(ref, text, version, copyright = '') => updateBible({ enabled: true, verseRef: ref, verseText: text, version, copyright })}
                      onHideVerse={() => updateBible({ enabled: false })}
                      isShowing={overlaySettings.bible.enabled}
                      currentRef={overlaySettings.bible.verseRef}
                      currentText={overlaySettings.bible.verseText}
                      currentVersion={overlaySettings.bible.version}
                      currentCopyright={overlaySettings.bible.copyright}
                      theme={overlaySettings.bible.theme}
                      onThemeChange={(theme) => updateBible({ theme: theme as BibleSettings['theme'] })}
                      fontSize={overlaySettings.bible.fontSize}
                      onFontSizeChange={(fontSize) => updateBible({ fontSize: fontSize as BibleSettings['fontSize'] })}
                      position={overlaySettings.bible.position}
                      onPositionChange={(position) => updateBible({ position: position as BibleSettings['position'] })}
                    />
                  </div>
                </div>
              )}


              {/* Multi-Camera Switcher */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Camera Sources</h3>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-500">{connectedCameras} connected</span>
                    <button
                      onClick={() => handleConnectCamera(activeSourceId || 'slot-1', 'phone')}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs font-medium hover:bg-cyan-500/15 transition-colors"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      Connect Phone over Wi-Fi
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {cameraSources.map((source) => (
                    <div key={source.id} className="relative">
                      <button
                        onClick={() => handleSwitchCamera(source.id)}
                        className={`w-full relative p-3 rounded-xl border transition-all ${
                          activeSourceId === source.id
                            ? 'bg-cyan-500/10 border-cyan-500/40 ring-1 ring-cyan-500/20'
                            : source.status === 'connected'
                              ? 'bg-gray-900/50 border-emerald-500/30 hover:border-emerald-500/50'
                              : 'bg-gray-900/50 border-gray-800/50 hover:border-gray-700'
                        }`}
                      >
                        <div className="aspect-video rounded-lg bg-gray-800/50 mb-2 flex items-center justify-center relative overflow-hidden">
                          <div className={getStatusColor(source.status)}>
                            {getCameraIcon(source.type)}
                          </div>
                          {source.status === 'connecting' && (
                            <div className="absolute inset-0 flex items-center justify-center bg-gray-900/60">
                              <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                            </div>
                          )}
                          {source.status === 'connected' && activeSourceId !== source.id && (
                            <div className="absolute bottom-1 right-1 w-2 h-2 bg-emerald-400 rounded-full" />
                          )}
                        </div>
                        <div className="text-xs font-medium text-center truncate text-gray-300">{source.label}</div>
                        <div className="text-[10px] text-center text-gray-600 capitalize">{source.type}</div>
                        {activeSourceId === source.id && (
                          <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-cyan-500 text-[9px] font-bold text-white">LIVE</div>
                        )}
                      </button>

                      {/* Connect/Disconnect button */}
                      {source.status === 'connected' && activeSourceId !== source.id && (
                        <button
                          onClick={(e) => { e.stopPropagation(); disconnectCameraSource(source.id); }}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center text-gray-500 hover:text-red-400 hover:border-red-500/50 transition-colors"
                          title="Disconnect"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Camera Connection Modal */}
                {showCameraConnect && (
                  <div className="mt-3 p-4 rounded-xl bg-gray-900/80 border border-gray-800/50">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-semibold text-white">
                        Connect: {cameraSources.find(s => s.id === showCameraConnect)?.label}
                      </h4>
                      <button onClick={() => setShowCameraConnect(null)} className="p-1 text-gray-500 hover:text-white"><X className="w-4 h-4" /></button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { type: 'webcam' as CameraSourceType, icon: <Monitor className="w-5 h-5" />, label: 'Webcam' },
                        { type: 'phone' as CameraSourceType, icon: <Smartphone className="w-5 h-5" />, label: 'Phone (Wi-Fi)' },
                        { type: 'screen' as CameraSourceType, icon: <ScreenShare className="w-5 h-5" />, label: 'Screen' },
                        { type: 'external' as CameraSourceType, icon: <Camera className="w-5 h-5" />, label: 'External' },
                      ].map(opt => (
                        <button key={opt.type} onClick={() => handleConnectCamera(showCameraConnect, opt.type)}
                          className="flex flex-col items-center gap-2 p-4 rounded-xl bg-gray-800/50 border border-gray-700/50 text-gray-400 hover:text-cyan-400 hover:border-cyan-500/30 hover:bg-cyan-500/5 transition-all">
                          {opt.icon}
                          <span className="text-xs font-medium">{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Device Picker Panel - USB, Capture Card, RTMP */}
              <div ref={devicePickerRef} className="rounded-2xl bg-gray-900/80 border border-gray-800/50 overflow-hidden">
                <button
                  onClick={() => setShowDevicePicker(!showDevicePicker)}
                  className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-gray-800/30 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/20 flex items-center justify-center">
                      <Usb className="w-4 h-4 text-cyan-400" />
                    </div>
                    <div className="text-left">
                      <div className="text-sm font-semibold text-white flex items-center gap-2">
                        Device Manager
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-cyan-500/15 text-cyan-400">USB / Wi-Fi / RTMP</span>
                      </div>
                      <div className="text-[10px] text-gray-500">Connect phone cameras over Wi-Fi, or use USB, capture card, and RTMP</div>
                    </div>
                  </div>
                  <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${showDevicePicker ? 'rotate-180' : ''}`} />
                </button>
                {showDevicePicker && (
                  <div className="px-5 pb-5 border-t border-gray-800/30">
                    <div className="pt-4">
                      <DevicePickerPanel expandPhoneCameraRequest={phoneCameraRequest} />
                    </div>
                  </div>
                )}
              </div>

              {/* Settings Panel */}

              {showSettings && (
                <div className="p-6 rounded-2xl bg-gray-900/80 border border-gray-800/50 space-y-4">
                  <h3 className="text-lg font-semibold text-white">Stream Settings</h3>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div><label className="block text-sm text-gray-400 mb-1">Resolution</label>
                      <select value={resolution} onChange={(e) => setResolution(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500">
                        <option value="720p">720p HD</option><option value="1080p">1080p Full HD</option>
                      </select>
                    </div>
                    <div><label className="block text-sm text-gray-400 mb-1">Sport Type</label>
                      <select value={sportType} onChange={(e) => setSportType(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500">
                        <option value="football">Football</option><option value="basketball">Basketball</option><option value="tennis">Tennis</option><option value="cricket">Cricket</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Sidebar */}
            <div className="space-y-6">
              {/* Tab Switcher */}
              <div className="flex rounded-xl bg-gray-900/80 border border-gray-800/50 p-1">
                <button onClick={() => setRightTab('health')}
                  className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${rightTab === 'health' ? 'bg-gray-800 text-white' : 'text-gray-500 hover:text-gray-300'}`}>
                  <Activity className="w-3.5 h-3.5" /> Health
                </button>
                <button onClick={() => setRightTab('chat')}
                  className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${rightTab === 'chat' ? 'bg-gray-800 text-white' : 'text-gray-500 hover:text-gray-300'}`}>
                  <MessageSquare className="w-3.5 h-3.5" /> Chat
                </button>
              </div>

              {rightTab === 'chat' && liveStreamId && (
                <LiveChat
                  streamId={liveStreamId}
                  isBroadcaster={true}
                  className="h-[calc(100dvh-12rem)] min-h-[320px]"
                />
              )}

              {rightTab === 'health' && (
                <>
                  {/* Stream Health */}
                  <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                    <h3 className="text-sm font-semibold text-gray-400 mb-4 uppercase tracking-wider">Stream Health</h3>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-400">Status</span>
                        <span className={`flex items-center gap-2 text-sm font-medium ${isRtmpBroadcast ? (rtmpServerStatus?.connected ? 'text-emerald-400' : 'text-amber-400') : isStreaming ? 'text-emerald-400' : 'text-gray-500'}`}>
                          <Wifi className="w-4 h-4" /> {isRtmpBroadcast ? rtmpStatusLabel : isStreaming ? 'Live' : 'Offline'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3 rounded-xl bg-gray-800/50"><div className="text-xs text-gray-500 mb-1">Viewers</div><div className="text-lg font-bold text-white">{displayViewerCount.toLocaleString()}</div></div>
                        <div className="p-3 rounded-xl bg-gray-800/50"><div className="text-xs text-gray-500 mb-1">Server bitrate</div><div className="text-lg font-bold text-white">{displayedBitrate}</div></div>
                        <div className="p-3 rounded-xl bg-gray-800/50"><div className="text-xs text-gray-500 mb-1">Resolution</div><div className="text-lg font-bold text-white">{displayedResolution}</div></div>
                        <div className="p-3 rounded-xl bg-gray-800/50"><div className="text-xs text-gray-500 mb-1">Frame rate</div><div className="text-lg font-bold text-white">{displayedFps}</div></div>
                        {isRtmpBroadcast && <div className="p-3 rounded-xl bg-gray-800/50"><div className="text-xs text-gray-500 mb-1">Video / audio</div><div className="text-sm font-bold text-white">{rtmpServerStatus?.video_codec || 'N/A'} / {rtmpServerStatus?.audio_codec || 'N/A'}</div></div>}
                        <div className="p-3 rounded-xl bg-gray-800/50"><div className="text-xs text-gray-500 mb-1">Duration</div><div className="text-lg font-bold text-white font-mono">{formatDuration(streamDuration)}</div></div>
                      </div>
                    </div>
                  </div>

                  {/* Recording Status */}
                  <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Recording</h3>
                      {isRecording && <div className="flex items-center gap-1.5"><span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" /><span className="text-xs font-bold text-red-400">AUTO REC</span></div>}
                    </div>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-gray-400">Status</span>
                        <span className={`text-sm font-medium ${
                          recordingState.status === 'recording' ? 'text-red-400' :
                          recordingState.status === 'processing' ? 'text-cyan-400' :
                          recordingState.status === 'uploading_supabase' ? 'text-blue-400' :
                          recordingState.status === 'uploading_gdrive' ? 'text-blue-400' :
                          recordingState.status === 'done' ? 'text-emerald-400' :
                          recordingState.status === 'error' ? 'text-red-400' : 'text-gray-500'
                        }`}>
                          {recordingState.status === 'idle' ? 'Not Recording' :
                           recordingState.status === 'uploading_supabase' ? 'Uploading to Supabase...' :
                           recordingState.status === 'uploading_gdrive' ? 'Uploading to Google Drive...' :
                           recordingState.status.charAt(0).toUpperCase() + recordingState.status.slice(1)}
                        </span>
                      </div>
                      {isStreaming && (
                        <p className="text-xs text-gray-500">
                          {liveMediaStream
                            ? 'Browser-captured streams are recorded automatically and uploaded when the stream ends.'
                            : 'RTMP input is not recorded automatically by the current ingest server.'}
                        </p>
                      )}
                      {isRecording && (
                        <>
                          <div className="flex items-center justify-between"><span className="text-sm text-gray-400">Duration</span><span className="text-sm font-mono font-bold text-white">{formatDuration(recordingState.duration)}</span></div>
                          <div className="flex items-center justify-between"><span className="text-sm text-gray-400">Segments</span><span className="text-sm font-medium text-white">{recordingState.segmentCount}</span></div>
                          <div className="flex items-center justify-between"><span className="text-sm text-gray-400">Size</span><span className="text-sm font-medium text-white">{formatFileSize(recordingState.totalSize)}</span></div>
                        </>
                      )}
                      {recordingState.status === 'uploading_supabase' && (
                        <div className="flex items-center gap-2 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
                          <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
                          <span className="text-xs text-blue-400">Uploading to Supabase...</span>
                        </div>
                      )}
                      {recordingState.status === 'done' && (
                        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
                          <div className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-400" /><span className="text-xs font-medium text-emerald-400">Recording saved</span></div>
                          {recordingState.gdriveUrl && (
                            <a href={recordingState.gdriveUrl} target="_blank" rel="noopener noreferrer"
                              className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 transition-colors">
                              <ExternalLink className="w-3 h-3" /> View on Google Drive
                            </a>
                          )}
                          <button onClick={() => setCurrentView('recordings')} className="flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 transition-colors">
                            <Film className="w-3 h-3" /> Recordings Library
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Video Analyzer Panel */}
                  <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Video Analyzer</h3>
                        <p className="text-xs text-gray-500">Turn on during live match to generate post-stream player and tactical review.</p>
                      </div>
                      <span className={`text-xs font-semibold ${videoAnalyzerEnabled ? 'text-emerald-400' : 'text-gray-500'}`}>
                        {videoAnalyzerEnabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mb-4">
                      <button onClick={() => setVideoAnalyzerMode('analysis')}
                        className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${videoAnalyzerMode === 'analysis' ? 'bg-cyan-500 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}>
                        Analysis
                      </button>
                      <button onClick={() => setVideoAnalyzerMode('transcription')}
                        className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${videoAnalyzerMode === 'transcription' ? 'bg-cyan-500 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}>
                        Transcription
                      </button>
                    </div>
                    <div className="space-y-3">
                      <button
                        onClick={() => {
                          const matchId = liveStreamId || analysisMatchId;
                          if (matchId) void generateVideoAnalysisReport(matchId);
                        }}
                        disabled={!videoAnalyzerEnabled || isGeneratingAnalysis || !(liveStreamId || analysisMatchId)}
                        className="w-full rounded-xl px-3 py-2 bg-indigo-500 text-white text-xs font-semibold hover:bg-indigo-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                        {isGeneratingAnalysis ? 'Loading Player DNA...' : 'Refresh Player DNA Stats'}
                      </button>
                      <button onClick={() => generateVideoTranscript(streamDuration, streamTitle)}
                        disabled={!videoAnalyzerEnabled || isGeneratingTranscript}
                        className="w-full rounded-xl px-3 py-2 bg-gray-800 text-gray-300 text-xs font-semibold hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                        {isGeneratingTranscript ? 'Generating Transcript...' : 'Generate Transcript Now'}
                      </button>
                    </div>
                    <div className="mt-5 space-y-3 text-sm">
                      {videoAnalyzerMode === 'analysis' && videoAnalysisReport ? (
                        <div className="rounded-2xl bg-gray-950/80 border border-gray-800/60 p-4">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs uppercase tracking-wider text-gray-400">Player DNA Stats</span>
                            <span className="text-[10px] font-semibold text-gray-500">{videoAnalysisReport.generatedAt}</span>
                          </div>
                          <p className="text-xs text-gray-300">{videoAnalysisReport.summary}</p>
                          <div className="mt-3 space-y-2">
                            {videoAnalysisReport.playerReports.map((player) => (
                              <div key={player.trackId} className="rounded-xl border border-gray-800 bg-gray-900/70 p-3">
                                <div className="mb-2 text-xs font-semibold text-white">Tracked player #{player.trackId}</div>
                                <div className="grid grid-cols-2 gap-2 text-[10px] text-gray-400 sm:grid-cols-4">
                                  <div>Distance: <span className="text-white">{player.distanceCovered === null ? '—' : `${player.distanceCovered.toFixed(1)} m`}</span></div>
                                  <div>Max speed: <span className="text-white">{player.maxSpeed === null ? '—' : `${player.maxSpeed.toFixed(1)} m/s`}</span></div>
                                  <div>Avg speed: <span className="text-white">{player.avgSpeed === null ? '—' : `${player.avgSpeed.toFixed(1)} m/s`}</span></div>
                                  <div>Sprints: <span className="text-white">{player.sprintCount ?? '—'}</span></div>
                                </div>
                                <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] text-gray-400 sm:grid-cols-5">
                                  {[
                                    ['Technical', player.technicalScore],
                                    ['Tactical', player.tacticalScore],
                                    ['Physical', player.physicalScore],
                                    ['Mental', player.mentalScore],
                                    ['DNA', player.dnaScore],
                                  ].map(([label, score]) => (
                                    <div key={String(label)}>
                                      {label}: <span className="text-white">
                                        {typeof score === 'number' ? `${score.toFixed(1)}/10` : 'Not scored'}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      {videoAnalyzerMode === 'transcription' && videoTranscript ? (
                        <div className="rounded-2xl bg-gray-950/80 border border-gray-800/60 p-4 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs uppercase tracking-wider text-gray-400">Transcript Ready</span>
                            <button onClick={() => { navigator.clipboard.writeText(videoTranscript); toast({ title: 'Transcript copied!' }); }}
                              className="text-[10px] text-cyan-400 hover:text-cyan-300 transition-colors">Copy</button>
                          </div>
                          <p className="text-xs text-gray-300 line-clamp-5 whitespace-pre-wrap">{videoTranscript}</p>
                        </div>
                      ) : null}
                      {!videoAnalysisReport && !videoTranscript && (
                        <p className="text-xs text-gray-500">Enable the analyzer and generate your match report or transcript. The full report can also be created automatically when the stream ends.</p>
                      )}
                    </div>
                  </div>

                  {/* LiveKit SFU Status */}
                  <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                    <h3 className="text-sm font-semibold text-gray-400 mb-4 uppercase tracking-wider">LiveKit SFU</h3>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between"><span className="text-sm text-gray-400">Connected Viewers</span><span className="text-sm font-bold text-white">{webrtcViewerCount}</span></div>
                      <div className="flex items-center justify-between"><span className="text-sm text-gray-400">Distribution</span><span className={`text-sm font-medium ${broadcasterPeerManager.current ? 'text-emerald-400' : 'text-gray-500'}`}>{broadcasterPeerManager.current ? 'LiveKit SFU Active' : 'Inactive'}</span></div>
                      <div className="flex items-center justify-between"><span className="text-sm text-gray-400">Cameras</span><span className="text-sm font-medium text-cyan-400">{connectedCameras} active</span></div>
                      <div className="flex items-center justify-between"><span className="text-sm text-gray-400">Protocol</span><span className="text-sm font-medium text-purple-400">LiveKit (WebRTC SFU)</span></div>
                      <div className="flex items-center justify-between"><span className="text-sm text-gray-400">Scaling</span><span className="text-sm font-medium text-cyan-400">Thousands of viewers</span></div>
                      <div className="flex items-center justify-between"><span className="text-sm text-gray-400">Features</span><span className="text-xs font-medium text-gray-400">Simulcast, Adaptive Bitrate, Auto-Reconnect</span></div>
                    </div>
                  </div>

                  {/* Stream Health Dashboard */}
                  {streamQuality.isConnected && (
                    <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                      <h3 className="text-sm font-semibold text-gray-400 mb-4 uppercase tracking-wider">Stream Health</h3>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-400">Health Score</span>
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-2 bg-gray-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500 transition-all"
                                style={{ width: `${Math.min(100, streamQuality.healthScore)}%` }}
                              />
                            </div>
                            <span className="text-sm font-bold text-white">{Math.round(streamQuality.healthScore)}%</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-400">Connection</span>
                          <span className={`text-sm font-medium ${streamQuality.isConnected ? 'text-emerald-400' : 'text-red-400'}`}>
                            {streamQuality.isConnected ? 'Connected' : 'Disconnected'}
                          </span>
                        </div>
                        {streamQuality.isReconnecting && (
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-gray-400">Reconnecting</span>
                            <span className="text-sm font-medium text-amber-400">Attempt {streamQuality.reconnectAttempts}</span>
                          </div>
                        )}
                        {streamQuality.metrics && (
                          <>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-400">Bitrate</span>
                              <span className="text-sm font-medium text-cyan-400">
                                {streamQuality.metrics.uploadBandwidth ? `${streamQuality.metrics.uploadBandwidth.toFixed(1)}Mbps` : 'N/A'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-400">Latency</span>
                              <span className="text-sm font-medium text-cyan-400">
                                {streamQuality.metrics.rtt ? `${streamQuality.metrics.rtt}ms` : 'N/A'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-400">Packet Loss</span>
                              <span className="text-sm font-medium text-cyan-400">
                                {streamQuality.metrics.packetLoss !== undefined
                                  ? `${(streamQuality.metrics.packetLoss * 100).toFixed(2)}%`
                                  : 'N/A'}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

        )}
      </div>

      {/* Stop Confirmation Modal */}
      {showStopConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 max-w-sm mx-4 shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center"><AlertTriangle className="w-5 h-5 text-red-400" /></div>
              <div><h3 className="text-lg font-bold text-white">End Stream?</h3><p className="text-sm text-gray-400">This will disconnect all {displayViewerCount.toLocaleString()} viewers</p></div>
            </div>
            {isRecording && (
              <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                <div className="flex items-center gap-2"><Film className="w-4 h-4 text-amber-400" /><span className="text-xs text-amber-400">The replay will be uploaded to Supabase before the stream is closed.</span></div>
              </div>
            )}
            <div className="flex gap-3">
              <button onClick={() => setShowStopConfirm(false)} className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">Cancel</button>
              <button onClick={handleStopStream} className="flex-1 px-4 py-2.5 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 transition-colors">End Stream</button>
            </div>
          </div>
        </div>
      )}

      {/* Embed Code Modal */}
      {showEmbedModal && liveStreamId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-lg w-full shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center"><ExternalLink className="w-4 h-4 text-white" /></div>
                <h3 className="text-lg font-bold text-white">Embed Stream</h3>
              </div>
              <button onClick={() => setShowEmbedModal(false)} className="p-2 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-400">Copy the embed code below to add this live stream to any website.</p>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Embed Code (iframe)</label>
                <div className="flex items-start gap-2">
                  <div className="flex-1 p-3 rounded-xl bg-gray-800/50 border border-gray-700/50 max-h-24 overflow-y-auto">
                    <code className="text-[11px] text-amber-400 font-mono break-all">{`<iframe src="${window.location.origin}/embed/${liveStreamId}" width="100%" height="500" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen style="border-radius:12px;"></iframe>`}</code>
                  </div>
                  <button onClick={() => { navigator.clipboard.writeText(`<iframe src="${window.location.origin}/embed/${liveStreamId}" width="100%" height="500" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen style="border-radius:12px;"></iframe>`); setEmbedCopied(true); setTimeout(() => setEmbedCopied(false), 2000); toast({ title: 'Embed code copied!' }); }}
                    className={`p-2.5 rounded-xl transition-colors flex-shrink-0 ${embedCopied ? 'bg-emerald-500/15 text-emerald-400' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}>
                    {embedCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Direct Link</label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 p-3 rounded-xl bg-gray-800/50 border border-gray-700/50">
                    <code className="text-xs text-cyan-400 font-mono break-all">{`${window.location.origin}/watch/${liveStreamId}`}</code>
                  </div>
                  <button onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/watch/${liveStreamId}`); toast({ title: 'Link copied!' }); }}
                    className="p-2.5 rounded-xl bg-gray-800 text-gray-300 hover:bg-gray-700 transition-colors flex-shrink-0">
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20">
                <p className="text-xs text-amber-400">Viewers on embedded streams will see the live video with chat. The embed updates in real-time and will show an "offline" state when the stream ends.</p>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-800/50">
              <button onClick={() => setShowEmbedModal(false)} className="w-full px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Video Analyzer Panel */}
      <VideoAnalyzerPanel
        isOpen={showVideoAnalyzerPanel}
        onClose={() => setShowVideoAnalyzerPanel(false)}
        liveStreamId={liveStreamId}
      />

      {/* Schedule Stream Form Modal */}
      <ScheduleStreamForm
        isOpen={showScheduleForm}
        onClose={handleScheduleFormClose}
        onCreated={handleScheduleFormCreated}
        editData={editingStream}
      />
    </div>
  );
};

export default BroadcasterDashboard;
