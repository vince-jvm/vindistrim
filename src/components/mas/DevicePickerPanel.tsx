import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { supabase } from '@/lib/supabase';
import { getRtmpStatus } from '@/lib/rtmp';
import { getSiteOrigin } from '@/lib/site';
import {
  Camera, Monitor, Smartphone, Usb, ScreenShare, Server, RefreshCw,
  Check, X, Loader2, Signal, Wifi, WifiOff, ChevronDown, ChevronUp,
  Play, Eye, EyeOff, Copy, Key, Globe, Shield, AlertTriangle,
  Info, Unplug, HardDrive, Video, Tv, Radio, Zap, Settings,
  CheckCircle2, XCircle, Plus, ArrowRight, Maximize, SwitchCamera,
  Volume2, Aperture
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import {
  detectAllVideoDevices, detectAllAudioDevices,
  DetectedDevice, CameraSourceType
} from '@/lib/camera-manager';

const generateStreamKey = () => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let key = 'live_';
  for (let i = 0; i < 24; i++) key += chars.charAt(Math.floor(Math.random() * chars.length));
  return key;
};

interface DevicePreview {
  deviceId: string;
  stream: MediaStream | null;
  videoRef: React.RefObject<HTMLVideoElement>;
  resolution: string;
  fps: number;
}

interface DevicePickerPanelProps {
  expandPhoneCameraRequest?: number;
}

