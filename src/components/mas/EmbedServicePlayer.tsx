import React, { useState, useEffect, useRef } from 'react';
import { getSiteOrigin } from '@/lib/site';
import { useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { getLiveKitToken } from '@/lib/livekit';
import { Room, RoomEvent, Track, RemoteTrack, RemoteParticipant, ConnectionState } from 'livekit-client';

const LIVEKIT_URL = 'wss://moc-tv-bfhwa7x3.livekit.cloud';

const EmbedServicePlayer: React.FC = () => {
  const { roomCode } = useParams<{ roomCode: string }>();
  const [room, setRoom] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [participantCount, setParticipantCount] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lkRoomRef = useRef<Room | null>(null);
  const controlsTimer = useRef<any>(null);

  useEffect(() => {
    if (!roomCode) return;
    const fetchRoom = async () => {
      const { data, error: err } = await supabase
        .from('interactive_service_rooms')
        .select('*')
        .eq('room_code', roomCode)
        .single();
      if (err || !data) {
        setError('Service room not found');
        setLoading(false);
        return;
      }
      setRoom(data);
      setLoading(false);

      if (data.status === 'active' || data.is_active) {
        connectToRoom(data);
      }
    };
    fetchRoom();

    return () => {
      if (lkRoomRef.current) {
        lkRoomRef.current.disconnect();
      }
    };
  }, [roomCode]);

  const connectToRoom = async (roomData: any) => {
    try {
      const tokenData = await getLiveKitToken({
        roomName: `service-${roomData.room_code}`,
        identity: `embed-viewer-${Date.now()}`,
        name: 'Embed Service Viewer',
        role: 'viewer',
        metadata: { roomCode: roomData.room_code, role: 'viewer' },
      });
      if (!tokenData?.token) {
        setError('Could not get access token');
        return;
      }

      const lkRoom = new Room();
      lkRoomRef.current = lkRoom;

      lkRoom.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _pub: any, participant: RemoteParticipant) => {
        if (videoContainerRef.current) {
          const el = track.attach();
          el.style.width = '100%';
          el.style.height = '100%';
          el.style.objectFit = 'contain';
          el.setAttribute('data-participant', participant.identity);
          el.setAttribute('data-track-kind', track.kind);
          videoContainerRef.current.appendChild(el);
        }
      });

      lkRoom.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        track.detach().forEach(el => el.remove());
      });

      lkRoom.on(RoomEvent.ParticipantConnected, () => {
        setParticipantCount(lkRoom.remoteParticipants.size + 1);
      });

      lkRoom.on(RoomEvent.ParticipantDisconnected, () => {
        setParticipantCount(lkRoom.remoteParticipants.size + 1);
      });

      lkRoom.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
        setConnected(state === ConnectionState.Connected);
      });

      await lkRoom.connect(tokenData.url || LIVEKIT_URL, tokenData.token);
      setConnected(true);
      setParticipantCount(lkRoom.remoteParticipants.size + 1);
    } catch (err) {
      console.error('Failed to connect:', err);
      setError('Failed to connect to service');
    }
  };

  const toggleMute = () => {
    if (videoContainerRef.current) {
      const audios = videoContainerRef.current.querySelectorAll('audio');
      const videos = videoContainerRef.current.querySelectorAll('video');
      const newMuted = !isMuted;
      audios.forEach(a => a.muted = newMuted);
      videos.forEach(v => v.muted = newMuted);
      setIsMuted(newMuted);
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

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

  if (error || !room) {
    return (
      <div className="w-full h-screen bg-gray-950 flex flex-col items-center justify-center text-white">
        <svg className="w-16 h-16 text-gray-600 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z" />
        </svg>
        <p className="text-gray-400 text-lg">{error || 'Service not available'}</p>
        <a href={origin} target="_blank" rel="noopener noreferrer" className="mt-4 text-purple-400 hover:text-purple-300 text-sm">
          Visit Vindi Stream
        </a>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-screen bg-gray-950 relative overflow-hidden"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setShowControls(false)}
    >
      {/* Video Container */}
      <div
        ref={videoContainerRef}
        className="w-full h-full grid grid-cols-1 gap-1 bg-black"
        style={{
          gridTemplateColumns: participantCount > 1 ? 'repeat(auto-fit, minmax(300px, 1fr))' : '1fr',
          gridAutoRows: participantCount > 2 ? '1fr' : 'auto',
        }}
      />

      {/* Waiting overlay */}
      {!connected && (
        <div className="absolute inset-0 bg-gray-950/90 flex flex-col items-center justify-center z-20">
          <div className="w-10 h-10 border-3 border-purple-500 border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-white text-lg font-semibold">Connecting to service...</p>
          <p className="text-gray-400 text-sm mt-1">{room.title}</p>
        </div>
      )}

      {/* Top Overlay */}
      <div className={`absolute top-0 left-0 right-0 p-4 flex items-center justify-between z-10 transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0'}`}>
        <div className="flex items-center gap-3">
          {(room.status === 'active' || room.is_active) && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-600/90 backdrop-blur-sm">
              <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
              <span className="text-xs font-bold text-white tracking-wide">LIVE SERVICE</span>
            </div>
          )}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/60 backdrop-blur-sm">
            <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
            </svg>
            <span className="text-xs font-medium text-white">{participantCount}</span>
          </div>
        </div>
        <div className="text-sm font-semibold text-white/80 bg-black/40 backdrop-blur-sm px-3 py-1.5 rounded-lg truncate max-w-[60%]">
          {room.title}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4 z-10 transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={toggleMute} className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center hover:bg-white/20 transition-colors">
              {isMuted ? (
                <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" /></svg>
              ) : (
                <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg>
              )}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={`${origin}/join/${roomCode}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600/80 backdrop-blur-sm text-white text-xs font-semibold hover:bg-purple-500 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
              Join on Vindi Stream
            </a>
            <button onClick={toggleFullscreen} className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center hover:bg-white/20 transition-colors">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmbedServicePlayer;
