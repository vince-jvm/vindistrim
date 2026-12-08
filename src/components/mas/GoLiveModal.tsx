import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { getRtmpStatus } from '@/lib/rtmp';
import { getSiteOrigin } from '@/lib/site';
import QRCode from 'qrcode';
import {
  X, Radio, Camera, Monitor, Smartphone, Video, VideoOff,
  Mic, MicOff, ChevronRight, Check, AlertTriangle,
  ScreenShare, Loader2, Signal, Zap, Globe, Usb, Copy,
  RefreshCw, ChevronDown, ArrowRight, Shield, HardDrive,
  Server, Key, Play, Eye, EyeOff, CheckCircle2, Info,
  WifiOff, Unplug, Tv, Plus, Hash, Image, Upload
} from 'lucide-react';

import { toast } from '@/components/ui/use-toast';
import { getStreamThumbnailValidationError, uploadStreamThumbnail } from '@/lib/stream-thumbnail';

interface TVChannelOption {
  id: string;
  name: string;
  slug: string;
  sport_type: string;
  logo_url: string | null;
  is_active: boolean;
}




type SourceType = 'webcam' | 'phone' | 'screen' | 'external';
type ExternalMode = 'select' | 'usb' | 'rtmp';

interface MediaDevice {
  deviceId: string;
  label: string;
  kind: string;
}

const sportTypes = [
  { value: 'soccer', label: 'Soccer', color: 'from-green-500 to-emerald-600' },
  { value: 'football', label: 'American Football', color: 'from-lime-500 to-green-600' },
  { value: 'rugby', label: 'Rugby', color: 'from-violet-500 to-purple-600' },
  { value: 'basketball', label: 'Basketball', color: 'from-orange-500 to-amber-600' },
  { value: 'tennis', label: 'Tennis', color: 'from-yellow-500 to-lime-600' },
  { value: 'cricket', label: 'Cricket', color: 'from-blue-500 to-indigo-600' },
  { value: 'hockey', label: 'Hockey', color: 'from-cyan-500 to-sky-600' },
  { value: 'baseball', label: 'Baseball', color: 'from-pink-500 to-fuchsia-600' },
  { value: 'church', label: 'Church Service', color: 'from-amber-500 to-yellow-600' },
  { value: 'other', label: 'Other', color: 'from-slate-500 to-gray-600' },
];



const resolutionOptions = [
  { value: '720p', label: '720p HD', width: 1280, height: 720 },
  { value: '1080p', label: '1080p Full HD', width: 1920, height: 1080 },
];

const generateLocalId = () => `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const generateStreamKey = () => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let key = 'live_';
  for (let i = 0; i < 24; i++) {
    key += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return key;
};

/**
 * Canvas fallback ONLY for webcam/phone/screen in restricted preview environments.
 * NEVER used for external cameras.
 */
function createCanvasFallbackStream(): MediaStream {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;
  let frame = 0;

  const draw = () => {
    frame++;
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#1e293b');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    const offset = (frame * 0.5) % 40;
    for (let x = offset; x < canvas.width; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = offset; y < canvas.height; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }

    const pulse = Math.sin(frame * 0.05) * 20 + 80;
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2 - 40, pulse, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(6, 182, 212, ${0.3 + Math.sin(frame * 0.05) * 0.15})`;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = 'rgba(6, 182, 212, 0.8)';
    const cx = canvas.width / 2;
    const cy = canvas.height / 2 - 40;
    ctx.fillRect(cx - 25, cy - 15, 50, 30);
    ctx.beginPath();
    ctx.moveTo(cx + 25, cy - 8); ctx.lineTo(cx + 40, cy - 15);
    ctx.lineTo(cx + 40, cy + 15); ctx.lineTo(cx + 25, cy + 8);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Vindi Stream - Live Preview', cx, cy + 70);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Camera simulated (preview mode)', cx, cy + 100);

    const badgeX = 40; const badgeY = 40;
    ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
    ctx.beginPath(); ctx.roundRect(badgeX, badgeY, 70, 28, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.fillText('LIVE', badgeX + 22, badgeY + 19);
    ctx.beginPath();
    ctx.arc(badgeX + 14, badgeY + 14, 4 + Math.sin(frame * 0.1) * 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill();

    const now = new Date();
    ctx.fillStyle = '#64748b'; ctx.font = '14px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(now.toLocaleTimeString(), canvas.width - 30, canvas.height - 20);

    requestAnimationFrame(draw);
  };

  draw();
  return canvas.captureStream(30);
}

