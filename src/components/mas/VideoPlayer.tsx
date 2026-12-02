import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play, Pause, Volume2, VolumeX, Volume1,
  Maximize, Minimize, SkipBack, SkipForward,
  Settings, X, Loader2, RotateCcw, RotateCw,
  Film, Upload, AlertTriangle, Check, FileVideo,
  RefreshCw, Cloud, HardDrive
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/use-toast';
import { getSiteOrigin } from '@/lib/site';

interface VideoPlayerProps {
  src: string;
  title?: string;
  poster?: string;
  autoPlay?: boolean;
  onEnded?: () => void;
  onClose?: () => void;
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onDurationLoaded?: (duration: number) => void;
  showSkipButtons?: boolean;
  onSkipNext?: () => void;
  onSkipPrev?: () => void;
  hasNext?: boolean;
  hasPrev?: boolean;
  compact?: boolean;
  className?: string;
  /** Allow local file upload for unsupported formats */
  allowUpload?: boolean;
}

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

// Supported natively by HTML5 video (most common)
const NATIVE_FORMATS = ['mp4', 'webm', 'ogg', 'ogv', 'mov', 'm4v', 'm4a', 'mp3', 'wav', 'aac'];
// Partially supported (codec-dependent)
const PARTIAL_FORMATS = ['avi', 'wmv', 'flv', 'asf', 'rm', 'rmvb', 'vob'];
// Require transcoding via Mux or other services
const MUX_FORMATS = ['mkv', 'ts', 'mts', 'm2ts', '3gp', 'f4v', 'f4p', 'f4a', 'f4b'];
// Additional formats that might work with modern browsers
const EXTENDED_FORMATS = ['mxf', 'r3d', 'braw', 'dng', 'arw', 'nef', 'cr2', 'orf'];

type MuxState = 'idle' | 'creating' | 'processing' | 'ready' | 'error';

function getFileExtension(url: string): string {
  try {
    const pathname = new URL(url, getSiteOrigin()).pathname;
    const ext = pathname.split('.').pop()?.toLowerCase() || '';
    return ext.split('?')[0];
  } catch {
    const ext = url.split('.').pop()?.toLowerCase() || '';
    return ext.split('?')[0];
  }
}

function getFormatLabel(ext: string): string {
  const labels: Record<string, string> = {
    mp4: 'MP4', webm: 'WebM', mov: 'MOV', mkv: 'MKV',
    avi: 'AVI', wmv: 'WMV', flv: 'FLV', ogg: 'OGG', ogv: 'OGV',
    ts: 'MPEG-TS', m4v: 'M4V', m4a: 'M4A', '3gp': '3GP',
    mp3: 'MP3', wav: 'WAV', aac: 'AAC', asf: 'ASF', rm: 'RM',
    rmvb: 'RMVB', vob: 'VOB', mxf: 'MXF', r3d: 'R3D',
    braw: 'BRAW', dng: 'DNG', arw: 'ARW', nef: 'NEF',
    cr2: 'CR2', orf: 'ORF', f4v: 'F4V', f4p: 'F4P',
    f4a: 'F4A', f4b: 'F4B', m2ts: 'M2TS', mts: 'MTS'
  };
  return labels[ext] || ext.toUpperCase();
}

function getFormatColor(ext: string): string {
  if (NATIVE_FORMATS.includes(ext)) return 'bg-emerald-500/80 text-white';
  if (PARTIAL_FORMATS.includes(ext)) return 'bg-amber-500/80 text-white';
  if (MUX_FORMATS.includes(ext)) return 'bg-purple-500/80 text-white';
  if (EXTENDED_FORMATS.includes(ext)) return 'bg-blue-500/80 text-white';
  return 'bg-gray-600/80 text-white';
}

function needsMuxTranscode(ext: string): boolean {
  return MUX_FORMATS.includes(ext);
}

function getYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id || null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (parsed.pathname === '/watch') {
        return parsed.searchParams.get('v');
      }
      if (parsed.pathname.startsWith('/shorts/')) {
        return parsed.pathname.split('/')[2] || null;
      }
      if (parsed.pathname.startsWith('/embed/')) {
        return parsed.pathname.split('/')[2] || null;
      }
    }
  } catch {
    // Not a valid URL
  }

  return null;
}

function getVimeoVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      const id = parts.reverse().find((p) => /^\d+$/.test(p));
      return id || null;
    }
  } catch {
    // Not a valid URL
  }
  return null;
}

function getDailymotionVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'dailymotion.com') {
      const match = parsed.pathname.match(/\/video\/([a-zA-Z0-9]+)/);
      return match?.[1] || null;
    }
    if (host === 'dai.ly') {
      return parsed.pathname.split('/').filter(Boolean)[0] || null;
    }
  } catch {
    // Not a valid URL
  }
  return null;
}

function getGoogleDriveFileId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host !== 'drive.google.com' && host !== 'docs.google.com') return null;

    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch?.[1]) return fileMatch[1];

    const id = parsed.searchParams.get('id');
    return id || null;
  } catch {
    return null;
  }
}

function getEmbeddedVideoConfig(url: string): { provider: string; embedUrl: string } | null {
  const youtubeId = getYouTubeVideoId(url);
  if (youtubeId) {
    return {
      provider: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${youtubeId}?rel=0&modestbranding=1&playsinline=1`,
    };
  }

  const vimeoId = getVimeoVideoId(url);
  if (vimeoId) {
    return {
      provider: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
    };
  }

  const dailymotionId = getDailymotionVideoId(url);
  if (dailymotionId) {
    return {
      provider: 'dailymotion',
      embedUrl: `https://www.dailymotion.com/embed/video/${dailymotionId}`,
    };
  }

  const googleDriveId = getGoogleDriveFileId(url);
  if (googleDriveId) {
    return {
      provider: 'google-drive',
      embedUrl: `https://drive.google.com/file/d/${googleDriveId}/preview`,
    };
  }

  return null;
}

function looksLikeHlsUrl(url: string): boolean {
  return /\.m3u8($|\?)/i.test(url);
}

