import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, BellOff, Calendar, Check, ChevronRight, CircleCheck, ExternalLink,
  Globe, Loader2, MessageCircle, Radio, Settings, ShoppingBag, Trash2,
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { useAppContext } from '@/contexts/AppContext';
import { navigateToNotification } from '@/lib/notification-navigation';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import {
  getCurrentSubscription,
  isPushSupported,
  subscribeToPush,
  unsubscribeFromPush,
} from '@/lib/push-notifications';
import { isNativeMobileApp, registerMobilePushToken } from '@/lib/mobile-push';

type NotificationCategory =
  | 'livestreams'
  | 'live_chat'
  | 'calls'
  | 'marketplace'
  | 'store_promotions'
  | 'orders'
  | 'account'
  | 'system';
type NotificationChannel = 'in_app' | 'android_push' | 'web_push' | 'whatsapp';

interface NotificationRow {
  id: string;
  event_id: string | null;
  title: string | null;
  body: string | null;
  message: string | null;
  type: string | null;
  event_type: string | null;
  resource_type: string | null;
  resource_id: string | null;
  action_url: string | null;
  is_read: boolean | null;
  created_at: string;
}

interface ChannelPreference {
  event_category: NotificationCategory;
  channel: NotificationChannel;
  enabled: boolean;
}

const categories: Array<{ id: NotificationCategory; label: string; description: string }> = [
  { id: 'livestreams', label: 'Livestreams', description: 'Live broadcasts, schedules, and reminders.' },
  { id: 'live_chat', label: 'Live chat', description: 'Room activity, messages, and invitations.' },
  { id: 'calls', label: 'Calls', description: 'Incoming and missed calls where supported.' },
  { id: 'marketplace', label: 'Marketplace', description: 'Product availability and price updates.' },
  { id: 'store_promotions', label: 'Store promotions', description: 'Marketing messages from stores you follow.' },
  { id: 'orders', label: 'Orders', description: 'Order updates based on confirmed order state.' },
  { id: 'account', label: 'Account', description: 'Important account and security updates.' },
  { id: 'system', label: 'System announcements', description: 'VindiStream service announcements.' },
];

const channels: Array<{ id: NotificationChannel; label: string }> = [
  { id: 'in_app', label: 'In-app' },
  { id: 'android_push', label: 'Mobile push' },
  { id: 'web_push', label: 'Browser push' },
  { id: 'whatsapp', label: 'WhatsApp' },
];

function defaultPreference(channel: NotificationChannel): boolean {
  return channel !== 'whatsapp';
}

