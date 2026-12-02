import React, { useRef, useEffect, useState } from 'react';
import {
  Mic, MicOff, Video, VideoOff, Camera, UserX, Volume2, VolumeX,
  Hand, Wifi, WifiOff, Shield, Monitor, Eye
} from 'lucide-react';
import type { InteractiveParticipant } from '@/lib/livekit';
import { attachTrackToElement } from '@/lib/livekit';

interface ParticipantTileProps {
  participant: InteractiveParticipant;
  isLarge?: boolean;
  largeSize?: 'small' | 'fit' | 'fill';
  isFocused?: boolean;
  isCurrentUserHost?: boolean;
  onMuteParticipant?: (identity: string) => void;
  onToggleParticipantAudio?: (identity: string, enabled: boolean) => void;
  onToggleParticipantVideo?: (identity: string, enabled: boolean) => void;
  onRemoveParticipant?: (identity: string) => void;
  handRaised?: boolean;
  onToggleFocus?: (identity: string) => void;
}

const ParticipantTile: React.FC<ParticipantTileProps> = ({
  participant,
  isLarge = false,
  largeSize = 'fit',
  isFocused = false,
  isCurrentUserHost = false,
  onMuteParticipant,
  onToggleParticipantAudio,
  onToggleParticipantVideo,
  onRemoveParticipant,
  handRaised = false,
  onToggleFocus,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const backgroundMusicRef = useRef<HTMLAudioElement>(null);
  const screenShareAudioRef = useRef<HTMLAudioElement>(null);
  const [videoAttached, setVideoAttached] = useState(false);
  const screenShareRef = useRef<HTMLVideoElement>(null);
  const [screenShareAttached, setScreenShareAttached] = useState(false);

  // Attach video track to video element
  useEffect(() => {
    if (!videoRef.current) return;

    if (participant.videoTrack && !participant.isVideoOff) {
      try {
        attachTrackToElement(participant.videoTrack, videoRef.current);
        videoRef.current.play().catch(() => {});
        setVideoAttached(true);
      } catch (err) {
        console.warn('[ParticipantTile] Failed to attach video track:', err);
        setVideoAttached(false);
      }
    } else {
      // Clear video when track is removed or video is off
      if (videoRef.current.srcObject) {
        videoRef.current.srcObject = null;
      }
      setVideoAttached(false);
    }
  }, [participant.videoTrack, participant.isVideoOff]);

  // Attach audio track for remote participants (not local - local audio would echo)
  useEffect(() => {
    if (!audioRef.current || participant.isLocal) return;

    if (participant.audioTrack && !participant.isMuted) {
      try {
        attachTrackToElement(participant.audioTrack, audioRef.current);
        audioRef.current.play().catch(() => {});
      } catch (err) {
        console.warn('[ParticipantTile] Failed to attach audio track:', err);
      }
    } else {
      if (audioRef.current.srcObject) {
        audioRef.current.srcObject = null;
      }
    }
  }, [participant.audioTrack, participant.isMuted, participant.isLocal]);

  useEffect(() => {
    const audioElement = backgroundMusicRef.current;
    if (!audioElement || !participant.backgroundMusicTrack) return;

    try {
      attachTrackToElement(participant.backgroundMusicTrack, audioElement);
      audioElement.play().catch((err) => {
        console.warn('[ParticipantTile] Could not play host background music:', err);
      });
    } catch (err) {
      console.warn('[ParticipantTile] Failed to attach host background music:', err);
    }

    return () => {
      audioElement.srcObject = null;
    };
  }, [participant.backgroundMusicTrack]);

  useEffect(() => {
    const audioElement = screenShareAudioRef.current;
    if (!audioElement || !participant.screenShareAudioTrack) return;

    try {
      attachTrackToElement(participant.screenShareAudioTrack, audioElement);
      audioElement.play().catch((err) => {
        console.warn('[ParticipantTile] Could not play shared computer audio:', err);
      });
    } catch (err) {
      console.warn('[ParticipantTile] Failed to attach shared computer audio:', err);
    }

    return () => {
      audioElement.srcObject = null;
    };
  }, [participant.screenShareAudioTrack]);

  // Attach screen share track when published by participant
  useEffect(() => {
    if (!screenShareRef.current) return;

    if (participant.screenShareTrack) {
      try {
        attachTrackToElement(participant.screenShareTrack, screenShareRef.current);
        screenShareRef.current.play().catch(() => {});
        setScreenShareAttached(true);
      } catch (err) {
        console.warn('[ParticipantTile] Failed to attach screen share track:', err);
        setScreenShareAttached(false);
      }
      return;
    }

    if (screenShareRef.current.srcObject) {
      screenShareRef.current.srcObject = null;
    }
    setScreenShareAttached(false);
  }, [participant.screenShareTrack]);

  const initials = (participant.name || 'U')
    .split(' ')
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const qualityColor = participant.connectionQuality === 'excellent' || participant.connectionQuality === 'good'
    ? 'text-emerald-400'
    : participant.connectionQuality === 'poor'
    ? 'text-red-400'
    : 'text-yellow-400';
  const largeSizeClass = {
    small: 'h-[60%] w-auto max-h-full max-w-full',
    fit: 'w-full max-w-[min(100%,calc(120vh_-_16.8rem))]',
    fill: 'h-full w-auto max-h-full max-w-full',
  }[largeSize];

  return (
    <div
      onClick={() => onToggleFocus?.(participant.identity)}
      className={`relative min-w-0 rounded-2xl overflow-hidden border group transition-all ${
        isLarge
          ? `aspect-video min-h-0 ${largeSizeClass}`
          : 'aspect-video w-full'
      } ${
        participant.isHost
          ? 'bg-gradient-to-br from-purple-900/40 to-indigo-900/40 border-purple-500/20'
          : 'bg-gray-800/50 border-gray-700/30'
      } ${onToggleFocus ? 'cursor-pointer' : ''} ${isFocused ? 'ring-2 ring-cyan-400/70 border-cyan-400/60' : ''}`}
    >
      {/* Keep the element mounted so the track can attach before it is displayed. */}
      <video
        ref={screenShareRef}
        muted={participant.isLocal}
        playsInline
        className={`w-full h-full object-contain bg-black ${
          screenShareAttached && participant.screenShareTrack ? '' : 'hidden'
        }`}
      />

      {/* Camera video - displayed when screen share is not active */}
      {(!screenShareAttached || !participant.screenShareTrack) && (
        <video
          ref={videoRef}
          muted={participant.isLocal}
          playsInline
          className={`w-full h-full ${isLarge ? 'object-contain' : 'object-cover'} ${
            (!videoAttached || participant.isVideoOff) ? 'hidden' : ''
          }`}
        />
      )}

      {/* Hidden audio element for remote participants */}
      {!participant.isLocal && (
        <audio ref={audioRef} playsInline />
      )}
      {!participant.isLocal && participant.backgroundMusicTrack && (
        <audio ref={backgroundMusicRef} playsInline />
      )}
      {!participant.isLocal && participant.screenShareAudioTrack && (
        <audio ref={screenShareAudioRef} playsInline />
      )}

      {/* Avatar fallback when video is off */}
      {(participant.isVideoOff || !videoAttached) && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
          <div className="max-w-full text-center">
            <div className={`${isLarge ? 'w-24 h-24' : 'w-14 h-14'} rounded-full bg-gradient-to-br ${
              participant.isHost ? 'from-purple-500 to-indigo-600' : 'from-gray-600 to-gray-700'
            } flex items-center justify-center mx-auto mb-2`}>
              <span className={`${isLarge ? 'text-3xl' : 'text-lg'} font-bold text-white`}>
                {initials}
              </span>
            </div>
            <p className="max-w-full truncate px-2 text-sm font-medium text-white">{participant.name}</p>
            {participant.isVideoOff && (
              <p className="text-gray-400 text-xs mt-1">Camera Off</p>
            )}
          </div>
        </div>
      )}

      {/* Top-left labels */}
      <div className="absolute left-2 right-12 top-2 flex min-w-0 items-center gap-1.5 sm:left-3 sm:top-3 sm:gap-2">
        {participant.isHost && (
          <span className="px-2 py-1 rounded-lg bg-red-500/80 text-white text-[10px] font-bold flex items-center gap-1">
            <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" /> HOST
          </span>
        )}
        {participant.isLocal && (
          <span className="px-2 py-1 rounded-lg bg-blue-500/60 text-white text-[10px] font-bold">
            YOU
          </span>
        )}
          {screenShareAttached && (
            <span className="px-2 py-1 rounded-lg bg-cyan-500/80 text-white text-[10px] font-bold flex items-center gap-1">
              <Monitor className="w-3 h-3" /> SCREEN
            </span>
          )}
        <span className="min-w-0 truncate px-2 py-1 rounded-lg bg-black/50 backdrop-blur-sm text-white text-[10px] font-medium">
          {participant.name}
        </span>
      </div>

      {/* Connection quality indicator */}
      <div className="absolute top-3 right-3">
        <div className={`px-1.5 py-1 rounded-lg bg-black/50 backdrop-blur-sm ${qualityColor}`}>
          <Wifi className="w-3 h-3" />
        </div>
      </div>

      {/* Hand raised indicator */}
      {handRaised && (
        <div className="absolute top-3 right-10">
          <div className="px-1.5 py-1 rounded-lg bg-amber-500/30 backdrop-blur-sm">
            <Hand className="w-3.5 h-3.5 text-amber-400" />
          </div>
        </div>
      )}

      {/* Bottom-left mic/video indicators */}
      <div className="absolute bottom-3 left-3 flex items-center gap-2">
        <div className={`px-2 py-1 rounded-lg backdrop-blur-sm ${!participant.isMuted ? 'bg-black/50' : 'bg-red-500/30'}`}>
          {!participant.isMuted ? (
            <Mic className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <MicOff className="w-3.5 h-3.5 text-red-400" />
          )}
        </div>
        <div className={`px-2 py-1 rounded-lg backdrop-blur-sm ${!participant.isVideoOff ? 'bg-black/50' : 'bg-red-500/30'}`}>
          {!participant.isVideoOff ? (
            <Video className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <VideoOff className="w-3.5 h-3.5 text-red-400" />
          )}
        </div>
      </div>

      {/* Host controls overlay for remote participants */}
      {isCurrentUserHost && !participant.isLocal && (
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-end justify-center pb-10 opacity-0 group-hover:opacity-100">
          <div className="flex items-center gap-1">
            {onToggleFocus && (
              <button
                onClick={(e) => { e.stopPropagation(); onToggleFocus?.(participant.identity); }}
                title={isFocused ? 'Remove focus' : 'Focus this participant'}
                className="p-1.5 rounded-lg bg-gray-800/80 text-white hover:bg-gray-700 transition-colors"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); onToggleParticipantAudio?.(participant.identity, participant.isMuted); }}
              title={participant.isMuted ? 'Unmute participant microphone' : 'Mute participant microphone'}
              className="p-1.5 rounded-lg bg-gray-800/80 text-white hover:bg-gray-700 transition-colors"
            >
              {participant.isMuted ? (
                <Mic className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <MicOff className="w-3.5 h-3.5 text-red-400" />
              )}
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onToggleParticipantVideo?.(participant.identity, participant.isVideoOff); }}
              title={participant.isVideoOff ? 'Turn on participant camera' : 'Turn off participant camera'}
              className="p-1.5 rounded-lg bg-gray-800/80 text-white hover:bg-gray-700 transition-colors"
            >
              {participant.isVideoOff ? (
                <Video className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <VideoOff className="w-3.5 h-3.5 text-red-400" />
              )}
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onRemoveParticipant?.(participant.identity); }}
              title="Remove from service"
              className="p-1.5 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors"
            >
              <UserX className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ParticipantTile;
