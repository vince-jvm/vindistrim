import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useNetwork } from '@/hooks/useNetwork';
import {
  deleteOfflineAction,
  enqueueOfflineAction,
  getCachedValue,
  listOfflineActions,
  setCachedValue,
  updateOfflineAction,
  type OfflineAction,
} from '@/lib/offline/offlineStore';
import { v4 as uuidv4 } from 'uuid';
import {
  MessageSquare, Send, X, Shield, Trash2, Ban, UserX, Pencil, Save,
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
  client_action_id?: string | null;
  delivery_status?: 'pending' | 'failed';
  delivery_error?: string;
}

interface QueuedChatMessage {
  room_code: string;
  sender_id: string;
  nickname: string;
  message: string;
  client_action_id: string;
}

const isNetworkFailure = (error: unknown): boolean => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (error instanceof TypeError) return true;
  const message = error instanceof Error ? error.message : String(error);
  return /failed to fetch|network|offline|connection|timed out|load failed/i.test(message);
};

const sendQueuedChatMessage = async (payload: QueuedChatMessage): Promise<ChatMessage> => {
  const { data, error } = await supabase
    .from('service_chat_messages')
    .insert({ ...payload, is_deleted: false })
    .select('*')
    .single();
  if (!error && data) return data as ChatMessage;

  if (error?.code === '23505') {
    const { data: existing, error: lookupError } = await supabase
      .from('service_chat_messages')
      .select('*')
      .eq('client_action_id', payload.client_action_id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (existing) return existing as ChatMessage;
  }
  if (error) throw error;
  throw new Error('The chat message was not confirmed by the server.');
};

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
  notifySubscribers?: boolean;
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
  notifySubscribers = false,
}) => {
  const { user } = useAuth();
  const { network } = useNetwork();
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
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageText, setEditingMessageText] = useState('');
  const [savingMessage, setSavingMessage] = useState(false);
  const [outboxRefreshToken, setOutboxRefreshToken] = useState(0);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const userId = useRef(getChatUserId());
  const autoScroll = useRef(true);
  const chatIdentity = user?.id || userId.current;

  // Load messages
  useEffect(() => {
    if (!roomCode) return;
    setLoading(true);
    let active = true;
    const loadMessages = async () => {
      try {
        const cachedMessages = await getCachedValue<ChatMessage[]>('service-chat', roomCode);
        if (network.internetAvailable === false) {
          if (active) {
            setMessages(cachedMessages || []);
            setMessageCount(cachedMessages?.length || 0);
          }
          return;
        }
        const { data, error } = await supabase.from('service_chat_messages')
          .select('*').eq('room_code', roomCode).order('created_at', { ascending: true }).limit(200);
        if (error) throw error;
        const loadedMessages = (data || []) as ChatMessage[];
        if (active) {
          setMessages(loadedMessages);
          setMessageCount(loadedMessages.length);
        }
        await setCachedValue('service-chat', roomCode, loadedMessages, { ttlMs: 12 * 60 * 60 * 1000 })
          .catch((cacheError) => console.error('Could not cache room chat messages:', cacheError));
      } catch (error) {
        console.error('Could not load room chat messages:', error);
        try {
          const cachedMessages = await getCachedValue<ChatMessage[]>('service-chat', roomCode);
          if (active && cachedMessages) {
            setMessages(cachedMessages);
            setMessageCount(cachedMessages.length);
          }
        } catch (cacheError) {
          console.error('Could not read cached room chat messages:', cacheError);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadMessages();
    return () => { active = false; };
  }, [roomCode, network.internetAvailable]);

  useEffect(() => {
    if (!roomCode || !user?.id) return;
    let active = true;
    void listOfflineActions(user.id, 'service-chat-message')
      .then((actions) => {
        if (!active) return;
        const queuedMessages = actions
          .filter((action): action is OfflineAction<QueuedChatMessage> => (
            action.payload !== null
            && typeof action.payload === 'object'
            && (action.payload as QueuedChatMessage).room_code === roomCode
          ))
          .map((action): ChatMessage => ({
            id: `offline:${action.id}`,
            room_code: roomCode,
            sender_id: user.id,
            nickname: action.payload.nickname,
            message: action.payload.message,
            is_deleted: false,
            deleted_by: null,
            created_at: new Date(action.createdAt).toISOString(),
            client_action_id: action.payload.client_action_id,
            delivery_status: action.status === 'failed' ? 'failed' : 'pending',
            delivery_error: action.error,
          }));
        setMessages((current) => {
          const currentActions = new Set(current.map((message) => message.client_action_id).filter(Boolean));
          const newMessages = queuedMessages.filter((message) => !currentActions.has(message.client_action_id));
          return [...current, ...newMessages].sort((a, b) => a.created_at.localeCompare(b.created_at));
        });
      })
      .catch((error) => console.error('Could not load queued room chat messages:', error));
    return () => { active = false; };
  }, [roomCode, user?.id]);

  useEffect(() => {
    if (!roomCode || !user?.id || network.internetAvailable !== true) return;
    let active = true;
    const synchronizeQueuedMessages = async () => {
      try {
        const actions = await listOfflineActions(user.id, 'service-chat-message');
        for (const action of actions) {
          if (!active || (action.payload as QueuedChatMessage).room_code !== roomCode) continue;
          if (action.status === 'failed') continue;
          if (action.status === 'processing' && Date.now() - action.updatedAt < 60_000) continue;

          await updateOfflineAction(action.id, { status: 'processing', error: undefined });
          try {
            const sentMessage = await sendQueuedChatMessage(action.payload as QueuedChatMessage);
            await deleteOfflineAction(action.id);
            setMessages((current) => {
              const remaining = current.filter((message) => (
                message.id !== `offline:${action.id}`
                && message.client_action_id !== sentMessage.client_action_id
              ));
              return [...remaining, sentMessage].sort((a, b) => a.created_at.localeCompare(b.created_at));
            });
            if (notifySubscribers && user.id) {
              const { error } = await supabase.functions.invoke('notify-room-activity-subscribers', {
                body: { eventType: 'message', eventId: sentMessage.id },
              });
              if (error) {
                console.error('Could not notify room subscribers about the synchronized message:', error);
              }
            }
          } catch (error) {
            const retryable = isNetworkFailure(error);
            await updateOfflineAction(action.id, {
              status: retryable ? 'pending' : 'failed',
              error: error instanceof Error ? error.message : 'Message sync failed.',
            });
            setMessages((current) => current.map((message) => (
              message.id === `offline:${action.id}`
                ? {
                    ...message,
                    delivery_status: retryable ? 'pending' : 'failed',
                    delivery_error: error instanceof Error ? error.message : 'Message sync failed.',
                  }
                : message
            )));
            if (retryable) break;
            console.error('Could not synchronize queued room chat message:', error);
          }
        }
      } catch (error) {
        console.error('Could not read the room chat outbox:', error);
      }
    };
    void synchronizeQueuedMessages();
    return () => { active = false; };
  }, [network.internetAvailable, notifySubscribers, outboxRefreshToken, roomCode, user?.id]);

  // Real-time subscription
  useEffect(() => {
    if (!roomCode) return;
    const channel = supabase
      .channel(`service-chat:${roomCode}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'service_chat_messages', filter: `room_code=eq.${roomCode}` }, (payload) => {
        const newMsg = payload.new as ChatMessage;
        setMessages(prev => {
          if (prev.some(m => m.id === newMsg.id)) return prev;
          const next = [...prev.filter((message) => (
            !newMsg.client_action_id || message.client_action_id !== newMsg.client_action_id
          )), newMsg];
          setMessageCount(next.length);
          return next;
        });

        const isOwnMessage = newMsg.sender_id === chatIdentity;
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
  }, [roomCode, isVisible, onUnreadChange, chatIdentity]);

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
    if (isUserBanned(chatIdentity)) {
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
    const clientActionId = uuidv4();
    const optimisticId = `temp-${clientActionId}`;
    const optimisticMessage: ChatMessage = {
      id: optimisticId,
      room_code: roomCode,
      sender_id: chatIdentity,
      nickname,
      message: messageText,
      is_deleted: false,
      deleted_by: null,
      created_at: new Date().toISOString(),
      client_action_id: clientActionId,
    };

    setMessages(prev => {
      const next = [...prev, optimisticMessage];
      setMessageCount(next.length);
      return next;
    });
    setChatInput('');
    setSending(true);

    try {
      const payload: QueuedChatMessage = {
        room_code: roomCode,
        sender_id: chatIdentity,
        nickname,
        message: messageText,
        client_action_id: clientActionId,
      };
      if (network.internetAvailable === false) {
        if (!user?.id) throw new Error('Sign in to save a message for sending when you reconnect.');
        await enqueueOfflineAction({
          id: clientActionId,
          type: 'service-chat-message',
          userId: user.id,
          payload,
        });
        setMessages((current) => current.map((message) => (
          message.id === optimisticId
            ? { ...message, id: `offline:${clientActionId}`, delivery_status: 'pending' }
            : message
        )));
        lastMessageTimes.push(Date.now());
        toast({ title: 'Saved to send when you reconnect', description: 'This message has not been delivered yet.' });
        return;
      }
      const data = await sendQueuedChatMessage(payload);

      setMessages(prev => prev.map(m => (m.id === optimisticId ? data : m)));
      if (notifySubscribers && user?.id) {
        try {
          const { data: notificationData, error: notificationError } = await supabase.functions.invoke(
            'notify-room-activity-subscribers',
            { body: { eventType: 'message', eventId: data.id } },
          );
          if (notificationError) throw notificationError;
          if (notificationData?.failed > 0) {
            toast({
              title: 'Message sent, some alerts failed',
              description: `${notificationData.sent} subscribers notified; ${notificationData.failed} could not be reached.`,
              variant: 'destructive',
            });
          }
        } catch (error) {
          console.error('Could not notify room subscribers about chat message:', error);
          toast({
            title: 'Message sent, but alerts failed',
            description: error instanceof Error ? error.message : 'Room subscribers could not be notified.',
            variant: 'destructive',
          });
        }
      }

      await setCachedValue(
        'service-chat',
        roomCode,
        [...messages.filter((message) => message.id !== optimisticId), data].slice(-200),
        { ttlMs: 12 * 60 * 60 * 1000 },
      )
        .catch((error) => console.error('Could not update cached room chat messages:', error));
      lastMessageTimes.push(Date.now());
      if (slowMode) { setLastSlowModeSend(Date.now()); setSlowModeCountdown(slowModeInterval); }
      autoScroll.current = true;
    } catch (error) {
      if (user?.id && isNetworkFailure(error)) {
        try {
          await enqueueOfflineAction({
            id: clientActionId,
            type: 'service-chat-message',
            userId: user.id,
            payload: {
              room_code: roomCode,
              sender_id: user.id,
              nickname,
              message: messageText,
              client_action_id: clientActionId,
            },
          });
          setMessages((current) => current.map((message) => (
            message.id === optimisticId
              ? { ...message, id: `offline:${clientActionId}`, delivery_status: 'pending' }
              : message
          )));
          lastMessageTimes.push(Date.now());
          toast({ title: 'Saved to send when you reconnect', description: 'This message has not been delivered yet.' });
          return;
        } catch (queueError) {
          console.error('Could not queue room chat message:', queueError);
        }
      }
      setMessages(prev => {
        const next = prev.filter(m => m.id !== optimisticId);
        setMessageCount(next.length);
        return next;
      });
      setChatInput(messageText);
      toast({
        title: 'Send Failed',
        description: error instanceof Error ? error.message : 'Could not send message.',
        variant: 'destructive',
      });
    } finally { setSending(false); }
  };

  const handleEditMessage = async (message: ChatMessage) => {
    const updatedText = editingMessageText.trim();
    if (!user?.id || message.sender_id !== user.id || !updatedText || savingMessage) return;
    setSavingMessage(true);
    try {
      const { data, error } = await supabase
        .from('service_chat_messages')
        .update({ message: updatedText })
        .eq('id', message.id)
        .eq('sender_id', user.id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('This message could not be updated. It may have been removed.');
      setMessages((current) => current.map((item) => item.id === message.id ? { ...item, message: updatedText } : item));
      setEditingMessageId(null);
      setEditingMessageText('');
      toast({ title: 'Message updated' });
    } catch (error) {
      console.error('Could not edit chat message:', error);
      toast({
        title: 'Could not edit message',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSavingMessage(false);
    }
  };

  const handleRetryQueuedMessage = async (message: ChatMessage) => {
    if (!user?.id || !message.id.startsWith('offline:')) return;
    const actionId = message.id.slice('offline:'.length);
    try {
      await updateOfflineAction(actionId, { status: 'pending', error: undefined });
      setMessages((current) => current.map((item) => item.id === message.id
        ? { ...item, delivery_status: 'pending', delivery_error: undefined }
        : item));
      setOutboxRefreshToken((current) => current + 1);
    } catch (error) {
      console.error('Could not retry queued room message:', error);
      toast({
        title: 'Could not retry message',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleDiscardQueuedMessage = async (message: ChatMessage) => {
    if (!user?.id || !message.id.startsWith('offline:')) return;
    try {
      await deleteOfflineAction(message.id.slice('offline:'.length));
      setMessages((current) => current.filter((item) => item.id !== message.id));
    } catch (error) {
      console.error('Could not discard queued room message:', error);
      toast({
        title: 'Could not discard message',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleDeleteMessage = async (message: ChatMessage) => {
    const canDeleteOwn = Boolean(user?.id && message.sender_id === user.id);
    if (!canDeleteOwn && !isHost) return;
    try {
      const { data, error } = canDeleteOwn && user?.id
        ? await supabase
          .from('service_chat_messages')
          .update({ is_deleted: true, deleted_by: user.id })
          .eq('id', message.id)
          .eq('sender_id', user.id)
          .select('id')
          .maybeSingle()
        : await supabase
          .from('service_chat_messages')
          .update({ is_deleted: true, deleted_by: user?.id || userId.current })
          .eq('id', message.id)
          .select('id')
          .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('This message could not be deleted. It may have already been removed.');
      setMessages((current) => current.map((item) => item.id === message.id
        ? { ...item, is_deleted: true, deleted_by: user?.id || userId.current }
        : item));
      setContextMenu(null);
      setEditingMessageId(null);
      toast({ title: 'Message deleted' });
    } catch (error) {
      console.error('Could not delete chat message:', error);
      toast({
        title: 'Could not delete message',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleTimeoutUser = async (senderId: string, senderNickname: string, minutes: number) => {
    const expiresAt = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    await supabase.from('service_chat_bans').insert({
      room_code: roomCode, user_id: senderId, nickname: senderNickname,
      ban_type: 'timeout', banned_by: chatIdentity, banned_by_nickname: nickname,
      expires_at: expiresAt, reason: `Timed out for ${minutes} minutes`,
    });
    setBannedUsers(prev => [...prev, { id: '', room_code: roomCode, user_id: senderId, nickname: senderNickname, ban_type: 'timeout', banned_by: chatIdentity, banned_by_nickname: nickname, expires_at: expiresAt, reason: `Timed out for ${minutes} minutes`, created_at: new Date().toISOString() }]);
    setContextMenu(null);
    toast({ title: `${senderNickname} timed out for ${minutes}m` });
  };

  const handleBanUser = async (senderId: string, senderNickname: string) => {
    await supabase.from('service_chat_bans').insert({
      room_code: roomCode, user_id: senderId, nickname: senderNickname,
      ban_type: 'permanent', banned_by: chatIdentity, banned_by_nickname: nickname,
      reason: 'Permanently banned',
    });
    setBannedUsers(prev => [...prev, { id: '', room_code: roomCode, user_id: senderId, nickname: senderNickname, ban_type: 'permanent', banned_by: chatIdentity, banned_by_nickname: nickname, expires_at: null, reason: 'Permanently banned', created_at: new Date().toISOString() }]);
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
    if (!isHost || msg.sender_id === chatIdentity) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.target as HTMLElement).closest('.group')?.getBoundingClientRect();
    setContextMenu({ x: e.clientX, y: rect ? rect.bottom : e.clientY, message: msg });
  };

  const formatTime = (dateStr: string) => new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // Nickname prompt
  if (showNicknamePrompt) {
    return (
      <div className={`flex h-full flex-col min-h-0 rounded-2xl bg-gray-900/80 border border-gray-800/50 overflow-hidden ${className}`}>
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
    <div className={`flex h-full flex-col min-h-0 rounded-2xl bg-gray-900/80 border border-gray-800/50 overflow-hidden ${className}`}>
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
      <div ref={chatContainerRef} onScroll={handleScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-2.5">
        {loading ? (
          <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 text-gray-500 animate-spin" /></div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <MessageSquare className="w-8 h-8 text-gray-700 mb-2" /><p className="text-sm text-gray-500">No messages yet</p><p className="text-xs text-gray-600">Be the first to say something!</p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.is_deleted) return <div key={msg.id} className="px-3 py-1.5 rounded-lg bg-gray-800/20"><p className="text-xs text-gray-600 italic">Message deleted</p></div>;
            if (msg.is_system) return <div key={msg.id} className="px-3 py-1.5 rounded-lg bg-purple-500/5 border border-purple-500/10"><p className="text-xs text-purple-400 italic">{msg.message}</p></div>;

            const isOwn = msg.sender_id === chatIdentity;
            const colorClass = getUserColor(msg.nickname);
            const isBanned = isUserBanned(msg.sender_id);
            const isEditing = editingMessageId === msg.id;
            const isQueuedMessage = msg.id.startsWith('offline:');
            const canEditOwn = Boolean(!isQueuedMessage && user?.id && msg.sender_id === user.id);
            const canDelete = canEditOwn || (isHost && !isOwn);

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
                      {msg.delivery_status && (
                        <span
                          title={msg.delivery_error}
                          className={`text-[10px] ${msg.delivery_status === 'failed' ? 'text-rose-400' : 'text-amber-300'}`}
                        >
                          {msg.delivery_status === 'failed' ? 'Not sent' : 'Waiting to send'}
                        </span>
                      )}
                      {msg.delivery_status === 'failed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => { void handleRetryQueuedMessage(msg); }}
                            className="text-[10px] text-cyan-400 hover:text-cyan-300"
                          >
                            Retry
                          </button>
                          <button
                            type="button"
                            onClick={() => { void handleDiscardQueuedMessage(msg); }}
                            className="text-[10px] text-gray-500 hover:text-rose-400"
                          >
                            Discard
                          </button>
                        </>
                      )}
                      {canEditOwn && !isEditing && (
                        <button
                          onClick={() => { setEditingMessageId(msg.id); setEditingMessageText(msg.message); }}
                          className="p-0.5 text-gray-600 hover:text-cyan-400 transition-colors"
                          aria-label="Edit your message"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      {canDelete && (
                        <button onClick={() => { void handleDeleteMessage(msg); }} className="p-0.5 text-gray-600 hover:text-red-400 transition-colors" aria-label="Delete message">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    {isEditing ? (
                      <div className="mt-1 flex items-center gap-1.5">
                        <input
                          value={editingMessageText}
                          onChange={(event) => setEditingMessageText(event.target.value.slice(0, 500))}
                          maxLength={500}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.shiftKey) {
                              event.preventDefault();
                              void handleEditMessage(msg);
                            }
                          }}
                          className="min-w-0 flex-1 rounded-lg border border-gray-700 bg-gray-800 px-2 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                          aria-label="Edit message text"
                        />
                        <button onClick={() => { void handleEditMessage(msg); }} disabled={!editingMessageText.trim() || savingMessage} className="p-1 text-emerald-400 hover:text-emerald-300 disabled:opacity-50" aria-label="Save message">
                          <Save className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => { setEditingMessageId(null); setEditingMessageText(''); }} className="p-1 text-gray-500 hover:text-white" aria-label="Cancel editing">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <p className="text-sm text-gray-300 break-words leading-relaxed">{msg.message}</p>
                    )}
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
          <button onClick={() => { void handleDeleteMessage(contextMenu.message); }} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 transition-colors">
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
      <div className="flex-shrink-0 border-t border-gray-800/50 p-3">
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