const DevicePickerPanel: React.FC<DevicePickerPanelProps> = ({ expandPhoneCameraRequest = 0 }) => {
  const {
    isStreaming, cameraSources, activeSourceId,
    switchCamera, connectCameraSource, disconnectCameraSource,
    cameraManagerRef, liveMediaStream
  } = useAppContext();

  const [isScanning, setIsScanning] = useState(false);
  const [detectedDevices, setDetectedDevices] = useState<DetectedDevice[]>([]);
  const [audioDevices, setAudioDevices] = useState<{ deviceId: string; label: string }[]>([]);
  const [selectedAudioDevice, setSelectedAudioDevice] = useState('');
  const [expandedSection, setExpandedSection] = useState<'usb' | 'lan' | 'rtmp' | null>('usb');
  const [connectingSlot, setConnectingSlot] = useState<string | null>(null);

  // Device preview state
  const [previewDeviceId, setPreviewDeviceId] = useState<string | null>(null);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [previewResolution, setPreviewResolution] = useState('');
  const [previewFps, setPreviewFps] = useState(0);
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  // Device capabilities
  const [deviceCapabilities, setDeviceCapabilities] = useState<Record<string, { resolutions: string[]; maxFps: number }>>({});

  // RTMP state
  const RTMP_INGEST_URL = import.meta.env.VITE_RTMP_INGEST_URL || 'rtmp://139.162.128.115:1935/live';
  const [rtmpUrl] = useState(RTMP_INGEST_URL);
  const [rtmpStreamKey] = useState(() => generateStreamKey());
  const [showStreamKey, setShowStreamKey] = useState(false);
  const [rtmpConnected, setRtmpConnected] = useState(false);
  const [rtmpChecking, setRtmpChecking] = useState(false);
  const [rtmpInfo, setRtmpInfo] = useState<Record<string, any> | null>(null);
  const rtmpPollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Local Network Camera (LAN WebRTC) state
  const [lanSessionId, setLanSessionId] = useState<string | null>(null);
  const [lanActive, setLanActive] = useState(false);
  const [lanReady, setLanReady] = useState(false);
  const [lanConnected, setLanConnected] = useState(false);
  const [lanResolution, setLanResolution] = useState('');
  const lanPcRef = useRef<RTCPeerConnection | null>(null);
  const lanChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lanSlotIdRef = useRef('');

  // Custom RTMP fields
  const [customRtmpUrl, setCustomRtmpUrl] = useState('');
  const [customRtmpKey, setCustomRtmpKey] = useState('');
  const [showCustomRtmp, setShowCustomRtmp] = useState(false);

  const phoneCameraUrl = lanSessionId ? `${getSiteOrigin()}/camera/${lanSessionId}` : '';

  useEffect(() => {
    let active = true;
    void supabase.functions.invoke('rtmp-verify', { body: { action: 'register', stream_key: rtmpStreamKey } }).then(({ error }) => {
      if (active && error) toast({ title: 'RTMP key registration failed', description: error.message, variant: 'destructive' });
    });
    return () => { active = false; };
  }, [rtmpStreamKey]);

  // Auto-detect devices on mount
  useEffect(() => {
    handleScanDevices();
    return () => {
      if (rtmpPollingRef.current) clearInterval(rtmpPollingRef.current);
      stopPreview();
      // LAN cleanup
      if (lanChannelRef.current) supabase.removeChannel(lanChannelRef.current);
      if (lanPcRef.current) lanPcRef.current.close();
    };
  }, []);

  // Listen for device changes (USB plug/unplug)
  useEffect(() => {
    const handleDeviceChange = () => {
      handleScanDevices();
      toast({ title: 'Device Change Detected', description: 'Rescanning connected cameras and audio devices...' });
    };
    navigator.mediaDevices?.addEventListener('devicechange', handleDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener('devicechange', handleDeviceChange);
    };
  }, []);

  const handleScanDevices = useCallback(async () => {
    setIsScanning(true);
    try {
      const [videoDevs, audioDevs] = await Promise.all([
        detectAllVideoDevices(),
        detectAllAudioDevices(),
      ]);
      setDetectedDevices(videoDevs);
      setAudioDevices(audioDevs);
      if (audioDevs.length > 0 && !selectedAudioDevice) {
        setSelectedAudioDevice(audioDevs[0].deviceId);
      }

      // Probe capabilities for each device
      const caps: Record<string, { resolutions: string[]; maxFps: number }> = {};
      for (const dev of videoDevs) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: dev.deviceId }, width: { ideal: 3840 }, height: { ideal: 2160 } }
          });
          const track = stream.getVideoTracks()[0];
          if (track) {
            const settings = track.getSettings();
            const capObj = track.getCapabilities?.() as any;
            const resolutions: string[] = [];
            if (settings.width && settings.height) {
              resolutions.push(`${settings.width}x${settings.height}`);
            }
            // Add common resolutions if device supports them
            if (capObj?.width?.max >= 3840) resolutions.push('4K (3840x2160)');
            if (capObj?.width?.max >= 1920 && !resolutions.includes('1920x1080')) resolutions.push('1080p (1920x1080)');
            if (capObj?.width?.max >= 1280 && !resolutions.includes('1280x720')) resolutions.push('720p (1280x720)');

            caps[dev.deviceId] = {
              resolutions: resolutions.length > 0 ? resolutions : ['Unknown'],
              maxFps: capObj?.frameRate?.max || settings.frameRate || 30,
            };
          }
          stream.getTracks().forEach(t => t.stop());
        } catch {
          caps[dev.deviceId] = { resolutions: ['Unknown'], maxFps: 30 };
        }
      }
      setDeviceCapabilities(caps);
    } catch (err: any) {
      toast({ title: 'Scan Failed', description: err.message || 'Could not detect devices', variant: 'destructive' });
    } finally {
      setIsScanning(false);
    }
  }, [selectedAudioDevice]);

  // ─── Device Preview ───
  const startPreview = async (deviceId: string) => {
    stopPreview();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: deviceId }, width: { ideal: 640 }, height: { ideal: 360 } },
        audio: false,
      });
      setPreviewDeviceId(deviceId);
      setPreviewStream(stream);

      const track = stream.getVideoTracks()[0];
      if (track) {
        const settings = track.getSettings();
        setPreviewResolution(`${settings.width || '?'}x${settings.height || '?'}`);
        setPreviewFps(settings.frameRate || 0);
      }

      // Attach to video element
      setTimeout(() => {
        if (previewVideoRef.current) {
          previewVideoRef.current.srcObject = stream;
          previewVideoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch (err: any) {
      toast({ title: 'Preview Failed', description: err.message, variant: 'destructive' });
    }
  };

  const stopPreview = () => {
    if (previewStream) {
      previewStream.getTracks().forEach(t => t.stop());
    }
    setPreviewStream(null);
    setPreviewDeviceId(null);
    setPreviewResolution('');
    setPreviewFps(0);
  };

  const handleConnectDevice = async (device: DetectedDevice) => {
    if (!cameraManagerRef.current || !isStreaming) return;

    const usedSlots = cameraSources.map(s => s.id);
    let slotId = '';
    for (let i = 2; i <= 6; i++) {
      if (!usedSlots.includes(`slot-${i}`)) { slotId = `slot-${i}`; break; }
    }
    if (!slotId) {
      toast({ title: 'No Slots Available', description: 'Maximum 6 camera sources. Disconnect one first.', variant: 'destructive' });
      return;
    }

    // Stop preview if it's for this device
    if (previewDeviceId === device.deviceId) stopPreview();

    setConnectingSlot(device.deviceId);
    try {
      await cameraManagerRef.current.connectUSBCamera(slotId, device.deviceId, selectedAudioDevice || undefined);
      toast({ title: 'Camera Connected', description: `${device.label} connected to ${slotId}` });
    } catch (err: any) {
      toast({ title: 'Connection Failed', description: err.message, variant: 'destructive' });
    } finally {
      setConnectingSlot(null);
    }
  };

  // ─── Hot-Swap: Replace active camera with a different device ───
  const handleHotSwap = async (device: DetectedDevice) => {
    if (!cameraManagerRef.current || !isStreaming || !activeSourceId) return;

    if (previewDeviceId === device.deviceId) stopPreview();

    setConnectingSlot(device.deviceId);
    try {
      // Disconnect current active source
      const currentSource = cameraSources.find(s => s.id === activeSourceId);
      if (currentSource) {
        cameraManagerRef.current.disconnectSource(activeSourceId);
      }

      // Connect new device to the same slot
      await cameraManagerRef.current.connectUSBCamera(activeSourceId, device.deviceId, selectedAudioDevice || undefined);
      
      // Switch to it
      cameraManagerRef.current.switchToSource(activeSourceId);

      toast({ title: 'Camera Hot-Swapped', description: `Switched live feed to ${device.label}` });
    } catch (err: any) {
      toast({ title: 'Hot-Swap Failed', description: err.message, variant: 'destructive' });
    } finally {
      setConnectingSlot(null);
    }
  };

  const handleSwitchToDevice = (slotId: string) => {
    switchCamera(slotId);
  };

  // ─── Local Network (LAN WebRTC) Camera ───
  const startLocalNetworkSession = useCallback(async () => {
    // Clean up previous session if any
    if (lanChannelRef.current) { supabase.removeChannel(lanChannelRef.current); lanChannelRef.current = null; }
    if (lanPcRef.current) { lanPcRef.current.close(); lanPcRef.current = null; }
    setLanReady(false);
    setLanConnected(false);
    setLanResolution('');

    // Allocate a slot
    const usedSlots = cameraSources.map(s => s.id);
    let slotId = '';
    for (let i = 2; i <= 6; i++) {
      if (!usedSlots.includes(`slot-${i}`)) { slotId = `slot-${i}`; break; }
    }
    if (!slotId) {
      toast({ title: 'No Slots Available', description: 'Maximum 6 sources. Disconnect one first.', variant: 'destructive' });
      return;
    }
    lanSlotIdRef.current = slotId;

    const sessionId = crypto.randomUUID ? crypto.randomUUID() : (Math.random().toString(36).slice(2) + Date.now().toString(36));
    setLanSessionId(sessionId);
    setLanActive(true);

    // Register placeholder source
    if (cameraManagerRef.current) {
      cameraManagerRef.current.registerLocalNetworkSource(slotId, sessionId);
    }

    // Broadcaster acts as the WebRTC receiver
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });
    lanPcRef.current = pc;
    const pendingIceCandidates: RTCIceCandidateInit[] = [];

    pc.onicecandidate = ({ candidate }) => {
      if (candidate && lanChannelRef.current) {
        lanChannelRef.current.send({
          type: 'broadcast',
          event: 'ice-candidate',
          payload: { candidate: candidate.toJSON(), from: 'broadcaster' },
        });
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams[0] || new MediaStream([event.track]);
      const vTrack = stream.getVideoTracks()[0];
      if (vTrack) {
        const s = vTrack.getSettings();
        setLanResolution(`${s.width || '?'}x${s.height || '?'}`);
      }
      setLanConnected(true);
      if (cameraManagerRef.current) {
        cameraManagerRef.current.updateLocalNetworkStatus(slotId, true, stream, {
          resolution: vTrack ? `${vTrack.getSettings().width || '?'}x${vTrack.getSettings().height || '?'}` : undefined,
        });
      }
      toast({ title: 'Local Camera Connected', description: 'Camera connected over local network.' });
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        setLanConnected(false);
        setLanActive(false);
        toast({ title: 'Local Camera Disconnected', variant: 'destructive' });
      }
    };

    // Supabase Realtime for signaling
    const channel = supabase.channel(`lan-camera-${sessionId}`, {
      config: { broadcast: { self: false } },
    });
    lanChannelRef.current = channel;

    channel
      .on('broadcast', { event: 'offer' }, async ({ payload }) => {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          for (const candidate of pendingIceCandidates.splice(0)) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          channel.send({ type: 'broadcast', event: 'answer', payload: { sdp: pc.localDescription } });
        } catch (err: unknown) {
          toast({
            title: 'LAN Connection Error',
            description: err instanceof Error ? err.message : String(err),
            variant: 'destructive',
          });
        }
      })
      .on('broadcast', { event: 'ice-candidate' }, async ({ payload }) => {
        if (payload.from === 'broadcaster') return;
        if (!payload.candidate) return;
        try {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } else {
            pendingIceCandidates.push(payload.candidate);
          }
        } catch (err: unknown) {
          toast({
            title: 'LAN ICE Candidate Error',
            description: err instanceof Error ? err.message : String(err),
            variant: 'destructive',
          });
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setLanReady(true);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setLanReady(false);
          toast({
            title: 'Camera Signaling Unavailable',
            description: `Could not establish the camera connection channel (${status}).`,
            variant: 'destructive',
          });
        }
      });
  }, [cameraSources, cameraManagerRef]);

  useEffect(() => {
    if (expandPhoneCameraRequest <= 0) return;

    setExpandedSection('lan');
    if (!lanSessionId && !lanActive) {
      void startLocalNetworkSession();
    }
  }, [expandPhoneCameraRequest, lanActive, lanSessionId, startLocalNetworkSession]);

  const stopLocalNetworkSession = useCallback(() => {
    if (lanChannelRef.current) { supabase.removeChannel(lanChannelRef.current); lanChannelRef.current = null; }
    if (lanPcRef.current) { lanPcRef.current.close(); lanPcRef.current = null; }
    if (lanSlotIdRef.current && cameraManagerRef.current) {
      cameraManagerRef.current.disconnectSource(lanSlotIdRef.current);
      lanSlotIdRef.current = '';
    }
    setLanActive(false);
    setLanReady(false);
    setLanConnected(false);
    setLanSessionId(null);
    setLanResolution('');
  }, [cameraManagerRef]);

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

      if (cameraManagerRef.current) {
        const usedSlots = cameraSources.map(s => s.id);
        let slotId = '';
        for (let i = 2; i <= 6; i++) {
          if (!usedSlots.includes(`slot-${i}`)) { slotId = `slot-${i}`; break; }
        }
        if (slotId) {
          cameraManagerRef.current.registerRTMPSource(slotId, rtmpStreamKey, rtmpUrl);
          cameraManagerRef.current.updateRTMPStatus(slotId, true, {
            bitrate: rtmpRecord.bitrate,
            resolution: rtmpRecord.resolution,
            codec: rtmpRecord.video_codec,
          });
        }
      }

      setRtmpInfo(rtmpRecord);

      toast({
        title: 'RTMP Connected',
        description:
          'Live camera stream detected successfully.',
      });

      if (rtmpPollingRef.current) clearInterval(rtmpPollingRef.current);
      rtmpPollingRef.current = setInterval(async () => {
        try {
          const currentRecord = await getRtmpStatus(rtmpStreamKey);
          if (currentRecord.connected) {
            setRtmpInfo(currentRecord);
            if (cameraManagerRef.current) {
              const usedSlots = cameraSources.map(s => s.id);
              let slotId = '';
              for (let i = 2; i <= 6; i++) {
                if (!usedSlots.includes(`slot-${i}`)) { slotId = `slot-${i}`; break; }
              }
              if (slotId) {
                cameraManagerRef.current.updateRTMPStatus(slotId, true, {
                  bitrate: currentRecord.bitrate,
                  resolution: currentRecord.resolution,
                  codec: currentRecord.video_codec,
                });
              }
            }
          } else {
            setRtmpConnected(false);
            if (rtmpPollingRef.current) { clearInterval(rtmpPollingRef.current); rtmpPollingRef.current = null; }
            toast({ title: 'RTMP Disconnected', description: 'Encoder has disconnected.', variant: 'destructive' });
          }
        } catch {}
      }, 10000);
    } catch (err: any) {
      setRtmpConnected(false);
      toast({ title: 'Verification Failed', description: err.message, variant: 'destructive' });
    } finally {
      setRtmpChecking(false);
    }
  }, [rtmpStreamKey, cameraSources, cameraManagerRef, rtmpUrl]);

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

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'webcam': return <Monitor className="w-4 h-4" />;
      case 'usb-camera': return <Usb className="w-4 h-4" />;
      case 'capture-card': return <HardDrive className="w-4 h-4" />;
      case 'phone': return <Smartphone className="w-4 h-4" />;
      case 'virtual': return <Video className="w-4 h-4" />;
      default: return <Camera className="w-4 h-4" />;
    }
  };

  const getCategoryLabel = (category: string) => {
    switch (category) {
      case 'webcam': return 'Webcam';
      case 'usb-camera': return 'USB Camera';
      case 'capture-card': return 'Capture Card';
      case 'phone': return 'Phone (USB)';
      case 'virtual': return 'Virtual Camera';
      default: return 'Camera';
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'webcam': return 'text-blue-400 bg-blue-500/15 border-blue-500/25';
      case 'usb-camera': return 'text-cyan-400 bg-cyan-500/15 border-cyan-500/25';
      case 'capture-card': return 'text-purple-400 bg-purple-500/15 border-purple-500/25';
      case 'phone': return 'text-green-400 bg-green-500/15 border-green-500/25';
      case 'virtual': return 'text-amber-400 bg-amber-500/15 border-amber-500/25';
      default: return 'text-gray-400 bg-gray-500/15 border-gray-500/25';
    }
  };

  const isDeviceConnected = (deviceId: string) => {
    return cameraSources.some(s => s.deviceId === deviceId && s.status === 'connected');
  };

  const connectedCount = cameraSources.filter(s => s.status === 'connected').length;
  const externalDevices = detectedDevices.filter(d => d.isExternal || d.isCapture);
  const webcamDevices = detectedDevices.filter(d => !d.isExternal && !d.isCapture && !d.isMobile && d.category !== 'virtual');
  const phoneDevices = detectedDevices.filter(d => d.isMobile);
  const virtualDevices = detectedDevices.filter(d => d.category === 'virtual');

  // Render a device row with preview, capabilities, and actions
  const renderDeviceRow = (device: DetectedDevice) => {
    const connected = isDeviceConnected(device.deviceId);
    const connecting = connectingSlot === device.deviceId;
    const isPreviewing = previewDeviceId === device.deviceId;
    const caps = deviceCapabilities[device.deviceId];

    return (
      <div key={device.deviceId} className={`rounded-xl border transition-all ${
        connected ? 'bg-emerald-500/5 border-emerald-500/25' : 'bg-gray-800/20 border-gray-700/40 hover:border-gray-600'
      }`}>
        <div className="flex items-center gap-3 p-2.5">
          {/* Device icon */}
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${getCategoryColor(device.category)}`}>
            {getCategoryIcon(device.category)}
          </div>

          {/* Device info */}
          <div className="flex-1 min-w-0">
            <div className="text-xs font-medium text-white truncate">{device.label}</div>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border ${getCategoryColor(device.category)}`}>
                {getCategoryLabel(device.category)}
              </span>
              {caps && (
                <>
                  <span className="text-[9px] text-gray-500">{caps.resolutions[0]}</span>
                  <span className="text-[9px] text-gray-500">{Math.round(caps.maxFps)}fps</span>
                </>
              )}
              {connected && (
                <span className="flex items-center gap-1 text-[9px] text-emerald-400">
                  <CheckCircle2 className="w-2.5 h-2.5" /> Connected
                </span>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {/* Preview button */}
            {!connected && (
              <button
                onClick={() => isPreviewing ? stopPreview() : startPreview(device.deviceId)}
                className={`p-1.5 rounded-lg border text-[10px] transition-all ${
                  isPreviewing
                    ? 'bg-cyan-500/15 border-cyan-500/25 text-cyan-400'
                    : 'bg-gray-800/50 border-gray-700/50 text-gray-400 hover:text-white hover:border-gray-600'
                }`}
                title={isPreviewing ? 'Stop Preview' : 'Preview'}
              >
                {isPreviewing ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              </button>
            )}

            {!connected ? (
              <>
                {/* Connect to new slot */}
                <button
                  onClick={() => handleConnectDevice(device)}
                  disabled={connecting || !isStreaming}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-[10px] font-semibold hover:bg-cyan-500/20 transition-all disabled:opacity-40"
                >
                  {connecting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                  {connecting ? '...' : 'Connect'}
                </button>
                {/* Hot-swap: replace current live camera */}
                {isStreaming && activeSourceId && (
                  <button
                    onClick={() => handleHotSwap(device)}
                    disabled={connecting}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-400 text-[10px] font-semibold hover:bg-amber-500/20 transition-all disabled:opacity-40"
                    title="Hot-swap: Replace current live camera"
                  >
                    <SwitchCamera className="w-3 h-3" />
                    Swap
                  </button>
                )}
              </>
            ) : (
              <button
                onClick={() => {
                  const source = cameraSources.find(s => s.deviceId === device.deviceId);
                  if (source) handleSwitchToDevice(source.id);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[10px] font-semibold hover:bg-emerald-500/20 transition-all"
              >
                Switch Live
              </button>
            )}
          </div>
        </div>

        {/* Live Preview */}
        {isPreviewing && previewStream && (
          <div className="px-2.5 pb-2.5">
            <div className="relative rounded-lg overflow-hidden bg-black aspect-video">
              <video
                ref={previewVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-1 left-1 flex items-center gap-1">
                <span className="px-1.5 py-0.5 rounded bg-black/70 text-[9px] text-white font-mono">
                  {previewResolution}
                </span>
                {previewFps > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-black/70 text-[9px] text-white font-mono">
                    {Math.round(previewFps)}fps
                  </span>
                )}
              </div>
              <div className="absolute top-1 right-1">
                <span className="px-1.5 py-0.5 rounded bg-cyan-500/80 text-[9px] text-white font-bold">PREVIEW</span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/20 flex items-center justify-center">
            <Usb className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Device Manager</h3>
            <p className="text-[10px] text-gray-500">
              {detectedDevices.length} device{detectedDevices.length !== 1 ? 's' : ''} detected · {connectedCount} connected
            </p>
          </div>
        </div>
        <button
          onClick={handleScanDevices}
          disabled={isScanning}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-800/50 border border-gray-700/50 text-gray-400 text-xs font-medium hover:text-white hover:bg-gray-800 transition-all disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          {isScanning ? 'Scanning...' : 'Scan Devices'}
        </button>
      </div>

      {/* ═══ Active Camera Sources (Connected) ═══ */}
      {cameraSources.length > 0 && (
        <div className="space-y-2">
          <div className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Active Sources</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {cameraSources.map((source) => (
              <div key={source.id} className="relative">
                <button
                  onClick={() => handleSwitchToDevice(source.id)}
                  className={`w-full relative p-2.5 rounded-xl border transition-all ${
                    activeSourceId === source.id
                      ? 'bg-cyan-500/10 border-cyan-500/40 ring-1 ring-cyan-500/20'
                      : source.status === 'connected'
                        ? 'bg-gray-900/50 border-emerald-500/30 hover:border-emerald-500/50'
                        : source.status === 'connecting'
                          ? 'bg-gray-900/50 border-amber-500/30'
                          : 'bg-gray-900/50 border-gray-800/50 hover:border-gray-700'
                  }`}
                >
                  <div className="aspect-video rounded-lg bg-gray-800/50 mb-1.5 flex items-center justify-center relative overflow-hidden">
                    <div className={`${
                      source.status === 'connected' ? 'text-emerald-400' :
                      source.status === 'connecting' ? 'text-amber-400' :
                      source.status === 'error' ? 'text-red-400' : 'text-gray-600'
                    }`}>
                      {source.type === 'rtmp' ? <Server className="w-4 h-4" /> :
                       source.type === 'usb' || source.type === 'external' ? <Usb className="w-4 h-4" /> :
                       source.type === 'phone' ? <Smartphone className="w-4 h-4" /> :
                       source.type === 'screen' ? <ScreenShare className="w-4 h-4" /> :
                       <Monitor className="w-4 h-4" />}
                    </div>
                    {source.status === 'connecting' && (
                      <div className="absolute inset-0 flex items-center justify-center bg-gray-900/60">
                        <Loader2 className="w-3 h-3 text-amber-400 animate-spin" />
                      </div>
                    )}
                    {source.status === 'connected' && activeSourceId !== source.id && (
                      <div className="absolute bottom-0.5 right-0.5 w-1.5 h-1.5 bg-emerald-400 rounded-full" />
                    )}
                  </div>
                  <div className="text-[10px] font-medium text-center truncate text-gray-300">{source.label}</div>
                  <div className="text-[9px] text-center text-gray-600 capitalize">{source.type}</div>
                  {activeSourceId === source.id && (
                    <div className="absolute top-1 right-1 px-1 py-0.5 rounded bg-cyan-500 text-[8px] font-bold text-white">LIVE</div>
                  )}
                </button>
                {source.status === 'connected' && activeSourceId !== source.id && (
                  <button
                    onClick={(e) => { e.stopPropagation(); disconnectCameraSource(source.id); }}
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-gray-800 border border-gray-700 flex items-center justify-center text-gray-500 hover:text-red-400 hover:border-red-500/50 transition-colors"
                    title="Disconnect"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══ USB / Direct Devices Section ═══ */}
      <div className="rounded-xl border border-gray-800/50 overflow-hidden">
        <button
          onClick={() => setExpandedSection(expandedSection === 'usb' ? null : 'usb')}
          className="w-full flex items-center justify-between p-3 bg-gray-900/50 hover:bg-gray-900/80 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Usb className="w-4 h-4 text-cyan-400" />
            <span className="text-sm font-semibold text-white">USB / Direct Cameras</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-500/15 text-cyan-400">
              {detectedDevices.length}
            </span>
          </div>
          {expandedSection === 'usb' ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
        </button>

        {expandedSection === 'usb' && (
          <div className="p-3 space-y-3 border-t border-gray-800/30">
            {isScanning && detectedDevices.length === 0 ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="w-5 h-5 text-cyan-400 animate-spin mr-2" />
                <span className="text-sm text-gray-400">Scanning for devices...</span>
              </div>
            ) : detectedDevices.length === 0 ? (
              <div className="text-center py-6">
                <WifiOff className="w-8 h-8 text-gray-600 mx-auto mb-2" />
                <p className="text-sm text-gray-400">No cameras detected</p>
                <p className="text-xs text-gray-600 mt-1">Connect a camera via USB and click "Scan Devices"</p>
              </div>
            ) : (
              <>
                {/* Audio device selector */}
                {audioDevices.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" />
                    <span className="text-[10px] text-gray-500 flex-shrink-0">Audio Input:</span>
                    <select
                      value={selectedAudioDevice}
                      onChange={(e) => setSelectedAudioDevice(e.target.value)}
                      className="flex-1 px-2 py-1.5 rounded-lg bg-gray-800/50 border border-gray-700/50 text-white text-[11px] focus:outline-none focus:border-cyan-500/50 truncate"
                    >
                      {audioDevices.map(d => (
                        <option key={d.deviceId} value={d.deviceId}>{d.label}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* External / Capture Card Devices */}
                {externalDevices.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-semibold text-purple-400 uppercase tracking-wider flex items-center gap-1.5">
                      <HardDrive className="w-3 h-3" /> External / Capture Cards ({externalDevices.length})
                    </div>
                    {externalDevices.map(device => renderDeviceRow(device))}
                  </div>
                )}

                {/* Webcam Devices */}
                {webcamDevices.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-semibold text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Monitor className="w-3 h-3" /> Webcams ({webcamDevices.length})
                    </div>
                    {webcamDevices.map(device => renderDeviceRow(device))}
                  </div>
                )}

                {/* Phone via USB Devices */}
                {phoneDevices.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-semibold text-green-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Smartphone className="w-3 h-3" /> Phone Cameras via USB ({phoneDevices.length})
                    </div>
                    {phoneDevices.map(device => renderDeviceRow(device))}
                  </div>
                )}

                {/* Virtual Cameras */}
                {virtualDevices.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Video className="w-3 h-3" /> Virtual Cameras ({virtualDevices.length})
                    </div>
                    {virtualDevices.map(device => renderDeviceRow(device))}
                  </div>
                )}

                {!isStreaming && detectedDevices.length > 0 && (
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/5 border border-amber-500/15">
                    <Info className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                    <span className="text-[10px] text-amber-400/80">Start a live stream first to connect additional camera sources. You can preview devices now.</span>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* ═══ Local Network Camera (LAN WebRTC) Section ═══ */}
      <div className="rounded-xl border border-gray-800/50 overflow-hidden">
        <button
          onClick={() => setExpandedSection(expandedSection === 'lan' ? null : 'lan')}
          className="w-full flex items-center justify-between p-3 bg-gray-900/50 hover:bg-gray-900/80 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Wifi className="w-4 h-4 text-cyan-400" />
            <span className="text-sm font-semibold text-white">Local Network Camera</span>
            {lanConnected && <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />}
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-cyan-500/15 text-cyan-400 border border-cyan-500/20">LAN</span>
          </div>
          {expandedSection === 'lan' ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
        </button>

        {expandedSection === 'lan' && (
          <div className="p-3 space-y-3 border-t border-gray-800/30">
            <p className="text-[11px] text-gray-400">
              Send a phone or tablet camera to this live stream over <span className="text-cyan-400 font-semibold">Wi-Fi using WebRTC</span>. Both devices should be on the same Wi-Fi network.
            </p>

            {!lanActive ? (
              <button
                onClick={startLocalNetworkSession}
                disabled={!isStreaming}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all disabled:opacity-50"
              >
                <Wifi className="w-3.5 h-3.5" />
                Start Local Camera Session
              </button>
            ) : lanConnected ? (
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                <div className="flex-1">
                  <div className="text-xs font-semibold text-emerald-400">Local Camera Connected</div>
                  <div className="text-[10px] text-emerald-400/70">
                    P2P stream active over local network{lanResolution ? ` · ${lanResolution}` : ''}
                  </div>
                </div>
                <button
                  onClick={stopLocalNetworkSession}
                  className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors"
                  title="Disconnect"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Waiting indicator */}
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-cyan-500/5 border border-cyan-500/20">
                  <Loader2 className="w-4 h-4 text-cyan-400 animate-spin flex-shrink-0" />
                  <div className="flex-1">
                    <div className="text-xs font-semibold text-cyan-400">
                      {lanReady ? 'Waiting for camera to connect...' : 'Preparing camera connection...'}
                    </div>
                    <div className="text-[10px] text-cyan-400/60">
                      {lanReady ? 'Open the URL below on the phone' : 'The phone link will appear when signaling is ready'}
                    </div>
                  </div>
                  <button
                    onClick={stopLocalNetworkSession}
                    className="p-1.5 rounded-lg bg-gray-800 text-gray-400 hover:text-red-400 transition-colors"
                    title="Cancel"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>

                {/* Camera URL */}
                {lanSessionId && lanReady && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-[10px] text-gray-500">Scan QR code or open the URL on the camera device</label>
                      <button
                        onClick={() => copyToClipboard(phoneCameraUrl, 'Camera URL')}
                        className="p-1.5 rounded-lg bg-gray-800 border border-gray-700/50 text-gray-400 hover:text-cyan-400 transition-colors flex-shrink-0"
                        title="Copy camera URL"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="flex items-center gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3">
                      <div className="rounded-xl bg-white p-2 shadow-lg shadow-cyan-500/10">
                        <img
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(phoneCameraUrl)}`}
                          alt="Phone camera connection QR code"
                          className="block w-[120px] h-[120px]"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-cyan-400 mb-1">Phone camera</div>
                        <div className="font-mono text-[11px] text-cyan-400 break-all bg-gray-900/60 border border-gray-700/40 rounded-lg px-2 py-2">
                          {phoneCameraUrl}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* How to use */}
                <div className="p-2.5 rounded-lg bg-cyan-500/5 border border-cyan-500/15">
                  <div className="text-[10px] font-semibold text-cyan-400 mb-1.5">How to connect</div>
                  <ol className="text-[10px] text-gray-400 space-y-1 list-decimal list-inside">
                    <li>Make sure the camera device is on the <strong className="text-white">same Wi-Fi</strong> as this computer</li>
                    <li>When the connection is ready, copy the URL and open it on the phone</li>
                    <li>Allow camera and microphone permissions</li>
                    <li>The feed will appear here automatically</li>
                  </ol>
                  <p className="text-[10px] text-gray-500 mt-2">
                    The phone page needs HTTPS for camera access. Bluetooth may help pair devices, but cannot carry live video; use Wi-Fi or connect the phone by USB as a camera.
                  </p>
                </div>
              </div>
            )}

            {!isStreaming && !lanActive && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/5 border border-amber-500/15">
                <Info className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                <span className="text-[10px] text-amber-400/80">Start a live stream first to connect additional camera sources.</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ═══ Remote Camera (RTMP) Section ═══ */}
      <div className="rounded-xl border border-gray-800/50 overflow-hidden">
        <button
          onClick={() => setExpandedSection(expandedSection === 'rtmp' ? null : 'rtmp')}
          className="w-full flex items-center justify-between p-3 bg-gray-900/50 hover:bg-gray-900/80 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Server className="w-4 h-4 text-purple-400" />
            <span className="text-sm font-semibold text-white">Remote Camera (RTMP)</span>
            {rtmpConnected && <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />}
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-purple-500/15 text-purple-400 border border-purple-500/20">PRO</span>
          </div>
          {expandedSection === 'rtmp' ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
        </button>

        {expandedSection === 'rtmp' && (
          <div className="p-3 space-y-3 border-t border-gray-800/30">
            <p className="text-[11px] text-gray-400">
              Stream from OBS Studio, vMix, Wirecast, or any RTMP-compatible encoder, IP camera, or remote camera.
            </p>

            {/* Server URL */}
            <div>
              <label className="block text-[10px] text-gray-500 mb-1">RTMP Server URL</label>
              <div className="flex items-center gap-1.5">
                <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-800/50 border border-gray-700/50 font-mono text-[11px] text-cyan-400 overflow-x-auto">
                  <Globe className="w-3 h-3 text-gray-500 flex-shrink-0" />
                  <span className="whitespace-nowrap">{rtmpUrl}</span>
                </div>
                <button onClick={() => copyToClipboard(rtmpUrl, 'Server URL')}
                  className="p-2 rounded-lg bg-gray-800 border border-gray-700/50 text-gray-400 hover:text-cyan-400 transition-colors flex-shrink-0">
                  <Copy className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Stream Key */}
            <div>
              <label className="block text-[10px] text-gray-500 mb-1">Stream Key</label>
              <div className="flex items-center gap-1.5">
                <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-800/50 border border-gray-700/50 font-mono text-[11px] overflow-x-auto">
                  <Key className="w-3 h-3 text-gray-500 flex-shrink-0" />
                  <span className={`whitespace-nowrap ${showStreamKey ? 'text-purple-400' : 'text-gray-600'}`}>
                    {showStreamKey ? rtmpStreamKey : rtmpStreamKey.replace(/./g, '\u2022')}
                  </span>
                  <button onClick={() => setShowStreamKey(!showStreamKey)} className="ml-auto text-gray-500 hover:text-gray-300 transition-colors flex-shrink-0">
                    {showStreamKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                </div>
                <button onClick={() => copyToClipboard(rtmpStreamKey, 'Stream Key')}
                  className="p-2 rounded-lg bg-gray-800 border border-gray-700/50 text-gray-400 hover:text-purple-400 transition-colors flex-shrink-0">
                  <Copy className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Custom RTMP URL toggle */}
            <div>
              <button
                onClick={() => setShowCustomRtmp(!showCustomRtmp)}
                className="flex items-center gap-1.5 text-[10px] text-gray-500 hover:text-gray-300 transition-colors"
              >
                <Settings className="w-3 h-3" />
                {showCustomRtmp ? 'Hide' : 'Use'} Custom RTMP URL
                <ChevronDown className={`w-3 h-3 transition-transform ${showCustomRtmp ? 'rotate-180' : ''}`} />
              </button>
              {showCustomRtmp && (
                <div className="mt-2 space-y-2 p-2.5 rounded-lg bg-gray-800/20 border border-gray-700/30">
                  <div>
                    <label className="block text-[9px] text-gray-500 mb-1">Custom Server URL</label>
                    <input
                      type="text"
                      value={customRtmpUrl}
                      onChange={(e) => setCustomRtmpUrl(e.target.value)}
                      placeholder="rtmp://your-server.com/live"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-gray-800/50 border border-gray-700/50 text-white text-[11px] font-mono placeholder-gray-600 focus:outline-none focus:border-purple-500/50"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] text-gray-500 mb-1">Custom Stream Key</label>
                    <input
                      type="text"
                      value={customRtmpKey}
                      onChange={(e) => setCustomRtmpKey(e.target.value)}
                      placeholder="your-stream-key"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-gray-800/50 border border-gray-700/50 text-white text-[11px] font-mono placeholder-gray-600 focus:outline-none focus:border-purple-500/50"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Verify Button / Status */}
            {rtmpConnected ? (
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                <div className="flex-1">
                  <div className="text-xs font-semibold text-emerald-400">RTMP Connected</div>
                  <div className="text-[10px] text-emerald-400/70">
                    {rtmpInfo?.encoder_name ? `Encoder: ${rtmpInfo.encoder_name}` : 'Encoder is connected and sending data'}
                    {rtmpInfo?.resolution && ` · ${rtmpInfo.resolution}`}
                    {rtmpInfo?.video_codec && ` · ${rtmpInfo.video_codec}`}
                    {rtmpInfo?.bitrate && ` · ${Math.round(rtmpInfo.bitrate / 1000)}kbps`}
                  </div>
                </div>
                <button
                  onClick={handleCheckRtmpConnection}
                  className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                  title="Re-check connection"
                >
                  <RefreshCw className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                onClick={handleCheckRtmpConnection}
                disabled={rtmpChecking}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 text-white text-xs font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all disabled:opacity-60"
              >
                {rtmpChecking ? (
                  <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking RTMP Ingest...</>
                ) : (
                  <><Signal className="w-3.5 h-3.5" /> Verify RTMP Connection</>
                )}
              </button>
            )}

            {/* Recommended Settings */}
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: 'Resolution', value: '1920x1080' },
                { label: 'Bitrate', value: '4500-6000 Kbps' },
                { label: 'Keyframe', value: '2 seconds' },
              ].map(s => (
                <div key={s.label} className="p-2 rounded-lg bg-gray-800/30 border border-gray-700/30 text-center">
                  <div className="text-[9px] text-gray-500">{s.label}</div>
                  <div className="text-[10px] font-semibold text-white">{s.value}</div>
                </div>
              ))}
            </div>

            {/* Encoder Quick Setup */}
            <div className="p-2.5 rounded-lg bg-purple-500/5 border border-purple-500/15">
              <div className="text-[10px] font-semibold text-purple-400 mb-1.5">Quick Setup Guide</div>
              <ol className="text-[10px] text-gray-400 space-y-1 list-decimal list-inside">
                <li>Open your encoder (OBS, vMix, etc.)</li>
                <li>Go to Settings → Stream</li>
                <li>Set Service to "Custom" and paste the Server URL</li>
                <li>Paste the Stream Key</li>
                <li>Click "Start Streaming" in your encoder</li>
                <li>Click "Verify RTMP Connection" above</li>
              </ol>
            </div>

            {/* Supported Encoders */}
            <div className="flex flex-wrap gap-1">
              {['OBS Studio', 'vMix', 'Wirecast', 'Streamlabs', 'XSplit', 'IP Camera', 'FFmpeg', 'Larix'].map(enc => (
                <span key={enc} className="px-2 py-0.5 rounded-md bg-gray-800/40 text-[9px] text-gray-500">{enc}</span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Supported Hardware */}
      <div className="p-2.5 rounded-xl bg-gray-800/20 border border-gray-800/40">
        <div className="flex items-center gap-2 mb-2">
          <Shield className="w-3 h-3 text-gray-500" />
          <span className="text-[9px] font-semibold text-gray-500 uppercase tracking-wider">Supported Hardware</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {['Elgato Cam Link 4K', 'AVerMedia', 'Blackmagic', 'GoPro (USB)', 'Veo Cam 2', 'Magewell', 'Sony Alpha', 'Canon EOS', 'DroidCam', 'Iriun Webcam', 'OBS Virtual', 'Phone via USB', 'ATEM Mini', 'Insta360'].map(d => (
            <span key={d} className="px-1.5 py-0.5 rounded-md bg-gray-800/40 text-[9px] text-gray-500">{d}</span>
          ))}
        </div>
      </div>
    </div>
  );
};

export default DevicePickerPanel;
