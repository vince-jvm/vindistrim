import React, { useEffect, useRef, useState } from 'react';
import {
  Mic, MicOff, Video, VideoOff, Phone, PhoneOff, Users,
  Minimize2, Maximize2, Volume2,
} from 'lucide-react';
import {
  RemoteParticipant,
  RemoteTrack,
  RemoteTrackPublication,
  Room,
  RoomEvent,
  Track,
  TrackPublication,
} from 'livekit-client';
import { supabase } from '@/lib/supabase';
import { getLiveKitToken } from '@/lib/livekit';

interface LiveChatCallProps {
  streamId: string;
  nickname: string;
}

interface CallRow {
  id: string;
  room_id: string;
  initiated_by: string;
  call_type: 'voice' | 'video';
  call_mode: 'private' | 'group';
  status: 'ringing' | 'active' | 'ended' | 'cancelled' | 'missed' | 'rejected';
  livekit_room_name: string | null;
  started_at: string | null;
  created_at: string;
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, '0')}`;
}

const LiveChatCall: React.FC<LiveChatCallProps> = ({ streamId, nickname }) => {
  const [userId, setUserId] = useState<string | null>(null);
  const [incoming, setIncoming] = useState<CallRow | null>(null);
  const [activeCall, setActiveCall] = useState<CallRow | null>(null);
  const [remoteParticipants, setRemoteParticipants] = useState<RemoteParticipant[]>([]);
  const [muted, setMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [minimized, setMinimized] = useState(false);
  const [duration, setDuration] = useState(0);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const roomRef = useRef<Room | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user?.id || null));

    const authSubscription = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id || null);
    });

    return () => authSubscription.data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId || !streamId) return;

    const channel = supabase
      .channel(`live-chat-calls:${streamId}:${userId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'calls',
        filter: `room_id=eq.${streamId}`,
      }, (payload) => {
        const call = payload.new as CallRow;
        if (call.initiated_by !== userId && call.status === 'ringing') {
          setIncoming(call);
        }
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'calls',
        filter: `room_id=eq.${streamId}`,
      }, (payload) => {
        const call = payload.new as CallRow;
        if (['ended', 'cancelled', 'rejected'].includes(call.status)) {
          setIncoming((current) => current?.id === call.id ? null : current);
          setActiveCall((current) => {
            if (current?.id === call.id) {
              void disconnect();
              return null;
            }
            return current;
          });
        }
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [streamId, userId]);

  useEffect(() => {
    if (!activeCall) {
      setDuration(0);
      return;
    }
    const started = activeCall.started_at ? new Date(activeCall.started_at).getTime() : Date.now();
    setDuration(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    const timer = window.setInterval(() => {
      setDuration(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall]);

  useEffect(() => {
    return () => {
      roomRef.current?.disconnect();
    };
  }, []);

  async function disconnect() {
    roomRef.current?.disconnect();
    roomRef.current = null;
    setRemoteParticipants([]);
  }

  async function connectToCall(call: CallRow) {
    if (!userId) {
      setError('Sign in to join calls.');
      return;
    }
    if (!call.livekit_room_name) {
      setError('The call media room is unavailable.');
      return;
    }

    setConnecting(true);
    setError(null);
    try {
      const token = await getLiveKitToken({
        roomName: call.livekit_room_name,
        identity: userId,
        name: nickname,
        role: 'participant',
      });

      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
      });
      roomRef.current = room;

      room.on(RoomEvent.TrackSubscribed, (
        _track: RemoteTrack,
        _publication: RemoteTrackPublication,
        participant: RemoteParticipant,
      ) => {
        setRemoteParticipants(Array.from(room.remoteParticipants.values()));
        void participant;
      });
      room.on(RoomEvent.TrackUnsubscribed, () => {
        setRemoteParticipants(Array.from(room.remoteParticipants.values()));
      });
      room.on(RoomEvent.ParticipantConnected, () => {
        setRemoteParticipants(Array.from(room.remoteParticipants.values()));
      });
      room.on(RoomEvent.ParticipantDisconnected, () => {
        setRemoteParticipants(Array.from(room.remoteParticipants.values()));
      });
      room.on(RoomEvent.Disconnected, () => {
        setRemoteParticipants([]);
      });

      await room.connect(token.url, token.token);
      await room.localParticipant.enableCameraAndMicrophone();
      if (call.call_type === 'voice') {
        await room.localParticipant.setCameraEnabled(false);
        setCameraEnabled(false);
      } else {
        setCameraEnabled(true);
      }

      const videoTrack = Array.from(room.localParticipant.videoTrackPublications.values())
        .find((publication: TrackPublication) => publication.track);
      if (videoTrack?.track && localVideoRef.current) {
        videoTrack.track.attach(localVideoRef.current);
      }

      await supabase
        .from('call_participants')
        .upsert({
          call_id: call.id,
          user_id: userId,
          invitation_status: 'accepted',
          joined_at: new Date().toISOString(),
          left_at: null,
          is_muted: false,
          camera_enabled: call.call_type === 'video',
        }, { onConflict: 'call_id,user_id' });

      await supabase
        .from('calls')
        .update({ status: 'active', started_at: call.started_at || new Date().toISOString() })
        .eq('id', call.id);

      setActiveCall(call);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to connect to the call.');
      await disconnect();
    } finally {
      setConnecting(false);
    }
  }

  async function startCall(callType: 'voice' | 'video') {
    if (!userId) {
      setError('Sign in to start calls.');
      return;
    }
    setConnecting(true);
    setError(null);
    const callId = crypto.randomUUID();
    const livekitRoomName = `vindi-stream-${streamId}-${callId}`;
    const callRow: CallRow = {
      id: callId,
      room_id: streamId,
      initiated_by: userId,
      call_type: callType,
      call_mode: 'group',
      status: 'ringing',
      livekit_room_name: livekitRoomName,
      started_at: null,
      created_at: new Date().toISOString(),
    };

    try {
      const { data, error: insertError } = await supabase
        .from('calls')
        .insert(callRow)
        .select()
        .single();
      if (insertError) throw insertError;

      await supabase
        .from('call_participants')
        .insert({
          call_id: callId,
          user_id: userId,
          invitation_status: 'accepted',
          joined_at: new Date().toISOString(),
          camera_enabled: callType === 'video',
        });

      await connectToCall((data || callRow) as CallRow);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to start the call.');
    } finally {
      setConnecting(false);
    }
  }

  async function declineCall() {
    if (!incoming || !userId) return;
    await supabase
      .from('call_participants')
      .upsert({ call_id: incoming.id, user_id: userId, invitation_status: 'rejected' }, { onConflict: 'call_id,user_id' });
    setIncoming(null);
  }

  async function endCall() {
    if (activeCall) {
      await supabase
        .from('calls')
        .update({ status: 'ended', ended_at: new Date().toISOString() })
        .eq('id', activeCall.id);
      await supabase
        .from('call_participants')
        .upsert({
          call_id: activeCall.id,
          user_id: userId,
          invitation_status: 'left',
          left_at: new Date().toISOString(),
        }, { onConflict: 'call_id,user_id' });
      await supabase
        .from('call_history')
        .insert({
          call_id: activeCall.id,
          user_id: userId,
          call_result: 'ended',
          duration_seconds: duration,
        });
    }
    await disconnect();
    setActiveCall(null);
  }

  async function toggleMute() {
    const next = !muted;
    await roomRef.current?.localParticipant.setMicrophoneEnabled(!next);
    setMuted(next);
  }

  async function toggleCamera() {
    const next = !cameraEnabled;
    await roomRef.current?.localParticipant.setCameraEnabled(next);
    setCameraEnabled(next);
  }

  if (activeCall) {
    return (
      <div className={`z-[70] ${minimized ? 'fixed bottom-4 right-4 w-72 rounded-2xl' : 'fixed inset-0 lg:absolute lg:inset-0'} overflow-hidden bg-gray-950/95 border border-purple-500/30 shadow-2xl`}>
        {minimized ? (
          <div className="p-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  {activeCall.call_mode === 'group' ? 'Group ' : ''}{activeCall.call_type} call
                </div>
                <div className="mt-1 text-[10px] text-gray-400">{formatDuration(duration)} · {remoteParticipants.length + 1} participant(s)</div>
              </div>
              <div className="flex gap-1">
                <button onClick={() => setMinimized(false)} className="p-2 rounded-lg hover:bg-white/10" title="Expand call"><Maximize2 className="w-4 h-4 text-gray-300" /></button>
                <button onClick={() => void endCall()} className="p-2 rounded-lg bg-red-500/20 text-red-400" title="End call"><PhoneOff className="w-4 h-4" /></button>
              </div>
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <div>
                <div className="text-sm font-semibold text-white">VindiStream {activeCall.call_type} call</div>
                <div className="text-[11px] text-emerald-400">{formatDuration(duration)} · Connected</div>
              </div>
              <button onClick={() => setMinimized(true)} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/10" title="Minimise call">
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4 overflow-y-auto">
              {activeCall.call_type === 'video' && (
                <div className="relative min-h-48 rounded-xl overflow-hidden bg-black border border-white/10">
                  <video ref={localVideoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
                  <span className="absolute bottom-2 left-2 text-xs px-2 py-1 rounded-full bg-black/60 text-white">{nickname || 'You'} (You)</span>
                </div>
              )}
              {remoteParticipants.map((participant) => {
                const trackPublication = Array.from(participant.videoTrackPublications.values())
                  .find((publication) => publication.track);
                return (
                  <RemoteVideo key={participant.identity} publication={trackPublication} name={participant.name || participant.identity} />
                );
              })}
              {remoteParticipants.length === 0 && (
                <div className="min-h-48 rounded-xl border border-white/10 bg-white/[0.03] flex flex-col items-center justify-center text-gray-500">
                  <Users className="w-8 h-8 mb-2" />
                  <span className="text-xs">Waiting for participants</span>
                </div>
              )}
            </div>
            <div className="flex items-center justify-center gap-3 px-4 py-4 border-t border-white/10">
              <button onClick={() => void toggleMute()} className={`p-3 rounded-full ${muted ? 'bg-red-500/20 text-red-400' : 'bg-white/10 text-white'}`} title={muted ? 'Unmute microphone' : 'Mute microphone'}>
                {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              {activeCall.call_type === 'video' && (
                <button onClick={() => void toggleCamera()} className={`p-3 rounded-full ${cameraEnabled ? 'bg-white/10 text-white' : 'bg-red-500/20 text-red-400'}`} title={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}>
                  {cameraEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
                </button>
              )}
              <button className="p-3 rounded-full bg-white/10 text-white" title="Speaker"><Volume2 className="w-5 h-5" /></button>
              <button onClick={() => void endCall()} className="p-3 rounded-full bg-red-500 text-white" title="End call"><PhoneOff className="w-5 h-5" /></button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center gap-1">
        <button
          onClick={() => void startCall('voice')}
          disabled={connecting}
          className="p-1.5 rounded-lg text-gray-500 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors disabled:opacity-50"
          title="Start group voice call"
        >
          <Phone className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => void startCall('video')}
          disabled={connecting}
          className="p-1.5 rounded-lg text-gray-500 hover:text-purple-400 hover:bg-purple-500/10 transition-colors disabled:opacity-50"
          title="Start group video call"
        >
          <Video className="w-3.5 h-3.5" />
        </button>
      </div>

      {incoming && (
        <div className="fixed bottom-4 left-4 z-[80] w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-purple-500/30 bg-gray-900 p-4 shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-blue-600 flex items-center justify-center">
              {incoming.call_type === 'video' ? <Video className="w-5 h-5 text-white" /> : <Phone className="w-5 h-5 text-white" />}
            </div>
            <div className="flex-1">
              <div className="text-sm font-semibold text-white">Incoming group {incoming.call_type} call</div>
              <div className="mt-1 text-xs text-gray-400">VindiStream Live Chat Room</div>
              {error && <div className="mt-2 text-xs text-red-400">{error}</div>}
              <div className="mt-3 flex gap-2">
                <button onClick={() => void connectToCall(incoming)} disabled={connecting} className="flex-1 px-3 py-2 rounded-lg bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50">
                  {connecting ? 'Joining...' : 'Join'}
                </button>
                <button onClick={() => void declineCall()} className="flex-1 px-3 py-2 rounded-lg bg-red-500/20 text-red-400 text-xs font-semibold">Decline</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {error && !incoming && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[90] max-w-sm rounded-lg border border-red-500/20 bg-gray-900 px-3 py-2 text-xs text-red-400">
          {error}
        </div>
      )}
    </>
  );
};

const RemoteVideo: React.FC<{ publication?: RemoteTrackPublication; name: string }> = ({ publication, name }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (publication?.track && videoRef.current) {
      publication.track.attach(videoRef.current);
    }
    return () => {
      if (publication?.track) publication.track.detach();
    };
  }, [publication]);

  if (!publication?.track || publication.track.kind !== Track.Kind.Video) {
    return (
      <div className="min-h-48 rounded-xl border border-white/10 bg-white/[0.03] flex flex-col items-center justify-center">
        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-purple-500 to-blue-600 flex items-center justify-center text-sm font-bold text-white">
          {name[0]?.toUpperCase()}
        </div>
        <span className="mt-2 text-xs text-gray-300">{name}</span>
      </div>
    );
  }

  return (
    <div className="relative min-h-48 rounded-xl overflow-hidden bg-black border border-white/10">
      <video ref={videoRef} autoPlay playsInline className="h-full w-full object-cover" />
      <span className="absolute bottom-2 left-2 text-xs px-2 py-1 rounded-full bg-black/60 text-white">{name}</span>
    </div>
  );
};

export default LiveChatCall;
