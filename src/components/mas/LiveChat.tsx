import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { getVisitorLocation } from '@/lib/site-visitor-tracking';
import {
  MessageSquare, Send, X, Shield, Trash2, Ban, UserX,
  AlertTriangle, Clock, Loader2, ChevronDown, Settings,
  Users, Check, MapPin
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import LiveChatCall from '@/components/mas/LiveChatCall';

interface ChatMessage {
  id: string;
  stream_id: string;
  sender_id: string;
  nickname: string;
  message: string;
  is_deleted: boolean;
  deleted_by: string | null;
  created_at: string;
}

interface ChatBan {
  id: string;
  stream_id: string;
  banned_user_id: string;
  banned_nickname: string;
  banned_by: string;
  reason: string;
  created_at: string;
  expires_at: string | null;
}

interface ChatParticipant {
  id: string;
  participant_id: string;
  nickname: string;
  country: string | null;
  region: string | null;
  city: string | null;
  joined_at: string;
  last_seen_at: string;
  left_at: string | null;
  duration_seconds: number;
  messages_sent: number;
}

interface LiveChatProps {
  streamId: string;
  isBroadcaster?: boolean;
  onClose?: () => void;
  showCloseButton?: boolean;
  className?: string;
}

function getChatUserId(): string {
  let userId = localStorage.getItem('mas_chat_user_id');
  if (!userId) {
    userId = `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    localStorage.setItem('mas_chat_user_id', userId);
  }
  return userId;
}

function getChatNickname(): string {
  return localStorage.getItem('mas_chat_nickname') || '';
}

function setChatNickname(nickname: string): void {
  localStorage.setItem('mas_chat_nickname', nickname);
}

function createChatSessionId(): string {
  return `session_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

function getUserColor(nickname: string): string {
  const colors = [
    'from-cyan-500 to-blue-600',
    'from-emerald-500 to-green-600',
    'from-purple-500 to-indigo-600',
    'from-orange-500 to-amber-600',
    'from-pink-500 to-rose-600',
    'from-teal-500 to-cyan-600',
    'from-violet-500 to-purple-600',
    'from-red-500 to-orange-600',
  ];
  let hash = 0;
  for (let i = 0; i < nickname.length; i++) {
    hash = nickname.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

// Rate limit tracking (client-side)
const lastMessageTimes: number[] = [];
const RATE_LIMIT_WINDOW = 5000; // 5 seconds
const RATE_LIMIT_MAX = 3; // max 3 messages per window

function checkRateLimit(): { limited: boolean; waitSeconds: number } {
  const now = Date.now();
  // Remove old entries
  while (lastMessageTimes.length > 0 && now - lastMessageTimes[0] > RATE_LIMIT_WINDOW) {
    lastMessageTimes.shift();
  }
  if (lastMessageTimes.length >= RATE_LIMIT_MAX) {
    const waitMs = RATE_LIMIT_WINDOW - (now - lastMessageTimes[0]);
    return { limited: true, waitSeconds: Math.ceil(waitMs / 1000) };
  }
  return { limited: false, waitSeconds: 0 };
}

const LiveChat: React.FC<LiveChatProps> = ({
  streamId,
  isBroadcaster = false,
  onClose,
  showCloseButton = false,
  className = '',
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [nickname, setNickname] = useState(getChatNickname());
  const [showNicknamePrompt, setShowNicknamePrompt] = useState(!getChatNickname());
  const [nicknameInput, setNicknameInput] = useState(getChatNickname());
  const [sending, setSending] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);
  const [rateLimitTimer, setRateLimitTimer] = useState(0);
  const [isBanned, setIsBanned] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showModPanel, setShowModPanel] = useState(false);
  const [showParticipantPanel, setShowParticipantPanel] = useState(false);
  const [bans, setBans] = useState<ChatBan[]>([]);
  const [messageCount, setMessageCount] = useState(0);
  const [participantCount, setParticipantCount] = useState(0);
  const [participants, setParticipants] = useState<ChatParticipant[]>([]);
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const [participantLoadError, setParticipantLoadError] = useState(false);
  const [participantTime, setParticipantTime] = useState(Date.now());
  const [contextMenu, setContextMenu] = useState<{ messageId: string; senderId: string; nickname: string; x: number; y: number } | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const userId = useRef(getChatUserId());
  const autoScroll = useRef(true);
  const [sessionId] = useState(createChatSessionId);
  const nicknameRef = useRef(nickname);
  nicknameRef.current = nickname;

  // Load initial messages — direct table query
  useEffect(() => {
    if (!streamId) return;
    setLoading(true);

    const loadMessages = async () => {
      try {
        const { data, error } = await supabase
          .from('chat_messages')
          .select('*')
          .eq('stream_id', streamId)
          .order('created_at', { ascending: true })
          .limit(100);

        if (error) throw error;
        setMessages(data || []);
        setMessageCount(data?.length || 0);

        // Check if current user is banned
        const { data: banData } = await supabase
          .from('chat_bans')
          .select('*')
          .eq('stream_id', streamId)
          .eq('banned_user_id', userId.current)
          .limit(1);

        if (banData && banData.length > 0) {
          const ban = banData[0];
          if (!ban.expires_at || new Date(ban.expires_at) > new Date()) {
            setIsBanned(true);
          }
        }
      } catch (err) {
        console.error('Error loading chat messages:', err);
      } finally {
        setLoading(false);
      }
    };

    loadMessages();
  }, [streamId]);

  const loadParticipants = useCallback(async () => {
    if (!streamId || streamId.startsWith('local_')) return;
    setParticipantsLoading(true);
    try {
      const { data, error } = await supabase
        .from('live_chat_participants')
        .select('id, participant_id, nickname, country, region, city, joined_at, last_seen_at, left_at, duration_seconds, messages_sent')
        .eq('stream_id', streamId)
        .order('joined_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      setParticipants((data || []) as ChatParticipant[]);
      setParticipantLoadError(false);
    } catch (err) {
      console.error('Error loading live chat participant analytics:', err);
      setParticipantLoadError(true);
    } finally {
      setParticipantsLoading(false);
    }
  }, [streamId]);

  useEffect(() => {
    if (!isBroadcaster || !showParticipantPanel || !streamId || streamId.startsWith('local_')) return;

    void loadParticipants();
    const channel = supabase
      .channel(`live-chat-analytics:${streamId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'live_chat_participants',
        filter: `stream_id=eq.${streamId}`,
      }, () => {
        void loadParticipants();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isBroadcaster, showParticipantPanel, streamId, loadParticipants]);

  useEffect(() => {
    if (!showParticipantPanel) return;
    const interval = setInterval(() => setParticipantTime(Date.now()), 10000);
    return () => clearInterval(interval);
  }, [showParticipantPanel]);

  // Subscribe to realtime chat messages
  useEffect(() => {
    if (!streamId) return;

    const participantId = userId.current;
    let disposed = false;
    let sessionStarted = false;
    let sessionStarting = false;
    let heartbeat: ReturnType<typeof setInterval> | undefined;

    const channel = supabase
      .channel(`chat:${streamId}`, { config: { presence: { key: sessionId } } })
      .on('presence', { event: 'sync' }, () => {
        setParticipantCount(Object.keys(channel.presenceState()).length);
      })
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `stream_id=eq.${streamId}`,
        },
        (payload) => {
          const newMsg = payload.new as ChatMessage;
          setMessages(prev => {
            if (prev.some(m => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
          setMessageCount(prev => prev + 1);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'chat_messages',
          filter: `stream_id=eq.${streamId}`,
        },
        (payload) => {
          const updated = payload.new as ChatMessage;
          setMessages(prev => prev.map(m => m.id === updated.id ? updated : m));
        }
      )
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;

        if (!isBroadcaster) void channel.track({});

        if (isBroadcaster || streamId.startsWith('local_')) return;

        const startParticipantSession = async () => {
          if (sessionStarted || sessionStarting || disposed) return;
          sessionStarting = true;
          try {
            const location = await getVisitorLocation();
            if (disposed) return;
            const { error } = await supabase.rpc('start_live_chat_participant', {
              p_stream_id: streamId,
              p_participant_id: participantId,
              p_session_id: sessionId,
              p_nickname: nicknameRef.current || 'Guest',
              p_country: location.country || null,
              p_country_code: location.countryCode || null,
              p_region: location.region || null,
              p_city: location.city || null,
            });
            if (error) throw error;

            sessionStarted = true;
            if (disposed) {
              const { error: endError } = await supabase.rpc('end_live_chat_participant', {
                p_stream_id: streamId,
                p_participant_id: participantId,
                p_session_id: sessionId,
              });
              if (endError) console.error('Error ending live chat participant session:', endError);
              sessionStarted = false;
              return;
            }

            heartbeat = setInterval(() => {
              void supabase.rpc('heartbeat_live_chat_participant', {
                p_stream_id: streamId,
                p_participant_id: participantId,
                p_session_id: sessionId,
                p_nickname: nicknameRef.current || 'Guest',
              }).then(({ error: heartbeatError }) => {
                if (heartbeatError) console.error('Error updating live chat participant session:', heartbeatError);
              });
            }, 20000);
          } catch (err) {
            console.error('Error starting live chat participant session:', err);
          } finally {
            sessionStarting = false;
          }
        };

        void startParticipantSession();
      });

    return () => {
      disposed = true;
      if (heartbeat) clearInterval(heartbeat);
      if (!isBroadcaster && !streamId.startsWith('local_') && sessionStarted) {
        void supabase.rpc('end_live_chat_participant', {
          p_stream_id: streamId,
          p_participant_id: participantId,
          p_session_id: sessionId,
        }).then(({ error }) => {
          if (error) console.error('Error ending live chat participant session:', error);
        });
      }
      supabase.removeChannel(channel);
    };
  }, [streamId, sessionId, isBroadcaster]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (autoScroll.current) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  const handleScroll = useCallback(() => {
    if (!chatContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
    autoScroll.current = scrollHeight - scrollTop - clientHeight < 80;
  }, []);

  // Rate limit countdown
  useEffect(() => {
    if (!rateLimited || rateLimitTimer <= 0) return;
    const interval = setInterval(() => {
      setRateLimitTimer(prev => {
        if (prev <= 1) {
          setRateLimited(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [rateLimited, rateLimitTimer]);

  const handleSetNickname = () => {
    const trimmed = nicknameInput.trim().slice(0, 30);
    if (!trimmed) {
      toast({ title: 'Nickname Required', description: 'Please enter a nickname to join chat.' });
      return;
    }
    setNickname(trimmed);
    setChatNickname(trimmed);
    setShowNicknamePrompt(false);
  };

  // Send message — direct table insert
  const handleSendMessage = async () => {
    if (!chatInput.trim() || !nickname || sending || rateLimited || isBanned) return;

    // Client-side rate limiting
    const rl = checkRateLimit();
    if (rl.limited) {
      setRateLimited(true);
      setRateLimitTimer(rl.waitSeconds);
      return;
    }

    const messageText = chatInput.trim();
    setChatInput('');
    setSending(true);

    try {
      const { error } = await supabase
        .from('chat_messages')
        .insert({
          stream_id: streamId,
          sender_id: userId.current,
          nickname,
          message: messageText,
          is_deleted: false,
        });

      if (error) throw error;
      lastMessageTimes.push(Date.now());
      autoScroll.current = true;
    } catch (err) {
      console.error('Error sending message:', err);
      setChatInput(messageText);
      toast({ title: 'Send Failed', description: 'Could not send message. Please try again.' });
    } finally {
      setSending(false);
    }
  };

  // Delete message — direct table update
  const handleDeleteMessage = async (messageId: string) => {
    try {
      await supabase
        .from('chat_messages')
        .update({ is_deleted: true, deleted_by: userId.current })
        .eq('id', messageId);
      setContextMenu(null);
      toast({ title: 'Message Deleted' });
    } catch (err) {
      console.error('Error deleting message:', err);
    }
  };

  // Ban user — direct table insert
  const handleBanUser = async (bannedUserId: string, bannedNickname: string, duration?: number) => {
    try {
      const expiresAt = duration
        ? new Date(Date.now() + duration * 60 * 1000).toISOString()
        : null;

      await supabase
        .from('chat_bans')
        .insert({
          stream_id: streamId,
          banned_user_id: bannedUserId,
          banned_nickname: bannedNickname,
          banned_by: userId.current,
          reason: 'Banned by broadcaster',
          expires_at: expiresAt,
        });

      setContextMenu(null);
      toast({ title: `${bannedNickname} Banned`, description: duration ? `Banned for ${duration} minutes` : 'Permanently banned from this stream' });
      loadBans();
    } catch (err) {
      console.error('Error banning user:', err);
    }
  };

  // Unban user — direct table delete
  const handleUnbanUser = async (bannedUserId: string) => {
    try {
      await supabase
        .from('chat_bans')
        .delete()
        .eq('stream_id', streamId)
        .eq('banned_user_id', bannedUserId);
      toast({ title: 'User Unbanned' });
      loadBans();
    } catch (err) {
      console.error('Error unbanning user:', err);
    }
  };

  // Load bans — direct table query
  const loadBans = async () => {
    try {
      const { data } = await supabase
        .from('chat_bans')
        .select('*')
        .eq('stream_id', streamId)
        .order('created_at', { ascending: false });
      setBans(data || []);
    } catch (err) {
      console.error('Error loading bans:', err);
    }
  };

  const handleContextMenu = (e: React.MouseEvent, msg: ChatMessage) => {
    if (!isBroadcaster) return;
    e.preventDefault();
    setContextMenu({
      messageId: msg.id,
      senderId: msg.sender_id,
      nickname: msg.nickname,
      x: e.clientX,
      y: e.clientY,
    });
  };

  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    if (contextMenu) {
      document.addEventListener('click', handleClick);
      return () => document.removeEventListener('click', handleClick);
    }
  }, [contextMenu]);

  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Nickname prompt
  if (showNicknamePrompt) {
    return (
      <div className={`flex flex-col rounded-2xl bg-gray-900/80 border border-gray-800/50 overflow-hidden ${className}`}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800/50">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-cyan-400" />
            <span className="text-sm font-semibold text-white">Live Chat</span>
          </div>
          {showCloseButton && onClose && (
            <button onClick={onClose} className="p-1 text-gray-500 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6">
          <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center mb-4">
            <Users className="w-7 h-7 text-cyan-400" />
          </div>
          <h3 className="text-lg font-bold text-white mb-1">Join the Chat</h3>
          <p className="text-sm text-gray-400 text-center mb-5">Choose a nickname to start chatting</p>
          <div className="w-full max-w-xs space-y-3">
            <input
              type="text"
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSetNickname()}
              placeholder="Enter nickname..."
              maxLength={30}
              className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-cyan-500 transition-colors"
            />
            <button
              onClick={handleSetNickname}
              className="w-full px-4 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold text-sm hover:shadow-lg hover:shadow-cyan-500/25 transition-all"
            >
              Join Chat
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col rounded-2xl bg-gray-900/80 border border-gray-800/50 overflow-hidden ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800/50 flex-shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-cyan-400" />
          <span className="text-sm font-semibold text-white">Live Chat</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-800 text-gray-500">{messageCount}</span>
          <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400" title="Participants connected to chat">
            <Users className="w-3 h-3" /> {participantCount}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <LiveChatCall streamId={streamId} nickname={nickname || 'Guest'} />
          {isBroadcaster && (
            <button
              onClick={() => setShowParticipantPanel(!showParticipantPanel)}
              className={`p-1.5 rounded-lg transition-colors ${showParticipantPanel ? 'bg-cyan-500/15 text-cyan-400' : 'text-gray-500 hover:text-white hover:bg-white/5'}`}
              title="Audience analytics"
            >
              <Users className="w-3.5 h-3.5" />
            </button>
          )}
          {isBroadcaster && (
            <button
              onClick={() => { setShowModPanel(!showModPanel); if (!showModPanel) loadBans(); }}
              className={`p-1.5 rounded-lg transition-colors ${showModPanel ? 'bg-amber-500/15 text-amber-400' : 'text-gray-500 hover:text-white hover:bg-white/5'}`}
              title="Moderation"
            >
              <Shield className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => { setShowNicknamePrompt(true); setNicknameInput(nickname); }}
            className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/5 transition-colors"
            title={`Chatting as: ${nickname}`}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          {showCloseButton && onClose && (
            <button onClick={onClose} className="lg:hidden p-1 text-gray-500 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Moderation Panel */}
      {showModPanel && isBroadcaster && (
        <div className="px-4 py-3 border-b border-gray-800/50 bg-amber-500/5">
          <div className="flex items-center gap-2 mb-2">
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-xs font-semibold text-amber-400">Moderation Panel</span>
          </div>
          {bans.length === 0 ? (
            <p className="text-xs text-gray-500">No banned users. Right-click messages to moderate.</p>
          ) : (
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {bans.map(ban => (
                <div key={ban.id} className="flex items-center justify-between p-2 rounded-lg bg-gray-800/50">
                  <div>
                    <span className="text-xs font-medium text-white">{ban.banned_nickname}</span>
                    {ban.expires_at && (
                      <span className="text-[10px] text-gray-500 ml-2">
                        Expires: {new Date(ban.expires_at).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => handleUnbanUser(ban.banned_user_id)}
                    className="text-[10px] px-2 py-1 rounded bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                  >
                    Unban
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showParticipantPanel && isBroadcaster && (
        <div className="max-h-64 overflow-y-auto px-4 py-3 border-b border-gray-800/50 bg-cyan-500/5">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Users className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-xs font-semibold text-cyan-400">Audience Analytics</span>
              <span className="text-[10px] text-gray-500">{participantCount} connected now</span>
            </div>
            <button onClick={() => void loadParticipants()} className="text-[10px] text-gray-500 hover:text-white">Refresh</button>
          </div>
          <p className="text-[10px] text-gray-600 mb-2">Approximate location · connection time · chat messages</p>
          {participantLoadError && (
            <p className="text-xs text-amber-400 py-2">Could not load participant analytics. Check your connection and database migration status.</p>
          )}
          {participantsLoading && participants.length === 0 ? (
            <div className="flex justify-center py-3"><Loader2 className="w-4 h-4 text-gray-500 animate-spin" /></div>
          ) : participants.length === 0 ? (
            <p className="text-xs text-gray-500 py-2">No participant sessions recorded yet.</p>
          ) : (
            <div className="space-y-1.5">
              {participants.map((participant) => {
                const lastSeen = new Date(participant.last_seen_at).getTime();
                const isConnected = !participant.left_at && participantTime - lastSeen < 45000;
                const connectedUntil = participant.left_at
                  ? new Date(participant.left_at).getTime()
                  : isConnected ? participantTime : lastSeen;
                const durationSeconds = Math.max(
                  participant.duration_seconds,
                  Math.floor((connectedUntil - new Date(participant.joined_at).getTime()) / 1000),
                );
                const duration = `${Math.floor(durationSeconds / 60)}m ${durationSeconds % 60}s`;
                const location = [participant.city, participant.region, participant.country].filter(Boolean).join(', ');

                return (
                  <div key={participant.id} className="flex items-center justify-between gap-3 rounded-lg bg-gray-900/60 px-2.5 py-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-medium text-white">{participant.nickname}</span>
                        <span className={`text-[9px] ${isConnected ? 'text-emerald-400' : 'text-gray-600'}`}>
                          {isConnected ? 'Connected' : 'Offline'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 mt-0.5 text-[10px] text-gray-500">
                        <MapPin className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{location || 'Location unavailable'}</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[10px] text-gray-300">{duration}</div>
                      <div className="text-[9px] text-gray-600">{participant.messages_sent} messages</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Banned notice */}
      {isBanned && (
        <div className="px-4 py-3 bg-red-500/10 border-b border-red-500/20">
          <div className="flex items-center gap-2">
            <Ban className="w-4 h-4 text-red-400" />
            <span className="text-xs text-red-400 font-medium">You have been banned from this chat</span>
          </div>
        </div>
      )}

      {/* Messages */}
      <div
        ref={chatContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-4 space-y-2.5"
      >
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-5 h-5 text-gray-500 animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <MessageSquare className="w-8 h-8 text-gray-700 mb-2" />
            <p className="text-sm text-gray-500">No messages yet</p>
            <p className="text-xs text-gray-600">Be the first to say something!</p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.is_deleted) {
              return (
                <div key={msg.id} className="px-3 py-1.5 rounded-lg bg-gray-800/20">
                  <p className="text-xs text-gray-600 italic">Message deleted by moderator</p>
                </div>
              );
            }

            const isOwn = msg.sender_id === userId.current;
            const colorClass = getUserColor(msg.nickname);

            return (
              <div
                key={msg.id}
                className="group"
                onContextMenu={(e) => handleContextMenu(e, msg)}
              >
                <div className="flex items-start gap-2">
                  <div className={`w-7 h-7 rounded-full bg-gradient-to-br ${colorClass} flex items-center justify-center flex-shrink-0`}>
                    <span className="text-[10px] font-bold text-white">{msg.nickname[0]?.toUpperCase()}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-semibold ${isOwn ? 'text-cyan-400' : 'text-gray-300'}`}>
                        {msg.nickname}
                        {isOwn && <span className="text-gray-600 ml-1">(you)</span>}
                      </span>
                      <span className="text-[10px] text-gray-600">{formatTime(msg.created_at)}</span>
                      {isBroadcaster && !isOwn && (
                        <button
                          onClick={(e) => handleContextMenu(e, msg)}
                          className="opacity-0 group-hover:opacity-100 p-0.5 text-gray-600 hover:text-red-400 transition-all"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-sm text-gray-300 break-words leading-relaxed">{msg.message}</p>
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Input */}
      <div className="p-3 border-t border-gray-800/50 flex-shrink-0">
        {rateLimited && (
          <div className="flex items-center gap-2 mb-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
            <Clock className="w-3 h-3 text-amber-400" />
            <span className="text-[10px] text-amber-400">Slow mode: wait {rateLimitTimer}s</span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <div className="flex-1 relative">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value.slice(0, 500))}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
              placeholder={isBanned ? 'You are banned...' : 'Type a message...'}
              disabled={isBanned}
              maxLength={500}
              className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors pr-10"
            />
            {chatInput.length > 400 && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gray-500">
                {500 - chatInput.length}
              </span>
            )}
          </div>
          <button
            onClick={handleSendMessage}
            disabled={!chatInput.trim() || sending || rateLimited || isBanned}
            className="p-2 rounded-lg bg-cyan-500 text-white hover:bg-cyan-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
        <div className="flex items-center justify-between mt-1.5 px-1">
          <span className="text-[10px] text-gray-600">
            Chatting as <span className="text-gray-400 font-medium">{nickname}</span>
          </span>
        </div>
      </div>

      {/* Context Menu (Moderator) */}
      {contextMenu && isBroadcaster && (
        <div
          className="fixed z-[100] bg-gray-900 border border-gray-700 rounded-xl shadow-2xl shadow-black/50 overflow-hidden min-w-[180px]"
          style={{ top: contextMenu.y, left: Math.min(contextMenu.x, window.innerWidth - 200) }}
        >
          <div className="px-3 py-2 border-b border-gray-800/50">
            <span className="text-xs font-semibold text-gray-400">{contextMenu.nickname}</span>
          </div>
          <button
            onClick={() => handleDeleteMessage(contextMenu.messageId)}
            className="flex items-center gap-2 w-full px-3 py-2.5 text-sm text-gray-300 hover:bg-red-500/10 hover:text-red-400 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Message
          </button>
          <button
            onClick={() => handleBanUser(contextMenu.senderId, contextMenu.nickname, 5)}
            className="flex items-center gap-2 w-full px-3 py-2.5 text-sm text-gray-300 hover:bg-amber-500/10 hover:text-amber-400 transition-colors"
          >
            <Clock className="w-3.5 h-3.5" /> Timeout (5 min)
          </button>
          <button
            onClick={() => handleBanUser(contextMenu.senderId, contextMenu.nickname, 30)}
            className="flex items-center gap-2 w-full px-3 py-2.5 text-sm text-gray-300 hover:bg-amber-500/10 hover:text-amber-400 transition-colors"
          >
            <UserX className="w-3.5 h-3.5" /> Timeout (30 min)
          </button>
          <button
            onClick={() => handleBanUser(contextMenu.senderId, contextMenu.nickname)}
            className="flex items-center gap-2 w-full px-3 py-2.5 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <Ban className="w-3.5 h-3.5" /> Ban from Chat
          </button>
        </div>
      )}
    </div>
  );
};

export default LiveChat;
