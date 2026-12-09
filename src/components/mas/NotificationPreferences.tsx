import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/components/ui/use-toast';
import {
  Bell, BellOff, Radio, Calendar, MessageCircle, ShoppingBag,
  AtSign, Loader2, Check, X, Shield, Smartphone, Globe
} from 'lucide-react';

// VAPID public key - in production this should come from env
const VAPID_PUBLIC_KEY = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkOs-WO49fJajFlYvheMnBJRkJOi-B7R4QHPBtRRsg';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

interface NotificationPref {
  stream_live: boolean;
  scheduled_reminder: boolean;
  prayer_reply: boolean;
  order_status: boolean;
  chat_mention: boolean;
}

const NotificationPreferences: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const { user, isAuthenticated } = useAuth();
  const [isSupported, setIsSupported] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [prefs, setPrefs] = useState<NotificationPref>({
    stream_live: true,
    scheduled_reminder: true,
    prayer_reply: true,
    order_status: true,
    chat_mention: false,
  });

  useEffect(() => {
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    setIsSupported(supported);
    if (supported) {
      setPermission(Notification.permission);
    }
    checkSubscription();
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    const loadPreferences = async () => {
      try {
        const { data, error } = await supabase
          .from('notification_preferences')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();
        if (error) throw error;
        if (active && data) {
          setPrefs({
            stream_live: data.stream_live ?? true,
            scheduled_reminder: data.scheduled_reminder ?? true,
            prayer_reply: data.prayer_reply ?? true,
            order_status: data.order_status ?? true,
            chat_mention: data.chat_mentions ?? data.chat_mention ?? false,
          });
        }
      } catch (error) {
        console.error('Could not load notification preferences:', error);
        if (active) {
          toast({
            title: 'Could not load notification preferences',
            description: error instanceof Error ? error.message : 'Please try again.',
            variant: 'destructive',
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadPreferences();
    return () => { active = false; };
  }, [user?.id]);

  const checkSubscription = async () => {
    if (!('serviceWorker' in navigator)) return;
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      setIsSubscribed(!!subscription);
    } catch (err) {
      console.error('Error checking subscription:', err);
    }
  };

  const subscribeToPush = async () => {
    if (!isSupported) {
      toast({ title: 'Not Supported', description: 'Push notifications are not supported in this browser.' });
      return;
    }

    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') {
        toast({ title: 'Permission Denied', description: 'Please enable notifications in your browser settings.' });
        return;
      }

      // Register service worker if not already
      let registration = await navigator.serviceWorker.getRegistration();
      if (!registration) {
        registration = await navigator.serviceWorker.register('/sw.js');
      }

      await navigator.serviceWorker.ready;

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });

      const subJson = subscription.toJSON();

      // Save to database
      await supabase.from('push_subscriptions').upsert({
        user_id: user?.id || null,
        endpoint: subJson.endpoint!,
        p256dh: subJson.keys?.p256dh || '',
        auth: subJson.keys?.auth || '',
        user_agent: navigator.userAgent,
      }, { onConflict: 'endpoint' });

      setIsSubscribed(true);
      toast({ title: 'Notifications Enabled', description: 'You will now receive push notifications.' });
    } catch (err: any) {
      console.error('Push subscription error:', err);
      toast({ title: 'Error', description: err.message || 'Failed to enable notifications.', variant: 'destructive' });
    }
  };

  const unsubscribeFromPush = async () => {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await subscription.unsubscribe();
        await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
      }
      setIsSubscribed(false);
      toast({ title: 'Notifications Disabled', description: 'You will no longer receive push notifications.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const savePreferences = async () => {
    if (!user?.id) return;
    setSaving(true);
    const { error } = await supabase.from('notification_preferences').upsert({
      user_id: user.id,
      ...prefs,
      chat_mentions: prefs.chat_mention,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (!error) {
      toast({ title: 'Preferences Saved' });
    } else {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
    setSaving(false);
  };

  const togglePref = (key: keyof NotificationPref) => {
    setPrefs(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const notificationTypes = [
    { key: 'stream_live' as const, label: 'Stream Goes Live', desc: 'Get notified when a followed streamer goes live', icon: Radio, color: 'text-red-400' },
    { key: 'scheduled_reminder' as const, label: 'Scheduled Stream Reminder', desc: 'Reminder 5 minutes before a scheduled stream starts', icon: Calendar, color: 'text-blue-400' },
    { key: 'prayer_reply' as const, label: 'Prayer Request Replies', desc: 'When someone responds to your prayer request', icon: MessageCircle, color: 'text-emerald-400' },
    { key: 'order_status' as const, label: 'Order Status Updates', desc: 'When your order status changes', icon: ShoppingBag, color: 'text-amber-400' },
    { key: 'chat_mention' as const, label: 'Chat Mentions', desc: 'When someone mentions you in chat', icon: AtSign, color: 'text-purple-400' },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 text-purple-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/25 flex items-center justify-center">
            <Bell className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Notification Preferences</h2>
            <p className="text-xs text-gray-500">Manage how you receive notifications</p>
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} className="p-2 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
        )}
      </div>

      {/* Push Notification Toggle */}
      <div className="p-4 rounded-xl bg-gray-900/80 border border-gray-800/50 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {isSubscribed ? (
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center">
                <Bell className="w-5 h-5 text-emerald-400" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-gray-800 border border-gray-700 flex items-center justify-center">
                <BellOff className="w-5 h-5 text-gray-500" />
              </div>
            )}
            <div>
              <h3 className="text-sm font-semibold text-white">Push Notifications</h3>
              <p className="text-xs text-gray-500">
                {!isSupported ? 'Not supported in this browser' :
                  permission === 'denied' ? 'Blocked in browser settings' :
                    isSubscribed ? 'Enabled - receiving notifications' : 'Enable to receive real-time alerts'}
              </p>
            </div>
          </div>
          <button
            onClick={isSubscribed ? unsubscribeFromPush : subscribeToPush}
            disabled={!isSupported || permission === 'denied'}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              isSubscribed
                ? 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                : 'bg-purple-500/15 text-purple-400 border border-purple-500/25 hover:bg-purple-500/25'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {isSubscribed ? 'Disable' : 'Enable'}
          </button>
        </div>

        {permission === 'denied' && (
          <div className="mt-3 p-3 rounded-lg bg-red-500/10 border border-red-500/20">
            <p className="text-xs text-red-400">
              Notifications are blocked. Please go to your browser settings and allow notifications for this site.
            </p>
          </div>
        )}

        {!isSupported && (
          <div className="mt-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
            <p className="text-xs text-amber-400">
              Push notifications are not supported in this browser. Try Chrome, Firefox, or Edge.
            </p>
          </div>
        )}
      </div>

      {/* Notification Types */}
      <div className="space-y-3 mb-6">
        <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Notification Types</h3>
        {notificationTypes.map((type) => (
          <div key={type.key} className="flex items-center justify-between p-4 rounded-xl bg-gray-900/60 border border-gray-800/50">
            <div className="flex items-center gap-3">
              <type.icon className={`w-5 h-5 ${type.color}`} />
              <div>
                <h4 className="text-sm font-medium text-white">{type.label}</h4>
                <p className="text-xs text-gray-500">{type.desc}</p>
              </div>
            </div>
            <button
              onClick={() => togglePref(type.key)}
              className={`relative w-11 h-6 rounded-full transition-colors ${prefs[type.key] ? 'bg-purple-500' : 'bg-gray-700'}`}
            >
              <div className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${prefs[type.key] ? 'translate-x-5.5 left-0.5' : 'left-0.5'}`}
                style={{ transform: prefs[type.key] ? 'translateX(22px)' : 'translateX(0)' }} />
            </button>
          </div>
        ))}
      </div>

      {/* Save Button */}
      {isAuthenticated && (
        <button
          onClick={savePreferences}
          disabled={saving}
          className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      )}

      {/* Browser Info */}
      <div className="mt-6 p-4 rounded-xl bg-gray-900/40 border border-gray-800/30">
        <div className="flex items-center gap-2 mb-2">
          <Shield className="w-4 h-4 text-gray-500" />
          <span className="text-xs font-medium text-gray-400">About Notifications</span>
        </div>
        <p className="text-xs text-gray-500 leading-relaxed">
          Push notifications are sent through your browser's built-in notification system. You can disable them at any time from this panel or your browser settings. We never share your notification data with third parties.
        </p>
      </div>
    </div>
  );
};

export default NotificationPreferences;