const GoLiveModal: React.FC = () => {
  const {
    showGoLiveModal, setShowGoLiveModal,
    setIsStreaming, setSelectedCamera, setCurrentView,
    setLiveMediaStream, setLiveStreamId, setLiveStreamMetadata, updateScoreboard,
    startBroadcasting, initCameraManager, isStreaming
  } = useAppContext();

  const { user, isAuthenticated } = useAuth();

  // Channel selector state
  const [userChannels, setUserChannels] = useState<TVChannelOption[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<string>('');
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [showChannelDropdown, setShowChannelDropdown] = useState(false);


  const [step, setStep] = useState<'source' | 'configure' | 'preview'>('source');
  const [selectedSource, setSelectedSource] = useState<SourceType>('webcam');
  const [streamTitle, setStreamTitle] = useState('');
  const [sportType, setSportType] = useState('football');
  const [resolution, setResolution] = useState('1080p');
  const [venue, setVenue] = useState('');
  const [description, setDescription] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGoingLive, setIsGoingLive] = useState(false);
  const [usingFallback, setUsingFallback] = useState(false);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState('');
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!thumbnailFile) {
      setThumbnailPreviewUrl('');
      return;
    }

    const previewUrl = URL.createObjectURL(thumbnailFile);
    setThumbnailPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [thumbnailFile]);

  // Media state
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [videoDevices, setVideoDevices] = useState<MediaDevice[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDevice[]>([]);
  const [selectedVideoDevice, setSelectedVideoDevice] = useState('');
  const [selectedAudioDevice, setSelectedAudioDevice] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);
  const [permissionError, setPermissionError] = useState('');
  const wentLiveRef = useRef(false);
  // External camera state
  const [externalMode, setExternalMode] = useState<ExternalMode>('select');
  const [usbStep, setUsbStep] = useState(0);
  const [isDetectingDevices, setIsDetectingDevices] = useState(false);
  const [detectedDevices, setDetectedDevices] = useState<MediaDevice[]>([]);
  const [selectedExternalDevice, setSelectedExternalDevice] = useState('');
  const RTMP_HLS_BASE = import.meta.env.VITE_RTMP_HLS_BASE || 'https://139.162.128.115/hls';
  const RTMP_INGEST_URL = import.meta.env.VITE_RTMP_INGEST_URL || 'rtmp://139.162.128.115:1935/live';
  const [rtmpUrl] = useState(RTMP_INGEST_URL);
  const [rtmpStreamKey] = useState(() => generateStreamKey());
  const [rtmpResolution, setRtmpResolution] = useState<'1080p' | '4k'>('1080p');
  const [showStreamKey, setShowStreamKey] = useState(false);
  const [rtmpConnected, setRtmpConnected] = useState(false);
  const [rtmpChecking, setRtmpChecking] = useState(false);
  const [rtmpInfo, setRtmpInfo] = useState<Record<string, any> | null>(null);
  const rtmpPollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const screenMicrophoneTrackRef = useRef<MediaStreamTrack | null>(null);
  const phonePcRef = useRef<RTCPeerConnection | null>(null);
  const phoneChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [phoneSessionId, setPhoneSessionId] = useState<string | null>(null);
  const [phoneQrCode, setPhoneQrCode] = useState('');
  const [phoneConnectionStatus, setPhoneConnectionStatus] = useState<'idle' | 'preparing' | 'waiting' | 'connected' | 'error'>('idle');
  const [phoneConnectionError, setPhoneConnectionError] = useState('');

  const enumerateDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const video = devices
        .filter(d => d.kind === 'videoinput')
        .map(d => ({ deviceId: d.deviceId, label: d.label || `Camera ${d.deviceId.slice(0, 5)}`, kind: d.kind }));
      const audio = devices
        .filter(d => d.kind === 'audioinput')
        .map(d => ({ deviceId: d.deviceId, label: d.label || `Microphone ${d.deviceId.slice(0, 5)}`, kind: d.kind }));
      setVideoDevices(video);
      setAudioDevices(audio);
      setSelectedVideoDevice(current => current && video.some(device => device.deviceId === current) ? current : video[0]?.deviceId || '');
      setSelectedAudioDevice(current => current && audio.some(device => device.deviceId === current) ? current : audio[0]?.deviceId || '');
    } catch (err) {
      console.error('Error enumerating devices:', err);
    }
  }, []);

  useEffect(() => {
    if (!showGoLiveModal) return;

    const handleDeviceChange = () => { void enumerateDevices(); };
    void enumerateDevices();
    navigator.mediaDevices?.addEventListener('devicechange', handleDeviceChange);
    return () => navigator.mediaDevices?.removeEventListener('devicechange', handleDeviceChange);
  }, [showGoLiveModal, enumerateDevices]);

  const useFallbackStream = useCallback(() => {
    try {
      const fallbackStream = createCanvasFallbackStream();
      setMediaStream(fallbackStream);
      setHasPermission(true);
      setUsingFallback(true);
      setPermissionError('');
      if (videoRef.current) {
        videoRef.current.srcObject = fallbackStream;
        videoRef.current.play().catch(() => {});
      }
      toast({
        title: 'Preview Mode Active',
        description: 'Using simulated camera. Real camera access is restricted in this environment.',
      });
    } catch (err) {
      console.error('Fallback stream error:', err);
      setPermissionError('Unable to create video stream. Please try a different browser.');
    }
  }, []);

  const requestMedia = useCallback(async (source: SourceType, videoDeviceId?: string, audioDeviceId?: string) => {
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
      setMediaStream(null);
    }
    screenMicrophoneTrackRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
      videoRef.current.src = '';
      // Clean up HLS instance
      if ((videoRef.current as any)._hls) {
        (videoRef.current as any)._hls.destroy();
        (videoRef.current as any)._hls = null;
      }
    }

    setIsLoading(true);
    setPermissionError('');
    setUsingFallback(false);

    const getUserMediaWithTimeout = (constraints: MediaStreamConstraints, timeoutMs = 10000): Promise<MediaStream> => {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new DOMException('Camera access timed out.', 'TimeoutError')), timeoutMs);
        navigator.mediaDevices.getUserMedia(constraints)
          .then((s) => { clearTimeout(timer); resolve(s); })
          .catch((e) => { clearTimeout(timer); reject(e); });
      });
    };

    const getDisplayMediaWithTimeout = (constraints: DisplayMediaStreamOptions, timeoutMs = 15000): Promise<MediaStream> => {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new DOMException('Screen share timed out.', 'TimeoutError')), timeoutMs);
        navigator.mediaDevices.getDisplayMedia(constraints)
          .then((s) => { clearTimeout(timer); resolve(s); })
          .catch((e) => { clearTimeout(timer); reject(e); });
      });
    };

    try {
      let stream: MediaStream;
      if (source === 'screen') {
        stream = await getDisplayMediaWithTimeout({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: true });
        try {
          const audioStream = await getUserMediaWithTimeout({ audio: audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true }, 5000);
          const audioTracks = audioStream.getAudioTracks();
          audioTracks.forEach(track => stream.addTrack(track));
          screenMicrophoneTrackRef.current = audioTracks[0] || null;
        } catch (audioError) {
          if (audioDeviceId) {
            stream.getTracks().forEach(track => track.stop());
            throw audioError;
          }
          console.warn('Unable to access a microphone while sharing the screen:', audioError);
        }
      } else if (source === 'external') {
        const vid = videoDeviceId || selectedExternalDevice;
        if (!vid) throw Object.assign(new Error('No external camera selected.'), { name: 'NoDeviceSelected' });
        stream = await getUserMediaWithTimeout({
          video: { deviceId: { exact: vid }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true,
        });
      } else {
        const vc: MediaTrackConstraints = { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: source === 'phone' ? 'environment' : 'user' };
        if (videoDeviceId) vc.deviceId = { exact: videoDeviceId };
        stream = await getUserMediaWithTimeout({ video: vc, audio: audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true });
      }
      setMediaStream(stream);
      setHasPermission(true);
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play().catch(() => {}); }
      await enumerateDevices();
    } catch (err: any) {
      const errMsg = (err?.message || '').toLowerCase();
      const errName = err?.name || '';

      // For external cameras — specific error messages
      if (source === 'external') {
        setHasPermission(false);
        if (errName === 'NotFoundError' || errName === 'OverconstrainedError') setPermissionError('Camera not connected. Please connect your external camera via USB or capture card, then try again.');
        else if (errName === 'NotAllowedError') setPermissionError('Camera access was denied. Please allow camera permissions in your browser settings.');
        else if (errName === 'NotReadableError') setPermissionError('Camera is in use by another application. Close the other application and try again.');
        else if (errName === 'NoDeviceSelected') setPermissionError(err.message);
        else if (errName === 'SecurityError' || errMsg.includes('disallowed by permissions policy')) setPermissionError('Camera access blocked by browser security policy. See the permissions guide below.');
        else setPermissionError(`Failed to access external camera: ${err?.message || 'Unknown error'}.`);
        setIsLoading(false);
        return;
      }

      // For webcam/phone/screen — NEVER auto-fallback, always show error with retry + demo mode option
      setHasPermission(false);
      if (errName === 'NotAllowedError') {
        setPermissionError('Camera/microphone access was denied. Please allow permissions in your browser settings. See the guide below.');
      } else if (errName === 'NotFoundError') {
        setPermissionError('No camera or microphone found. Please connect a camera and try again.');
      } else if (errName === 'NotReadableError') {
        setPermissionError('Camera is in use by another application. Close other apps using the camera and try again.');
      } else if (errName === 'SecurityError' || errMsg.includes('disallowed by permissions policy')) {
        setPermissionError('Camera access is blocked by browser security policy (e.g., iframe restrictions). See the permissions guide below, or use Demo Mode.');
      } else if (errName === 'TimeoutError' || errMsg.includes('timeout')) {
        setPermissionError('Camera access timed out. Your browser may be blocking the request. See the permissions guide below.');
      } else {
        setPermissionError(err?.message || 'Failed to access media devices. See the permissions guide below.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [mediaStream, enumerateDevices, selectedExternalDevice]);

  const handleAudioDeviceChange = useCallback(async (audioDeviceId: string) => {
    if (selectedSource === 'screen' && mediaStream) {
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true,
          video: false,
        });
        const audioTracks = audioStream.getAudioTracks();
        if (audioTracks.length === 0) {
          audioStream.getTracks().forEach(track => track.stop());
          throw new Error('The selected device did not provide an audio input.');
        }

        audioTracks.forEach(track => { track.enabled = !isMuted; });
        const previousMicrophoneTrack = screenMicrophoneTrackRef.current;
        const retainedAudioTracks = mediaStream.getAudioTracks().filter(track => track !== previousMicrophoneTrack);
        const nextStream = new MediaStream([...mediaStream.getVideoTracks(), ...retainedAudioTracks, ...audioTracks]);
        previousMicrophoneTrack?.stop();
        screenMicrophoneTrackRef.current = audioTracks[0];
        setSelectedAudioDevice(audioDeviceId);
        setMediaStream(nextStream);
        if (videoRef.current) {
          videoRef.current.srcObject = nextStream;
          videoRef.current.play().catch(() => {});
        }
      } catch (error) {
        console.error('Unable to switch screen-share microphone:', error);
        toast({
          title: 'Microphone unavailable',
          description: error instanceof Error ? error.message : 'Could not use the selected microphone.',
          variant: 'destructive',
        });
      }
      return;
    }

    setSelectedAudioDevice(audioDeviceId);
    const videoDeviceId = selectedSource === 'external' ? selectedExternalDevice : selectedVideoDevice;
    requestMedia(selectedSource, videoDeviceId, audioDeviceId);
  }, [isMuted, mediaStream, requestMedia, selectedExternalDevice, selectedSource, selectedVideoDevice]);


  const toggleMute = useCallback(() => {
    if (mediaStream) { mediaStream.getAudioTracks().forEach(track => { track.enabled = isMuted; }); setIsMuted(!isMuted); }
  }, [mediaStream, isMuted]);

  const toggleVideo = useCallback(() => {
    if (mediaStream) { mediaStream.getVideoTracks().forEach(track => { track.enabled = isVideoOff; }); setIsVideoOff(!isVideoOff); }
  }, [mediaStream, isVideoOff]);

  const stopPhoneCameraSession = useCallback(() => {
    phonePcRef.current?.close();
    phonePcRef.current = null;
    if (phoneChannelRef.current) {
      void supabase.removeChannel(phoneChannelRef.current);
      phoneChannelRef.current = null;
    }
    setPhoneSessionId(null);
    setPhoneQrCode('');
    setPhoneConnectionStatus('idle');
    setPhoneConnectionError('');
  }, []);

  const startPhoneCameraSession = useCallback(async () => {
    stopPhoneCameraSession();
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
      setMediaStream(null);
    }
    setHasPermission(false);
    setIsLoading(true);
    setPhoneConnectionError('');
    setPhoneConnectionStatus('preparing');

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
      setPhoneSessionId(sessionId);
      setPhoneQrCode(qrCode);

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
        if (candidate) {
          void channel.send({
            type: 'broadcast',
            event: 'ice-candidate',
            payload: { candidate: candidate.toJSON(), from: 'broadcaster' },
          });
        }
      };

      pc.ontrack = (event) => {
        const stream = event.streams[0] || new MediaStream([event.track]);
        if (!stream.getVideoTracks().some(track => track.readyState === 'live')) return;

        setMediaStream(stream);
        setHasPermission(true);
        setPhoneConnectionStatus('connected');
        setPhoneConnectionError('');
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          setPhoneConnectionStatus('error');
          setPhoneConnectionError('The phone connection failed. Reconnect the phone camera and try again.');
          setHasPermission(false);
        } else if (pc.connectionState === 'disconnected') {
          setPhoneConnectionStatus('waiting');
          setPhoneConnectionError('The phone camera disconnected. Reconnect it to continue.');
          setHasPermission(false);
        }
      };

      channel
        .on('broadcast', { event: 'offer' }, async ({ payload }) => {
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
            const message = error instanceof Error ? error.message : String(error);
            setPhoneConnectionStatus('error');
            setPhoneConnectionError(message);
            setHasPermission(false);
          }
        })
        .on('broadcast', { event: 'ice-candidate' }, async ({ payload }) => {
          if (payload.from === 'broadcaster' || !payload.candidate) return;
          try {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
            } else {
              pendingIceCandidates.push(payload.candidate);
            }
          } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            setPhoneConnectionStatus('error');
            setPhoneConnectionError(message);
            setHasPermission(false);
          }
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            setPhoneConnectionStatus('waiting');
            setIsLoading(false);
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            setPhoneConnectionStatus('error');
            setPhoneConnectionError(`Phone camera signaling is unavailable (${status}).`);
            setIsLoading(false);
          }
        });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      setPhoneConnectionStatus('error');
      setPhoneConnectionError(message);
      setIsLoading(false);
    }
  }, [mediaStream, stopPhoneCameraSession]);

  useEffect(() => {
    if (selectedSource !== 'phone' || !mediaStream || !videoRef.current) return;
    videoRef.current.srcObject = mediaStream;
    void videoRef.current.play().catch(() => {});
  }, [mediaStream, selectedSource]);

  useEffect(() => {
    if (!isStreaming && phonePcRef.current) {
      stopPhoneCameraSession();
    }
  }, [isStreaming, stopPhoneCameraSession]);

  // Cleanup on close
  useEffect(() => {
    if (!showGoLiveModal) {
      if (!wentLiveRef.current && !isStreaming) {
        if (mediaStream) { mediaStream.getTracks().forEach(track => track.stop()); setMediaStream(null); }
        stopPhoneCameraSession();
        if (videoRef.current) {
          videoRef.current.srcObject = null;
          videoRef.current.src = '';
          // Clean up HLS instance
          if ((videoRef.current as any)._hls) {
            (videoRef.current as any)._hls.destroy();
            (videoRef.current as any)._hls = null;
          }
        }
      }
      if (rtmpPollingRef.current) { clearInterval(rtmpPollingRef.current); rtmpPollingRef.current = null; }
      setStep('source'); setStreamTitle(''); setVenue(''); setDescription('');
      setPermissionError(''); setHasPermission(false); setIsVideoOff(false); setIsMuted(false);
      setUsingFallback(false); setExternalMode('select'); setUsbStep(0);
      setDetectedDevices([]); setSelectedExternalDevice(''); setRtmpConnected(false);
      setRtmpChecking(false); setShowStreamKey(false); setRtmpInfo(null);
      setSelectedChannelId(''); setShowChannelDropdown(false);
      wentLiveRef.current = false;
      setThumbnailFile(null);
      if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
    }
  }, [showGoLiveModal, isStreaming, stopPhoneCameraSession]);


  // Fetch user's channels when modal opens
  const fetchUserChannels = useCallback(async () => {
    if (!user?.id) return;
    setLoadingChannels(true);
    try {
      const { data, error } = await supabase
        .from('tv_channels')
        .select('id, name, slug, sport_type, logo_url, is_active')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setUserChannels(data || []);
      // Auto-select first channel if only one exists
      if (data && data.length === 1) {
        setSelectedChannelId(data[0].id);
      }
    } catch (err) {
      console.error('Error fetching user channels:', err);
      setUserChannels([]);
    } finally {
      setLoadingChannels(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (showGoLiveModal && user?.id) {
      fetchUserChannels();
    }
  }, [showGoLiveModal, user?.id, fetchUserChannels]);

  // Pre-register the RTMP stream key as soon as the user enters RTMP mode
  // so the ingest server can validate it on connect.
  useEffect(() => {
    if (externalMode !== 'rtmp' || !rtmpStreamKey) return;
    supabase.functions.invoke('rtmp-verify', {
      body: { action: 'register', stream_key: rtmpStreamKey },
    }).catch(() => {}); // non-blocking, best-effort
  }, [externalMode, rtmpStreamKey]);



  const handleDetectDevices = useCallback(async () => {
    setIsDetectingDevices(true);
    setPermissionError('');
    try {
      let tempStream: MediaStream | null = null;
      try { tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); }
      catch (permErr: any) {
        if (permErr?.name === 'NotAllowedError') toast({ title: 'Permission Required', description: 'Please allow camera access.', variant: 'destructive' });
        if (permErr?.name === 'NotFoundError') { setDetectedDevices([]); setIsDetectingDevices(false); toast({ title: 'No Cameras Found', description: 'Connect a camera and try again.', variant: 'destructive' }); return; }
      }
      if (tempStream) tempStream.getTracks().forEach(t => t.stop());

      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter(d => d.kind === 'videoinput' && d.deviceId).map(d => ({ deviceId: d.deviceId, label: d.label || `Camera ${d.deviceId.slice(0, 8)}`, kind: d.kind }));
      setDetectedDevices(videoInputs);

      if (videoInputs.length > 0) {
        const externalKeywords = ['usb', 'capture', 'cam link', 'hdmi', 'elgato', 'avermedia', 'blackmagic', 'gopro', 'veo', 'magewell'];
        const external = videoInputs.find(d => externalKeywords.some(kw => d.label.toLowerCase().includes(kw)));
        setSelectedExternalDevice(external?.deviceId || videoInputs[0].deviceId);
        setUsbStep(3);
        toast({ title: `${videoInputs.length} Camera${videoInputs.length > 1 ? 's' : ''} Detected`, description: external ? `External camera found: ${external.label}` : 'Select your external camera below.' });
      } else {
        toast({ title: 'No Cameras Found', description: 'Connect your camera via USB or capture card and try again.', variant: 'destructive' });
      }
    } catch (err: any) {
      toast({ title: 'Detection Failed', description: err?.message || 'Could not detect cameras.', variant: 'destructive' });
    } finally {
      setIsDetectingDevices(false);
    }
  }, []);

  /**
   * RTMP connection check — fetches live streams from Node.js server
   * 1) Fetches active streams from Node.js bridge
   * 2) Finds matching stream key (cleaning prefixes)
   * 3) Sets up HLS preview if connected
   * 4) Shows connection status and preview
   */
  const handleCheckRtmpConnection = useCallback(async () => {
    setRtmpChecking(true);
    setRtmpInfo(null);

    try {
      const rtmpRecord = await getRtmpStatus(rtmpStreamKey);

      /*
      |--------------------------------------------------------------------------
      | STREAM NOT FOUND
      |--------------------------------------------------------------------------
      */
      if (!rtmpRecord.connected) {

        setRtmpConnected(false);

        toast({
          title: 'Stream Not Connected',
          description:
            'No active RTMP ingest detected. Start streaming first.',
          variant: 'destructive',
        });

        return;
      }

      /*
      |--------------------------------------------------------------------------
      | STREAM CONNECTED
      |--------------------------------------------------------------------------
      */
      setRtmpConnected(true);

      setHasPermission(true);

      setRtmpInfo(rtmpRecord);

      /*
      |--------------------------------------------------------------------------
      | HLS PREVIEW
      |--------------------------------------------------------------------------
      */
      const hlsUrl = `${RTMP_HLS_BASE}/live/${encodeURIComponent(rtmpStreamKey)}.m3u8`;
      console.log("🎬 HLS URL:", hlsUrl);

      if (videoRef.current) {
        // Check if HLS is natively supported
        if (videoRef.current.canPlayType('application/vnd.apple.mpegurl')) {
          videoRef.current.src = hlsUrl;
          videoRef.current.load();
          try {
            await videoRef.current.play();
          } catch (playErr) {
            console.warn("Autoplay failed:", playErr);
          }
        } else {
          // Load HLS.js from CDN for other browsers
          try {
            // Load HLS.js dynamically from CDN
            await new Promise<void>((resolve, reject) => {
              if ((window as any).Hls) {
                resolve();
                return;
              }
              const script = document.createElement('script');
              script.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.7/dist/hls.min.js';
              script.onload = () => resolve();
              script.onerror = () => reject(new Error('Failed to load HLS.js'));
              document.head.appendChild(script);
            });

            const Hls = (window as any).Hls;
            if (Hls && Hls.isSupported()) {
              const hls = new Hls({
                enableWorker: true,
                lowLatencyMode: true,
                startLevel: -1,
              });

              hls.loadSource(hlsUrl);
              hls.attachMedia(videoRef.current);

              hls.on(Hls.Events.MANIFEST_PARSED, () => {
                try {
                  videoRef.current?.play();
                } catch (playErr) {
                  console.warn("Autoplay failed:", playErr);
                }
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

              // Store HLS instance for cleanup
              (videoRef.current as any)._hls = hls;
            } else {
              console.warn('HLS.js not supported');
              videoRef.current.src = hlsUrl;
              videoRef.current.load();
            }
          } catch (hlsErr) {
            console.warn('Failed to load HLS.js:', hlsErr);
            videoRef.current.src = hlsUrl;
            videoRef.current.load();
          }
        }
      }

      toast({
        title: 'RTMP Connected',
        description:
          'Live camera stream detected successfully.',
      });

    } catch (err: any) {

      console.error("RTMP VERIFY ERROR:", err);

      setRtmpConnected(false);

      toast({
        title: 'Verification Failed',
        description:
          err?.message || 'Could not verify stream.',
        variant: 'destructive',
      });

    } finally {

      setRtmpChecking(false);

    }

  }, [rtmpStreamKey, RTMP_HLS_BASE]);


  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text).then(() => {
      toast({ title: 'Copied!', description: `${label} copied to clipboard.` });
    }).catch(() => {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      toast({ title: 'Copied!', description: `${label} copied to clipboard.` });
    });
  };

  // Go live handler
  const handleGoLive = async () => {
    if (!streamTitle.trim()) {
      toast({ title: 'Title Required', description: 'Please enter a stream title.' });
      return;
    }

    // Require a channel selection
    if (!selectedChannelId) {
      toast({ title: 'Channel Required', description: 'Please select a TV channel to broadcast to.', variant: 'destructive' });
      return;
    }

    // For external USB: require a real media stream (no fallback)
    if (selectedSource === 'external' && externalMode === 'usb' && !mediaStream) {
      toast({ title: 'Camera Not Connected', description: 'Please connect and preview your external camera before going live.', variant: 'destructive' });
      return;
    }

    // For RTMP: require verified connection
    if (selectedSource === 'external' && externalMode === 'rtmp' && !rtmpConnected) {
      toast({ title: 'RTMP Not Connected', description: 'Please verify your RTMP encoder connection before going live.', variant: 'destructive' });
      return;
    }

    if (selectedSource === 'phone' && (
      phoneConnectionStatus !== 'connected' ||
      !mediaStream?.getVideoTracks().some(track => track.readyState === 'live')
    )) {
      toast({ title: 'Phone Camera Not Connected', description: 'Scan the QR code with your phone and wait for its live preview before going live.', variant: 'destructive' });
      return;
    }

    setIsGoingLive(true);

    let uploadedThumbnailUrl: string | null = null;
    if (thumbnailFile) {
      try {
        uploadedThumbnailUrl = await uploadStreamThumbnail(thumbnailFile, user?.id || '');
      } catch (error) {
        setIsGoingLive(false);
        toast({
          title: 'Thumbnail upload failed',
          description: error instanceof Error ? error.message : 'Could not upload the selected image.',
          variant: 'destructive',
        });
        return;
      }
    }

    const titleParts = streamTitle.includes(': ') ? streamTitle.split(': ')[1] : streamTitle;
    const teams = titleParts.split(' vs ');
    if (teams.length === 2) {
      updateScoreboard({ teamA: teams[0].trim(), teamB: teams[1].trim(), scoreA: 0, scoreB: 0, matchTime: '00:00', period: '1st Half', sport: sportType });
    }

    const isRtmpMode = selectedSource === 'external' && externalMode === 'rtmp';
    const selectedChannel = userChannels.find(c => c.id === selectedChannelId);
    wentLiveRef.current = true;
    if (mediaStream && !isRtmpMode) setLiveMediaStream(mediaStream);

    setLiveStreamMetadata({
      title: streamTitle.trim(),
      description: description.trim() || undefined,
      sport_type: sportType,
      venue: venue.trim() || undefined,
      channelId: selectedChannelId,
    });

    try {
      const { data, error } = await supabase.from('streams').insert({
        user_id: user?.id,
        title: streamTitle.trim(), status: 'live', sport_type: sportType,
        camera_type: selectedSource, venue: venue.trim() || null,
        description: description.trim() || null, viewer_count: 0,
        start_time: new Date().toISOString(),
        channel_id: selectedChannelId,
        thumbnail_url: uploadedThumbnailUrl,
        rtmp_stream_key: isRtmpMode ? rtmpStreamKey : null,
        rtmp_ingest_url: isRtmpMode ? rtmpUrl : null,
      }).select().single();

      if (error) throw error;
      const streamId = data.id;

      // Also insert into channel_streams junction table
      try {
        await supabase.from('channel_streams').insert({
          channel_id: selectedChannelId,
          stream_id: streamId,
          is_primary: true,
        });
      } catch (csErr) {
        console.warn('Failed to insert channel_streams row:', csErr);
      }

      // Notify channel followers / subscribers when going live
      try {
        if (selectedChannelId) {
          const { data: followers } = await supabase
            .from('channel_followers')
            .select('user_id')
            .eq('channel_id', selectedChannelId);

          if (followers && followers.length > 0) {
            const followerNotifications = followers
              .filter(f => f.user_id !== user?.id)
              .map(f => ({
                user_id: f.user_id,
                title: `🔴 Live Now: ${streamTitle.trim()}`,
                body: `${selectedChannel?.name || 'A channel you follow'} just went live. Join the live stream and chat now!`,
                type: 'livestream_started',
                event_type: 'livestream_started',
                resource_type: 'stream',
                resource_id: streamId,
                action_url: `/?view=viewer&stream=${streamId}`,
                is_read: false,
              }));
            if (followerNotifications.length > 0) {
              await supabase.from('notifications').insert(followerNotifications);
            }
          }
        }
      } catch (notifyErr) {
        console.warn('Could not notify followers:', notifyErr);
      }

      setLiveStreamId(streamId);
      setIsStreaming(true);
      setSelectedCamera(selectedSource);

      // Link the pre-registered RTMP entry to this stream record
      if (isRtmpMode) {
        const { error: linkError } = await supabase.functions.invoke('rtmp-verify', {
          body: { action: 'link', stream_key: rtmpStreamKey, stream_id: streamId },
        });
        if (linkError) console.warn('Could not link RTMP stream record:', linkError.message);
      }

      if (mediaStream && !isRtmpMode) {
        initCameraManager(mediaStream, selectedSource);
        try { await startBroadcasting(streamId, mediaStream); }
        catch (webrtcErr) { console.warn('WebRTC broadcasting failed to start:', webrtcErr); }
      }

      setShowGoLiveModal(false);
      setCurrentView('dashboard');
      toast({
        title: 'You are LIVE!',
        description: `Broadcasting "${streamTitle}" on ${selectedChannel?.name || 'your channel'}.`,
      });
    } catch (err: any) {
      console.error('Error creating stream:', err);
      const localId = generateLocalId();
      setLiveStreamId(localId);
      setIsStreaming(true);
      setSelectedCamera(selectedSource);

      if (mediaStream && !isRtmpMode) {
        try { await startBroadcasting(localId, mediaStream); }
        catch (webrtcErr) { console.warn('WebRTC broadcasting failed to start:', webrtcErr); }
      }

      setShowGoLiveModal(false);
      setCurrentView('dashboard');
      toast({
        title: 'You are LIVE!',
        description: `Broadcasting "${streamTitle}" (local mode).`,
      });
    } finally {
      setIsGoingLive(false);
    }
  };


  if (!showGoLiveModal) return null;

  const sourceOptions: { type: SourceType; icon: React.ReactNode; label: string; desc: string; protocol: string }[] = [
    { type: 'webcam', icon: <Monitor className="w-7 h-7" />, label: 'Webcam', desc: 'Use your built-in or USB webcam. Great for commentary and desk setups.', protocol: 'WebRTC' },
    { type: 'phone', icon: <Smartphone className="w-7 h-7" />, label: 'Phone Camera', desc: 'Scan a QR code to connect your phone over Wi-Fi, preview it here, then go live.', protocol: 'Wi-Fi / WebRTC' },
    { type: 'screen', icon: <ScreenShare className="w-7 h-7" />, label: 'Screen Share', desc: 'Share your screen, a window, or a browser tab with optional audio.', protocol: 'WebRTC' },
    { type: 'external', icon: <Camera className="w-7 h-7" />, label: 'External Camera', desc: 'Professional cameras like Veo, GoPro, or capture cards via USB or RTMP/SRT.', protocol: 'USB / RTMP' },
  ];

  const usbSteps = [
    {
      title: 'Connect Your Camera',
      desc: 'Plug your external camera into your computer using a USB cable, or connect an HDMI capture card (like Elgato Cam Link, AVerMedia, or Blackmagic) between your camera and a USB port.',
      icon: <Usb className="w-5 h-5" />,
      tip: 'Make sure the camera is powered on and set to video/streaming mode before connecting.',
    },
    {
      title: 'Wait for Recognition',
      desc: 'Your operating system should automatically detect the camera. You may see a notification or hear a connection sound. Some capture cards may require driver installation.',
      icon: <HardDrive className="w-5 h-5" />,
      tip: 'If using a capture card, ensure the HDMI cable is firmly connected to both the camera output and the capture card input.',
    },
    {
      title: 'Detect & Select Device',
      desc: 'Click "Detect Cameras" below to scan for connected video devices. Then select your external camera from the dropdown list.',
      icon: <RefreshCw className="w-5 h-5" />,
      tip: 'If your camera doesn\'t appear, try unplugging and reconnecting it, or check if another application is using it.',
    },
    {
      title: 'Start Preview',
      desc: 'Select your camera and microphone, then click "Start Preview" to see the live feed from your actual camera. Adjust framing and audio levels before going live.',
      icon: <Play className="w-5 h-5" />,
      tip: 'You can switch between detected cameras at any time during the preview.',
    },
  ];

  // Whether we're in the external camera setup flow (no preview yet)
  const isExternalSetup = selectedSource === 'external' && step === 'preview' && !hasPermission && !isLoading;

  // Whether we're in RTMP mode with connection verified (ready to go live, no local video)
  const isRtmpReady = selectedSource === 'external' && externalMode === 'rtmp' && rtmpConnected && hasPermission;
  const phoneCameraUrl = phoneSessionId ? `${getSiteOrigin()}/camera/${phoneSessionId}` : '';

  const renderExternalSetup = () => {
    if (externalMode === 'select') {
      return (
        <div className="space-y-5">
          <div className="text-center mb-2">
            <h3 className="text-lg font-bold text-white mb-2">Connect External Camera</h3>
            <p className="text-sm text-gray-400 mb-4">
              Choose how you'd like to connect your professional camera or capture device to Vindi Stream.
            </p>
          </div>


          <div className="grid sm:grid-cols-2 gap-4">
            {/* USB Option */}
            <button
              onClick={() => { setExternalMode('usb'); setUsbStep(0); }}
              className="group relative text-left p-6 rounded-2xl border-2 border-gray-800 bg-gray-800/20 hover:border-cyan-500/40 hover:bg-cyan-500/5 transition-all duration-300"
            >
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/20 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                  <Usb className="w-7 h-7 text-cyan-400" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-base font-bold text-white">USB / Capture Card</span>
                  </div>
                  <p className="text-sm text-gray-400 leading-relaxed mb-3">
                    Connect your camera directly via USB or through an HDMI capture card like Elgato Cam Link or AVerMedia.
                  </p>
                  <div className="space-y-1.5">
                    {['Lowest latency, direct connection', 'Works with GoPro, Veo, DSLR, camcorders', 'No additional software needed'].map(t => (
                      <div key={t} className="flex items-center gap-2 text-xs text-gray-500">
                        <Check className="w-3 h-3 text-emerald-400 flex-shrink-0" />
                        <span>{t}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="absolute top-4 right-4">
                <ArrowRight className="w-5 h-5 text-gray-600 group-hover:text-cyan-400 transition-colors" />
              </div>
            </button>

            {/* RTMP Option */}
            <button
              onClick={() => setExternalMode('rtmp')}
              className="group relative text-left p-6 rounded-2xl border-2 border-gray-800 bg-gray-800/20 hover:border-purple-500/40 hover:bg-purple-500/5 transition-all duration-300"
            >
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-purple-500/20 to-pink-600/20 border border-purple-500/20 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                  <Server className="w-7 h-7 text-purple-400" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-base font-bold text-white">RTMP Protocol</span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-purple-500/15 text-purple-400 border border-purple-500/20">PRO</span>
                  </div>
                  <p className="text-sm text-gray-400 leading-relaxed mb-3">
                    Stream from OBS Studio, vMix, Wirecast, or any RTMP-compatible encoder or IP camera.
                  </p>
                  <div className="space-y-1.5">
                    {['Professional encoder support (OBS, vMix)', 'Network cameras & IP streams', 'Custom bitrate & encoding settings'].map(t => (
                      <div key={t} className="flex items-center gap-2 text-xs text-gray-500">
                        <Check className="w-3 h-3 text-emerald-400 flex-shrink-0" />
                        <span>{t}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="absolute top-4 right-4">
                <ArrowRight className="w-5 h-5 text-gray-600 group-hover:text-purple-400 transition-colors" />
              </div>
            </button>
          </div>

          {/* Supported Devices */}
          <div className="p-4 rounded-xl bg-gray-800/20 border border-gray-800/50">
            <div className="flex items-center gap-2 mb-3">
              <Info className="w-4 h-4 text-gray-500" />
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Supported Devices</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {['Elgato Cam Link', 'AVerMedia', 'Blackmagic', 'GoPro', 'Veo Cam', 'Sony Alpha', 'Canon EOS', 'OBS Studio'].map(device => (
                <div key={device} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-gray-800/40 text-xs text-gray-400">
                  <Camera className="w-3 h-3 text-gray-500 flex-shrink-0" />
                  {device}
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (externalMode === 'usb') {
      return (
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-center gap-3">
            <button onClick={() => setExternalMode('select')} className="p-2 rounded-lg bg-gray-800/50 text-gray-400 hover:text-white hover:bg-gray-800 transition-colors">
              <ChevronRight className="w-4 h-4 rotate-180" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/20 flex items-center justify-center">
                <Usb className="w-5 h-5 text-cyan-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">USB / Capture Card Setup</h3>
                <p className="text-xs text-gray-500">Follow these steps to connect your camera</p>
              </div>
            </div>
          </div>

          {/* Error banner for external camera */}
          {permissionError && (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/25">
              <Unplug className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <div className="text-sm font-semibold text-red-400 mb-1">Camera Not Connected</div>
                <p className="text-xs text-red-400/80 leading-relaxed">{permissionError}</p>
                <button
                  onClick={() => { setPermissionError(''); handleDetectDevices(); }}
                  className="mt-3 flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/15 border border-red-500/25 text-red-400 text-xs font-medium hover:bg-red-500/25 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry Detection
                </button>
              </div>
            </div>
          )}

          {/* Steps */}
          <div className="space-y-3">
            {usbSteps.map((s, i) => {
              const isActive = usbStep === i;
              const isCompleted = usbStep > i;

              return (
                <div
                  key={i}
                  className={`rounded-xl border transition-all duration-300 overflow-hidden ${
                    isActive
                      ? 'bg-cyan-500/5 border-cyan-500/30 shadow-lg shadow-cyan-500/5'
                      : isCompleted
                        ? 'bg-emerald-500/5 border-emerald-500/20'
                        : 'bg-gray-800/20 border-gray-800/50'
                  }`}
                >
                  <button
                    onClick={() => { if (i <= usbStep || i <= 2) setUsbStep(i); }}
                    className="w-full flex items-center gap-4 p-4 text-left"
                  >
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors ${
                      isCompleted
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : isActive
                          ? 'bg-cyan-500/20 text-cyan-400'
                          : 'bg-gray-800/50 text-gray-600'
                    }`}>
                      {isCompleted ? <Check className="w-4 h-4" /> : s.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold ${isCompleted ? 'text-emerald-400' : isActive ? 'text-cyan-400' : 'text-gray-600'}`}>
                          Step {i + 1}
                        </span>
                        {isCompleted && <span className="text-[10px] text-emerald-400 font-medium">Complete</span>}
                      </div>
                      <span className={`text-sm font-semibold ${isActive || isCompleted ? 'text-white' : 'text-gray-500'}`}>
                        {s.title}
                      </span>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-gray-600 transition-transform ${isActive ? 'rotate-180' : ''}`} />
                  </button>

                  {isActive && (
                    <div className="px-4 pb-4 space-y-3">
                      <p className="text-sm text-gray-400 leading-relaxed pl-[52px]">{s.desc}</p>

                      <div className="ml-[52px] flex items-start gap-2 p-3 rounded-lg bg-amber-500/5 border border-amber-500/15">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                        <span className="text-xs text-amber-400/80 leading-relaxed">{s.tip}</span>
                      </div>

                      {i <= 1 && (
                        <div className="ml-[52px]">
                          <button
                            onClick={() => setUsbStep(i + 1)}
                            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-sm font-medium hover:bg-cyan-500/20 transition-colors"
                          >
                            I've done this <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {i === 2 && (
                        <div className="ml-[52px] space-y-3">
                          <button
                            onClick={handleDetectDevices}
                            disabled={isDetectingDevices}
                            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all disabled:opacity-60"
                          >
                            {isDetectingDevices ? (
                              <><Loader2 className="w-4 h-4 animate-spin" /> Scanning for cameras...</>
                            ) : (
                              <><RefreshCw className="w-4 h-4" /> Detect Cameras</>
                            )}
                          </button>

                          {detectedDevices.length > 0 && (
                            <div className="space-y-2">
                              <label className="block text-xs font-medium text-gray-400">
                                {detectedDevices.length} camera{detectedDevices.length > 1 ? 's' : ''} found:
                              </label>
                              <div className="space-y-1.5">
                                {detectedDevices.map((d) => {
                                  const externalKeywords = ['usb', 'capture', 'cam link', 'hdmi', 'elgato', 'avermedia', 'blackmagic', 'gopro', 'veo', 'magewell'];
                                  const isExt = externalKeywords.some(kw => d.label.toLowerCase().includes(kw));

                                  return (
                                    <button
                                      key={d.deviceId}
                                      onClick={() => setSelectedExternalDevice(d.deviceId)}
                                      className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                                        selectedExternalDevice === d.deviceId
                                          ? 'bg-cyan-500/10 border-cyan-500/40'
                                          : 'bg-gray-800/30 border-gray-700/50 hover:border-gray-600'
                                      }`}
                                    >
                                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                        selectedExternalDevice === d.deviceId ? 'bg-cyan-500/20 text-cyan-400' : 'bg-gray-800/50 text-gray-500'
                                      }`}>
                                        <Camera className="w-4 h-4" />
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <div className="text-sm font-medium text-white truncate">{d.label}</div>
                                        <div className="text-[10px] text-gray-500 font-mono truncate">{d.deviceId.slice(0, 20)}...</div>
                                      </div>
                                      {isExt && (
                                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-semibold text-emerald-400 flex-shrink-0">
                                          External
                                        </span>
                                      )}
                                      {selectedExternalDevice === d.deviceId && (
                                        <div className="w-5 h-5 rounded-full bg-cyan-500 flex items-center justify-center flex-shrink-0">
                                          <Check className="w-3 h-3 text-white" />
                                        </div>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* No cameras found message */}
                          {detectedDevices.length === 0 && !isDetectingDevices && (
                            <div className="flex items-start gap-3 p-4 rounded-xl bg-gray-800/30 border border-gray-700/50">
                              <WifiOff className="w-5 h-5 text-gray-500 flex-shrink-0 mt-0.5" />
                              <div>
                                <div className="text-sm font-medium text-gray-400">No cameras detected yet</div>
                                <p className="text-xs text-gray-500 mt-1">
                                  Connect your camera via USB or capture card, then click "Detect Cameras" to scan.
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {i === 3 && (
                        <div className="ml-[52px] space-y-3">
                          {detectedDevices.length > 0 && selectedExternalDevice ? (
                            <>
                              <div className="flex items-center gap-2 p-3 rounded-lg bg-gray-800/30 border border-gray-700/50">
                                <Camera className="w-4 h-4 text-cyan-400" />
                                <span className="text-sm text-white font-medium truncate">
                                  {detectedDevices.find(d => d.deviceId === selectedExternalDevice)?.label || 'Selected Camera'}
                                </span>
                              </div>
                              <button
                                onClick={() => {
                                  setPermissionError('');
                                  requestMedia('external', selectedExternalDevice);
                                }}
                                disabled={isLoading}
                                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all disabled:opacity-60"
                              >
                                {isLoading ? (
                                  <><Loader2 className="w-4 h-4 animate-spin" /> Connecting to camera...</>
                                ) : (
                                  <><Play className="w-4 h-4" /> Start Preview</>
                                )}
                              </button>
                            </>
                          ) : (
                            <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/5 border border-amber-500/15">
                              <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                              <div>
                                <div className="text-sm font-medium text-amber-400">No camera selected</div>
                                <p className="text-xs text-amber-400/80 mt-1">
                                  Go back to Step 3 and click "Detect Cameras" to find your connected device.
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Compatible devices */}
          <div className="p-3 rounded-xl bg-gray-800/20 border border-gray-800/40">
            <div className="flex items-center gap-2 mb-2">
              <Shield className="w-3.5 h-3.5 text-gray-500" />
              <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Compatible Devices</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['Elgato Cam Link 4K', 'AVerMedia Live Gamer', 'Blackmagic UltraStudio', 'GoPro (USB mode)', 'Veo Cam 2', 'Magewell USB Capture', 'Sony Alpha (USB)', 'Canon EOS Webcam'].map(d => (
                <span key={d} className="px-2 py-1 rounded-md bg-gray-800/40 text-[10px] text-gray-500">{d}</span>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (externalMode === 'rtmp') {
      return (
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-center gap-3">
            <button onClick={() => setExternalMode('select')} className="p-2 rounded-lg bg-gray-800/50 text-gray-400 hover:text-white hover:bg-gray-800 transition-colors">
              <ChevronRight className="w-4 h-4 rotate-180" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500/20 to-pink-600/20 border border-purple-500/20 flex items-center justify-center">
                <Server className="w-5 h-5 text-purple-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">RTMP Protocol Setup</h3>
                <p className="text-xs text-gray-500">Connect your encoder or IP camera</p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {/* Step 1: Copy Server URL */}
            <div className="rounded-xl bg-gray-800/20 border border-gray-800/50 overflow-hidden">
              <div className="flex items-center gap-3 p-4 border-b border-gray-800/30">
                <div className="w-7 h-7 rounded-lg bg-purple-500/20 flex items-center justify-center text-purple-400">
                  <span className="text-xs font-bold">1</span>
                </div>
                <span className="text-sm font-semibold text-white">Copy the RTMP Server URL</span>
              </div>
              <div className="p-4 space-y-2">
                <p className="text-xs text-gray-400 mb-3">
                  In your encoder software (OBS Studio, vMix, Wirecast, etc.), go to Stream Settings and paste this URL as the Server:
                </p>
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center gap-2 px-4 py-3 rounded-xl bg-gray-900/80 border border-gray-700/50 font-mono text-sm text-cyan-400 overflow-x-auto">
                    <Globe className="w-4 h-4 text-gray-500 flex-shrink-0" />
                    <span className="whitespace-nowrap">{rtmpUrl}</span>
                  </div>
                  <button
                    onClick={() => copyToClipboard(rtmpUrl, 'Server URL')}
                    className="flex-shrink-0 p-3 rounded-xl bg-gray-800 border border-gray-700/50 text-gray-400 hover:text-cyan-400 hover:border-cyan-500/30 transition-colors"
                    title="Copy URL"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Step 2: Copy Stream Key */}
            <div className="rounded-xl bg-gray-800/20 border border-gray-800/50 overflow-hidden">
              <div className="flex items-center gap-3 p-4 border-b border-gray-800/30">
                <div className="w-7 h-7 rounded-lg bg-purple-500/20 flex items-center justify-center text-purple-400">
                  <span className="text-xs font-bold">2</span>
                </div>
                <span className="text-sm font-semibold text-white">Copy the Stream Key</span>
              </div>
              <div className="p-4 space-y-2">
                <p className="text-xs text-gray-400 mb-3">
                  Paste this as the Stream Key in your encoder. Keep this key private.
                </p>
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center gap-2 px-4 py-3 rounded-xl bg-gray-900/80 border border-gray-700/50 font-mono text-sm overflow-x-auto">
                    <Key className="w-4 h-4 text-gray-500 flex-shrink-0" />
                    <span className={`whitespace-nowrap ${showStreamKey ? 'text-purple-400' : 'text-gray-600'}`}>
                      {showStreamKey ? rtmpStreamKey : rtmpStreamKey.replace(/./g, '\u2022')}
                    </span>
                    <button
                      onClick={() => setShowStreamKey(!showStreamKey)}
                      className="ml-auto text-gray-500 hover:text-gray-300 transition-colors flex-shrink-0"
                    >
                      {showStreamKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    onClick={() => copyToClipboard(rtmpStreamKey, 'Stream Key')}
                    className="flex-shrink-0 p-3 rounded-xl bg-gray-800 border border-gray-700/50 text-gray-400 hover:text-purple-400 hover:border-purple-500/30 transition-colors"
                    title="Copy Key"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/5 border border-amber-500/15 mt-2">
                  <Shield className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                  <span className="text-[11px] text-amber-400/80">Never share your stream key publicly. Regenerate it if compromised.</span>
                </div>
              </div>
            </div>

            {/* Step 3: Configure Encoder */}
            <div className="rounded-xl bg-gray-800/20 border border-gray-800/50 overflow-hidden">
              <div className="flex items-center gap-3 p-4 border-b border-gray-800/30">
                <div className="w-7 h-7 rounded-lg bg-purple-500/20 flex items-center justify-center text-purple-400">
                  <span className="text-xs font-bold">3</span>
                </div>
                <span className="text-sm font-semibold text-white">Configure Your Encoder</span>
              </div>
              <div className="p-4">
                <p className="text-xs text-gray-400 mb-3">
                  Set these recommended settings in your encoder for optimal quality:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Output Resolution', value: '1920x1080' },
                    { label: 'Frame Rate', value: '30 or 60 fps' },
                    { label: 'Video Bitrate', value: '4500-6000 Kbps' },
                    { label: 'Audio Bitrate', value: '128-320 Kbps' },
                    { label: 'Encoder', value: 'x264 or NVENC' },
                    { label: 'Keyframe Interval', value: '2 seconds' },
                  ].map(setting => (
                    <div key={setting.label} className="flex items-center justify-between p-2.5 rounded-lg bg-gray-800/30 border border-gray-700/30">
                      <span className="text-[11px] text-gray-500">{setting.label}</span>
                      <span className="text-[11px] font-semibold text-white">{setting.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 4: Start Streaming & Verify */}
            <div className="rounded-xl bg-gray-800/20 border border-gray-800/50 overflow-hidden">
              <div className="flex items-center gap-3 p-4 border-b border-gray-800/30">
                <div className="w-7 h-7 rounded-lg bg-purple-500/20 flex items-center justify-center text-purple-400">
                  <span className="text-xs font-bold">4</span>
                </div>
                <span className="text-sm font-semibold text-white">Start Streaming & Verify</span>
              </div>
              <div className="p-4 space-y-3">
                <p className="text-xs text-gray-400">
                  Click "Start Streaming" in your encoder software, then click below to verify the RTMP ingest connection.
                </p>

                {rtmpConnected ? (
                  <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                    <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                    <div>
                      <div className="text-sm font-semibold text-emerald-400">RTMP Connection Established</div>
                      <div className="text-xs text-emerald-400/70">
                        Your encoder is connected and sending data to the ingest server. Click "GO LIVE" below to start broadcasting to viewers.
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={handleCheckRtmpConnection}
                    disabled={rtmpChecking}
                    className="flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all disabled:opacity-60 w-full justify-center"
                  >
                    {rtmpChecking ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> Checking RTMP Ingest...</>
                    ) : (
                      <><Signal className="w-4 h-4" /> Verify RTMP Connection</>
                    )}
                  </button>
                )}

                {!rtmpConnected && !rtmpChecking && (
                  <div className="flex items-start gap-2 p-3 rounded-lg bg-gray-800/30 border border-gray-700/30">
                    <Info className="w-3.5 h-3.5 text-gray-500 flex-shrink-0 mt-0.5" />
                    <span className="text-[11px] text-gray-500 leading-relaxed">
                      Make sure your encoder is actively streaming to <span className="text-gray-400 font-mono">{rtmpUrl}</span> with the correct stream key before verifying.
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Cameras & Encoders */}
          <div className="p-3 rounded-xl bg-gray-800/20 border border-gray-800/40 space-y-3">
            <div className="flex items-center gap-2">
              <Info className="w-3.5 h-3.5 text-gray-500" />
              <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Supported Cameras &amp; Encoders</span>
            </div>
            {/* AI / Smart cameras that push RTMP natively */}
            <div>
              <div className="text-[10px] font-semibold text-purple-400 uppercase tracking-wider mb-1.5">Smart Cameras (built-in RTMP)</div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { name: 'Veo Cam 2 / 3', desc: 'Veo app → Settings → RTMP' },
                  { name: '4K IP Camera', desc: 'Camera web UI → RTMP Push' },
                  { name: 'GoPro Hero 12', desc: 'Webcam mode + Capture Card' },
                  { name: 'Insta360 Link', desc: 'Direct USB or HDMI capture' },
                ].map(d => (
                  <div key={d.name} className="p-2.5 rounded-lg bg-gray-800/40 border border-gray-700/30">
                    <div className="text-xs font-semibold text-white">{d.name}</div>
                    <div className="text-[10px] text-gray-500">{d.desc}</div>
                  </div>
                ))}
              </div>
            </div>
            {/* PC Encoders */}
            <div>
              <div className="text-[10px] font-semibold text-cyan-400 uppercase tracking-wider mb-1.5">PC Encoders</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { name: 'OBS Studio', desc: 'Free, open-source' },
                  { name: 'Streamlabs', desc: 'Easy to use' },
                  { name: 'vMix', desc: 'Professional' },
                  { name: 'Wirecast', desc: 'Multi-camera' },
                ].map(enc => (
                  <div key={enc.name} className="p-2.5 rounded-lg bg-gray-800/40 border border-gray-700/30">
                    <div className="text-xs font-semibold text-white">{enc.name}</div>
                    <div className="text-[10px] text-gray-500">{enc.desc}</div>
                  </div>
                ))}
              </div>
            </div>
            {/* Veo-specific instructions */}
            <div className="p-3 rounded-lg bg-purple-500/5 border border-purple-500/20">
              <div className="text-[10px] font-bold text-purple-400 uppercase tracking-wider mb-1.5">Veo Camera Setup</div>
              <ol className="space-y-1">
                {[
                  'Open the Veo app → tap your camera → Settings',
                  'Enable Live Streaming (RTMP mode)',
                  'Paste the Server URL and Stream Key from steps 1 &amp; 2 above',
                  'Tap \"Start Stream\" in the Veo app, then verify below',
                ].map((step, i) => (
                  <li key={i} className="flex items-start gap-2 text-[11px] text-gray-400">
                    <span className="w-4 h-4 rounded-full bg-purple-500/20 text-purple-400 text-[9px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
                    <span dangerouslySetInnerHTML={{ __html: step }} />
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  // Render the RTMP "ready" state (connection verified, no local video preview)
  const renderRtmpReadyPreview = () => (
    <div className="space-y-5">
      {/* RTMP Status Panel (replaces video preview) */}
      <div className="relative rounded-xl overflow-hidden bg-gray-800 border border-gray-700/50 aspect-video flex flex-col items-center justify-center">
        <div className="absolute inset-0 bg-gradient-to-br from-purple-900/20 via-gray-900 to-purple-900/20" />
        <div className="relative z-10 flex flex-col items-center gap-4 text-center px-6">
          {/* Animated signal icon */}
          <div className="relative">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-purple-500/20 to-pink-600/20 border border-purple-500/30 flex items-center justify-center">
              <Server className="w-10 h-10 text-purple-400" />
            </div>
            <div className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center animate-pulse">
              <Check className="w-3 h-3 text-white" />
            </div>
          </div>

          <div>
            <h3 className="text-lg font-bold text-white mb-1">RTMP Stream Active</h3>
            <p className="text-sm text-gray-400">
              Your encoder is connected and sending video to the ingest server.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 w-full max-w-sm">
            <div className="p-3 rounded-lg bg-gray-800/60 border border-gray-700/40">
              <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">Protocol</div>
              <div className="text-sm font-semibold text-purple-400">RTMP</div>
            </div>
            <div className="p-3 rounded-lg bg-gray-800/60 border border-gray-700/40">
              <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">Status</div>
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-sm font-semibold text-emerald-400">Connected</span>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-gray-800/60 border border-gray-700/40">
              <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">Ingest</div>
              <div className="text-sm font-semibold text-gray-300 truncate font-mono">{rtmpUrl}</div>
            </div>
            <div className="p-3 rounded-lg bg-gray-800/60 border border-gray-700/40">
              <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">Quality</div>
              <div className="text-sm font-semibold text-gray-300">{resolution}</div>
            </div>
          </div>

          <p className="text-xs text-gray-500 mt-2">
            Video preview is handled by your encoder. Click "GO LIVE" to start broadcasting to viewers.
          </p>
        </div>
      </div>

      {/* Stream Summary */}
      <div className="p-4 rounded-xl bg-gray-800/30 border border-gray-700/50 space-y-3">
        <h4 className="text-sm font-semibold text-white">Stream Summary</h4>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <span className="text-gray-500">Title:</span>
            <p className="text-white font-medium truncate">{streamTitle || 'Untitled Stream'}</p>
          </div>
          <div>
            <span className="text-gray-500">Sport:</span>
            <p className="text-white font-medium capitalize">{sportType}</p>
          </div>
          <div>
            <span className="text-gray-500">Source:</span>
            <p className="text-white font-medium">
              External Camera <span className="text-purple-400 text-xs">(RTMP)</span>
            </p>
          </div>
          <div>
            <span className="text-gray-500">Quality:</span>
            <p className="text-white font-medium">{resolution}</p>
          </div>
          {venue && (
            <div className="col-span-2">
              <span className="text-gray-500">Venue:</span>
              <p className="text-white font-medium">{venue}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-3xl bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
              <Radio className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Go Live</h2>
              <p className="text-xs text-gray-400">
                {step === 'source' && 'Select your camera or stream source'}
                {step === 'configure' && 'Configure your stream settings'}
                {step === 'preview' && (isExternalSetup && externalMode !== 'select'
                  ? (externalMode === 'usb' ? 'Connect via USB / Capture Card' : 'Connect via RTMP Protocol')
                  : isExternalSetup ? 'Choose connection method'
                  : isRtmpReady ? 'RTMP stream ready'
                  : 'Preview and go live'
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2">
              {['source', 'configure', 'preview'].map((s, i) => (
                <React.Fragment key={s}>
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                    step === s ? 'bg-cyan-500 text-white'
                      : ['source', 'configure', 'preview'].indexOf(step) > i ? 'bg-cyan-500/20 text-cyan-400'
                      : 'bg-gray-800 text-gray-500'
                  }`}>
                    {['source', 'configure', 'preview'].indexOf(step) > i ? <Check className="w-3.5 h-3.5" /> : i + 1}
                  </div>
                  {i < 2 && <div className={`w-8 h-0.5 ${['source', 'configure', 'preview'].indexOf(step) > i ? 'bg-cyan-500/40' : 'bg-gray-800'}`} />}
                </React.Fragment>
              ))}
            </div>
            <button onClick={() => setShowGoLiveModal(false)} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Step 1: Source Selection */}
          {step === 'source' && (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">Choose Stream Source</h3>
              <div className="grid sm:grid-cols-2 gap-4">
                {sourceOptions.map((opt) => (
                  <button
                    key={opt.type}
                    onClick={() => setSelectedSource(opt.type)}
                    className={`relative text-left p-5 rounded-xl border-2 transition-all duration-200 group ${
                      selectedSource === opt.type
                        ? 'bg-cyan-500/10 border-cyan-500/50 shadow-lg shadow-cyan-500/10'
                        : 'bg-gray-800/30 border-gray-800 hover:border-gray-700 hover:bg-gray-800/50'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${
                        selectedSource === opt.type ? 'bg-cyan-500/20 text-cyan-400' : 'bg-gray-700/50 text-gray-400 group-hover:text-gray-300'
                      }`}>
                        {opt.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-semibold text-white">{opt.label}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                            selectedSource === opt.type ? 'bg-cyan-500/20 text-cyan-400' : 'bg-gray-700/50 text-gray-500'
                          }`}>
                            {opt.protocol}
                          </span>
                        </div>
                        <p className="text-xs text-gray-400 leading-relaxed">{opt.desc}</p>
                      </div>
                    </div>
                    {selectedSource === opt.type && (
                      <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-cyan-500 flex items-center justify-center">
                        <Check className="w-3 h-3 text-white" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: Configure */}
          {step === 'configure' && (
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Stream Title <span className="text-red-400">*</span>
                </label>
                <input type="text" value={streamTitle} onChange={(e) => setStreamTitle(e.target.value)}
                  placeholder="e.g. Premier League: Arsenal vs Chelsea"
                  className="w-full px-4 py-3 rounded-xl bg-gray-800/80 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20 transition-all" />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Description</label>
                <textarea value={description} onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your stream..." rows={2}
                  className="w-full px-4 py-3 rounded-xl bg-gray-800/80 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/20 transition-all resize-none" />
              </div>

              {/* Thumbnail / Poster Image */}

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-2">
                  <Image className="w-4 h-4 text-gray-500" />
                  Thumbnail / Poster Image
                  <span className="text-gray-500 text-xs font-normal">(optional)</span>
                </label>
                <input
                  ref={thumbnailInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    const validationError = getStreamThumbnailValidationError(file);
                    if (validationError) {
                      toast({ title: 'Unable to use image', description: validationError, variant: 'destructive' });
                      event.target.value = '';
                      return;
                    }
                    setThumbnailFile(file);
                  }}
                />
                <button
                  type="button"
                  onClick={() => thumbnailInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-700 bg-gray-800/80 px-4 py-3 text-sm font-medium text-gray-300 transition-all hover:border-cyan-500/50 hover:text-white"
                >
                  <Upload className="w-4 h-4" />
                  {thumbnailFile ? 'Choose a different image' : 'Choose image from computer'}
                </button>
                {thumbnailPreviewUrl && (
                  <div className="mt-3 relative rounded-xl overflow-hidden border border-gray-700/50 h-32 bg-gray-800/50">
                    <img
                      src={thumbnailPreviewUrl}
                      alt="Poster preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setThumbnailFile(null);
                        if (thumbnailInputRef.current) thumbnailInputRef.current.value = '';
                      }}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center text-gray-300 hover:text-white hover:bg-black/80 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] text-gray-300">Preview</div>
                  </div>
                )}
                <p className="mt-1.5 text-xs text-gray-500">JPEG, PNG, or WebP · up to 10 MB</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Sport Type</label>
                <div className="flex flex-wrap gap-2">
                  {sportTypes.map((sport) => (
                    <button key={sport.value} onClick={() => setSportType(sport.value)}
                      className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                        sportType === sport.value
                          ? `bg-gradient-to-r ${sport.color} text-white shadow-lg`
                          : 'bg-gray-800/60 text-gray-400 hover:text-white hover:bg-gray-700/60 border border-gray-700/50'
                      }`}>
                      {sport.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Venue</label>
                  <input type="text" value={venue} onChange={(e) => setVenue(e.target.value)}
                    placeholder="e.g. Emirates Stadium"
                    className="w-full px-4 py-3 rounded-xl bg-gray-800/80 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 transition-all" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Resolution</label>
                  <div className="flex gap-2">
                    {resolutionOptions.map((res) => (
                      <button key={res.value} onClick={() => setResolution(res.value)}
                        className={`flex-1 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                          resolution === res.value
                            ? 'bg-cyan-500/15 border border-cyan-500/40 text-cyan-400'
                            : 'bg-gray-800/60 border border-gray-700/50 text-gray-400 hover:text-white'
                        }`}>
                        {res.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* ─── TV Channel Selector ─────────────────────────────── */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Broadcast to Channel <span className="text-red-400">*</span>
                </label>
                <p className="text-xs text-gray-500 mb-3">
                  Select which TV channel this stream will appear on. Viewers will watch from the channel page.
                </p>

                {loadingChannels ? (
                  <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-gray-800/60 border border-gray-700/50">
                    <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
                    <span className="text-sm text-gray-400">Loading your channels...</span>
                  </div>
                ) : userChannels.length === 0 ? (
                  /* No channels — prompt to create one */
                  <div className="p-5 rounded-xl bg-amber-500/5 border-2 border-dashed border-amber-500/25">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center flex-shrink-0">
                        <Tv className="w-6 h-6 text-amber-400" />
                      </div>
                      <div className="flex-1">
                        <h4 className="text-sm font-bold text-amber-400 mb-1">No TV Channels Found</h4>
                        <p className="text-xs text-amber-400/70 leading-relaxed mb-3">
                          You need to create a TV channel before you can go live. Channels organize your streams and allow viewers to find and watch your content.
                        </p>
                        <button
                          onClick={() => {
                            setShowGoLiveModal(false);
                            setCurrentView('channels');
                          }}
                          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-amber-500/25 transition-all"
                        >
                          <Plus className="w-4 h-4" /> Create a Channel First
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Channel dropdown selector */
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowChannelDropdown(!showChannelDropdown)}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 text-left transition-all ${
                        selectedChannelId
                          ? 'bg-cyan-500/5 border-cyan-500/40'
                          : 'bg-gray-800/60 border-gray-700/50 hover:border-gray-600'
                      }`}
                    >
                      {selectedChannelId ? (
                        <>
                          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/20 flex items-center justify-center flex-shrink-0">
                            <Tv className="w-4 h-4 text-cyan-400" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-white truncate">
                              {userChannels.find(c => c.id === selectedChannelId)?.name || 'Selected Channel'}
                            </div>
                            <div className="text-[11px] text-gray-500 truncate">
                              /{userChannels.find(c => c.id === selectedChannelId)?.slug} · {userChannels.find(c => c.id === selectedChannelId)?.sport_type || 'General'}
                            </div>
                          </div>
                          <Check className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                        </>
                      ) : (
                        <>
                          <div className="w-9 h-9 rounded-lg bg-gray-700/50 flex items-center justify-center flex-shrink-0">
                            <Tv className="w-4 h-4 text-gray-500" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm text-gray-400">Select a channel...</div>
                            <div className="text-[11px] text-gray-600">Choose where to broadcast</div>
                          </div>
                        </>
                      )}
                      <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${showChannelDropdown ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Dropdown list */}
                    {showChannelDropdown && (
                      <div className="absolute z-20 top-full left-0 right-0 mt-2 rounded-xl bg-gray-800 border border-gray-700/50 shadow-2xl shadow-black/40 overflow-hidden max-h-60 overflow-y-auto">
                        {userChannels.map((channel) => (
                          <button
                            key={channel.id}
                            onClick={() => {
                              setSelectedChannelId(channel.id);
                              setShowChannelDropdown(false);
                            }}
                            className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                              selectedChannelId === channel.id
                                ? 'bg-cyan-500/10'
                                : 'hover:bg-gray-700/50'
                            }`}
                          >
                            {channel.logo_url ? (
                              <img
                                src={channel.logo_url}
                                alt={channel.name}
                                className="w-8 h-8 rounded-lg object-cover flex-shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500/20 to-blue-600/20 flex items-center justify-center flex-shrink-0">
                                <Hash className="w-3.5 h-3.5 text-cyan-400" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-white truncate">{channel.name}</div>
                              <div className="text-[10px] text-gray-500 truncate">
                                /{channel.slug} · {channel.sport_type || 'General'}
                              </div>
                            </div>
                            {selectedChannelId === channel.id && (
                              <div className="w-5 h-5 rounded-full bg-cyan-500 flex items-center justify-center flex-shrink-0">
                                <Check className="w-3 h-3 text-white" />
                              </div>
                            )}
                          </button>
                        ))}

                        {/* Quick link to create new channel */}
                        <button
                          onClick={() => {
                            setShowGoLiveModal(false);
                            setCurrentView('channels');
                          }}
                          className="w-full flex items-center gap-3 px-4 py-3 text-left border-t border-gray-700/50 hover:bg-gray-700/30 transition-colors"
                        >
                          <div className="w-8 h-8 rounded-lg bg-gray-700/50 flex items-center justify-center flex-shrink-0">
                            <Plus className="w-3.5 h-3.5 text-gray-400" />
                          </div>
                          <span className="text-sm text-gray-400">Create New Channel</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 p-4 rounded-xl bg-gray-800/30 border border-gray-700/50">
                <div className="w-10 h-10 rounded-lg bg-cyan-500/10 flex items-center justify-center text-cyan-400">
                  {selectedSource === 'webcam' && <Monitor className="w-5 h-5" />}
                  {selectedSource === 'phone' && <Smartphone className="w-5 h-5" />}
                  {selectedSource === 'screen' && <ScreenShare className="w-5 h-5" />}
                  {selectedSource === 'external' && <Camera className="w-5 h-5" />}
                </div>
                <div>
                  <div className="text-sm font-medium text-white">
                    Source: {sourceOptions.find(s => s.type === selectedSource)?.label}
                  </div>
                  <div className="text-xs text-gray-500">
                    {sourceOptions.find(s => s.type === selectedSource)?.protocol} &middot; {resolution}
                  </div>
                </div>
                <button onClick={() => setStep('source')} className="ml-auto text-xs text-cyan-400 hover:text-cyan-300 transition-colors">
                  Change
                </button>
              </div>
            </div>
          )}


          {/* Step 3: Preview */}

          {step === 'preview' && (
            <div className="space-y-5">
              {selectedSource === 'phone' ? (
                <div className="space-y-4">
                  {phoneConnectionStatus === 'connected' && mediaStream ? (
                    <div className="relative rounded-xl overflow-hidden bg-black border border-emerald-500/30 aspect-video">
                      <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-contain" />
                      <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/90 text-white text-xs font-semibold">
                        <CheckCircle2 className="w-4 h-4" /> Phone camera connected
                      </div>
                    </div>
                  ) : (
                    <div className="grid md:grid-cols-[auto_1fr] gap-5 items-center p-5 rounded-2xl bg-gray-800/30 border border-cyan-500/20">
                      {phoneQrCode ? (
                        <div className="rounded-xl bg-white p-3 mx-auto">
                          <img src={phoneQrCode} alt="Scan to connect your phone camera" className="w-52 h-52" />
                        </div>
                      ) : (
                        <div className="w-52 h-52 mx-auto rounded-xl bg-gray-900 flex items-center justify-center">
                          <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
                        </div>
                      )}
                      <div className="space-y-3">
                        <div>
                          <h3 className="text-lg font-bold text-white">Connect your phone camera</h3>
                          <p className="text-sm text-gray-400 mt-1">
                            Scan this QR code with the phone you want to use as the camera. Allow camera and microphone access on the phone.
                          </p>
                        </div>
                        {phoneCameraUrl && (
                          <div className="flex items-start gap-2">
                            <div className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-gray-900 border border-gray-700 font-mono text-xs text-cyan-400 break-all">
                              {phoneCameraUrl}
                            </div>
                            <button
                              onClick={() => copyToClipboard(phoneCameraUrl, 'Phone camera link')}
                              className="p-2.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 hover:text-cyan-400"
                              title="Copy phone camera link"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                        <div className="text-xs text-gray-500">
                          Keep both devices online. The phone needs HTTPS and camera permissions; video travels over WebRTC, not Bluetooth.
                        </div>
                        {phoneConnectionStatus === 'waiting' && (
                          <div className="flex items-center gap-2 text-sm text-cyan-400">
                            <Loader2 className="w-4 h-4 animate-spin" /> Waiting for the phone to connect...
                          </div>
                        )}
                        {phoneConnectionStatus === 'preparing' && (
                          <div className="flex items-center gap-2 text-sm text-cyan-400">
                            <Loader2 className="w-4 h-4 animate-spin" /> Preparing secure connection...
                          </div>
                        )}
                        {phoneConnectionError && (
                          <div className="flex items-start gap-2 text-sm text-red-400">
                            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" /> {phoneConnectionError}
                          </div>
                        )}
                        {phoneConnectionStatus === 'error' && (
                          <button
                            onClick={() => void startPhoneCameraSession()}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-sm font-semibold hover:bg-cyan-500/25"
                          >
                            <RefreshCw className="w-4 h-4" /> Create a new phone link
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="p-3 rounded-xl bg-gray-800/30 border border-gray-700/40 text-xs text-gray-400">
                    The phone feed will appear here as a preview. Go Live becomes available only after the phone camera is connected.
                  </div>
                </div>
              ) : isExternalSetup && !isRtmpReady ? (
                renderExternalSetup()
              ) : isRtmpReady ? (
                renderRtmpReadyPreview()
              ) : (
                <>
                  {/* Standard video preview for webcam/phone/screen/external-usb */}
                  <div className="relative rounded-xl overflow-hidden bg-gray-800 border border-gray-700/50 aspect-video">
                    <video ref={videoRef} autoPlay muted playsInline
                      className={`w-full h-full object-cover ${isVideoOff ? 'hidden' : ''}`} />

                    {usingFallback && hasPermission && (
                      <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/30 backdrop-blur-sm z-10">
                        <Zap className="w-3 h-3 text-amber-400" />
                        <span className="text-[10px] font-semibold text-amber-400">Preview Mode</span>
                      </div>
                    )}

                    {isLoading && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/90">
                        <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mb-3" />
                        <p className="text-sm text-gray-400">Accessing {selectedSource === 'screen' ? 'screen' : 'camera'}...</p>
                      </div>
                    )}

                    {permissionError && !isLoading && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/95 p-6 overflow-y-auto">
                        <AlertTriangle className="w-10 h-10 text-red-400 mb-3 flex-shrink-0" />
                        <p className="text-sm text-red-400 text-center max-w-sm mb-4 font-medium">{permissionError}</p>
                        <div className="flex gap-3 mb-5">
                          <button onClick={() => requestMedia(selectedSource, selectedVideoDevice, selectedAudioDevice)}
                            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 text-sm font-semibold hover:bg-cyan-500/25 transition-colors">
                            <RefreshCw className="w-4 h-4" /> Retry Camera Access
                          </button>
                          {selectedSource !== 'external' && (
                            <button onClick={useFallbackStream}
                              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 text-sm font-semibold hover:bg-amber-500/25 transition-colors">
                              <Play className="w-4 h-4" /> Use Demo Mode
                            </button>
                          )}
                        </div>

                        {/* Permissions Guide */}
                        <div className="w-full max-w-md space-y-2">
                          <div className="flex items-center gap-2 mb-2">
                            <Shield className="w-4 h-4 text-gray-400" />
                            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Camera Permissions Guide</span>
                          </div>

                          {/* Chrome */}
                          <div className="p-3 rounded-lg bg-gray-800/60 border border-gray-700/40">
                            <div className="flex items-center gap-2 mb-1.5">
                              <div className="w-5 h-5 rounded bg-blue-500/20 flex items-center justify-center">
                                <Globe className="w-3 h-3 text-blue-400" />
                              </div>
                              <span className="text-xs font-bold text-white">Google Chrome</span>
                            </div>
                            <ol className="text-[11px] text-gray-400 space-y-0.5 pl-7 list-decimal">
                              <li>Click the lock/tune icon in the address bar</li>
                              <li>Find "Camera" and "Microphone" settings</li>
                              <li>Set both to "Allow"</li>
                              <li>Reload the page and try again</li>
                            </ol>
                          </div>

                          {/* Firefox */}
                          <div className="p-3 rounded-lg bg-gray-800/60 border border-gray-700/40">
                            <div className="flex items-center gap-2 mb-1.5">
                              <div className="w-5 h-5 rounded bg-orange-500/20 flex items-center justify-center">
                                <Globe className="w-3 h-3 text-orange-400" />
                              </div>
                              <span className="text-xs font-bold text-white">Mozilla Firefox</span>
                            </div>
                            <ol className="text-[11px] text-gray-400 space-y-0.5 pl-7 list-decimal">
                              <li>Click the shield icon in the address bar</li>
                              <li>Click "Connection secure" then "More information"</li>
                              <li>Go to Permissions tab, find Camera/Microphone</li>
                              <li>Uncheck "Use Default" and select "Allow"</li>
                            </ol>
                          </div>

                          {/* Safari */}
                          <div className="p-3 rounded-lg bg-gray-800/60 border border-gray-700/40">
                            <div className="flex items-center gap-2 mb-1.5">
                              <div className="w-5 h-5 rounded bg-sky-500/20 flex items-center justify-center">
                                <Globe className="w-3 h-3 text-sky-400" />
                              </div>
                              <span className="text-xs font-bold text-white">Apple Safari</span>
                            </div>
                            <ol className="text-[11px] text-gray-400 space-y-0.5 pl-7 list-decimal">
                              <li>Go to Safari menu &gt; Settings &gt; Websites</li>
                              <li>Select "Camera" and "Microphone" in the sidebar</li>
                              <li>Find this website and set to "Allow"</li>
                              <li>Reload the page and try again</li>
                            </ol>
                          </div>

                          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/5 border border-amber-500/15 mt-2">
                            <Info className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                            <span className="text-[10px] text-amber-400/80 leading-relaxed">
                              If running in an iframe or preview environment, camera access may be blocked by the browser's Permissions Policy. Try opening the app in a new tab or window for full camera access.
                            </span>
                          </div>
                        </div>
                      </div>
                    )}


                    {!hasPermission && !isLoading && !permissionError && selectedSource !== 'external' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900/90">
                        <Video className="w-12 h-12 text-gray-600 mb-3" />
                        <p className="text-sm text-gray-400 mb-4">Click below to access your {selectedSource === 'screen' ? 'screen' : 'camera'}</p>
                        <button onClick={() => requestMedia(selectedSource, selectedVideoDevice, selectedAudioDevice)}
                          className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all">
                          Enable {selectedSource === 'screen' ? 'Screen Share' : 'Camera & Mic'}
                        </button>
                      </div>
                    )}

                    {isVideoOff && hasPermission && !isLoading && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900">
                        <VideoOff className="w-12 h-12 text-gray-600 mb-2" />
                        <p className="text-sm text-gray-500">Camera is off</p>
                      </div>
                    )}

                    {hasPermission && !isLoading && (
                      <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            {!usingFallback && (
                              <>
                                <button onClick={toggleMute}
                                  className={`p-2 rounded-lg backdrop-blur-sm transition-colors ${isMuted ? 'bg-red-500/30 text-red-400' : 'bg-white/10 text-white hover:bg-white/20'}`}>
                                  {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                                </button>
                                <button onClick={toggleVideo}
                                  className={`p-2 rounded-lg backdrop-blur-sm transition-colors ${isVideoOff ? 'bg-red-500/30 text-red-400' : 'bg-white/10 text-white hover:bg-white/20'}`}>
                                  {isVideoOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                                </button>
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-gray-300">
                            <Signal className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{resolution}</span>
                            {usingFallback && <span className="text-amber-400">(simulated)</span>}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Device selectors */}
                  {hasPermission && !usingFallback && (
                    <div className="grid sm:grid-cols-2 gap-4">
                      {selectedSource !== 'screen' && videoDevices.length > 0 && (
                        <div>
                          <label className="block text-xs font-medium text-gray-400 mb-1.5">Camera</label>
                          <select value={selectedVideoDevice}
                            onChange={(e) => { setSelectedVideoDevice(e.target.value); requestMedia(selectedSource, e.target.value, selectedAudioDevice); }}
                            className="w-full px-3 py-2.5 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500 truncate">
                            {videoDevices.map(d => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
                          </select>
                        </div>
                      )}
                      {audioDevices.length > 0 && (
                        <div>
                          <label className="block text-xs font-medium text-gray-400 mb-1.5">Microphone</label>
                          <select value={selectedAudioDevice}
                            onChange={(e) => { void handleAudioDeviceChange(e.target.value); }}
                            className="w-full px-3 py-2.5 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500 truncate">
                            {audioDevices.map(d => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
                          </select>
                          <p className="text-[11px] text-gray-500 mt-1">
                            Bluetooth headset microphones appear here when connected and enabled in your computer's sound settings.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Stream Summary */}
                  <div className="p-4 rounded-xl bg-gray-800/30 border border-gray-700/50 space-y-3">
                    <h4 className="text-sm font-semibold text-white">Stream Summary</h4>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <span className="text-gray-500">Title:</span>
                        <p className="text-white font-medium truncate">{streamTitle || 'Untitled Stream'}</p>
                      </div>
                      <div>
                        <span className="text-gray-500">Sport:</span>
                        <p className="text-white font-medium capitalize">{sportType}</p>
                      </div>
                      <div>
                        <span className="text-gray-500">Source:</span>
                        <p className="text-white font-medium">
                          {sourceOptions.find(s => s.type === selectedSource)?.label}
                          {selectedSource === 'external' && externalMode === 'usb' && (
                            <span className="text-gray-500 text-xs ml-1">(USB)</span>
                          )}
                          {usingFallback ? ' (Preview)' : ''}
                        </p>
                      </div>
                      <div>
                        <span className="text-gray-500">Quality:</span>
                        <p className="text-white font-medium">{resolution}</p>
                      </div>
                      {venue && (
                        <div className="col-span-2">
                          <span className="text-gray-500">Venue:</span>
                          <p className="text-white font-medium">{venue}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-800/50 bg-gray-900/50 flex-shrink-0">
          <button
            onClick={() => {
              if (step === 'source') {
                setShowGoLiveModal(false);
              } else if (step === 'configure') {
                setStep('source');
              } else {
                if (isExternalSetup && externalMode !== 'select') {
                  setExternalMode('select');
                } else if (isRtmpReady) {
                  // Go back to RTMP setup from RTMP ready state
                  setRtmpConnected(false);
                  setHasPermission(false);
                  setExternalMode('rtmp');
                } else {
                  setStep('configure');
                }
              }
            }}
            className="px-5 py-2.5 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors text-sm"
          >
            {step === 'source' ? 'Cancel' : 'Back'}
          </button>

          {step === 'source' && (
            <button onClick={() => setStep('configure')}
              className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold text-sm hover:shadow-lg hover:shadow-cyan-500/25 transition-all">
              Next: Configure <ChevronRight className="w-4 h-4" />
            </button>
          )}

          {step === 'configure' && (
            <button
              onClick={() => {
                if (!streamTitle.trim()) {
                  toast({ title: 'Title Required', description: 'Please enter a stream title before continuing.' });
                  return;
                }
                setStep('preview');
                if (selectedSource === 'external') {
                  setExternalMode('select');
                } else if (selectedSource === 'phone') {
                  void startPhoneCameraSession();
                } else {
                  requestMedia(selectedSource, selectedVideoDevice, selectedAudioDevice);
                }
              }}
              className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold text-sm hover:shadow-lg hover:shadow-cyan-500/25 transition-all">
              Next: Preview <ChevronRight className="w-4 h-4" />
            </button>
          )}

          {/* GO LIVE button: shown when we have permission (USB camera preview or RTMP connected) */}
          {step === 'preview' && (hasPermission || isRtmpReady) && !isExternalSetup && (
            <button onClick={handleGoLive} disabled={isGoingLive}
              className="flex items-center gap-2 px-8 py-2.5 rounded-lg bg-gradient-to-r from-red-500 to-rose-600 text-white font-bold text-sm hover:shadow-lg hover:shadow-red-500/25 transition-all disabled:opacity-50">
              {isGoingLive ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Going Live...</>
              ) : (
                <><Radio className="w-4 h-4" /> GO LIVE</>
              )}
            </button>
          )}

          {/* Non-external sources without permission: show GO LIVE disabled */}
          {step === 'preview' && !hasPermission && !isExternalSetup && !isRtmpReady && selectedSource !== 'external' && (
            <button disabled
              className="flex items-center gap-2 px-8 py-2.5 rounded-lg bg-gradient-to-r from-red-500 to-rose-600 text-white font-bold text-sm opacity-50 cursor-not-allowed">
              <Radio className="w-4 h-4" /> GO LIVE
            </button>
          )}

          {/* For external setup mode, show contextual hint */}
          {step === 'preview' && isExternalSetup && externalMode === 'select' && (
            <div className="text-xs text-gray-500">Select a connection method above</div>
          )}

          {/* USB setup in progress - show hint */}
          {step === 'preview' && isExternalSetup && externalMode === 'usb' && (
            <div className="text-xs text-gray-500">Complete the setup steps to preview your camera</div>
          )}

          {/* RTMP setup in progress (not yet connected) */}
          {step === 'preview' && isExternalSetup && externalMode === 'rtmp' && !rtmpConnected && (
            <div className="text-xs text-gray-500">Verify your RTMP connection to continue</div>
          )}
        </div>
      </div>
    </div>
  );
};

export default GoLiveModal;
