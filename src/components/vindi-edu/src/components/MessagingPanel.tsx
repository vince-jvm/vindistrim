import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Send, Loader2, AlertCircle, MessageSquare, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

interface MessageThread {
  id: string;
  subject: string;
  last_message_at: string;
  initiator_email: string;
  recipient_email: string;
  recipient_id: string;
  initiator_id: string;
  last_message?: string;
}

interface ThreadMessage {
  id: string;
  body: string;
  sender_email: string;
  created_at: string;
  read: boolean;
}

export default function MessagingPanel() {
  const { profile } = useAuth();
  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [selectedThread, setSelectedThread] = useState<MessageThread | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [newMessage, setNewMessage] = useState({ recipient_email: '', subject: '', body: '' });
  const [recipients, setRecipients] = useState<any[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    loadThreads();
  }, [profile]);

  const loadThreads = async () => {
    try {
      setLoading(true);
      setError('');
      
      if (!profile) return;

      // Load message threads for current user
      const { data, error: err } = await supabase
        .from('message_threads')
        .select(`
          id,
          subject,
          last_message_at,
          initiator_id,
          recipient_id,
          initiator:initiator_id(email),
          recipient:recipient_id(email),
          last_message_by
        `)
        .or(`initiator_id.eq.${profile.id},recipient_id.eq.${profile.id}`)
        .order('last_message_at', { ascending: false });

      if (err) throw err;

      const formattedThreads = (data || []).map(thread => ({
        id: thread.id,
        subject: thread.subject,
        last_message_at: thread.last_message_at,
        initiator_email: (thread.initiator as any)?.email || 'Unknown',
        recipient_email: (thread.recipient as any)?.email || 'Unknown',
        recipient_id: thread.recipient_id,
        initiator_id: thread.initiator_id
      }));

      setThreads(formattedThreads);
    } catch (err) {
      console.error('Error loading threads:', err);
      setError('Failed to load messages');
    } finally {
      setLoading(false);
    }
  };

  const loadMessages = async (threadId: string) => {
    try {
      setError('');
      const { data, error: err } = await supabase
        .from('thread_messages')
        .select(`
          id,
          body,
          created_at,
          read,
          sender:sender_id(email)
        `)
        .eq('thread_id', threadId)
        .order('created_at', { ascending: true });

      if (err) throw err;

      const formattedMessages = (data || []).map(msg => ({
        id: msg.id,
        body: msg.body,
        sender_email: (msg.sender as any)?.email || 'Unknown',
        created_at: msg.created_at,
        read: msg.read
      }));

      setMessages(formattedMessages);

      // Mark messages as read
      await supabase
        .from('thread_messages')
        .update({ read: true, read_at: new Date().toISOString() })
        .eq('thread_id', threadId)
        .neq('sender_id', profile?.id);
    } catch (err) {
      console.error('Error loading messages:', err);
    }
  };

  const handleSelectThread = async (thread: MessageThread) => {
    setSelectedThread(thread);
    await loadMessages(thread.id);
  };

  const handleSendMessage = async () => {
    try {
      if (!messageText.trim() || !selectedThread) return;

      setSending(true);
      setError('');

      const { error: err } = await supabase
        .from('thread_messages')
        .insert({
          thread_id: selectedThread.id,
          sender_id: profile?.id,
          body: messageText
        });

      if (err) throw err;

      setMessageText('');

      // Update thread's last message
      await supabase
        .from('message_threads')
        .update({
          last_message_at: new Date().toISOString(),
          last_message_by: profile?.id
        })
        .eq('id', selectedThread.id);

      await loadMessages(selectedThread.id);
      await loadThreads();
    } catch (err) {
      console.error('Error sending message:', err);
      setError('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleStartNewConversation = async () => {
    try {
      if (!newMessage.recipient_email.trim() || !newMessage.subject.trim() || !newMessage.body.trim()) {
        setError('Please fill in all fields');
        return;
      }

      setError('');

      // Find recipient by email
      const { data: recipientData, error: recipientErr } = await supabase
        .from('profiles')
        .select('id, email, role')
        .eq('email', newMessage.recipient_email)
        .maybeSingle();

      if (recipientErr || !recipientData) {
        setError('Recipient not found');
        return;
      }

      // Create thread
      const { data: threadData, error: threadErr } = await supabase
        .from('message_threads')
        .insert({
          initiator_id: profile?.id,
          recipient_id: recipientData.id,
          subject: newMessage.subject,
          school_id: profile?.school_id || profile?.school_name // Use school_id, fallback to school_name for lookup
        })
        .select()
        .maybeSingle();

      if (threadErr) throw threadErr;

      if (!threadData) {
        setError('Failed to create thread');
        return;
      }

      // Send first message
      const { error: msgErr } = await supabase
        .from('thread_messages')
        .insert({
          thread_id: threadData.id,
          sender_id: profile?.id,
          body: newMessage.body
        });

      if (msgErr) throw msgErr;

      setNewMessage({ recipient_email: '', subject: '', body: '' });
      setShowNewDialog(false);
      await loadThreads();
    } catch (err) {
      console.error('Error starting conversation:', err);
      setError('Failed to start conversation');
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return date.toLocaleDateString();
  };

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      {/* Threads List */}
      <div className="bg-white rounded-xl border border-gray-200 h-fit">
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-blue-600" />
            <h3 className="font-bold text-gray-900">Messages</h3>
          </div>
          {profile?.role === 'teacher' && (
            <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline">New</Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Send Message to Parent</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  {error && (
                    <div className="flex items-start gap-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                      <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                      <p className="text-sm text-red-700">{error}</p>
                    </div>
                  )}
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 block">Parent Email</label>
                    <Input
                      placeholder="parent@example.com"
                      type="email"
                      value={newMessage.recipient_email}
                      onChange={(e) => setNewMessage({ ...newMessage, recipient_email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 block">Subject</label>
                    <Input
                      placeholder="Message subject"
                      value={newMessage.subject}
                      onChange={(e) => setNewMessage({ ...newMessage, subject: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 block">Message</label>
                    <Textarea
                      placeholder="Write your message..."
                      value={newMessage.body}
                      onChange={(e) => setNewMessage({ ...newMessage, body: e.target.value })}
                      rows={4}
                    />
                  </div>
                  <div className="flex gap-3 justify-end pt-2">
                    <Button variant="outline" onClick={() => setShowNewDialog(false)}>Cancel</Button>
                    <Button 
                      onClick={handleStartNewConversation}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      Send
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>

        <div className="space-y-1 max-h-96 overflow-y-auto">
          {loading ? (
            <div className="flex justify-center p-8">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
            </div>
          ) : threads.length === 0 ? (
            <div className="text-center p-8 text-gray-500">
              <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No conversations yet</p>
            </div>
          ) : (
            threads.map((thread) => (
              <button
                key={thread.id}
                onClick={() => handleSelectThread(thread)}
                className={`w-full p-3 text-left border-b border-gray-100 hover:bg-gray-50 transition ${
                  selectedThread?.id === thread.id ? 'bg-blue-50 border-l-2 border-l-blue-600' : ''
                }`}
              >
                <p className="font-medium text-sm text-gray-900 truncate">
                  {thread.initiator_id === profile?.id ? thread.recipient_email : thread.initiator_email}
                </p>
                <p className="text-xs text-gray-500 mt-1">{thread.subject}</p>
                <p className="text-xs text-gray-400 mt-1">{formatDate(thread.last_message_at)}</p>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Messages Display */}
      <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 flex flex-col">
        {selectedThread ? (
          <>
            <div className="p-4 border-b border-gray-200">
              <h3 className="font-bold text-gray-900">{selectedThread.subject}</h3>
              <p className="text-sm text-gray-500">
                {selectedThread.initiator_id === profile?.id ? selectedThread.recipient_email : selectedThread.initiator_email}
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p>No messages yet. Start the conversation!</p>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.sender_email === profile?.email ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-xs px-4 py-2 rounded-lg ${
                        msg.sender_email === profile?.email
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 text-gray-900'
                      }`}
                    >
                      <p className="text-sm">{msg.body}</p>
                      <p className={`text-xs mt-1 ${msg.sender_email === profile?.email ? 'text-blue-100' : 'text-gray-500'}`}>
                        {formatDate(msg.created_at)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-gray-200 flex gap-2">
              <Input
                placeholder="Type a message..."
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
              />
              <Button
                onClick={handleSendMessage}
                disabled={sending || !messageText.trim()}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-500">
            <div className="text-center">
              <MessageSquare className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p>Select a conversation to start messaging</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
