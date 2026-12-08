import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check, Loader2, Mic, MicOff, Phone, PhoneIncoming, PhoneMissed, PhoneOff, PhoneOutgoing,
  Search, Video, VideoOff, X,
} from 'lucide-react';
import { RemoteParticipant, RemoteTrack, RemoteTrackPublication, Room, RoomEvent, Track, TrackPublication } from 'livekit-client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/supabase';
import { startCallRingtone, startOutgoingRingtone } from '@/lib/call-ringtone';
import { isNativeMobileApp, registerMobilePushToken } from '@/lib/mobile-push';

interface CallUser {
  id: string;
  name: string | null;
  avatar_url: string | null;
}

interface DirectCall {
  id: string;
  initiated_by: string;
  callee_id: string;
  call_type: 'voice' | 'video';
  status: 'ringing' | 'active' | 'ended' | 'cancelled' | 'missed' | 'rejected';
  livekit_room_name: string | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  other_user: CallUser;
}

function formatCallTime(value: string): string {
  return new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error.trim()) return error.trim();
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null) {
    const details = ['message', 'details', 'hint', 'code', 'error'].flatMap((key) => {
      const value = Reflect.get(error, key);
      return typeof value === 'string' && value.trim() ? [value.trim()] : [];
    });
    if (details.length > 0) return [...new Set(details)].join(' · ');
  }
  return fallback;
}

function callStatusLabel(call: DirectCall, userId: string): string {
  if (call.status === 'ringing') return call.callee_id === userId ? 'Incoming request' : 'Request sent';
  if (call.status === 'active') return 'Connecting';
  if (call.status === 'rejected') return 'Declined';
  if (call.status === 'cancelled') return 'Cancelled';
  if (call.status === 'missed') return 'Missed';
  return 'Ended';
}