// Dynamically load HLS.js from CDN
let hlsJsPromise: Promise<any> | null = null;
function loadHlsJs(): Promise<any> {
  if (hlsJsPromise) return hlsJsPromise;
  hlsJsPromise = new Promise((resolve, reject) => {
    if ((window as any).Hls) {
      resolve((window as any).Hls);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.7/dist/hls.min.js';
    script.onload = () => resolve((window as any).Hls);
    script.onerror = () => reject(new Error('Failed to load HLS.js'));
    document.head.appendChild(script);
  });
  return hlsJsPromise;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({
  src,
  title,
  poster,
  autoPlay = false,
  onEnded,
  onClose,
  onTimeUpdate,
  onDurationLoaded,
  showSkipButtons = false,
  onSkipNext,
  onSkipPrev,
  hasNext = false,
  hasPrev = false,
  compact = false,
  className = '',
  allowUpload = false,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const volumeRef = useRef<HTMLDivElement>(null);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hlsRef = useRef<any>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [prevVolume, setPrevVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isBuffering, setIsBuffering] = useState(false);
  const [buffered, setBuffered] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPosition, setHoverPosition] = useState(0);

  // Mux transcoding state
  const [muxState, setMuxState] = useState<MuxState>('idle');
  const [muxPlaybackId, setMuxPlaybackId] = useState<string | null>(null);
  const [muxAssetId, setMuxAssetId] = useState<string | null>(null);
  const [muxError, setMuxError] = useState<string | null>(null);
  const [muxProgress, setMuxProgress] = useState('');
  const [nativeError, setNativeError] = useState(false);

  // Upload state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Playback tracking
  const [videoStarted, setVideoStarted] = useState(false);
  const [videoPlayError, setVideoPlayError] = useState(false);

  const fileExt = getFileExtension(src);
  const formatLabel = getFormatLabel(fileExt);
  const requiresMux = needsMuxTranscode(fileExt);
  const embeddedVideo = getEmbeddedVideoConfig(src);
  const isEmbeddedSource = !!embeddedVideo;
  const embeddedVideoUrl = embeddedVideo
    ? `${embeddedVideo.embedUrl}${embeddedVideo.embedUrl.includes('?') ? '&' : '?'}autoplay=${autoPlay ? 1 : 0}`
    : '';

  // Format time helper
  const formatTime = (seconds: number) => {
    if (isNaN(seconds) || !isFinite(seconds)) return '0:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  // ─── Mux Transcoding for Unsupported Formats ───
  const startMuxTranscode = useCallback(async (videoUrl: string) => {
    setMuxState('creating');
    setMuxError(null);
    setMuxProgress('Creating Mux asset...');

    try {
      // Step 1: Create Mux asset from URL
      const { data: createData, error: createError } = await supabase.functions.invoke('mux-video', {
        body: { action: 'create-asset', url: videoUrl },
      });

      if (createError || !createData?.success) {
        throw new Error(createData?.error || createError?.message || 'Failed to create Mux asset');
      }

      const assetId = createData.asset_id;
      setMuxAssetId(assetId);

      // If already ready
      if (createData.status === 'ready' && createData.playback_id) {
        setMuxPlaybackId(createData.playback_id);
        setMuxState('ready');
        setMuxProgress('');
        return;
      }

      // Step 2: Poll until ready
      setMuxState('processing');
      setMuxProgress('Transcoding video...');

      let attempts = 0;
      const maxAttempts = 120; // 10 minutes max
      const pollInterval = 5000;

      const poll = async () => {
        attempts++;
        if (attempts > maxAttempts) {
          setMuxState('error');
          setMuxError('Transcoding timed out. The video may be too large or in an unsupported codec.');
          return;
        }

        try {
          const { data: assetData, error: assetError } = await supabase.functions.invoke('mux-video', {
            body: { action: 'get-asset', asset_id: assetId },
          });

          if (assetError) throw assetError;

          if (assetData?.status === 'ready' && assetData?.playback_id) {
            setMuxPlaybackId(assetData.playback_id);
            setMuxState('ready');
            setMuxProgress('');
            return;
          }

          if (assetData?.status === 'errored') {
            setMuxState('error');
            setMuxError('Mux transcoding failed. The video format or codec may not be supported.');
            return;
          }

          setMuxProgress(`Transcoding... (${assetData?.status || 'processing'}) — attempt ${attempts}/${maxAttempts}`);
          setTimeout(poll, pollInterval);
        } catch (err: any) {
          setMuxState('error');
          setMuxError(err.message || 'Failed to check transcoding status');
        }
      };

      setTimeout(poll, pollInterval);
    } catch (err: any) {
      setMuxState('error');
      setMuxError(err.message || 'Failed to start transcoding');
    }
  }, []);

  // ─── Play HLS via HLS.js ───
  const playHLS = useCallback(async (playbackId: string) => {
    const hlsUrl = `https://stream.mux.com/${playbackId}.m3u8`;
    const video = videoRef.current;
    if (!video) return;

    // Check native HLS support (Safari)
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = hlsUrl;
      if (autoPlay) video.play().catch(() => {});
      return;
    }

    // Load HLS.js for other browsers
    try {
      const Hls = await loadHlsJs();
      if (!Hls.isSupported()) {
        // Fallback to MP4
        const mp4Url = `https://stream.mux.com/${playbackId}/medium.mp4`;
        video.src = mp4Url;
        if (autoPlay) video.play().catch(() => {});
        return;
      }

      if (hlsRef.current) {
        hlsRef.current.destroy();
      }

      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startLevel: -1, // Auto quality
      });

      hls.loadSource(hlsUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (autoPlay) video.play().catch(() => {});
      });

      hls.on(Hls.Events.ERROR, (_: any, data: any) => {
        if (data.fatal) {
          console.error('[HLS] Fatal error:', data);
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            hls.destroy();
          }
        }
      });

      hlsRef.current = hls;
    } catch (err) {
      console.error('Failed to load HLS.js:', err);
      // Try direct MP4 fallback
      const mp4Url = `https://stream.mux.com/${playbackId}/medium.mp4`;
      video.src = mp4Url;
      if (autoPlay) video.play().catch(() => {});
    }
  }, [autoPlay]);

  // ─── Handle Source Changes ───
  useEffect(() => {
    // Cleanup HLS
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setBuffered(0);
    setShowSpeedMenu(false);
    setNativeError(false);
    setMuxState('idle');
    setMuxPlaybackId(null);
    setMuxAssetId(null);
    setMuxError(null);
    setMuxProgress('');
    setVideoStarted(false);
    setVideoPlayError(false);

    if (!src) return;

    if (isEmbeddedSource) {
      // Non-file provider links must be embedded in an iframe player.
      setVideoStarted(true);
      setVideoPlayError(false);
      return;
    }

    const ext = getFileExtension(src);

    if (looksLikeHlsUrl(src)) {
      if (videoRef.current) {
        // Handle direct HLS URLs from providers/CDNs.
        const video = videoRef.current;
        if (video.canPlayType('application/vnd.apple.mpegurl')) {
          video.src = src;
          if (autoPlay) video.play().catch(() => {});
        } else {
          loadHlsJs()
            .then((Hls) => {
              if (!Hls?.isSupported?.() || !videoRef.current) {
                video.src = src;
                if (autoPlay) video.play().catch(() => {});
                return;
              }
              const hls = new Hls({ enableWorker: true, lowLatencyMode: false, startLevel: -1 });
              hls.loadSource(src);
              hls.attachMedia(videoRef.current);
              hls.on(Hls.Events.MANIFEST_PARSED, () => {
                if (autoPlay) videoRef.current?.play().catch(() => {});
              });
              hlsRef.current = hls;
            })
            .catch(() => {
              video.src = src;
              if (autoPlay) video.play().catch(() => {});
            });
        }
      }
    } else if (needsMuxTranscode(ext)) {
      // Start Mux transcoding for unsupported formats
      startMuxTranscode(src);
    } else {
      // Use native HTML5 video
      if (videoRef.current) {
        videoRef.current.src = src;
        videoRef.current.playbackRate = playbackSpeed;
      }
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [src, isEmbeddedSource, autoPlay, playbackSpeed, startMuxTranscode]);

  // When Mux is ready, play HLS
  useEffect(() => {
    if (muxState === 'ready' && muxPlaybackId) {
      playHLS(muxPlaybackId);
    }
  }, [muxState, muxPlaybackId, playHLS]);

  // Handle native video error — fallback to Mux for MOV files
  const handleVideoError = useCallback(() => {
    if (nativeError) return;
    const ext = getFileExtension(src);
    if (PARTIAL_FORMATS.includes(ext) && muxState === 'idle') {
      setNativeError(true);
      console.log(`[VideoPlayer] Native playback failed for .${ext}, falling back to Mux transcoding`);
      startMuxTranscode(src);
    } else if (muxState === 'idle') {
      // Native format error (corrupted / unavailable)
      setVideoPlayError(true);
    }
  }, [src, nativeError, muxState, startMuxTranscode]);

  // ─── File Upload for Local Files ───
  const handleFileUpload = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const supportedExts = [...NATIVE_FORMATS, ...PARTIAL_FORMATS, ...MUX_FORMATS];
    if (!supportedExts.includes(ext)) {
      toast({ title: 'Unsupported Format', description: `The format .${ext} is not supported.`, variant: 'destructive' });
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);

    try {
      // Step 1: Get Mux direct upload URL
      const { data: uploadData, error: uploadError } = await supabase.functions.invoke('mux-video', {
        body: { action: 'create-upload' },
      });

      if (uploadError || !uploadData?.success) {
        throw new Error(uploadData?.error || uploadError?.message || 'Failed to create upload URL');
      }

      const uploadUrl = uploadData.upload_url;
      const uploadId = uploadData.upload_id;

      // Step 2: Upload file directly to Mux
      setUploadProgress(10);
      const xhr = new XMLHttpRequest();
      
      await new Promise<void>((resolve, reject) => {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            setUploadProgress(10 + Math.round((e.loaded / e.total) * 70));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Upload failed with status ${xhr.status}`));
        };
        xhr.onerror = () => reject(new Error('Upload failed'));
        xhr.open('PUT', uploadUrl);
        xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
        xhr.send(file);
      });

      setUploadProgress(85);

      // Step 3: Poll upload status to get asset_id
      let assetId: string | null = null;
      for (let i = 0; i < 30; i++) {
        await new Promise(r => setTimeout(r, 2000));
        const { data: statusData } = await supabase.functions.invoke('mux-video', {
          body: { action: 'get-upload', upload_id: uploadId },
        });
        if (statusData?.asset_id) {
          assetId = statusData.asset_id;
          break;
        }
      }

      if (!assetId) throw new Error('Upload processing timed out');

      setUploadProgress(95);
      setMuxAssetId(assetId);

      // Step 4: Poll asset status
      setMuxState('processing');
      setMuxProgress('Processing uploaded video...');

      const pollAsset = async () => {
        for (let i = 0; i < 120; i++) {
          await new Promise(r => setTimeout(r, 5000));
          const { data: assetData } = await supabase.functions.invoke('mux-video', {
            body: { action: 'get-asset', asset_id: assetId },
          });
          if (assetData?.status === 'ready' && assetData?.playback_id) {
            setMuxPlaybackId(assetData.playback_id);
            setMuxState('ready');
            setMuxProgress('');
            setUploadProgress(100);
            toast({ title: 'Video Ready', description: `${file.name} has been processed and is ready to play.` });
            return;
          }
          if (assetData?.status === 'errored') {
            throw new Error('Video processing failed');
          }
          setMuxProgress(`Processing... (${assetData?.status || 'preparing'})`);
        }
        throw new Error('Processing timed out');
      };

      await pollAsset();
    } catch (err: any) {
      setMuxState('error');
      setMuxError(err.message);
      toast({ title: 'Upload Failed', description: err.message, variant: 'destructive' });
    } finally {
      setIsUploading(false);
    }
  };

  // ─── Auto-hide controls ───
  const resetHideTimer = useCallback(() => {
    setShowControls(true);
    if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    if (isPlaying) {
      hideTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
        setShowSpeedMenu(false);
        setShowVolumeSlider(false);
      }, 3000);
    }
  }, [isPlaying]);

  useEffect(() => {
    resetHideTimer();
    return () => { if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current); };
  }, [isPlaying, resetHideTimer]);

  // Video event handlers
  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || isSeeking) return;
    setCurrentTime(video.currentTime);
    if (!videoStarted && video.currentTime > 0) setVideoStarted(true);
    onTimeUpdate?.(video.currentTime, video.duration);
    if (video.buffered.length > 0) {
      const bufferedEnd = video.buffered.end(video.buffered.length - 1);
      setBuffered((bufferedEnd / video.duration) * 100);
    }
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    setDuration(video.duration);
    onDurationLoaded?.(video.duration);
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setShowControls(true);
    onEnded?.();
  };

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      setIsPlaying(true);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }, []);

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    if (isMuted) {
      video.volume = prevVolume;
      video.muted = false;
      setVolume(prevVolume);
      setIsMuted(false);
    } else {
      setPrevVolume(volume);
      video.volume = 0;
      video.muted = true;
      setVolume(0);
      setIsMuted(true);
    }
  };

  const handleVolumeChange = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = volumeRef.current?.getBoundingClientRect();
    if (!rect || !videoRef.current) return;
    const newVolume = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    videoRef.current.volume = newVolume;
    videoRef.current.muted = newVolume === 0;
    setVolume(newVolume);
    setIsMuted(newVolume === 0);
    if (newVolume > 0) setPrevVolume(newVolume);
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = progressRef.current?.getBoundingClientRect();
    if (!rect || !videoRef.current) return;
    const fraction = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const newTime = fraction * duration;
    videoRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const handleProgressHover = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = progressRef.current?.getBoundingClientRect();
    if (!rect) return;
    const fraction = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverTime(fraction * duration);
    setHoverPosition(e.clientX - rect.left);
  };

  const skip = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + seconds));
  };

  const changeSpeed = (speed: number) => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
      setPlaybackSpeed(speed);
      setShowSpeedMenu(false);
    }
  };

  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
      setIsFullscreen(false);
    } else {
      containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    }
  }, []);

  useEffect(() => {
    const handleFSChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handleFSChange);
    return () => document.removeEventListener('fullscreenchange', handleFSChange);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      switch (e.key) {
        case ' ': case 'k': e.preventDefault(); togglePlay(); break;
        case 'ArrowLeft': e.preventDefault(); skip(-10); break;
        case 'ArrowRight': e.preventDefault(); skip(10); break;
        case 'ArrowUp':
          e.preventDefault();
          if (videoRef.current) { const v = Math.min(1, volume + 0.1); videoRef.current.volume = v; setVolume(v); setIsMuted(false); }
          break;
        case 'ArrowDown':
          e.preventDefault();
          if (videoRef.current) { const v = Math.max(0, volume - 0.1); videoRef.current.volume = v; setVolume(v); setIsMuted(v === 0); }
          break;
        case 'f': e.preventDefault(); toggleFullscreen(); break;
        case 'm': e.preventDefault(); toggleMute(); break;
        case 'Escape': if (showSpeedMenu) setShowSpeedMenu(false); break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlay, toggleFullscreen, volume]);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const VolumeIcon = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  // Show Mux processing overlay
  const showMuxOverlay = (requiresMux || nativeError) && muxState !== 'ready' && muxState !== 'idle' && !isEmbeddedSource;
  const showUploadOverlay = isUploading;
  // The video surface toggles play/pause on click, so show a pointer to tell viewers it is clickable.
  const surfaceClickable = !(showMuxOverlay || showUploadOverlay || videoPlayError || isEmbeddedSource);

  return (
    <div
      ref={containerRef}
      className={`relative group bg-black overflow-hidden select-none ${surfaceClickable ? 'cursor-pointer' : ''} ${className}`}
      onMouseMove={resetHideTimer}
      onMouseEnter={() => setShowControls(true)}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('.video-controls')) return;
        if (showMuxOverlay || showUploadOverlay || videoPlayError || isEmbeddedSource) return;
        togglePlay();
        resetHideTimer();
      }}
      tabIndex={0}
    >
      {/* Hidden file input for uploads */}
      {allowUpload && (
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*,.mkv,.avi,.mov,.mp4,.webm,.wmv,.flv,.ts"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileUpload(file);
          }}
        />
      )}

      {/* Video Element / YouTube Embed */}
      {isEmbeddedSource ? (
        <iframe
          src={embeddedVideoUrl}
          title={title || 'Embedded Video'}
          className="w-full h-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <video
          ref={videoRef}
          poster={poster}
          autoPlay={autoPlay && !requiresMux}
          className="w-full h-full object-contain"
          preload="metadata"
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={handleEnded}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onWaiting={() => setIsBuffering(true)}
          onCanPlay={() => setIsBuffering(false)}
          onError={handleVideoError}
          playsInline
        />
      )}

      {/* Thumbnail overlay — shown instead of black background before video starts */}
      {poster && !videoStarted && !showMuxOverlay && !showUploadOverlay && !videoPlayError && !isEmbeddedSource && (
        <div className="absolute inset-0 z-[3] pointer-events-none">
          <img src={poster} alt={title || 'Video thumbnail'} className="w-full h-full object-contain" />
          <div className="absolute inset-0 bg-black/25" />
        </div>
      )}

      {/* Error overlay — video corrupted or unavailable */}
      {videoPlayError && !showMuxOverlay && !showUploadOverlay && !isEmbeddedSource && (
        <div className="absolute inset-0 z-[11] flex items-center justify-center">
          {poster && (
            <>
              <img src={poster} alt="" className="absolute inset-0 w-full h-full object-contain pointer-events-none" />
              <div className="absolute inset-0 bg-black/65 pointer-events-none" />
            </>
          )}
          <div className="relative z-10 text-center px-6 max-w-sm">
            <div className="w-14 h-14 mx-auto rounded-full bg-red-500/20 border border-red-500/30 flex items-center justify-center mb-3">
              <AlertTriangle className="w-7 h-7 text-red-400" />
            </div>
            <p className="text-white text-sm font-semibold mb-1">Video can&#39;t be played</p>
            <p className="text-gray-400 text-xs mb-4">This video may be corrupted or unavailable.</p>
            {(hasPrev || hasNext) && (
              <div className="flex items-center justify-center gap-3">
                {hasPrev && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onSkipPrev?.(); }}
                    className="video-controls flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 backdrop-blur-sm text-white text-sm font-semibold hover:bg-white/20 border border-white/20 transition-colors"
                  >
                    <SkipBack className="w-4 h-4" /> Previous
                  </button>
                )}
                {hasNext && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onSkipNext?.(); }}
                    className="video-controls flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-500 text-white text-sm font-bold hover:bg-purple-600 transition-colors"
                  >
                    Next <SkipForward className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Format Badge */}
      {fileExt && showControls && !isEmbeddedSource && (
        <div className="video-controls absolute top-3 left-3 z-20 flex items-center gap-2">
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${getFormatColor(fileExt)}`}>
            {formatLabel}
          </span>
          {muxState === 'ready' && (
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/80 text-white flex items-center gap-1">
              <Cloud className="w-2.5 h-2.5" /> Mux HLS
            </span>
          )}
          {nativeError && muxState === 'idle' && (
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/80 text-white flex items-center gap-1">
              <AlertTriangle className="w-2.5 h-2.5" /> Codec Issue
            </span>
          )}
        </div>
      )}

      {/* Mux Processing Overlay */}
      {showMuxOverlay && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-gray-950/95 backdrop-blur-sm">
          <div className="text-center max-w-md px-6">
            {muxState === 'error' ? (
              <>
                <div className="w-16 h-16 mx-auto rounded-2xl bg-red-500/15 border border-red-500/25 flex items-center justify-center mb-4">
                  <AlertTriangle className="w-8 h-8 text-red-400" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">Transcoding Failed</h3>
                <p className="text-sm text-gray-400 mb-4">{muxError}</p>
                <div className="flex items-center gap-3 justify-center">
                  <button
                    onClick={() => startMuxTranscode(src)}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500/15 border border-cyan-500/25 text-cyan-400 text-sm font-medium hover:bg-cyan-500/25 transition-all"
                  >
                    <RefreshCw className="w-4 h-4" /> Retry
                  </button>
                  {allowUpload && (
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-500/15 border border-purple-500/25 text-purple-400 text-sm font-medium hover:bg-purple-500/25 transition-all"
                    >
                      <Upload className="w-4 h-4" /> Upload File
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="w-16 h-16 mx-auto rounded-2xl bg-purple-500/15 border border-purple-500/25 flex items-center justify-center mb-4">
                  <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">
                  {muxState === 'creating' ? 'Preparing Video' : 'Transcoding Video'}
                </h3>
                <p className="text-sm text-gray-400 mb-2">
                  {nativeError
                    ? `The .${fileExt.toUpperCase()} codec isn't supported natively. Transcoding via Mux...`
                    : `The .${fileExt.toUpperCase()} format requires transcoding for browser playback.`}
                </p>
                <p className="text-xs text-gray-500 font-mono">{muxProgress}</p>
                <div className="mt-4 h-1.5 rounded-full bg-gray-800 overflow-hidden max-w-xs mx-auto">
                  <div className="h-full rounded-full bg-gradient-to-r from-purple-500 to-cyan-500 animate-pulse" style={{ width: muxState === 'creating' ? '30%' : '60%' }} />
                </div>
                <p className="text-[10px] text-gray-600 mt-3">Powered by Mux Video API</p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Upload Progress Overlay */}
      {showUploadOverlay && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-gray-950/95 backdrop-blur-sm">
          <div className="text-center max-w-md px-6">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center mb-4">
              <Upload className="w-8 h-8 text-cyan-400 animate-bounce" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Uploading Video</h3>
            <p className="text-sm text-gray-400 mb-4">Uploading and processing your video file...</p>
            <div className="h-2 rounded-full bg-gray-800 overflow-hidden max-w-xs mx-auto">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="text-xs text-gray-500 mt-2">{uploadProgress}%</p>
          </div>
        </div>
      )}

      {/* Buffering Indicator */}
      {isBuffering && !showMuxOverlay && !showUploadOverlay && !isEmbeddedSource && (
        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
          <Loader2 className="w-12 h-12 text-white animate-spin" />
        </div>
      )}

      {/* Big Play Button */}
      {!isPlaying && !isBuffering && showControls && !showMuxOverlay && !showUploadOverlay && !isEmbeddedSource && (
        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
          <div className="w-16 h-16 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-2xl">
            <Play className="w-7 h-7 text-white ml-1" />
          </div>
        </div>
      )}

      {/* Close button */}
      {onClose && showControls && (
        <button
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          className="video-controls absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-black/60 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/80 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      {/* Title overlay */}
      {title && showControls && !showMuxOverlay && !isEmbeddedSource && (
        <div className="video-controls absolute top-0 left-0 right-0 z-10 px-3 py-2 sm:px-4 sm:py-3 bg-gradient-to-b from-black/70 to-transparent pointer-events-none">
          <h3 className="text-xs sm:text-sm font-semibold text-white truncate pr-10 pl-20 sm:pl-24">{title}</h3>
        </div>
      )}

      {/* Controls Overlay */}
      {!showMuxOverlay && !showUploadOverlay && !isEmbeddedSource && (
        <div
          className={`video-controls absolute bottom-0 left-0 right-0 z-20 cursor-default transition-opacity duration-300 ${
            showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent pointer-events-none" />

          <div className="relative px-2 sm:px-3 pb-2 sm:pb-3 pt-6 sm:pt-8">
            {/* Progress Bar */}
            <div
              ref={progressRef}
              className="relative h-1.5 group/progress cursor-pointer mb-3 rounded-full overflow-visible"
              onClick={handleSeek}
              onMouseMove={handleProgressHover}
              onMouseLeave={() => setHoverTime(null)}
            >
              <div className="absolute inset-0 bg-white/20 rounded-full" />
              <div className="absolute inset-y-0 left-0 bg-white/30 rounded-full" style={{ width: `${buffered}%` }} />
              <div className="absolute inset-y-0 left-0 bg-purple-500 rounded-full transition-[width] duration-100" style={{ width: `${progress}%` }} />
              <div
                className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-purple-400 border-2 border-white shadow-lg opacity-0 group-hover/progress:opacity-100 transition-opacity"
                style={{ left: `calc(${progress}% - 7px)` }}
              />
              {hoverTime !== null && (
                <div
                  className="absolute -top-8 px-2 py-1 rounded bg-black/90 text-[10px] text-white font-mono pointer-events-none transform -translate-x-1/2"
                  style={{ left: `${hoverPosition}px` }}
                >
                  {formatTime(hoverTime)}
                </div>
              )}
              <div className="absolute -inset-y-2 inset-x-0" />
            </div>

            {/* Bottom Controls Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {showSkipButtons && (
                  <button onClick={onSkipPrev} disabled={!hasPrev}
                    className="p-1.5 rounded-lg text-white hover:bg-white/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed" title="Previous">
                    <SkipBack className={`${compact ? 'w-4 h-4' : 'w-5 h-5'}`} />
                  </button>
                )}
                <button onClick={() => skip(-10)} className="p-1.5 rounded-lg text-white hover:bg-white/10 transition-colors" title="Rewind 10s">
                  <RotateCcw className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'}`} />
                </button>
                <button onClick={togglePlay}
                  className={`${compact ? 'p-1.5' : 'p-2'} rounded-full bg-white/15 backdrop-blur-sm text-white hover:bg-white/25 transition-colors`}
                  title={isPlaying ? 'Pause (K)' : 'Play (K)'}>
                  {isPlaying ? <Pause className={`${compact ? 'w-4 h-4' : 'w-5 h-5'}`} /> : <Play className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} ml-0.5`} />}
                </button>
                <button onClick={() => skip(10)} className="p-1.5 rounded-lg text-white hover:bg-white/10 transition-colors" title="Forward 10s">
                  <RotateCw className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'}`} />
                </button>
                {showSkipButtons && (
                  <button onClick={onSkipNext} disabled={!hasNext}
                    className="p-1.5 rounded-lg text-white hover:bg-white/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed" title="Next">
                    <SkipForward className={`${compact ? 'w-4 h-4' : 'w-5 h-5'}`} />
                  </button>
                )}
                <div className="relative flex items-center gap-1" onMouseEnter={() => setShowVolumeSlider(true)} onMouseLeave={() => setShowVolumeSlider(false)}>
                  <button onClick={toggleMute} className="p-1.5 rounded-lg text-white hover:bg-white/10 transition-colors" title={isMuted ? 'Unmute (M)' : 'Mute (M)'}>
                    <VolumeIcon className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'}`} />
                  </button>
                  <div className={`overflow-hidden transition-all duration-200 ${showVolumeSlider ? 'w-20 opacity-100' : 'w-0 opacity-0'}`}>
                    <div ref={volumeRef} className="relative h-1 bg-white/20 rounded-full cursor-pointer" onClick={handleVolumeChange}>
                      <div className="absolute inset-y-0 left-0 bg-white rounded-full" style={{ width: `${volume * 100}%` }} />
                      <div className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow" style={{ left: `calc(${volume * 100}% - 6px)` }} />
                    </div>
                  </div>
                </div>
                <span className={`text-white/80 font-mono ml-2 ${compact ? 'text-[10px]' : 'text-[11px] sm:text-xs'}`}>
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </div>

              <div className="flex items-center gap-1">
                {/* Upload button */}
                {allowUpload && (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="p-1.5 rounded-lg text-white hover:bg-white/10 transition-colors"
                    title="Upload Video File"
                  >
                    <Upload className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'}`} />
                  </button>
                )}
                {/* Playback Speed */}
                <div className="relative">
                  <button onClick={() => setShowSpeedMenu(!showSpeedMenu)}
                    className={`px-2 py-1 rounded-lg text-white hover:bg-white/10 transition-colors font-semibold ${compact ? 'text-[10px]' : 'text-xs'}`} title="Playback Speed">
                    {playbackSpeed === 1 ? <Settings className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'}`} /> : `${playbackSpeed}x`}
                  </button>
                  {showSpeedMenu && (
                    <div className="absolute bottom-full right-0 mb-2 bg-gray-900/95 backdrop-blur-md border border-gray-700/50 rounded-xl shadow-2xl overflow-hidden min-w-[120px]">
                      <div className="px-3 py-2 border-b border-gray-700/50">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Speed</span>
                      </div>
                      {PLAYBACK_SPEEDS.map((speed) => (
                        <button key={speed} onClick={() => changeSpeed(speed)}
                          className={`w-full px-3 py-2 text-left text-sm transition-colors flex items-center justify-between ${
                            playbackSpeed === speed ? 'bg-purple-500/20 text-purple-400' : 'text-white hover:bg-white/10'
                          }`}>
                          <span>{speed === 1 ? 'Normal' : `${speed}x`}</span>
                          {playbackSpeed === speed && <div className="w-1.5 h-1.5 rounded-full bg-purple-400" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button onClick={toggleFullscreen} className="p-1.5 rounded-lg text-white hover:bg-white/10 transition-colors"
                  title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}>
                  {isFullscreen ? <Minimize className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'}`} /> : <Maximize className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'}`} />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoPlayer;
