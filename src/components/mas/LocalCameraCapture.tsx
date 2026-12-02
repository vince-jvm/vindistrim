import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Camera, Wifi, CheckCircle2, XCircle, Loader2, RotateCcw, Mic, MicOff, SwitchCamera } from 'lucide-react';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

type CaptureStatus = 'idle' | 'requesting-permission' | 'connecting' | 'connected' | 'error' | 'disconnected';

const LocalCameraCapture: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [status, setStatus] = useState<CaptureStatus>('idle');
  const [error, setError] = useState('');
  const [resolution, setResolution] = useState('');
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioDevice, setSelectedAudioDevice] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    if (sessionId) startCapture();
    return () => cleanup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, facingMode]);

  const cleanup = () => {
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    localStreamRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
  };

  const startCapture = async () => {
    cleanup();
    setError('');
    setStatus('requesting-permission');

    try {
      // Capture camera
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access requires HTTPS in a supported mobile browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30 },
          facingMode: { ideal: facingMode },
        },
        audio: audioEnabled
          ? selectedAudioDevice ? { deviceId: { exact: selectedAudioDevice } } : true
          : false,
      });

      localStreamRef.current = stream;
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const availableAudioDevices = devices.filter(device => device.kind === 'audioinput');
        setAudioDevices(availableAudioDevices);
        const activeAudioDeviceId = stream.getAudioTracks()[0]?.getSettings().deviceId || '';
        setSelectedAudioDevice(current =>
          current && availableAudioDevices.some(device => device.deviceId === current)
            ? current
            : activeAudioDeviceId
        );
      } catch (deviceError) {
        console.error('Could not enumerate phone microphone devices:', deviceError);
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }

      const vTrack = stream.getVideoTracks()[0];
      if (vTrack) {
        const s = vTrack.getSettings();
        setResolution(`${s.width || '?'}x${s.height || '?'} @ ${Math.round((s.frameRate || 0))}fps`);
      }

      setStatus('connecting');

      // Create peer connection (camera side = sender)
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcRef.current = pc;
      const pendingIceCandidates: RTCIceCandidateInit[] = [];

      stream.getTracks().forEach(track => pc.addTrack(track, stream));

      // Subscribe to signaling channel
      const channel = supabase.channel(`lan-camera-${sessionId}`, {
        config: { broadcast: { self: false } },
      });
      channelRef.current = channel;

      pc.onicecandidate = ({ candidate }) => {
        if (candidate && channelRef.current) {
          channelRef.current.send({
            type: 'broadcast',
            event: 'ice-candidate',
            payload: { candidate: candidate.toJSON(), from: 'camera' },
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setStatus('connected');
        } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
          setStatus('disconnected');
        }
      };

      channel
        .on('broadcast', { event: 'answer' }, async ({ payload }) => {
          try {
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
              for (const candidate of pendingIceCandidates.splice(0)) {
                await pc.addIceCandidate(new RTCIceCandidate(candidate));
              }
            }
          } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Could not accept the camera connection.');
            setStatus('error');
          }
        })
        .on('broadcast', { event: 'ice-candidate' }, async ({ payload }) => {
          if (payload.from === 'camera') return; // ignore our own
          if (!payload.candidate) return;
          try {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
            } else {
              pendingIceCandidates.push(payload.candidate);
            }
          } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Could not add a network candidate.');
            setStatus('error');
          }
        })
        .subscribe(async (state) => {
          if (state === 'SUBSCRIBED') {
            try {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              channel.send({
                type: 'broadcast',
                event: 'offer',
                payload: { sdp: pc.localDescription },
              });
            } catch (e: unknown) {
              setError(e instanceof Error ? e.message : 'Could not start the camera connection.');
              setStatus('error');
            }
          }
        });
    } catch (err: unknown) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Failed to access camera');
    }
  };

  const handleAudioDeviceChange = async (deviceId: string) => {
    setSelectedAudioDevice(deviceId);
    if (!audioEnabled || !localStreamRef.current || !pcRef.current) return;

    let audioStream: MediaStream | null = null;
    try {
      audioStream = await navigator.mediaDevices.getUserMedia({
        audio: deviceId ? { deviceId: { exact: deviceId } } : true,
        video: false,
      });
      const nextAudioTrack = audioStream.getAudioTracks()[0];
      if (!nextAudioTrack) throw new Error('The selected device did not provide an audio input.');

      const sender = pcRef.current.getSenders().find(trackSender => trackSender.track?.kind === 'audio');
      if (!sender) throw new Error('The phone camera connection is not ready to switch microphones.');

      nextAudioTrack.enabled = audioEnabled;
      await sender.replaceTrack(nextAudioTrack);
      const currentStream = localStreamRef.current;
      const previousAudioTracks = currentStream.getAudioTracks();
      previousAudioTracks.forEach(track => currentStream.removeTrack(track));
      currentStream.addTrack(nextAudioTrack);
      previousAudioTracks.forEach(track => track.stop());
      setError('');
      if (videoRef.current) {
        videoRef.current.srcObject = currentStream;
        videoRef.current.play().catch(() => {});
      }
    } catch (switchError) {
      audioStream?.getTracks().forEach(track => track.stop());
      setSelectedAudioDevice(localStreamRef.current?.getAudioTracks()[0]?.getSettings().deviceId || '');
      setError(switchError instanceof Error ? switchError.message : 'Could not switch the phone microphone.');
    }
  };

  useEffect(() => {
    const refreshAudioDevices = () => {
      void navigator.mediaDevices.enumerateDevices().then(devices => {
        const availableAudioDevices = devices.filter(device => device.kind === 'audioinput');
        setAudioDevices(availableAudioDevices);
        setSelectedAudioDevice(current =>
          current && availableAudioDevices.some(device => device.deviceId === current)
            ? current
            : localStreamRef.current?.getAudioTracks()[0]?.getSettings().deviceId || ''
        );
      }).catch(deviceError => {
        console.error('Could not refresh phone microphone devices:', deviceError);
      });
    };

    navigator.mediaDevices?.addEventListener('devicechange', refreshAudioDevices);
    return () => navigator.mediaDevices?.removeEventListener('devicechange', refreshAudioDevices);
  }, []);

  const toggleAudio = () => {
    const newEnabled = !audioEnabled;
    setAudioEnabled(newEnabled);
    localStreamRef.current?.getAudioTracks().forEach(t => { t.enabled = newEnabled; });
  };

  const flipCamera = () => {
    setFacingMode(m => (m === 'environment' ? 'user' : 'environment'));
  };

  const statusColor: Record<CaptureStatus, string> = {
    idle: 'text-gray-400',
    'requesting-permission': 'text-amber-400',
    connecting: 'text-amber-400',
    connected: 'text-emerald-400',
    error: 'text-red-400',
    disconnected: 'text-red-400',
  };

  const statusLabel: Record<CaptureStatus, string> = {
    idle: 'Idle',
    'requesting-permission': 'Requesting camera permission...',
    connecting: 'Connecting to broadcaster...',
    connected: 'Live — sending to broadcaster',
    error: 'Error',
    disconnected: 'Disconnected',
  };

  if (!sessionId) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
        <div className="text-center">
          <XCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
          <h1 className="text-white text-lg font-bold">Invalid Session</h1>
          <p className="text-gray-400 text-sm mt-1">No session ID found in URL.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-gray-900/80 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <Camera className="w-5 h-5 text-cyan-400" />
          <span className="text-white text-sm font-bold">Local Network Camera</span>
        </div>
        <div className={`flex items-center gap-1.5 text-xs font-semibold ${statusColor[status]}`}>
          {status === 'connecting' || status === 'requesting-permission' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : status === 'connected' ? (
            <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
          ) : status === 'error' || status === 'disconnected' ? (
            <XCircle className="w-3.5 h-3.5" />
          ) : (
            <Wifi className="w-3.5 h-3.5" />
          )}
          {statusLabel[status]}
        </div>
      </div>

      {/* Camera preview */}
      <div className="flex-1 relative bg-black">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="w-full h-full object-cover"
          style={{ maxHeight: 'calc(100vh - 120px)' }}
        />

        {/* Overlays */}
        {(status === 'connecting' || status === 'requesting-permission') && (
          <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-10 h-10 text-cyan-400 animate-spin" />
            <p className="text-white text-sm font-medium">{statusLabel[status]}</p>
          </div>
        )}

        {status === 'connected' && (
          <div className="absolute top-3 left-3">
            <span className="px-2 py-1 rounded-md bg-red-600 text-white text-xs font-bold animate-pulse">
              ● LIVE
            </span>
          </div>
        )}

        {resolution && (
          <div className="absolute bottom-3 left-3">
            <span className="px-2 py-1 rounded-md bg-black/70 text-white text-xs font-mono">{resolution}</span>
          </div>
        )}

        {(status === 'error' || status === 'disconnected') && (
          <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-3 p-4">
            <XCircle className="w-10 h-10 text-red-400" />
            <p className="text-white text-sm font-semibold text-center">
              {status === 'error' ? error || 'Connection failed' : 'Disconnected from broadcaster'}
            </p>
            <button
              onClick={startCapture}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 text-white text-sm font-semibold"
            >
              <RotateCcw className="w-4 h-4" />
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-4 px-4 py-3 bg-gray-900/80 border-t border-gray-800">
        {audioDevices.length > 0 && (
          <label className="flex flex-col gap-1 text-[10px] text-gray-400">
            Microphone
            <select
              value={selectedAudioDevice}
              onChange={event => { void handleAudioDeviceChange(event.target.value); }}
              disabled={!audioEnabled}
              className="max-w-40 rounded-lg border border-gray-700 bg-gray-800 px-2 py-2 text-xs text-white disabled:opacity-50"
            >
              <option value="">Phone default microphone</option>
              {audioDevices.map(device => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label || 'Microphone'}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          onClick={toggleAudio}
          className={`flex flex-col items-center gap-1 p-2 rounded-xl ${
            audioEnabled
              ? 'text-white bg-gray-800'
              : 'text-red-400 bg-red-500/10'
          }`}
        >
          {audioEnabled ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
          <span className="text-[10px]">{audioEnabled ? 'Mute' : 'Unmuted'}</span>
        </button>

        <button
          onClick={flipCamera}
          className="flex flex-col items-center gap-1 p-2 rounded-xl text-white bg-gray-800"
        >
          <SwitchCamera className="w-5 h-5" />
          <span className="text-[10px]">Flip</span>
        </button>

        <button
          onClick={startCapture}
          className="flex flex-col items-center gap-1 p-2 rounded-xl text-cyan-400 bg-cyan-500/10"
        >
          <RotateCcw className="w-5 h-5" />
          <span className="text-[10px]">Reconnect</span>
        </button>
      </div>

      {/* Info footer */}
      <div className="px-4 pb-3 text-center">
        {error && status !== 'error' && (
          <p role="alert" className="text-[11px] text-red-400 mb-2">{error}</p>
        )}
        <p className="text-[10px] text-gray-600">
          Pair your Bluetooth headset with the phone, allow microphone access, then select its microphone above if listed.
        </p>
        <p className="text-[10px] text-gray-600">
          Session: <span className="font-mono text-gray-500">{sessionId?.slice(0, 16)}…</span>
        </p>
        <p className="text-[10px] text-gray-600 mt-0.5">
          Keep this page open while broadcasting. Both devices must be on the same network.
        </p>
      </div>
    </div>
  );
};

export default LocalCameraCapture;