function safeInternalUrl(value: string | null): string | null {
  if (!value) return null;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  if (/^https:\/\/(www\.)?vindistream\.com\//i.test(value)) return value;
  return null;
}

function categoryForNotification(item: NotificationRow): NotificationCategory {
  const type = (item.event_type || item.type || '').toUpperCase();
  if (type.startsWith('LIVESTREAM')) return 'livestreams';
  if (type.includes('CALL')) return 'calls';
  if (type.startsWith('CHAT') || type.startsWith('ROOM') || type.startsWith('PRAYER')) return 'live_chat';
  if (type.startsWith('ORDER')) return 'orders';
  if (type.startsWith('PRODUCT')) return 'marketplace';
  if (type.startsWith('STORE_')) return 'store_promotions';
  if (type.startsWith('ACCOUNT')) return 'account';
  return 'system';
}

const NotificationCenter: React.FC = () => {
  const { user } = useAuth();
  const { setCurrentView, setActiveStreamId } = useAppContext();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'activity' | 'preferences'>('activity');
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [preferences, setPreferences] = useState<ChannelPreference[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [busyNotification, setBusyNotification] = useState<string | null>(null);
  const [savingPreference, setSavingPreference] = useState<string | null>(null);
  const [webPushEnabled, setWebPushEnabled] = useState(false);
  const [mobilePushEnabled, setMobilePushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [whatsappCategories, setWhatsappCategories] = useState<NotificationCategory[]>([]);
  const [whatsappConsentId, setWhatsappConsentId] = useState<string | null>(null);
  const [whatsappStatus, setWhatsappStatus] = useState<string | null>(null);
  const [whatsappSaving, setWhatsappSaving] = useState(false);

  const preferenceMap = useMemo(
    () => new Map(preferences.map((item) => [`${item.event_category}:${item.channel}`, item.enabled])),
    [preferences],
  );

  const loadData = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      setLoadingError('Sign in to view and manage your notifications.');
      return;
    }

    setLoading(true);
    setLoadingError(null);
    const [notificationResult, preferenceResult, consentResult, browserSubscription, mobileTokenResult] = await Promise.all([
      supabase.from('notifications')
        .select('id,event_id,title,body,message,type,event_type,resource_type,resource_id,action_url,is_read,created_at')
        .eq('user_id', user.id)
        .is('dismissed_at', null)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase.from('notification_channel_preferences')
        .select('event_category,channel,enabled')
        .eq('user_id', user.id),
      supabase.from('whatsapp_consents')
        .select('id,phone_number,consent_status,categories')
        .eq('user_id', user.id)
        .maybeSingle(),
      getCurrentSubscription(),
      supabase.from('mobile_push_tokens')
        .select('token', { count: 'exact', head: true })
        .eq('user_id', user.id),
    ]);

    const error = notificationResult.error || preferenceResult.error || consentResult.error || mobileTokenResult.error;
    if (error) {
      setLoadingError(error.message);
    } else {
      setNotifications((notificationResult.data || []) as NotificationRow[]);
      setPreferences((preferenceResult.data || []) as ChannelPreference[]);
      setWhatsappConsentId(consentResult.data?.id || null);
      setWhatsappStatus(consentResult.data?.consent_status || null);
      setWhatsappNumber(consentResult.data?.phone_number || '');
      setWhatsappCategories((consentResult.data?.categories || []) as NotificationCategory[]);
      setMobilePushEnabled((mobileTokenResult.count || 0) > 0);
    }
    setWebPushEnabled(!!browserSubscription);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updatePreference = async (category: NotificationCategory, channel: NotificationChannel) => {
    if (!user?.id) return;
    const key = `${category}:${channel}`;
    const nextEnabled = !(preferenceMap.get(key) ?? defaultPreference(channel));
    setSavingPreference(key);
    const { error } = await supabase.from('notification_channel_preferences').upsert({
      user_id: user.id,
      event_category: category,
      channel,
      enabled: nextEnabled,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,event_category,channel' });
    if (error) {
      toast({ title: 'Could not save preference', description: error.message, variant: 'destructive' });
    } else {
      setPreferences((current) => {
        const remaining = current.filter((item) => !(item.event_category === category && item.channel === channel));
        return [...remaining, { event_category: category, channel, enabled: nextEnabled }];
      });
    }
    setSavingPreference(null);
  };

  const toggleWebPush = async () => {
    if (!user?.id) return;
    setPushLoading(true);
    try {
      if (webPushEnabled) {
        const success = await unsubscribeFromPush();
        if (!success) throw new Error('The browser subscription could not be removed.');
      } else {
        const success = await subscribeToPush(user.id);
        if (!success) throw new Error('Browser notification permission was not granted.');
      }
      await loadData();
    } catch (error) {
      toast({
        title: 'Browser push update failed',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setPushLoading(false);
    }
  };

  const enableMobilePush = async () => {
    if (!user?.id) return;
    setPushLoading(true);
    try {
      await registerMobilePushToken(user.id);
      setMobilePushEnabled(true);
      toast({ title: 'Mobile notifications enabled', description: 'This device is registered for VindiStream alerts.' });
    } catch (error) {
      toast({
        title: 'Mobile push registration failed',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setPushLoading(false);
    }
  };

  const markRead = async (notification: NotificationRow) => {
    if (!user?.id || notification.is_read) return;
    setBusyNotification(notification.id);
    const { error } = await supabase.from('notifications')
      .update({ is_read: true })
      .eq('id', notification.id)
      .eq('user_id', user.id);
    if (error) {
      toast({ title: 'Could not mark notification as read', description: error.message, variant: 'destructive' });
    } else {
      setNotifications((current) => current.map((item) =>
        item.id === notification.id ? { ...item, is_read: true } : item));
    }
    setBusyNotification(null);
  };

  const markAllRead = async () => {
    if (!user?.id) return;
    const { error } = await supabase.from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('is_read', false);
    if (error) {
      toast({ title: 'Could not mark notifications as read', description: error.message, variant: 'destructive' });
    } else {
      setNotifications((current) => current.map((item) => ({ ...item, is_read: true })));
    }
  };

  const dismiss = async (notification: NotificationRow) => {
    if (!user?.id) return;
    setBusyNotification(notification.id);
    const { error } = await supabase.from('notifications')
      .update({ dismissed_at: new Date().toISOString() })
      .eq('id', notification.id)
      .eq('user_id', user.id);
    if (error) {
      toast({ title: 'Could not dismiss notification', description: error.message, variant: 'destructive' });
    } else {
      setNotifications((current) => current.filter((item) => item.id !== notification.id));
    }
    setBusyNotification(null);
  };

  const openNotification = async (notification: NotificationRow) => {
    await markRead(notification);
    if (notification.event_id) {
      const { error } = await supabase.rpc('record_store_campaign_click', { p_event_id: notification.event_id });
      if (error) console.error('Could not record store campaign click:', error);
    }
    const actionUrl = safeInternalUrl(notification.action_url);
    if (actionUrl) {
      navigateToNotification(actionUrl, navigate, setCurrentView, setActiveStreamId);
      return;
    }
    const category = categoryForNotification(notification);
    setCurrentView(category === 'orders' ? 'my-orders' : category === 'marketplace' ? 'estore' : 'live-streams');
  };

  const saveWhatsAppConsent = async () => {
    if (!user?.id || !whatsappNumber.trim() || whatsappCategories.length === 0) {
      toast({ title: 'Complete WhatsApp consent', description: 'Enter your phone number and select at least one category.' });
      return;
    }
    setWhatsappSaving(true);
    const consent = {
      phone_number: whatsappNumber.trim(),
      consent_status: 'pending',
      consent_source: 'VindiStream notification preferences',
      categories: whatsappCategories,
    };
    const result = whatsappConsentId
      ? await supabase.from('whatsapp_consents').update(consent).eq('id', whatsappConsentId)
      : await supabase.from('whatsapp_consents').insert({ ...consent, user_id: user.id });
    if (result.error) {
      toast({ title: 'Could not save WhatsApp consent', description: result.error.message, variant: 'destructive' });
    } else {
      toast({
        title: 'Consent recorded',
        description: 'WhatsApp notifications remain pending until your number is verified and the approved template is configured.',
      });
      await loadData();
    }
    setWhatsappSaving(false);
  };

  const optOutWhatsApp = async () => {
    if (!whatsappConsentId) return;
    setWhatsappSaving(true);
    const { error } = await supabase.from('whatsapp_consents')
      .update({ consent_status: 'opted_out', opted_out_at: new Date().toISOString() })
      .eq('id', whatsappConsentId);
    if (error) {
      toast({ title: 'Could not opt out', description: error.message, variant: 'destructive' });
    } else {
      setWhatsappStatus('opted_out');
      setWhatsappCategories([]);
    }
    setWhatsappSaving(false);
  };

  const unreadCount = notifications.filter((item) => !item.is_read).length;

  if (loading) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-purple-400" /></div>;
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-10">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-purple-300">VindiStream</p>
          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">Notifications</h1>
          <p className="mt-1 text-sm text-gray-400">Activity and delivery preferences in one place.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('activity')}
            className={`rounded-lg px-3 py-2 text-sm ${activeTab === 'activity' ? 'bg-purple-500/20 text-purple-200' : 'bg-gray-900 text-gray-400 hover:text-white'}`}
          >
            Activity
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preferences')}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${activeTab === 'preferences' ? 'bg-purple-500/20 text-purple-200' : 'bg-gray-900 text-gray-400 hover:text-white'}`}
          >
            <Settings className="h-4 w-4" /> Preferences
          </button>
        </div>
      </header>

      {loadingError && (
        <div role="alert" className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {loadingError}
        </div>
      )}

      {activeTab === 'activity' ? (
        <section className="overflow-hidden rounded-2xl border border-gray-800 bg-gray-950/60">
          <div className="flex items-center justify-between border-b border-gray-800 px-4 py-4 sm:px-6">
            <div>
              <h2 className="font-semibold text-white">Recent activity</h2>
              <p className="mt-1 text-xs text-gray-500">{unreadCount} unread · up to 100 recent notifications</p>
            </div>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={unreadCount === 0}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-700 px-3 py-2 text-xs text-gray-300 hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" /> Mark all read
            </button>
          </div>

          {notifications.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <BellOff className="h-8 w-8 text-gray-600" />
              <h3 className="mt-3 font-medium text-gray-200">You’re all caught up</h3>
              <p className="mt-1 max-w-sm text-sm text-gray-500">New livestream, chat, Marketplace, and account updates will appear here.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-800/70">
              {notifications.map((notification) => {
                const category = categoryForNotification(notification);
                const Icon = category === 'livestreams' ? Radio
                  : category === 'live_chat' || category === 'calls' ? MessageCircle
                    : category === 'marketplace' || category === 'store_promotions' || category === 'orders' ? ShoppingBag
                      : Bell;
                return (
                  <article key={notification.id} className={`group flex gap-3 px-4 py-4 sm:px-6 ${notification.is_read ? '' : 'bg-purple-500/[0.04]'}`}>
                    <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${notification.is_read ? 'bg-gray-800 text-gray-400' : 'bg-purple-500/15 text-purple-300'}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => void openNotification(notification)} className="block w-full text-left">
                        <span className="flex items-center gap-2">
                          <span className={`truncate text-sm font-semibold ${notification.is_read ? 'text-gray-200' : 'text-white'}`}>{notification.title || 'VindiStream update'}</span>
                          {!notification.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-purple-400" />}
                        </span>
                        {(notification.body || notification.message) && (
                          <span className="mt-1 block whitespace-pre-wrap text-sm leading-5 text-gray-400">{notification.body || notification.message}</span>
                        )}
                        <span className="mt-2 flex items-center gap-2 text-xs text-gray-600">
                          <Calendar className="h-3 w-3" />
                          {new Date(notification.created_at).toLocaleString()}
                          {notification.action_url && <ExternalLink className="h-3 w-3" />}
                        </span>
                      </button>
                    </div>
                    <div className="flex shrink-0 items-start gap-1">
                      {!notification.is_read && (
                        <button
                          type="button"
                          aria-label="Mark as read"
                          title="Mark as read"
                          disabled={busyNotification === notification.id}
                          onClick={() => void markRead(notification)}
                          className="rounded-lg p-2 text-gray-500 hover:bg-gray-800 hover:text-emerald-300"
                        >
                          <CircleCheck className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label="Dismiss notification"
                        title="Dismiss"
                        disabled={busyNotification === notification.id}
                        onClick={() => void dismiss(notification)}
                        className="rounded-lg p-2 text-gray-600 hover:bg-gray-800 hover:text-red-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <ChevronRight className="mt-2 hidden h-4 w-4 text-gray-700 group-hover:block" />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {isPushSupported() && (
              <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex gap-3">
                    <Globe className="mt-0.5 h-5 w-5 text-cyan-300" />
                    <div>
                      <h2 className="font-semibold text-white">Browser push</h2>
                      <p className="mt-1 text-xs text-gray-500">{webPushEnabled ? 'This browser is registered.' : 'Enable alerts on this browser.'}</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => void toggleWebPush()} disabled={pushLoading} className="rounded-lg bg-gray-800 px-3 py-2 text-xs text-white hover:bg-gray-700 disabled:opacity-50">
                    {pushLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : webPushEnabled ? 'Disable' : 'Enable'}
                  </button>
                </div>
              </div>
            )}
            {isNativeMobileApp() && (
              <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex gap-3">
                    <Bell className="mt-0.5 h-5 w-5 text-purple-300" />
                    <div>
                      <h2 className="font-semibold text-white">Mobile push</h2>
                      <p className="mt-1 text-xs text-gray-500">{mobilePushEnabled ? 'This device is registered.' : 'Register this device for native alerts.'}</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => void enableMobilePush()} disabled={pushLoading || mobilePushEnabled} className="rounded-lg bg-gray-800 px-3 py-2 text-xs text-white hover:bg-gray-700 disabled:opacity-50">
                    {pushLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : mobilePushEnabled ? 'Enabled' : 'Enable'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-800 bg-gray-950/60">
            <div className="border-b border-gray-800 px-5 py-4">
              <h2 className="font-semibold text-white">Channel preferences</h2>
              <p className="mt-1 text-xs text-gray-500">Marketing channels remain off unless you opt in. Device permission is also required for push.</p>
            </div>
            <div className="divide-y divide-gray-800/70">
              {categories.map((category) => (
                <div key={category.id} className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                  <div>
                    <h3 className="text-sm font-medium text-white">{category.label}</h3>
                    <p className="mt-1 text-xs text-gray-500">{category.description}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {channels.map((channel) => {
                      const key = `${category.id}:${channel.id}`;
                      const enabled = preferenceMap.get(key) ?? defaultPreference(channel.id);
                      return (
                        <button
                          key={channel.id}
                          type="button"
                          aria-pressed={enabled}
                          disabled={savingPreference === key}
                          onClick={() => void updatePreference(category.id, channel.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] transition-colors ${enabled ? 'border-purple-500/40 bg-purple-500/10 text-purple-200' : 'border-gray-700 bg-gray-900 text-gray-500 hover:text-gray-300'}`}
                        >
                          {savingPreference === key ? <Loader2 className="h-3 w-3 animate-spin" /> : enabled ? <Check className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
                          {channel.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-gray-800 bg-gray-950/60 p-5">
            <div className="mb-4 flex items-center gap-3">
              <MessageCircle className="h-5 w-5 text-emerald-300" />
              <div>
                <h2 className="font-semibold text-white">WhatsApp opt-in</h2>
                <p className="mt-1 text-xs text-gray-500">Only verified numbers with consent and approved templates can receive messages.</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <input
                type="tel"
                value={whatsappNumber}
                onChange={(event) => setWhatsappNumber(event.target.value)}
                placeholder="Phone number with country code"
                aria-label="WhatsApp phone number"
                className="rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
              />
              <span className="self-center text-xs text-gray-500">
                {whatsappStatus ? `Consent: ${whatsappStatus}` : 'Not subscribed'}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
              {categories.filter((category) => ['livestreams', 'live_chat', 'marketplace', 'store_promotions', 'orders'].includes(category.id)).map((category) => (
                <label key={category.id} className="inline-flex items-center gap-2 text-xs text-gray-400">
                  <input
                    type="checkbox"
                    checked={whatsappCategories.includes(category.id)}
                    onChange={(event) => setWhatsappCategories((current) =>
                      event.target.checked
                        ? [...new Set([...current, category.id])]
                        : current.filter((item) => item !== category.id))}
                  />
                  {category.label}
                </label>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => void saveWhatsAppConsent()} disabled={whatsappSaving} className="rounded-lg bg-emerald-500/15 px-4 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50">
                {whatsappSaving ? 'Saving…' : 'Save consent'}
              </button>
              {whatsappConsentId && whatsappStatus !== 'opted_out' && (
                <button type="button" onClick={() => void optOutWhatsApp()} disabled={whatsappSaving} className="rounded-lg border border-gray-700 px-4 py-2 text-xs text-gray-300 hover:border-red-500/40 hover:text-red-200 disabled:opacity-50">
                  Opt out
                </button>
              )}
            </div>
            {whatsappStatus === 'pending' && (
              <p className="mt-3 text-xs text-amber-300">Your number is pending verification. No WhatsApp messages will be sent until verification is completed.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
};

export default NotificationCenter;
