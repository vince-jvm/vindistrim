import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import {
  MessageSquare, Send, X, Shield, Trash2, Ban, UserX,
  Clock, Loader2, ChevronDown, Settings, Users, Check,
  AlertTriangle, Timer, Unlock, Bell
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface ChatMessage {
  id: string;
  room_code: string;
  sender_id: string;
  nickname: string;
  message: string;
  is_deleted: boolean;
  deleted_by: string | null;
  is_system?: boolean;
  created_at: string;
}

interface ChatBan {
  id: string;
  room_code: string;
  user_id: string;
  nickname: string;
  ban_type: string;
  banned_by: string;
  banned_by_nickname: string;
  expires_at: string | null;
  reason: string | null;
  created_at: string;
}

interface ServiceChatProps {
  roomCode: string;
  isHost?: boolean;
  onClose?: () => void;
  showCloseButton?: boolean;
  className?: string;
  isVisible?: boolean;
  onUnreadChange?: (count: number) => void;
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

function getUserColor(nickname: string): string {
  const colors = [
    'from-cyan-500 to-blue-600', 'from-emerald-500 to-green-600',
    'from-purple-500 to-indigo-600', 'from-orange-500 to-amber-600',
    'from-pink-500 to-rose-600', 'from-teal-500 to-cyan-600',
    'from-violet-500 to-purple-600', 'from-red-500 to-orange-600',
  ];
  let hash = 0;
  for (let i = 0; i < nickname.length; i++) hash = nickname.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

const lastMessageTimes: number[] = [];
const RATE_LIMIT_WINDOW = 5000;
const RATE_LIMIT_MAX = 3;

function checkRateLimit(): { limited: boolean; waitSeconds: number } {
  const now = Date.now();
  while (lastMessageTimes.length > 0 && now - lastMessageTimes[0] > RATE_LIMIT_WINDOW) lastMessageTimes.shift();
  if (lastMessageTimes.length >= RATE_LIMIT_MAX) {
    return { limited: true, waitSeconds: Math.ceil((RATE_LIMIT_WINDOW - (now - lastMessageTimes[0])) / 1000) };
  }
  return { limited: false, waitSeconds: 0 };
}

const ServiceChat: React.FC<ServiceChatProps> = ({
  roomCode,
  isHost = false,
  onClose,
  showCloseButton = false,
  className = '',
  isVisible = true,
  onUnreadChange,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [nickname, setNickname] = useState(getChatNickname());
  const [showNicknamePrompt, setShowNicknamePrompt] = useState(!getChatNickname());
  const [nicknameInput, setNicknameInput] = useState(getChatNickname());
  const [sending, setSending] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);
  const [rateLimitTimer, setRateLimitTimer] = useState(0);
  const [loading, setLoading] = useState(true);
  const [messageCount, setMessageCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);

  // Moderation state
  const [showModPanel, setShowModPanel] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; message: ChatMessage } | null>(null);
  const [bannedUsers, setBannedUsers] = useState<ChatBan[]>([]);
  const [slowMode, setSlowMode] = useState(false);
  const [slowModeInterval, setSlowModeInterval] = useState(10);
  const [lastSlowModeSend, setLastSlowModeSend] = useState(0);
  const [slowModeCountdown, setSlowModeCountdown] = useState(0);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const userId = useRef(getChatUserId());
  const autoScroll = useRef(true);

  // Load messages
  useEffect(() => {
    if (!roomCode) return;
    setLoading(true);
    const loadMessages = async () => {
      try {
        const { data } = await supabase.from('service_chat_messages').select('*').eq('room_code', roomCode).order('created_at', { ascending: true }).limit(200);
        setMessages(data || []);
        setMessageCount(data?.length || 0);
      } catch (err) { console.error(err); }
      setLoading(false);
    };
    loadMessages();
  }, [roomCode]);

  // Real-time subscription
  useEffect(() => {
    if (!roomCode) return;
    const channel = supabase
      .channel(`service-chat:${roomCode}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'service_chat_messages', filter: `room_code=eq.${roomCode}` }, (payload) => {
        const newMsg = payload.new as ChatMessage;
        setMessages(prev => {
          if (prev.some(m => m.id === newMsg.id)) return prev;
          const next = [...prev, newMsg];
          setMessageCount(next.length);
          return next;
        });

        const isOwnMessage = newMsg.sender_id === userId.current;
        if (!isOwnMessage && !isVisible) {
          setUnreadCount(prev => {
            const next = prev + 1;
            onUnreadChange?.(next);
            return next;
          });
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'service_chat_messages', filter: `room_code=eq.${roomCode}` }, (payload) => {
        const updated = payload.new as ChatMessage;
        setMessages(prev => prev.map(m => m.id === updated.id ? updated : m));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [roomCode, isVisible, onUnreadChange]);

  useEffect(() => {
    if (!isVisible) return;
    if (unreadCount === 0) return;
    setUnreadCount(0);
    onUnreadChange?.(0);
  }, [isVisible, unreadCount, onUnreadChange]);

  // Load bans for this room (host only)
  useEffect(() => {
    if (!isHost || !roomCode) return;
    const loadBans = async () => {
      const { data } = await supabase.from('service_chat_bans').select('*').eq('room_code', roomCode);
      setBannedUsers(data || []);
    };
    loadBans();
  }, [isHost, roomCode]);

  // Load slow mode setting
  useEffect(() => {
    if (!roomCode) return;
    const loadSlowMode = async () => {
      const { data } = await supabase.from('interactive_service_rooms').select('slow_mode_enabled, slow_mode_interval').eq('room_code', roomCode).single();
      if (data) {
        setSlowMode(data.slow_mode_enabled || false);
        setSlowModeInterval(data.slow_mode_interval || 10);
      }
    };
    loadSlowMode();
    // Subscribe to slow mode changes
    const channel = supabase.channel(`slow-mode:${roomCode}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'interactive_service_rooms', filter: `room_code=eq.${roomCode}` }, (payload) => {
        const updated = payload.new as any;
        if (updated.slow_mode_enabled !== undefined) setSlowMode(updated.slow_mode_enabled);
        if (updated.slow_mode_interval) setSlowModeInterval(updated.slow_mode_interval);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [roomCode]);

  // Slow mode countdown
  useEffect(() => {
    if (!slowMode || slowModeCountdown <= 0) return;
    const interval = setInterval(() => {
      setSlowModeCountdown(prev => { if (prev <= 1) return 0; return prev - 1; });
    }, 1000);
    return () => clearInterval(interval);
  }, [slowMode, slowModeCountdown]);

  // Auto-scroll
  useEffect(() => {
    if (autoScroll.current) chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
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
      setRateLimitTimer(prev => { if (prev <= 1) { setRateLimited(false); return 0; } return prev - 1; });
    }, 1000);
    return () => clearInterval(interval);
  }, [rateLimited, rateLimitTimer]);

  // Close context menu on click outside
  useEffect(() => {
    if (!contextMenu) return;
    const handler = () => setContextMenu(null);
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, [contextMenu]);

  const handleSetNickname = () => {
    const trimmed = nicknameInput.trim().slice(0, 30);
    if (!trimmed) { toast({ title: 'Nickname Required' }); return; }
    setNickname(trimmed);
    setChatNickname(trimmed);
    setShowNicknamePrompt(false);
  };

  const isUserBanned = useCallback((senderId: string): boolean => {
    return bannedUsers.some(b => b.user_id === senderId && (!b.expires_at || new Date(b.expires_at) > new Date()));
  }, [bannedUsers]);

  const handleSendMessage = async () => {
    if (!chatInput.trim() || !nickname || sending || rateLimited) return;

    // Check if user is banned
    if (isUserBanned(userId.current)) {
      toast({ title: 'You are banned from this chat' });
      return;
    }

    // Check slow mode
    if (slowMode && !isHost) {
      const now = Date.now();
      const elapsed = (now - lastSlowModeSend) / 1000;
      if (elapsed < slowModeInterval) {
        setSlowModeCountdown(Math.ceil(slowModeInterval - elapsed));
        return;
      }
    }

    const rl = checkRateLimit();
    if (rl.limited) { setRateLimited(true); setRateLimitTimer(rl.waitSeconds); return; }

    const messageText = chatInput.trim();
    const optimisticId = `temp-${Date.now()}`;
    const optimisticMessage: ChatMessage = {
      id: optimisticId,
      room_code: roomCode,
      sender_id: userId.current,
      nickname,
      message: messageText,
      is_deleted: false,
      deleted_by: null,
      created_at: new Date().toISOString(),
    };

    setMessages(prev => {
      const next = [...prev, optimisticMessage];
      setMessageCount(next.length);
      return next;
    });
    setChatInput('');
    setSending(true);

    try {
      const { data, error } = await supabase.from('service_chat_messages').insert({
        room_code: roomCode, sender_id: userId.current, nickname, message: messageText, is_deleted: false,
      }).select('*').single();
      if (error) throw error;

      if (data) {
        setMessages(prev => prev.map(m => (m.id === optimisticId ? data as ChatMessage : m)));
      }

      lastMessageTimes.push(Date.now());
      if (slowMode) { setLastSlowModeSend(Date.now()); setSlowModeCountdown(slowModeInterval); }
      autoScroll.current = true;
    } catch (err: any) {
      setMessages(prev => {
        const next = prev.filter(m => m.id !== optimisticId);
        setMessageCount(next.length);
        return next;
      });
      setChatInput(messageText);
      toast({ title: 'Send Failed', description: 'Could not send message.' });
    } finally { setSending(false); }
  };

  const handleDeleteMessage = async (messageId: string) => {
    await supabase.from('service_chat_messages').update({ is_deleted: true, deleted_by: userId.current }).eq('id', messageId);
    setContextMenu(null);
    toast({ title: 'Message Deleted' });
  };

  const handleTimeoutUser = async (senderId: string, senderNickname: string, minutes: number) => {
    const expiresAt = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    await supabase.from('service_chat_bans').insert({
      room_code: roomCode, user_id: senderId, nickname: senderNickname,
      ban_type: 'timeout', banned_by: userId.current, banned_by_nickname: nickname,
      expires_at: expiresAt, reason: `Timed out for ${minutes} minutes`,
    });
    setBannedUsers(prev => [...prev, { id: '', room_code: roomCode, user_id: senderId, nickname: senderNickname, ban_type: 'timeout', banned_by: userId.current, banned_by_nickname: nickname, expires_at: expiresAt, reason: `Timed out for ${minutes} minutes`, created_at: new Date().toISOString() }]);
    setContextMenu(null);
    toast({ title: `${senderNickname} timed out for ${minutes}m` });
  };

  const handleBanUser = async (senderId: string, senderNickname: string) => {
    await supabase.from('service_chat_bans').insert({
      room_code: roomCode, user_id: senderId, nickname: senderNickname,
      ban_type: 'permanent', banned_by: userId.current, banned_by_nickname: nickname,
      reason: 'Permanently banned',
    });
    setBannedUsers(prev => [...prev, { id: '', room_code: roomCode, user_id: senderId, nickname: senderNickname, ban_type: 'permanent', banned_by: userId.current, banned_by_nickname: nickname, expires_at: null, reason: 'Permanently banned', created_at: new Date().toISOString() }]);
    setContextMenu(null);
    toast({ title: `${senderNickname} banned from chat` });
  };

  const handleUnbanUser = async (ban: ChatBan) => {
    await supabase.from('service_chat_bans').delete().eq('user_id', ban.user_id).eq('room_code', roomCode);
    setBannedUsers(prev => prev.filter(b => b.user_id !== ban.user_id));
    toast({ title: `${ban.nickname} unbanned` });
  };

  const toggleSlowMode = async () => {
    const newVal = !slowMode;
    setSlowMode(newVal);
    await supabase.from('interactive_service_rooms').update({ slow_mode_enabled: newVal, slow_mode_interval: slowModeInterval }).eq('room_code', roomCode);
    toast({ title: newVal ? `Slow mode ON (${slowModeInterval}s)` : 'Slow mode OFF' });
  };

  const handleContextMenu = (e: React.MouseEvent, msg: ChatMessage) => {
    if (!isHost || msg.sender_id === userId.current) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.target as HTMLElement).closest('.group')?.getBoundingClientRect();
    setContextMenu({ x: e.clientX, y: rect ? rect.bottom : e.clientY, message: msg });
  };

  const formatTime = (dateStr: string) => new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // Nickname prompt
  if (showNicknamePrompt) {
    return (
      <div className={`flex flex-col min-h-0 rounded-2xl bg-gray-900/80 border border-gray-800/50 overflow-hidden ${className}`}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800/50">
          <div className="flex items-center gap-2"><MessageSquare className="w-4 h-4 text-purple-400" /><span className="text-sm font-semibold text-white">Service Chat</span></div>
          {showCloseButton && onClose && <button onClick={onClose} className="p-1 text-gray-500 hover:text-white"><X className="w-4 h-4" /></button>}
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6">
          <div className="w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center mb-4"><Users className="w-7 h-7 text-purple-400" /></div>
          <h3 className="text-lg font-bold text-white mb-1">Join the Chat</h3>
          <p className="text-sm text-gray-400 text-center mb-5">Choose a nickname to start chatting</p>
          <div className="w-full max-w-xs space-y-3">
            <input type="text" value={nicknameInput} onChange={(e) => setNicknameInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSetNickname()}
              placeholder="Enter nickname..." maxLength={30} className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-purple-500" />
            <button onClick={handleSetNickname} className="w-full px-4 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold text-sm hover:shadow-lg hover:shadow-purple-500/25 transition-all">Join Chat</button>
          </div>
        </div>
      </div>
    );
  }

  const activeBans = bannedUsers.filter(b => !b.expires_at || new Date(b.expires_at) > new Date());

  return (
    <div className={`flex flex-col min-h-0 rounded-2xl bg-gray-900/80 border border-gray-800/50 overflow-hidden ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800/50 flex-shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-purple-400" />
          <span className="text-sm font-semibold text-white">Service Chat</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-800 text-gray-500">{messageCount}</span>
          {unreadCount > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/30 inline-flex items-center gap-1">
              <Bell className="w-2.5 h-2.5" /> {unreadCount}
            </span>
          )}
          {slowMode && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/20"><Timer className="w-2.5 h-2.5 inline mr-0.5" />Slow</span>}
        </div>
        <div className="flex items-center gap-1.5">
          {isHost && (
            <button onClick={() => setShowModPanel(!showModPanel)} className={`p-1.5 rounded-lg transition-colors ${showModPanel ? 'bg-red-500/15 text-red-400' : 'text-gray-500 hover:text-white hover:bg-white/5'}`} title="Moderation">
              <Shield className="w-3.5 h-3.5" />
            </button>
          )}
          <button onClick={() => { setShowNicknamePrompt(true); setNicknameInput(nickname); }} className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/5 transition-colors" title={`Chatting as: ${nickname}`}>
            <Settings className="w-3.5 h-3.5" />
          </button>
          {showCloseButton && onClose && <button onClick={onClose} className="p-1 text-gray-500 hover:text-white"><X className="w-4 h-4" /></button>}
        </div>
      </div>

      {/* Moderation Panel */}
      {isHost && showModPanel && (
        <div className="px-3 py-2.5 border-b border-gray-800/50 bg-gray-800/30 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-red-400 flex items-center gap-1.5"><Shield className="w-3 h-3" /> Moderation</span>
            <button onClick={() => setShowModPanel(false)} className="p-0.5 text-gray-500 hover:text-white"><X className="w-3 h-3" /></button>
          </div>
          {/* Slow Mode Toggle */}
          <div className="flex items-center justify-between p-2 rounded-lg bg-gray-800/50">
            <div className="flex items-center gap-2">
              <Timer className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-xs text-gray-300">Slow Mode ({slowModeInterval}s)</span>
            </div>
            <button onClick={toggleSlowMode} className={`relative w-9 h-5 rounded-full transition-colors ${slowMode ? 'bg-amber-500' : 'bg-gray-700'}`}>
              <div className="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform" style={{ transform: slowMode ? 'translateX(18px)' : 'translateX(2px)' }} />
            </button>
          </div>
          {/* Banned Users */}
          {activeBans.length > 0 && (
            <div className="space-y-1">
              <span className="text-[10px] text-gray-500 font-semibold">BANNED ({activeBans.length})</span>
              {activeBans.map(ban => (
                <div key={ban.user_id} className="flex items-center justify-between p-1.5 rounded bg-red-500/5 border border-red-500/10">
                  <div className="flex items-center gap-1.5">
                    <Ban className="w-3 h-3 text-red-400" />
                    <span className="text-[10px] text-gray-300">{ban.nickname}</span>
                    <span className="text-[9px] text-gray-600">{ban.ban_type === 'timeout' && ban.expires_at ? `until ${new Date(ban.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'permanent'}</span>
                  </div>
                  <button onClick={() => handleUnbanUser(ban)} className="p-0.5 text-gray-500 hover:text-emerald-400" title="Unban"><Unlock className="w-3 h-3" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages */}
      <div ref={chatContainerRef} onScroll={handleScroll} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2.5">
        {loading ? (
          <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 text-gray-500 animate-spin" /></div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <MessageSquare className="w-8 h-8 text-gray-700 mb-2" /><p className="text-sm text-gray-500">No messages yet</p><p className="text-xs text-gray-600">Be the first to say something!</p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.is_deleted) return <div key={msg.id} className="px-3 py-1.5 rounded-lg bg-gray-800/20"><p className="text-xs text-gray-600 italic">Message deleted by moderator</p></div>;
            if (msg.is_system) return <div key={msg.id} className="px-3 py-1.5 rounded-lg bg-purple-500/5 border border-purple-500/10"><p className="text-xs text-purple-400 italic">{msg.message}</p></div>;

            const isOwn = msg.sender_id === userId.current;
            const colorClass = getUserColor(msg.nickname);
            const isBanned = isUserBanned(msg.sender_id);

            return (
              <div key={msg.id} className="group" onContextMenu={(e) => handleContextMenu(e, msg)}>
                <div className="flex items-start gap-2">
                  <div className={`w-7 h-7 rounded-full bg-gradient-to-br ${colorClass} flex items-center justify-center flex-shrink-0`}>
                    <span className="text-[10px] font-bold text-white">{msg.nickname[0]?.toUpperCase()}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-semibold ${isOwn ? 'text-purple-400' : isBanned ? 'text-red-400 line-through' : 'text-gray-300'}`}>
                        {msg.nickname}{isOwn && <span className="text-gray-600 ml-1">(you)</span>}
                      </span>
                      <span className="text-[10px] text-gray-600">{formatTime(msg.created_at)}</span>
                      {isHost && !isOwn && (
                        <button onClick={() => handleDeleteMessage(msg.id)} className="opacity-0 group-hover:opacity-100 p-0.5 text-gray-600 hover:text-red-400 transition-all">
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

      {/* Context Menu */}
      {contextMenu && (
        <div className="fixed z-50 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl overflow-hidden min-w-[180px]" style={{ left: Math.min(contextMenu.x, window.innerWidth - 200), top: Math.min(contextMenu.y, window.innerHeight - 250) }}>
          <div className="px-3 py-2 border-b border-gray-800">
            <span className="text-xs font-bold text-gray-400">{contextMenu.message.nickname}</span>
          </div>
          <button onClick={() => handleDeleteMessage(contextMenu.message.id)} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 transition-colors">
            <Trash2 className="w-3.5 h-3.5 text-red-400" /> Delete Message
          </button>
          <button onClick={() => handleTimeoutUser(contextMenu.message.sender_id, contextMenu.message.nickname, 5)} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 transition-colors">
            <Clock className="w-3.5 h-3.5 text-amber-400" /> Timeout 5 min
          </button>
          <button onClick={() => handleTimeoutUser(contextMenu.message.sender_id, contextMenu.message.nickname, 30)} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 transition-colors">
            <Clock className="w-3.5 h-3.5 text-orange-400" /> Timeout 30 min
          </button>
          <button onClick={() => handleBanUser(contextMenu.message.sender_id, contextMenu.message.nickname)} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-400 hover:bg-red-500/10 transition-colors">
            <Ban className="w-3.5 h-3.5" /> Ban from Chat
          </button>
        </div>
      )}

      {/* Input */}
      <div className="p-3 border-t border-gray-800/50 flex-shrink-0">
        {rateLimited && (
          <div className="flex items-center gap-2 mb-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
            <Clock className="w-3 h-3 text-amber-400" /><span className="text-[10px] text-amber-400">Rate limited: wait {rateLimitTimer}s</span>
          </div>
        )}
        {slowMode && !isHost && slowModeCountdown > 0 && (
          <div className="flex items-center gap-2 mb-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
            <Timer className="w-3 h-3 text-amber-400" /><span className="text-[10px] text-amber-400">Slow mode: wait {slowModeCountdown}s</span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <div className="flex-1 relative">
            <input type="text" value={chatInput} onChange={(e) => setChatInput(e.target.value.slice(0, 500))} onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
              placeholder="Type a message..." maxLength={500} className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-purple-500 transition-colors pr-10" />
            {chatInput.length > 400 && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gray-500">{500 - chatInput.length}</span>}
          </div>
          <button onClick={handleSendMessage} disabled={!chatInput.trim() || sending || rateLimited || (slowMode && !isHost && slowModeCountdown > 0)}
            className="p-2 rounded-lg bg-purple-500 text-white hover:bg-purple-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
        <div className="flex items-center justify-between mt-1.5 px-1">
          <span className="text-[10px] text-gray-600">Chatting as <span className="text-gray-400 font-medium">{nickname}</span></span>
          {isHost && <span className="text-[10px] text-gray-600">Right-click messages to moderate</span>}
        </div>
      </div>
    </div>
  );
};

export default ServiceChat;