const CallAvatar: React.FC<{ person: CallUser; className?: string }> = ({ person, className = '' }) => (
  <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 font-bold text-white ${className}`}>
    {person.avatar_url
      ? <img src={person.avatar_url} alt="" className="h-full w-full object-cover" />
      : <span>{person.name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U'}</span>}
  </div>
);

const LocalCallVideo: React.FC<{ room: Room }> = ({ room }) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const publication = Array.from(room.localParticipant.videoTrackPublications.values())
      .find((item: TrackPublication) => item.track);
    if (publication?.track && videoRef.current) publication.track.attach(videoRef.current);
    return () => { publication?.track?.detach(); };
  }, [room]);

  return <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover" />;
};

const RemoteCallTile: React.FC<{ participant: RemoteParticipant }> = ({ participant }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const publication = Array.from(participant.videoTrackPublications.values())
    .find((item) => item.track);

  useEffect(() => {
    if (publication?.track && videoRef.current) publication.track.attach(videoRef.current);
    return () => { publication?.track?.detach(); };
  }, [publication]);

  if (!publication?.track || publication.track.kind !== Track.Kind.Video) {
    const initials = participant.name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U';
    return (
      <div className="flex min-h-48 flex-col items-center justify-center rounded-2xl bg-slate-800 text-white">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-lg font-bold">{initials}</div>
        <span className="mt-3 text-sm">{participant.name || participant.identity}</span>
      </div>
    );
  }

  return (
    <div className="relative min-h-48 overflow-hidden rounded-2xl bg-black">
      <video ref={videoRef} autoPlay playsInline className="h-full w-full object-cover" />
      <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs text-white">{participant.name || participant.identity}</span>
    </div>
  );
};

const RemoteCallAudio: React.FC<{ publication: RemoteTrackPublication }> = ({ publication }) => {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (publication.track && audioRef.current) publication.track.attach(audioRef.current);
    return () => { publication.track?.detach(); };
  }, [publication]);

  return <audio ref={audioRef} autoPlay className="hidden" />;
};

const DirectCalls: React.FC<{ isOpen: boolean }> = ({ isOpen }) => {
  const { user } = useAuth();
  const [calls, setCalls] = useState<DirectCall[]>([]);
  const [people, setPeople] = useState<CallUser[]>([]);
  const [search, setSearch] = useState('');
  const [loadingCalls, setLoadingCalls] = useState(true);
  const [loadingPeople, setLoadingPeople] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<DirectCall | null>(null);
  const [remoteParticipants, setRemoteParticipants] = useState<RemoteParticipant[]>([]);
  const [muted, setMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [duration, setDuration] = useState(0);
  const roomRef = useRef<Room | null>(null);
  const joiningCallIdRef = useRef<string | null>(null);
  const failedJoinCallIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen || !user?.id || !isNativeMobileApp()) return;
    void registerMobilePushToken(user.id).catch((error: unknown) => {
      console.error('Could not enable call notifications:', error);
      toast({
        title: 'Call notifications unavailable',
        description: error instanceof Error ? error.message : 'Allow notifications in your device settings.',
      });
    });
  }, [isOpen, user?.id]);

  const loadCalls = useCallback(async () => {
    if (!user?.id) {
      setCalls([]);
      setLoadingCalls(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('calls')
        .select('id, initiated_by, callee_id, call_type, status, livekit_room_name, started_at, ended_at, created_at')
        .is('room_id', null)
        .or(`initiated_by.eq.${user.id},callee_id.eq.${user.id}`)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;

      const rows = (data || []) as Omit<DirectCall, 'other_user'>[];
      const otherUserIds = [...new Set(rows.map((call) => call.initiated_by === user.id ? call.callee_id : call.initiated_by))];
      let usersById = new Map<string, CallUser>();
      if (otherUserIds.length > 0) {
        const { data: users, error: usersError } = await supabase
          .from('users')
          .select('id, name, avatar_url')
          .in('id', otherUserIds);
        if (usersError) throw usersError;
        usersById = new Map(((users || []) as CallUser[]).map((person) => [person.id, person]));
      }

      setCalls(rows.map((call) => {
        const otherUserId = call.initiated_by === user.id ? call.callee_id : call.initiated_by;
        return {
          ...call,
          other_user: usersById.get(otherUserId) || { id: otherUserId, name: null, avatar_url: null },
        };
      }));
    } catch (error) {
      console.error('Could not load direct call history:', error);
      setCallError(error instanceof Error ? error.message : 'Could not load call history.');
    } finally {
      setLoadingCalls(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadCalls();
  }, [loadCalls]);

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`direct-call-updates:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, () => { void loadCalls(); })
      .subscribe();
    const pollId = window.setInterval(() => { void loadCalls(); }, 8000);
    return () => {
      window.clearInterval(pollId);
      void supabase.removeChannel(channel);
    };
  }, [loadCalls, user?.id]);

  useEffect(() => {
    if (!isOpen || !user?.id || search.trim().length < 2) {
      setPeople([]);
      setLoadingPeople(false);
      setSearchError(null);
      return;
    }

    let active = true;
    const timerId = window.setTimeout(async () => {
      setLoadingPeople(true);
      setSearchError(null);
      try {
        const { data, error } = await supabase
          .from('users')
          .select('id, name, avatar_url')
          .neq('id', user.id)
          .ilike('name', `%${search.trim()}%`)
          .is('deleted_at', null)
          .order('name', { ascending: true })
          .limit(20);
        if (error) throw error;
        if (active) setPeople((data || []) as CallUser[]);
      } catch (error) {
        if (!active) return;
        console.error('Could not search users for direct calls:', error);
        setSearchError(error instanceof Error ? error.message : 'Could not search users.');
      } finally {
        if (active) setLoadingPeople(false);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timerId);
    };
  }, [isOpen, search, user?.id]);

  const incomingCalls = useMemo(
    () => calls.filter((call) => call.status === 'ringing' && call.callee_id === user?.id),
    [calls, user?.id],
  );
  const outgoingCalls = useMemo(
    () => calls.filter((call) => call.status === 'ringing' && call.initiated_by === user?.id),
    [calls, user?.id],
  );
  const ringingCallId = incomingCalls[0]?.id;

  const outgoingCallId = outgoingCalls[0]?.id;

  useEffect(() => {
    if (!ringingCallId) return;
    let disposed = false;
    let stopRingtone = () => {};
    if (typeof navigator.vibrate === 'function') navigator.vibrate([600, 300, 600, 1500]);

    void startCallRingtone().then((stop) => {
      if (disposed) stop();
      else stopRingtone = stop;
    }).catch((error: unknown) => {
      console.error('Could not play the incoming-call ringtone:', error);
    });

    return () => {
      disposed = true;
      stopRingtone();
      if (typeof navigator.vibrate === 'function') navigator.vibrate(0);
    };
  }, [ringingCallId]);

  useEffect(() => {
    if (!outgoingCallId) return;
    let disposed = false;
    let stopRingtone = () => {};

    void startOutgoingRingtone().then((stop) => {
      if (disposed) stop();
      else stopRingtone = stop;
    }).catch((error: unknown) => {
      console.error('Could not play the outgoing-call ringtone:', error);
    });

    return () => {
      disposed = true;
      stopRingtone();
    };
  }, [outgoingCallId]);

  const disconnect = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) await room.disconnect();
    setRemoteParticipants([]);
    setMuted(false);
    setCameraEnabled(false);
  }, []);

  const connectToCall = useCallback(async (call: DirectCall) => {
    if (!user?.id || call.status !== 'active' || joiningCallIdRef.current === call.id || activeCall?.id === call.id) return;
    joiningCallIdRef.current = call.id;
    failedJoinCallIdRef.current = null;
    setCallError(null);
    try {
      const { data, error } = await supabase.functions.invoke('direct-call-token', { body: { callId: call.id } });
      if (error) throw error;
      if (!data?.success || !data.token || !data.url) {
        throw new Error(data?.error || 'Could not join this approved call.');
      }

      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;
      const updateRemoteParticipants = () => setRemoteParticipants(Array.from(room.remoteParticipants.values()));
      room.on(RoomEvent.TrackSubscribed, (_track: RemoteTrack, _publication: RemoteTrackPublication) => updateRemoteParticipants());
      room.on(RoomEvent.TrackUnsubscribed, () => updateRemoteParticipants());
      room.on(RoomEvent.ParticipantConnected, () => updateRemoteParticipants());
      room.on(RoomEvent.ParticipantDisconnected, () => updateRemoteParticipants());
      room.on(RoomEvent.Disconnected, () => setRemoteParticipants([]));
      await room.connect(data.url, data.token);
      await room.localParticipant.setMicrophoneEnabled(true);
      if (call.call_type === 'video') {
        await room.localParticipant.setCameraEnabled(true);
        setCameraEnabled(true);
      }
      updateRemoteParticipants();
      setActiveCall(call);
    } catch (error) {
      console.error('Could not join approved direct call:', error);
      failedJoinCallIdRef.current = call.id;
      setCallError(error instanceof Error ? error.message : 'Could not join the call.');
      await disconnect();
    } finally {
      joiningCallIdRef.current = null;
    }
  }, [activeCall?.id, disconnect, user?.id]);

  useEffect(() => {
    const approvedCall = calls.find((call) => call.status === 'active');
    if (!approvedCall) failedJoinCallIdRef.current = null;
    if (approvedCall && !activeCall && failedJoinCallIdRef.current !== approvedCall.id) {
      void connectToCall(approvedCall);
    }
  }, [activeCall, calls, connectToCall]);

  useEffect(() => {
    if (!activeCall) {
      setDuration(0);
      return;
    }
    const startedAt = activeCall.started_at ? Date.parse(activeCall.started_at) : Date.now();
    const updateDuration = () => setDuration(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    updateDuration();
    const timerId = window.setInterval(updateDuration, 1000);
    return () => window.clearInterval(timerId);
  }, [activeCall]);

  useEffect(() => {
    if (!activeCall) return;
    const latest = calls.find((call) => call.id === activeCall.id);
    if (latest && latest.status !== 'active') {
      void disconnect();
      setActiveCall(null);
    }
  }, [activeCall, calls, disconnect]);

  useEffect(() => () => {
    roomRef.current?.disconnect();
    roomRef.current = null;
  }, []);

  const requestCall = async (person: CallUser, callType: 'voice' | 'video') => {
    if (!user?.id || pendingUserId) return;
    setPendingUserId(person.id);
    setCallError(null);
    try {
      const { data, error } = await supabase.rpc('request_direct_call', {
        p_callee_id: person.id,
        p_call_type: callType,
      });
      if (error) throw error;
      if (!data) throw new Error('The call request was not created. Please try again.');
      toast({
        title: 'Call request sent',
        description: `Waiting for ${person.name || 'the user'} to approve your ${callType} call.`,
      });
      setSearch('');
      await loadCalls();
    } catch (error) {
      console.error('Could not send direct call request:', error);
      const message = getErrorMessage(error, 'Could not send the call request.');
      setCallError(message);
      toast({
        title: 'Call request failed',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setPendingUserId(null);
    }
  };

  const respondToCall = async (call: DirectCall, accept: boolean) => {
    setPendingUserId(call.other_user.id);
    try {
      const { error } = await supabase.rpc('respond_to_direct_call', {
        p_call_id: call.id,
        p_accept: accept,
      });
      if (error) throw error;
      await loadCalls();
    } catch (error) {
      console.error('Could not respond to direct call request:', error);
      setCallError(error instanceof Error ? error.message : 'Could not respond to this call request.');
    } finally {
      setPendingUserId(null);
    }
  };

  const endCall = async (call: DirectCall) => {
    try {
      const { error } = await supabase.rpc('end_direct_call', { p_call_id: call.id });
      if (error) throw error;
      await disconnect();
      setActiveCall(null);
      await loadCalls();
    } catch (error) {
      console.error('Could not end direct call:', error);
      setCallError(error instanceof Error ? error.message : 'Could not end the call.');
    }
  };

  const toggleMicrophone = async () => {
    const nextMuted = !muted;
    try {
      await roomRef.current?.localParticipant.setMicrophoneEnabled(!nextMuted);
      setMuted(nextMuted);
    } catch (error) {
      console.error('Could not change direct call microphone state:', error);
      setCallError(error instanceof Error ? error.message : 'Could not change the microphone.');
    }
  };

  const toggleCamera = async () => {
    const nextEnabled = !cameraEnabled;
    try {
      await roomRef.current?.localParticipant.setCameraEnabled(nextEnabled);
      setCameraEnabled(nextEnabled);
    } catch (error) {
      console.error('Could not change direct call camera state:', error);
      setCallError(error instanceof Error ? error.message : 'Could not change the camera.');
    }
  };

  const activeSection = isOpen ? (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-50">
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        {callError && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{callError}</p>}

        <label className="mb-5 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm focus-within:border-blue-300">
          <Search className="h-5 w-5 shrink-0 text-slate-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search people to call..."
            aria-label="Search users to call"
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
          />
          {search && <button type="button" aria-label="Clear user search" onClick={() => setSearch('')} className="text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>}
        </label>

        {search.trim().length >= 2 && (
          <div className="mb-7 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {loadingPeople ? (
              <div className="flex justify-center p-6"><Loader2 className="h-5 w-5 animate-spin text-blue-600" /></div>
            ) : searchError ? (
              <p role="alert" className="p-4 text-sm text-red-600">{searchError}</p>
            ) : people.length === 0 ? (
              <p className="p-5 text-center text-sm text-slate-500">No users found.</p>
            ) : people.map((person) => (
              <div key={person.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0">
                <CallAvatar person={person} className="h-11 w-11 text-xs" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{person.name || 'VindiStream member'}</span>
                <button
                  type="button"
                  disabled={Boolean(pendingUserId)}
                  onClick={() => { void requestCall(person, 'voice'); }}
                  aria-label={`Request voice call with ${person.name || 'member'}`}
                  title="Request voice call"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                >
                  {pendingUserId === person.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Phone className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  disabled={Boolean(pendingUserId)}
                  onClick={() => { void requestCall(person, 'video'); }}
                  aria-label={`Request video call with ${person.name || 'member'}`}
                  title="Request video call"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                >
                  <Video className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {incomingCalls.length > 0 && (
          <section className="mb-7">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Incoming requests</h2>
            <div className="space-y-3">
              {incomingCalls.map((call) => (
                <article key={call.id} className="flex items-center gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
                  <CallAvatar person={call.other_user} className="h-12 w-12 text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900">{call.other_user.name || 'VindiStream member'}</p>
                    <p className="mt-1 text-xs text-slate-600">Requests a {call.call_type} call</p>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(pendingUserId)}
                    onClick={() => { void respondToCall(call, true); }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                    aria-label="Approve call request"
                  >
                    {pendingUserId === call.other_user.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(pendingUserId)}
                    onClick={() => { void respondToCall(call, false); }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-red-600 hover:bg-red-50 disabled:opacity-50"
                    aria-label="Decline call request"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {outgoingCalls.length > 0 && (
          <section className="mb-7">
            <h2 className="mb-3 text-sm font-bold text-slate-900">Waiting for approval</h2>
            <div className="space-y-2">
              {outgoingCalls.map((call) => (
                <div key={call.id} className="flex items-center gap-3 rounded-xl border border-amber-100 bg-amber-50 p-3">
                  <CallAvatar person={call.other_user} className="h-10 w-10 text-[10px]" />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{call.other_user.name || 'VindiStream member'} · {call.call_type}</span>
                  <span className="text-xs text-amber-700">Request sent</span>
                  <button type="button" onClick={() => { void endCall(call); }} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-red-600" aria-label="Cancel call request"><X className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-3 text-sm font-bold text-slate-900">Recent calls</h2>
          {loadingCalls ? (
            <div className="flex justify-center rounded-2xl border border-slate-200 bg-white p-8"><Loader2 className="h-5 w-5 animate-spin text-blue-600" /></div>
          ) : calls.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
              <Phone className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">No calls yet</p>
              <p className="mt-1 text-xs text-slate-500">Search for a user above to send a voice or video call request.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {calls.map((call) => {
                const outgoing = call.initiated_by === user?.id;
                const StatusIcon = call.status === 'missed' || call.status === 'rejected'
                  ? PhoneMissed
                  : outgoing ? PhoneOutgoing : PhoneIncoming;
                return (
                  <div key={call.id} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0">
                    <CallAvatar person={call.other_user} className="h-11 w-11 text-xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">{call.other_user.name || 'VindiStream member'}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                        <StatusIcon className={`h-3.5 w-3.5 ${call.status === 'rejected' || call.status === 'missed' ? 'text-red-500' : 'text-slate-400'}`} />
                        {callStatusLabel(call, user?.id || '')} · {formatCallTime(call.created_at)}
                      </p>
                    </div>
                    {call.call_type === 'video' ? <Video className="h-4 w-4 text-slate-400" /> : <Phone className="h-4 w-4 text-slate-400" />}
                    {call.status === 'active' && activeCall?.id !== call.id && (
                      <button
                        type="button"
                        onClick={() => { void connectToCall(call); }}
                        className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        Join
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </section>
  ) : null;

  if (!activeCall || !roomRef.current) return activeSection;

  const remoteHasVideo = remoteParticipants.some((participant) => (
    Array.from(participant.videoTrackPublications.values()).some((publication) => publication.track?.kind === Track.Kind.Video)
  ));
  const callDuration = `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')}`;
  const self = { id: user?.id || '', name: 'You', avatar_url: null };
  const room = roomRef.current;

  return (
    <>
      {activeSection}
      {createPortal(
        <section className="fixed inset-0 z-[110] flex flex-col bg-slate-950 text-white" aria-label="Active direct call">
        <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <CallAvatar person={activeCall.other_user} className="h-10 w-10 text-xs" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{activeCall.other_user.name || 'VindiStream member'}</p>
              <p className="text-xs text-emerald-300">{activeCall.call_type} call · {callDuration}</p>
            </div>
          </div>
          <button type="button" onClick={() => { void endCall(activeCall); }} className="flex h-11 w-11 items-center justify-center rounded-full bg-red-600 text-white hover:bg-red-700" aria-label="End call">
            <PhoneOff className="h-5 w-5" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-2">
          {remoteParticipants.flatMap((participant) => (
            Array.from(participant.audioTrackPublications.values())
              .filter((publication) => publication.track)
              .map((publication) => (
                <RemoteCallAudio key={`${participant.identity}-${publication.trackSid}`} publication={publication} />
              ))
          ))}
          {activeCall.call_type === 'video' && (
            cameraEnabled ? (
              <div className="relative min-h-56 overflow-hidden rounded-2xl bg-black">
                <LocalCallVideo room={room} />
                <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs">You</span>
              </div>
            ) : (
              <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl bg-slate-800">
                <CallAvatar person={self} className="h-16 w-16 text-sm" />
                <span className="mt-3 text-sm">Your camera is off</span>
              </div>
            )
          )}
          {remoteParticipants.map((participant) => <RemoteCallTile key={participant.identity} participant={participant} />)}
          {activeCall.call_type === 'video' && remoteParticipants.length === 0 && (
            <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl bg-slate-800">
              <CallAvatar person={activeCall.other_user} className="h-16 w-16 text-sm" />
              <span className="mt-3 text-sm">Waiting for {activeCall.other_user.name || 'the other person'}</span>
            </div>
          )}
          {activeCall.call_type === 'voice' && (
            <div className="col-span-full flex min-h-56 flex-col items-center justify-center">
              <CallAvatar person={remoteParticipants[0]
                ? { id: remoteParticipants[0].identity, name: remoteParticipants[0].name, avatar_url: null }
                : activeCall.other_user} className="h-24 w-24 text-xl" />
              <p className="mt-4 text-lg font-semibold">{remoteParticipants[0]?.name || activeCall.other_user.name || 'VindiStream member'}</p>
              <p className="mt-1 text-sm text-slate-400">{remoteParticipants.length > 0 ? 'Connected' : 'Waiting for the other person to join'}</p>
            </div>
          )}
          {activeCall.call_type === 'video' && remoteParticipants.length > 0 && !remoteHasVideo && (
            <p className="col-span-full text-center text-xs text-slate-400">The other person's camera is off.</p>
          )}
        </div>

        {callError && <p role="alert" className="px-4 pb-2 text-center text-xs text-red-300">{callError}</p>}
        <footer className="flex items-center justify-center gap-4 border-t border-white/10 p-4">
          <button type="button" onClick={() => { void toggleMicrophone(); }} className={`flex h-12 w-12 items-center justify-center rounded-full ${muted ? 'bg-red-600' : 'bg-white/15'}`} aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}>
            {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>
          {activeCall.call_type === 'video' && (
            <button type="button" onClick={() => { void toggleCamera(); }} className={`flex h-12 w-12 items-center justify-center rounded-full ${cameraEnabled ? 'bg-white/15' : 'bg-red-600'}`} aria-label={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}>
              {cameraEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
            </button>
          )}
          <button type="button" onClick={() => { void endCall(activeCall); }} className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600 hover:bg-red-700" aria-label="End call">
            <PhoneOff className="h-6 w-6" />
          </button>
        </footer>
        </section>,
        document.body,
      )}
    </>
  );
};

export default DirectCalls;
