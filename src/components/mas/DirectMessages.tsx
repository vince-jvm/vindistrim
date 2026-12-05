import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check, CheckCheck, Download, ImagePlus, Link2, Loader2, MessageSquare, Plus, Search, Send, UserRound,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/supabase';
import {
  DIRECT_MESSAGE_MEDIA_BUCKET,
  DIRECT_MESSAGE_MEDIA_MAX_BYTES,
  DIRECT_MESSAGE_MEDIA_TTL_MS,
  DIRECT_MESSAGE_VIDEO_MAX_SECONDS,
  getDirectMessageMedia,
  saveDirectMessageMedia,
} from '@/lib/directMessageMedia';

interface DirectMessageUser {
  id: string;
  name: string | null;
  avatar_url: string | null;
}

interface DirectConversationRow {
  id: string;
  participant_1_id: string;
  participant_2_id: string;
  last_message_preview: string | null;
  last_message_at: string | null;
  created_at: string;
}

interface DirectConversation extends DirectConversationRow {
  other_user: DirectMessageUser;
  unread_count: number;
}

interface DirectMessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_mime?: string | null;
  attachment_size?: number | null;
  expires_at?: string | null;
}

function formatMessageTime(value: string): string {
  return new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function getInitials(name: string | null | undefined): string {
  return name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U';
}

const PersonAvatar: React.FC<{ person: DirectMessageUser; className?: string }> = ({ person, className = '' }) => (
  <div className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 font-bold text-white ${className}`}>
    {person.avatar_url
      ? <img src={person.avatar_url} alt="" className="h-full w-full object-cover" />
      : <span>{getInitials(person.name)}</span>}
  </div>
);

const DirectMessageAttachment: React.FC<{
  message: DirectMessageRow;
  userId: string;
}> = ({ message, userId }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'expired' | 'error'>('loading');
  const [localWarning, setLocalWarning] = useState(false);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShouldLoad(true);
        observer.disconnect();
      }
    }, { rootMargin: '150px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!shouldLoad) return;
    let active = true;
    let localUrl: string | null = null;
    const loadAttachment = async () => {
      try {
        const cached = await getDirectMessageMedia(userId, message.id);
        if (cached) {
          if (!active) return;
          localUrl = URL.createObjectURL(cached.blob);
          setObjectUrl(localUrl);
          setStatus('ready');
          return;
        }
      } catch (error) {
        console.error('Could not read the local direct-message attachment:', error);
        if (active) setLocalWarning(true);
      }

      const expiresAt = message.expires_at
        ? Date.parse(message.expires_at)
        : Date.parse(message.created_at) + DIRECT_MESSAGE_MEDIA_TTL_MS;
      if (Number.isFinite(expiresAt) && expiresAt <= Date.now()) {
        if (active) setStatus('expired');
        return;
      }
      if (!message.attachment_path) {
        if (active) setStatus('error');
        return;
      }

      const { data: signedUrl, error: signedUrlError } = await supabase.storage
        .from(DIRECT_MESSAGE_MEDIA_BUCKET)
        .createSignedUrl(message.attachment_path, 60);
      if (signedUrlError) throw signedUrlError;
      const response = await fetch(signedUrl.signedUrl);
      if (!response.ok) throw new Error('Could not download this attachment.');
      const blob = await response.blob();
      if (!active) return;
      let savedLocally = true;
      try {
        await saveDirectMessageMedia(userId, message.id, blob, message.attachment_name || 'attachment');
      } catch (error) {
        savedLocally = false;
        console.error('Could not cache the direct-message attachment locally:', error);
        if (active) setLocalWarning(true);
      }
      if (!active) return;
      localUrl = URL.createObjectURL(blob);
      if (savedLocally) setLocalWarning(false);
      setObjectUrl(localUrl);
      setStatus('ready');
    };

    void loadAttachment().catch((error: unknown) => {
      console.error('Could not load direct-message attachment:', error);
      if (active) setStatus('error');
    });

    return () => {
      active = false;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [message.attachment_name, message.attachment_path, message.created_at, message.expires_at, message.id, shouldLoad, userId]);

  if (!shouldLoad) {
    return <div ref={containerRef} className="mt-2 flex min-h-16 items-center gap-2 text-xs opacity-70">Attachment will load when visible.</div>;
  }
  if (status === 'expired') {
    return <div ref={containerRef} className="mt-2 text-xs opacity-80">Attachment relay expired; no local copy is saved on this device.</div>;
  }
  if (status === 'error') {
    return <div ref={containerRef} role="alert" className="mt-2 text-xs opacity-80">This attachment could not be loaded.</div>;
  }
  if (!objectUrl || status === 'loading') {
    return <div ref={containerRef} className="mt-2 flex items-center gap-2 text-xs opacity-80"><Loader2 className="h-4 w-4 animate-spin" /> Loading attachment…</div>;
  }

  const filename = message.attachment_name || 'attachment';
  return (
    <div ref={containerRef} className="mt-2">
      {message.attachment_mime?.startsWith('video/') ? (
        <video src={objectUrl} controls preload="metadata" className="max-h-64 max-w-full rounded-lg" aria-label={filename} />
      ) : (
        <img src={objectUrl} alt={filename} loading="lazy" className="max-h-64 max-w-full rounded-lg object-contain" />
      )}
      <div className="mt-1 flex items-center justify-between gap-3 text-[10px] opacity-80">
        <span className="truncate">{filename}{localWarning ? ' · not saved locally' : ' · saved on this device'}</span>
        <a href={objectUrl} download={filename} className="flex shrink-0 items-center gap-1 hover:underline">
          <Download className="h-3 w-3" /> Save
        </a>
      </div>
    </div>
  );
};

function getAllowedMediaExtension(mimeType: string): string | null {
  const extensions: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
  };
  return extensions[mimeType] || null;
}

function getVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(objectUrl);
      if (!Number.isFinite(video.duration)) {
        reject(new Error('Could not read the video duration.'));
        return;
      }
      resolve(video.duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read this video file.'));
    };
    video.src = objectUrl;
  });
}

const DirectMessages: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [conversations, setConversations] = useState<DirectConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessageRow[]>([]);
  const [activeList, setActiveList] = useState<'chats' | 'people'>('chats');
  const [chatSearch, setChatSearch] = useState('');
  const [people, setPeople] = useState<DirectMessageUser[]>([]);
  const [peopleSearch, setPeopleSearch] = useState('');
  const [messageInput, setMessageInput] = useState('');
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingPeople, setLoadingPeople] = useState(false);
  const [sending, setSending] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [peopleError, setPeopleError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeConversation = conversations.find((conversation) => conversation.id === activeConversationId) || null;

  const loadConversations = useCallback(async () => {
    if (!user?.id) {
      setConversations([]);
      setLoadingConversations(false);
      return;
    }

    setLoadingConversations(true);
    setLoadError(null);
    try {
      const { data: rows, error } = await supabase
        .from('direct_conversations')
        .select('id, participant_1_id, participant_2_id, last_message_preview, last_message_at, created_at')
        .or(`participant_1_id.eq.${user.id},participant_2_id.eq.${user.id}`)
        .order('last_message_at', { ascending: false, nullsFirst: false })
        .limit(100);
      if (error) throw error;

      const conversationRows = (rows || []) as DirectConversationRow[];
      if (conversationRows.length === 0) {
        setConversations([]);
        return;
      }

      const otherUserIds = conversationRows.map((conversation) => (
        conversation.participant_1_id === user.id ? conversation.participant_2_id : conversation.participant_1_id
      ));
      const conversationIds = conversationRows.map((conversation) => conversation.id);
      const [{ data: users, error: usersError }, { data: unreadMessages, error: unreadError }] = await Promise.all([
        supabase.from('users').select('id, name, avatar_url').in('id', otherUserIds),
        supabase.from('direct_messages')
          .select('conversation_id')
          .in('conversation_id', conversationIds)
          .neq('sender_id', user.id)
          .is('read_at', null),
      ]);
      if (usersError) throw usersError;
      if (unreadError) throw unreadError;

      const usersById = new Map(((users || []) as DirectMessageUser[]).map((person) => [person.id, person]));
      const unreadByConversation = new Map<string, number>();
      (unreadMessages || []).forEach((message) => {
        unreadByConversation.set(message.conversation_id, (unreadByConversation.get(message.conversation_id) || 0) + 1);
      });

      setConversations(conversationRows.map((conversation) => {
        const otherUserId = conversation.participant_1_id === user.id
          ? conversation.participant_2_id
          : conversation.participant_1_id;
        return {
          ...conversation,
          other_user: usersById.get(otherUserId) || { id: otherUserId, name: null, avatar_url: null },
          unread_count: unreadByConversation.get(conversation.id) || 0,
        };
      }));
    } catch (error) {
      console.error('Could not load direct conversations:', error);
      setLoadError(error instanceof Error ? error.message : 'Could not load your conversations.');
    } finally {
      setLoadingConversations(false);
    }
  }, [user?.id]);

  const cleanupExpiredMedia = useCallback(async () => {
    const { data, error } = await supabase
      .from('direct_messages')
      .select('attachment_path')
      .not('attachment_path', 'is', null)
      .lte('expires_at', new Date().toISOString())
      .limit(500);
    if (error) throw error;

    const paths = [...new Set((data || [])
      .flatMap((message) => message.attachment_path ? [message.attachment_path] : []))];
    for (let offset = 0; offset < paths.length; offset += 100) {
      const { error: removeError } = await supabase.storage
        .from(DIRECT_MESSAGE_MEDIA_BUCKET)
        .remove(paths.slice(offset, offset + 100));
      if (removeError) throw removeError;
    }
  }, []);

  const markConversationRead = useCallback(async (conversationId: string) => {
    if (!user?.id) return;
    const readAt = new Date().toISOString();
    const { error } = await supabase
      .from('direct_messages')
      .update({ read_at: readAt })
      .eq('conversation_id', conversationId)
      .neq('sender_id', user.id)
      .is('read_at', null);

    if (error) {
      console.error('Could not mark direct messages as read:', error);
      toast({
        title: 'Could not update read status',
        description: error.message,
        variant: 'destructive',
      });
      return;
    }

    setMessages((current) => current.map((message) => (
      message.conversation_id === conversationId && message.sender_id !== user.id && !message.read_at
        ? { ...message, read_at: readAt }
        : message
    )));
    setConversations((current) => current.map((conversation) => (
      conversation.id === conversationId ? { ...conversation, unread_count: 0 } : conversation
    )));
  }, [user?.id]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!user?.id) return;
    void cleanupExpiredMedia().catch((error: unknown) => {
      console.error('Could not clean up expired direct-message attachments:', error);
    });
  }, [cleanupExpiredMedia, user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`direct-conversations:${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'direct_conversations',
        filter: `participant_1_id=eq.${user.id}`,
      }, () => { void loadConversations(); })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'direct_conversations',
        filter: `participant_2_id=eq.${user.id}`,
      }, () => { void loadConversations(); })
      .subscribe();

    return () => { void supabase.removeChannel(channel); };
  }, [loadConversations, user?.id]);

  useEffect(() => {
    if (!activeConversationId || !user?.id) {
      setMessages([]);
      return;
    }

    let active = true;
    setLoadingMessages(true);
    setMessages([]);
    setLoadError(null);
    const loadMessages = async () => {
      try {
        const { data, error } = await supabase
          .from('direct_messages')
          .select('id, conversation_id, sender_id, body, read_at, created_at, attachment_path, attachment_name, attachment_mime, attachment_size, expires_at')
          .eq('conversation_id', activeConversationId)
          .order('created_at', { ascending: true })
          .limit(200);
        if (error) throw error;
        if (active) {
          setMessages((data || []) as DirectMessageRow[]);
          void markConversationRead(activeConversationId);
        }
      } catch (error) {
        if (!active) return;
        console.error('Could not load direct messages:', error);
        setLoadError(error instanceof Error ? error.message : 'Could not load this conversation.');
      } finally {
        if (active) setLoadingMessages(false);
      }
    };
    void loadMessages();

    return () => { active = false; };
  }, [activeConversationId, markConversationRead, user?.id]);

  useEffect(() => {
    if (!activeConversationId || !user?.id) return;
    const channel = supabase
      .channel(`direct-messages:${activeConversationId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'direct_messages',
        filter: `conversation_id=eq.${activeConversationId}`,
      }, (payload) => {
        const incoming = payload.new as DirectMessageRow;
        setMessages((current) => current.some((message) => message.id === incoming.id)
          ? current
          : [...current, incoming]);
        if (incoming.sender_id !== user.id) void markConversationRead(activeConversationId);
        void loadConversations();
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'direct_messages',
        filter: `conversation_id=eq.${activeConversationId}`,
      }, (payload) => {
        const updated = payload.new as DirectMessageRow;
        setMessages((current) => current.map((message) => message.id === updated.id ? updated : message));
      })
      .subscribe();

    return () => { void supabase.removeChannel(channel); };
  }, [activeConversationId, loadConversations, markConversationRead, user?.id]);

  useEffect(() => {
    if (activeList !== 'people' || !user?.id || peopleSearch.trim().length < 2) {
      setPeople([]);
      setLoadingPeople(false);
      setPeopleError(null);
      return;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      setLoadingPeople(true);
      setPeopleError(null);
      try {
        const { data, error } = await supabase
          .from('users')
          .select('id, name, avatar_url')
          .neq('id', user.id)
          .ilike('name', `%${peopleSearch.trim()}%`)
          .is('deleted_at', null)
          .order('name', { ascending: true })
          .limit(30);
        if (error) throw error;
        if (active) setPeople((data || []) as DirectMessageUser[]);
      } catch (error) {
        if (!active) return;
        console.error('Could not search VindiStream members:', error);
        setPeopleError(error instanceof Error ? error.message : 'Could not search members.');
      } finally {
        if (active) setLoadingPeople(false);
      }
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [activeList, peopleSearch, user?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const visibleConversations = useMemo(() => {
    const query = chatSearch.trim().toLowerCase();
    if (!query) return conversations;
    return conversations.filter((conversation) => (
      conversation.other_user.name?.toLowerCase().includes(query)
      || conversation.last_message_preview?.toLowerCase().includes(query)
    ));
  }, [chatSearch, conversations]);

  const openConversationWith = useCallback(async (person: DirectMessageUser): Promise<boolean> => {
    if (!user?.id || person.id === user.id) return false;
    try {
      const { data: conversationId, error } = await supabase.rpc('get_or_create_direct_conversation', {
        other_user_id: person.id,
      });
      if (error) throw error;
      if (!conversationId) throw new Error('The conversation could not be opened.');

      setActiveConversationId(conversationId);
      setActiveList('chats');
      setChatSearch('');
      await loadConversations();
      return true;
    } catch (error) {
      console.error('Could not start direct conversation:', error);
      toast({
        title: 'Could not start chat',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
      return false;
    }
  }, [loadConversations, user?.id]);

  const inviteUrlFor = (inviterId: string): string => {
    const url = new URL('/register', window.location.origin);
    url.searchParams.set('invite', 'direct-message');
    url.searchParams.set('from', inviterId);
    return url.toString();
  };

  const shareInvite = async () => {
    if (!user?.id) return;
    const inviteUrl = inviteUrlFor(user.id);
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast({ title: 'Invite link copied', description: 'Share it with someone to sign up and start a private chat.' });
    } catch (error) {
      console.error('Could not copy the signup invite link:', error);
      window.prompt('Copy this private-chat signup link:', inviteUrl);
    }
  };

  const inviteTargetId = useMemo(() => {
    const target = new URLSearchParams(location.search).get('dm');
    return target && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(target)
      ? target
      : null;
  }, [location.search]);

  useEffect(() => {
    if (!inviteTargetId || !user?.id) return;
    if (inviteTargetId === user.id) {
      navigate('/chat-room', { replace: true });
      return;
    }
    let active = true;
    const openInvitedChat = async () => {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, avatar_url')
        .eq('id', inviteTargetId)
        .is('deleted_at', null)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('The person who invited you is no longer available.');
      await openConversationWith(data as DirectMessageUser);
      if (active) navigate('/chat-room', { replace: true });
    };
    void openInvitedChat().catch((error: unknown) => {
      console.error('Could not open the invited direct chat:', error);
      if (active) {
        toast({
          title: 'Could not open invited chat',
          description: error instanceof Error ? error.message : 'Please try again from People.',
          variant: 'destructive',
        });
        navigate('/chat-room', { replace: true });
      }
    });
    return () => { active = false; };
  }, [inviteTargetId, navigate, openConversationWith, user?.id]);

  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = messageInput.trim();
    if (!body || !activeConversationId || !user?.id || sending) return;
    if (body.length > 2000) {
      toast({ title: 'Message is too long', description: 'Messages can contain up to 2,000 characters.' });
      return;
    }

    setSending(true);
    try {
      const { data, error } = await supabase
        .from('direct_messages')
        .insert({ conversation_id: activeConversationId, sender_id: user.id, body })
        .select('id, conversation_id, sender_id, body, read_at, created_at')
        .single();
      if (error) throw error;
      setMessages((current) => current.some((message) => message.id === data.id) ? current : [...current, data as DirectMessageRow]);
      setMessageInput('');
      await loadConversations();
    } catch (error) {
      console.error('Could not send direct message:', error);
      toast({
        title: 'Message not sent',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  const sendAttachment = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !activeConversationId || !user?.id || sending) return;

    const extension = getAllowedMediaExtension(file.type);
    if (!extension) {
      toast({ title: 'Unsupported file type', description: 'Choose a JPEG, PNG, WebP, GIF, MP4, WebM, or QuickTime video.' });
      return;
    }
    if (file.size < 1 || file.size > DIRECT_MESSAGE_MEDIA_MAX_BYTES) {
      toast({ title: 'File is too large', description: 'Attachments must be 50 MB or smaller.' });
      return;
    }

    setSending(true);
    let uploadedPath: string | null = null;
    try {
      if (file.type.startsWith('video/')) {
        const duration = await getVideoDuration(file);
        if (duration > DIRECT_MESSAGE_VIDEO_MAX_SECONDS) {
          throw new Error('Videos must be 30 seconds or shorter.');
        }
      }

      const fileId = crypto.randomUUID();
      uploadedPath = `${activeConversationId}/${user.id}/${fileId}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from(DIRECT_MESSAGE_MEDIA_BUCKET)
        .upload(uploadedPath, file, { cacheControl: '0', contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;

      const filename = Array.from(file.name, (character) => {
        const code = character.charCodeAt(0);
        return character === '/' || character === '\\' || code < 32 || code === 127 ? '_' : character;
      }).join('').trim().slice(0, 255) || `attachment.${extension}`;
      const body = file.type.startsWith('video/') ? '[Video]' : '[Image]';
      const { data, error } = await supabase
        .from('direct_messages')
        .insert({
          conversation_id: activeConversationId,
          sender_id: user.id,
          body,
          attachment_path: uploadedPath,
          attachment_name: filename,
          attachment_mime: file.type,
          attachment_size: file.size,
        })
        .select('id, conversation_id, sender_id, body, read_at, created_at, attachment_path, attachment_name, attachment_mime, attachment_size, expires_at')
        .single();
      if (error) throw error;
      uploadedPath = null;

      try {
        await saveDirectMessageMedia(user.id, data.id, file, filename);
      } catch (error) {
        console.error('Could not save sent attachment locally:', error);
        toast({
          title: 'Attachment sent, but not saved locally',
          description: 'Your browser could not store a local copy. You can still download it from this chat while the relay is available.',
          variant: 'destructive',
        });
      }
      setMessages((current) => current.some((message) => message.id === data.id)
        ? current
        : [...current, data as DirectMessageRow]);
      await loadConversations();
    } catch (error) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from(DIRECT_MESSAGE_MEDIA_BUCKET).remove([uploadedPath]);
        if (cleanupError) console.error('Could not remove an unsent direct-message attachment:', cleanupError);
      }
      console.error('Could not send direct-message attachment:', error);
      toast({
        title: 'Attachment not sent',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[15rem_minmax(0,1fr)] overflow-hidden xl:grid-cols-[270px_minmax(0,1fr)] xl:grid-rows-1">
      <aside className="flex min-h-0 flex-col border-b border-slate-200 bg-white xl:border-b-0 xl:border-r">
        <div className="flex items-center justify-between px-4 pb-3 pt-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">{activeList === 'chats' ? 'Conversations' : 'Find people'}</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {activeList === 'chats' ? `${conversations.length} private chat${conversations.length === 1 ? '' : 's'}` : 'Start a private conversation'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { void shareInvite(); }}
              aria-label="Copy private chat signup invite"
              title="Invite someone to sign up"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100"
            >
              <Link2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => { setActiveList(activeList === 'people' ? 'chats' : 'people'); setPeopleSearch(''); }}
              aria-label={activeList === 'people' ? 'Show conversations' : 'Start a new chat'}
              className="rounded-lg bg-blue-600 p-2 text-white transition-colors hover:bg-blue-700"
            >
              {activeList === 'people' ? <MessageSquare className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="mx-4 mb-3 flex rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveList('chats')}
            aria-pressed={activeList === 'chats'}
            className={`flex-1 rounded-md py-1.5 text-xs font-semibold ${activeList === 'chats' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}
          >
            Chats
          </button>
          <button
            type="button"
            onClick={() => setActiveList('people')}
            aria-pressed={activeList === 'people'}
            className={`flex-1 rounded-md py-1.5 text-xs font-semibold ${activeList === 'people' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}
          >
            People
          </button>
        </div>

        <label className="mx-4 mb-3 flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5 text-slate-400">
          <Search className="h-4 w-4 shrink-0" />
          <input
            value={activeList === 'chats' ? chatSearch : peopleSearch}
            onChange={(event) => activeList === 'chats' ? setChatSearch(event.target.value) : setPeopleSearch(event.target.value)}
            placeholder={activeList === 'chats' ? 'Search chats...' : 'Search by name...'}
            className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none placeholder:text-slate-400"
            aria-label={activeList === 'chats' ? 'Search conversations' : 'Search members'}
          />
        </label>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {activeList === 'chats' ? (
            loadingConversations ? (
              <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
            ) : loadError ? (
              <p role="alert" className="px-3 py-5 text-xs text-red-600">{loadError}</p>
            ) : visibleConversations.length === 0 ? (
              <div className="px-3 py-7 text-center">
                <MessageSquare className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-600">{chatSearch ? 'No matching chats' : 'No direct chats yet'}</p>
                <p className="mt-1 text-xs text-slate-400">{chatSearch ? 'Try another search.' : 'Find a member to start a private chat.'}</p>
                {!chatSearch && (
                  <button type="button" onClick={() => setActiveList('people')} className="mt-3 text-xs font-semibold text-blue-600 hover:text-blue-700">
                    Find people
                  </button>
                )}
              </div>
            ) : visibleConversations.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                onClick={() => setActiveConversationId(conversation.id)}
                aria-pressed={conversation.id === activeConversationId}
                className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors ${conversation.id === activeConversationId ? 'bg-blue-50' : 'hover:bg-slate-50'}`}
              >
                <PersonAvatar person={conversation.other_user} className="h-11 w-11 text-xs" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">{conversation.other_user.name || 'VindiStream member'}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">{conversation.last_message_at ? formatMessageTime(conversation.last_message_at) : ''}</span>
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-slate-500">{conversation.last_message_preview || 'Start a conversation'}</span>
                    {conversation.unread_count > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white">{conversation.unread_count}</span>}
                  </span>
                </span>
              </button>
            ))
          ) : (
            peopleSearch.trim().length < 2 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-500">Enter at least 2 characters to search members.</p>
            ) : loadingPeople ? (
              <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
            ) : peopleError ? (
              <p role="alert" className="px-3 py-5 text-xs text-red-600">{peopleError}</p>
            ) : people.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-500">No members found.</p>
            ) : people.map((person) => (
              <button
                key={person.id}
                type="button"
                onClick={() => { void openConversationWith(person); }}
                className="mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-slate-50"
              >
                <PersonAvatar person={person} className="h-10 w-10 text-xs" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900">{person.name || 'VindiStream member'}</span>
                  <span className="mt-1 block text-xs text-slate-500">Start a private chat</span>
                </span>
                <UserRound className="h-4 w-4 text-slate-400" />
              </button>
            ))
          )}
        </div>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-col bg-white">
        {!activeConversation ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600"><MessageSquare className="h-8 w-8" /></div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Your private chats</h2>
            <p className="mt-2 max-w-sm text-sm text-slate-500">Choose a conversation or find a VindiStream member to send a direct message.</p>
            <button type="button" onClick={() => setActiveList('people')} className="mt-4 flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
              <Plus className="h-4 w-4" /> New chat
            </button>
          </div>
        ) : (
          <>
            <header className="flex min-h-[68px] items-center gap-3 border-b border-slate-200 px-4 sm:px-6">
              <PersonAvatar person={activeConversation.other_user} className="h-10 w-10 text-xs" />
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-slate-900">{activeConversation.other_user.name || 'VindiStream member'}</h2>
                <p className="text-xs text-slate-500">Private chat · media relay expires after 24 hours</p>
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-4 py-5 sm:px-6">
              {loadingMessages ? (
                <div className="flex h-full items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
              ) : loadError ? (
                <p role="alert" className="rounded-xl border border-red-100 bg-white p-4 text-sm text-red-600">{loadError}</p>
              ) : messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <PersonAvatar person={activeConversation.other_user} className="h-14 w-14 text-sm" />
                  <p className="mt-3 text-sm font-semibold text-slate-700">Say hello to {activeConversation.other_user.name || 'this member'}</p>
                  <p className="mt-1 text-xs text-slate-500">Messages in this conversation are private to both participants.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {messages.map((message) => {
                    const isOwnMessage = message.sender_id === user?.id;
                    return (
                      <div key={message.id} className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm sm:max-w-[75%] ${isOwnMessage ? 'rounded-br-md bg-blue-600 text-white' : 'rounded-bl-md border border-slate-100 bg-white text-slate-800'}`}>
                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p>
                          {message.attachment_path && user?.id && (
                            <DirectMessageAttachment
                              message={message}
                              userId={user.id}
                            />
                          )}
                          <div className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${isOwnMessage ? 'text-blue-100' : 'text-slate-400'}`}>
                            <span>{formatMessageTime(message.created_at)}</span>
                            {isOwnMessage && (message.read_at ? <CheckCheck className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            <form onSubmit={(event) => { void sendMessage(event); }} className="border-t border-slate-200 bg-white p-3 sm:p-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(event) => { void sendAttachment(event); }}
                aria-label="Choose an image or short video"
              />
              <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm focus-within:border-blue-300">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={sending}
                  aria-label="Attach an image or video"
                  title="Attach image or video (50 MB max, video up to 30 seconds)"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-600 disabled:opacity-50"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                </button>
                <input
                  value={messageInput}
                  onChange={(event) => setMessageInput(event.target.value.slice(0, 2000))}
                  placeholder="Type a message..."
                  aria-label="Type a direct message"
                  maxLength={2000}
                  disabled={sending}
                  className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400"
                />
                <span className={`hidden text-[10px] sm:inline ${messageInput.length > 1800 ? 'text-amber-600' : 'text-slate-400'}`}>{messageInput.length}/2000</span>
                <button
                  type="submit"
                  disabled={!messageInput.trim() || sending}
                  aria-label="Send message"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
};

export default DirectMessages;
