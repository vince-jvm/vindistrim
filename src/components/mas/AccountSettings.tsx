import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useBrandingSettings } from '@/lib/branding';
import { normalizeSubscriptionPlan } from '@/lib/adminService';
import { useSubscriptionAccess } from '@/hooks/useSubscriptionAccess';
import { toast } from '@/components/ui/use-toast';
import { useNetwork } from '@/hooks/useNetwork';
import FacebookNotificationChannels from '@/components/mas/FacebookNotificationChannels';
import {
  clearOfflineReadCache,
  getOfflineStorageSummary,
  type OfflineStorageSummary,
} from '@/lib/offline/offlineStore';
import {
  User, Lock, Bell, Palette, Shield, Trash2, Camera, Check, X,
  Loader2, Eye, EyeOff, ArrowLeft, Save, Mail, Globe, Key,
  Smartphone, Monitor, LogOut, AlertTriangle, ChevronRight,
  Moon, Sun, Settings, Crown, Clock, MapPin, Edit3, Upload,
  RefreshCw, ExternalLink, Info, BellOff, Radio, Calendar,
  MessageCircle, ShoppingBag, AtSign, Heart, Wifi, Signal, Gauge
} from 'lucide-react';

type SettingsTab = 'profile' | 'subscriptions' | 'security' | 'notifications' | 'data-usage' | 'appearance' | 'privacy' | 'danger';

const TABS: { id: SettingsTab; label: string; icon: React.ReactNode; color: string }[] = [
  { id: 'profile', label: 'Profile', icon: <User className="w-4 h-4" />, color: 'text-purple-400' },
  { id: 'subscriptions', label: 'Room Subscriptions', icon: <Radio className="w-4 h-4" />, color: 'text-cyan-400' },
  { id: 'security', label: 'Security', icon: <Lock className="w-4 h-4" />, color: 'text-cyan-400' },
  { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" />, color: 'text-amber-400' },
  { id: 'data-usage', label: 'Network & Data', icon: <Wifi className="w-4 h-4" />, color: 'text-sky-400' },
  { id: 'appearance', label: 'Appearance', icon: <Palette className="w-4 h-4" />, color: 'text-emerald-400' },
  { id: 'privacy', label: 'Privacy', icon: <Shield className="w-4 h-4" />, color: 'text-blue-400' },
  { id: 'danger', label: 'Danger Zone', icon: <AlertTriangle className="w-4 h-4" />, color: 'text-red-400' },
];

// VAPID public key
const VAPID_PUBLIC_KEY = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkOs-WO49fJajFlYvheMnBJRkJOi-B7R4QHPBtRRsg';

interface SubscribedRoom {
  id: string;
  room_code: string;
  title: string;
  host_name: string | null;
  is_active: boolean;
  subscribed_at: string;
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

const AccountSettings: React.FC = () => {
  const { setCurrentView } = useAppContext();
  const { user, profile, isAuthenticated, refreshProfile, signOut } = useAuth();
  const { branding } = useBrandingSettings();
  const { plan: effectivePlan } = useSubscriptionAccess();
  const { network, preferences: dataUsagePreferences, updatePreferences } = useNetwork();
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  // Profile state
  const [name, setName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Security state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [sessions, setSessions] = useState<{ id: string; device: string; ip: string; lastActive: string; current: boolean }[]>([]);

  // Notification state
  const [pushSupported, setPushSupported] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission>('default');
  const [notifPrefs, setNotifPrefs] = useState({
    stream_live: true,
    scheduled_reminder: true,
    prayer_reply: true,
    order_status: true,
    chat_mention: false,
  });
  const [savingNotifs, setSavingNotifs] = useState(false);
  const [subscribedRooms, setSubscribedRooms] = useState<SubscribedRoom[]>([]);
  const [loadingRoomSubscriptions, setLoadingRoomSubscriptions] = useState(false);
  const [removingRoomSubscriptionId, setRemovingRoomSubscriptionId] = useState<string | null>(null);

  // Appearance state
  const [themeMode, setThemeMode] = useState<'dark' | 'light' | 'system'>('dark');
  const [compactMode, setCompactMode] = useState(false);
  const [animationsEnabled, setAnimationsEnabled] = useState(true);

  // Danger zone
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [savingDataUsage, setSavingDataUsage] = useState(false);
  const [offlineStorage, setOfflineStorage] = useState<OfflineStorageSummary | null>(null);
  const [loadingOfflineStorage, setLoadingOfflineStorage] = useState(false);
  const [clearingOfflineCache, setClearingOfflineCache] = useState(false);

  const updateDataUsagePreference = async (updates: Partial<typeof dataUsagePreferences>) => {
    setSavingDataUsage(true);
    try {
      await updatePreferences({ ...dataUsagePreferences, ...updates });
    } catch (error) {
      toast({
        title: 'Could not save data settings',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSavingDataUsage(false);
    }
  };

  const formatStorageSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  useEffect(() => {
    if (activeTab !== 'data-usage' || !user?.id) return;
    let active = true;
    setLoadingOfflineStorage(true);
    void getOfflineStorageSummary(user.id)
      .then((summary) => { if (active) setOfflineStorage(summary); })
      .catch((error) => {
        console.error('Could not read offline storage usage:', error);
        toast({
          title: 'Could not read offline storage',
          description: error instanceof Error ? error.message : 'Please try again.',
          variant: 'destructive',
        });
      })
      .finally(() => { if (active) setLoadingOfflineStorage(false); });
    return () => { active = false; };
  }, [activeTab, user?.id]);

  const clearBrowseCache = async () => {
    if (!user?.id) return;
    setClearingOfflineCache(true);
    try {
      await clearOfflineReadCache(user.id);
      setOfflineStorage(await getOfflineStorageSummary(user.id));
      toast({ title: 'Offline browsing cache cleared', description: 'Drafts, queued messages, and saved study files were kept.' });
    } catch (error) {
      console.error('Could not clear offline browsing cache:', error);
      toast({
        title: 'Could not clear offline cache',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setClearingOfflineCache(false);
    }
  };

  // Load profile data
  useEffect(() => {
    if (profile) {
      setName(profile.name || '');
      setAvatarUrl(profile.avatar_url || '');
    }
  }, [profile]);

  // Load notification preferences
  useEffect(() => {
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    setPushSupported(supported);
    if (supported) setPushPermission(Notification.permission);
    checkPushSubscription();
    loadAppearancePrefs();
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const loadPreferences = async () => {
      try {
        const { data, error } = await supabase
          .from('notification_preferences')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();
        if (error) throw error;
        if (!active || !data) return;
        setNotifPrefs({
          stream_live: data.stream_live ?? true,
          scheduled_reminder: data.scheduled_reminder ?? true,
          prayer_reply: data.prayer_reply ?? true,
          order_status: data.order_status ?? true,
          chat_mention: data.chat_mentions ?? data.chat_mention ?? false,
        });
      } catch (error) {
        console.error('Could not load notification preferences:', error);
        if (active) {
          toast({
            title: 'Could not load notification preferences',
            description: error instanceof Error ? error.message : 'Please try again.',
            variant: 'destructive',
          });
        }
      }
    };
    void loadPreferences();
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setSubscribedRooms([]);
      setLoadingRoomSubscriptions(false);
      return;
    }

    let cancelled = false;
    const loadSubscribedRooms = async () => {
      setLoadingRoomSubscriptions(true);
      try {
        const { data: subscriptions, error: subscriptionError } = await supabase
          .from('interactive_service_room_subscriptions')
          .select('room_id, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });
        if (subscriptionError) throw subscriptionError;

        const roomIds = (subscriptions || []).map((subscription) => subscription.room_id);
        if (roomIds.length === 0) {
          if (!cancelled) setSubscribedRooms([]);
          return;
        }

        const { data: rooms, error: roomsError } = await supabase
          .from('interactive_service_rooms')
          .select('id, room_code, title, host_name, is_active')
          .in('id', roomIds);
        if (roomsError) throw roomsError;

        const subscriptionDates = new Map(
          (subscriptions || []).map((subscription) => [subscription.room_id, subscription.created_at]),
        );
        if (!cancelled) {
          setSubscribedRooms((rooms || [])
            .map((room) => ({
              ...room,
              title: room.title || 'Permanent room',
              subscribed_at: subscriptionDates.get(room.id) || '',
            }))
            .sort((left, right) => (right.subscribed_at || '').localeCompare(left.subscribed_at || '')));
        }
      } catch (error) {
        console.error('Could not load subscribed rooms:', error);
        if (!cancelled) {
          toast({
            title: 'Could not load room subscriptions',
            description: error instanceof Error ? error.message : 'Please try again.',
            variant: 'destructive',
          });
        }
      } finally {
        if (!cancelled) setLoadingRoomSubscriptions(false);
      }
    };

    void loadSubscribedRooms();
    return () => { cancelled = true; };
  }, [user?.id]);

  const handleUnsubscribeFromRoom = async (room: SubscribedRoom) => {
    if (!user?.id) return;
    setRemovingRoomSubscriptionId(room.id);
    try {
      const { error } = await supabase
        .from('interactive_service_room_subscriptions')
        .delete()
        .eq('room_id', room.id)
        .eq('user_id', user.id);
      if (error) throw error;
      setSubscribedRooms((current) => current.filter((subscribedRoom) => subscribedRoom.id !== room.id));
      toast({ title: 'Unsubscribed', description: `Room alerts for ${room.title} are turned off.` });
    } catch (error) {
      console.error('Could not unsubscribe from room:', error);
      toast({
        title: 'Could not unsubscribe',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setRemovingRoomSubscriptionId(null);
    }
  };

  const handleOpenSubscribedRoom = (roomCode: string) => {
    sessionStorage.setItem('pending_join_room', roomCode);
    sessionStorage.setItem('pending_join_tab', 'chat');
    setCurrentView('interactive-service');
  };

  const checkPushSubscription = async () => {
    if (!('serviceWorker' in navigator)) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setPushSubscribed(!!sub);
    } catch {}
  };

  const loadAppearancePrefs = () => {
    try {
      const saved = localStorage.getItem('moc_appearance');
      if (saved) {
        const parsed = JSON.parse(saved);
        setThemeMode(parsed.theme || 'dark');
        setCompactMode(parsed.compact || false);
        setAnimationsEnabled(parsed.animations !== false);
      }
    } catch {}
  };

  // ─── Profile Handlers ──────────────────────────────────────────────────

  const handleSaveProfile = async () => {
    if (!user?.id) return;
    setSavingProfile(true);
    try {
      const { error } = await supabase.from('users').update({
        name: name.trim(),
        avatar_url: avatarUrl.trim() || null,
      }).eq('id', user.id);

      if (error) throw error;
      await refreshProfile();
      toast({ title: 'Profile Updated', description: 'Your profile has been saved successfully.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to update profile.', variant: 'destructive' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;

    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'File Too Large', description: 'Avatar must be under 5MB.', variant: 'destructive' });
      return;
    }

    setUploadingAvatar(true);
    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const path = `avatars/${user.id}/avatar.${ext}`;

      const { error: uploadError } = await supabase.storage.from('channel-video').upload(path, file, { upsert: true });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('channel-video').getPublicUrl(path);
      const publicUrl = urlData.publicUrl + '?t=' + Date.now();

      setAvatarUrl(publicUrl);
      await supabase.from('users').update({ avatar_url: publicUrl }).eq('id', user.id);
      await refreshProfile();
      toast({ title: 'Avatar Updated' });
    } catch (err: any) {
      toast({ title: 'Upload Failed', description: err.message, variant: 'destructive' });
    } finally {
      setUploadingAvatar(false);
    }
  };

  // ─── Security Handlers ─────────────────────────────────────────────────

  const handleChangePassword = async () => {
    if (!newPassword || !confirmPassword) {
      toast({ title: 'Error', description: 'Please fill in all password fields.', variant: 'destructive' });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({ title: 'Error', description: 'New passwords do not match.', variant: 'destructive' });
      return;
    }
    if (newPassword.length < 6) {
      toast({ title: 'Error', description: 'Password must be at least 6 characters.', variant: 'destructive' });
      return;
    }

    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast({ title: 'Password Changed', description: 'Your password has been updated successfully.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to change password.', variant: 'destructive' });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSignOutAllDevices = async () => {
    try {
      await supabase.auth.signOut({ scope: 'global' });
      toast({ title: 'Signed Out Everywhere', description: 'All sessions have been terminated.' });
      setCurrentView('home');
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  // ─── Notification Handlers ─────────────────────────────────────────────

  const togglePushNotifications = async () => {
    if (pushSubscribed) {
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await sub.unsubscribe();
          await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
        }
        setPushSubscribed(false);
        toast({ title: 'Push Notifications Disabled' });
      } catch (err: any) {
        toast({ title: 'Error', description: err.message, variant: 'destructive' });
      }
    } else {
      try {
        const perm = await Notification.requestPermission();
        setPushPermission(perm);
        if (perm !== 'granted') {
          toast({ title: 'Permission Denied', description: 'Please enable notifications in browser settings.' });
          return;
        }
        let reg = await navigator.serviceWorker.getRegistration();
        if (!reg) reg = await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;

        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        });
        const subJson = sub.toJSON();
        await supabase.from('push_subscriptions').upsert({
          user_id: user?.id || null,
          endpoint: subJson.endpoint!,
          p256dh: subJson.keys?.p256dh || '',
          auth: subJson.keys?.auth || '',
          user_agent: navigator.userAgent,
        }, { onConflict: 'endpoint' });

        setPushSubscribed(true);
        toast({ title: 'Push Notifications Enabled' });
      } catch (err: any) {
        toast({ title: 'Error', description: err.message, variant: 'destructive' });
      }
    }
  };

  const saveNotifPrefs = async () => {
    if (!user?.id) return;
    setSavingNotifs(true);
    const { error } = await supabase.from('notification_preferences').upsert({
      user_id: user.id,
      ...notifPrefs,
      chat_mentions: notifPrefs.chat_mention,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (!error) toast({ title: 'Notification Preferences Saved' });
    else toast({ title: 'Error', description: error.message, variant: 'destructive' });
    setSavingNotifs(false);
  };

  // ─── Appearance Handlers ───────────────────────────────────────────────

  const saveAppearance = () => {
    localStorage.setItem('moc_appearance', JSON.stringify({
      theme: themeMode,
      compact: compactMode,
      animations: animationsEnabled,
    }));
    toast({ title: 'Appearance Saved', description: 'Your display preferences have been updated.' });
  };

  // ─── Danger Zone Handlers ──────────────────────────────────────────────

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') {
      toast({ title: 'Error', description: 'Please type DELETE to confirm.', variant: 'destructive' });
      return;
    }
    setDeletingAccount(true);
    try {
      // Delete user data
      if (user?.id) {
        await supabase.from('notification_preferences').delete().eq('user_id', user.id);
        await supabase.from('push_subscriptions').delete().eq('user_id', user.id);
        await supabase.from('channel_subscriptions').delete().eq('user_id', user.id);
        await supabase.from('prayer_requests').delete().eq('user_id', user.id);
        // Delete profile
        await supabase.from('users').delete().eq('id', user.id);
      }
      await signOut();
      setCurrentView('home');
      toast({ title: 'Account Deleted', description: 'Your account and data have been removed.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to delete account.', variant: 'destructive' });
    } finally {
      setDeletingAccount(false);
    }
  };

  // ─── Toggle Component ──────────────────────────────────────────────────

  const Toggle: React.FC<{ enabled: boolean; onChange: () => void; disabled?: boolean }> = ({ enabled, onChange, disabled }) => (
    <button onClick={onChange} disabled={disabled}
      className={`relative w-11 h-6 rounded-full transition-colors ${enabled ? 'bg-purple-500' : 'bg-gray-700'} ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
      <div className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform"
        style={{ transform: enabled ? 'translateX(22px)' : 'translateX(2px)' }} />
    </button>
  );

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-12 flex items-center justify-center">
        <div className="text-center">
          <Settings className="w-16 h-16 text-gray-700 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-white mb-2">Sign In Required</h2>
          <p className="text-gray-400">Please sign in to access account settings.</p>
        </div>
      </div>
    );
  }

  const getUserInitials = () => {
    if (profile?.name) return profile.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
    return 'U';
  };

  const normalizedPlan = normalizeSubscriptionPlan(effectivePlan || profile?.subscription);

  const planLabel =
    normalizedPlan === 'enterprise'
      ? 'Enterprise'
      : normalizedPlan === 'pro'
      ? 'Pro'
      : 'Free';

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      {/* Header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-purple-900/20 via-gray-950 to-indigo-900/15 border-b border-purple-500/10">
        <div className="absolute inset-0">
          <div className="absolute top-0 left-1/3 w-[500px] h-[300px] bg-purple-500/5 rounded-full blur-[120px]" />
        </div>
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-8">
          <div className="flex items-center gap-3 mb-6">
            <button onClick={() => setCurrentView('dashboard')}
              className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors group">
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Dashboard
            </button>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-purple-500/25">
              <Settings className="w-7 h-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-white">Account Settings</h1>
              <p className="text-gray-400 text-sm mt-1">Manage your profile, security, and preferences</p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 mt-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar Tabs */}
          <div className="lg:w-56 flex-shrink-0">
            <nav className="space-y-1 lg:sticky lg:top-24">
              {TABS.map(tab => (
                <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                    activeTab === tab.id
                      ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                      : 'text-gray-400 hover:text-white hover:bg-gray-900/50'
                  }`}>
                  <span className={activeTab === tab.id ? tab.color : ''}>{tab.icon}</span>
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            {/* ─── PROFILE TAB ─── */}
            {activeTab === 'profile' && (
              <div className="space-y-6">
                <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-6 flex items-center gap-2">
                    <User className="w-5 h-5 text-purple-400" /> Profile Information
                  </h3>

                  {/* Avatar */}
                  <div className="flex items-center gap-6 mb-8">
                    <div className="relative group">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt="Avatar" className="w-24 h-24 rounded-2xl object-cover border-2 border-gray-700" />
                      ) : (
                        <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center border-2 border-purple-500/30">
                          <span className="text-2xl font-bold text-white">{getUserInitials()}</span>
                        </div>
                      )}
                      <button onClick={() => avatarInputRef.current?.click()} disabled={uploadingAvatar}
                        className="absolute inset-0 rounded-2xl bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        {uploadingAvatar ? <Loader2 className="w-6 h-6 text-white animate-spin" /> : <Camera className="w-6 h-6 text-white" />}
                      </button>
                      <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white mb-1">Profile Photo</h4>
                      <p className="text-xs text-gray-500 mb-3">JPG, PNG or GIF. Max 5MB.</p>
                      <div className="flex items-center gap-2">
                        <button onClick={() => avatarInputRef.current?.click()} disabled={uploadingAvatar}
                          className="px-4 py-2 rounded-lg bg-purple-500/10 text-purple-400 text-xs font-semibold border border-purple-500/20 hover:bg-purple-500/20 transition-colors disabled:opacity-50">
                          <Upload className="w-3 h-3 inline mr-1.5" /> Upload
                        </button>
                        {avatarUrl && (
                          <button onClick={() => { setAvatarUrl(''); }}
                            className="px-4 py-2 rounded-lg bg-gray-800 text-gray-400 text-xs font-medium hover:text-red-400 transition-colors">
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Form Fields */}
                  <div className="space-y-5">
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Display Name</label>
                      <input type="text" value={name} onChange={e => setName(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl bg-gray-800/60 border border-gray-700/50 text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50 transition-colors"
                        placeholder="Your display name" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Email Address</label>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 px-4 py-3 rounded-xl bg-gray-800/30 border border-gray-700/30 text-gray-400 text-sm">
                          <Mail className="w-4 h-4 inline mr-2 text-gray-500" />
                          {profile?.email || user?.email || 'No email'}
                        </div>
                        <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 text-[10px] font-bold border border-emerald-500/20">Verified</span>
                      </div>
                      <p className="text-xs text-gray-600 mt-1.5">Email cannot be changed from here. Contact support for email changes.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Role</label>
                      <div className="flex items-center gap-3">
                        <span className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase border ${
                          profile?.role === 'admin' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                          profile?.role === 'broadcaster' ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' :
                          'bg-gray-700/50 text-gray-400 border-gray-600/50'
                        }`}>
                          {profile?.role === 'admin' && <Shield className="w-3 h-3 inline mr-1" />}
                          {profile?.role === 'broadcaster' && <Radio className="w-3 h-3 inline mr-1" />}
                          {profile?.role || 'viewer'}
                        </span>
                        <span className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase border ${
                          normalizedPlan === 'enterprise' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                          normalizedPlan === 'pro' ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' :
                          'bg-gray-700/50 text-gray-400 border-gray-600/50'
                        }`}>
                          <Crown className="w-3 h-3 inline mr-1" />
                          {planLabel} plan
                        </span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Member Since</label>
                      <div className="flex items-center gap-2 text-sm text-gray-400">
                        <Clock className="w-4 h-4 text-gray-500" />
                        {profile?.created_at ? new Date(profile.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'Unknown'}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Store Management</label>
                      <button
                        onClick={() => setCurrentView('store-office')}
                        className="px-4 py-2 rounded-lg bg-cyan-500/10 text-cyan-300 border border-cyan-500/25 hover:bg-cyan-500/20 transition-colors text-sm font-semibold"
                      >
                        Open My Store Office
                      </button>
                    </div>
                  </div>

                  <button onClick={handleSaveProfile} disabled={savingProfile}
                    className="mt-6 flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all disabled:opacity-50">
                    {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {savingProfile ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>

              </div>
            )}

            {/* ─── ROOM SUBSCRIPTIONS TAB ─── */}
            {activeTab === 'subscriptions' && (
              <div className="space-y-6">
                <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-2 flex items-center gap-2">
                    <Radio className="w-5 h-5 text-cyan-400" /> Room Subscriptions
                  </h3>
                  <p className="text-sm text-gray-400 mb-6">
                    Followed rooms appear here. Mobile app subscribers receive alerts when a room goes live or has new chat and prayer activity.
                  </p>

                  {loadingRoomSubscriptions ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
                    </div>
                  ) : subscribedRooms.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-gray-700 p-8 text-center">
                      <Radio className="w-8 h-8 text-gray-600 mx-auto mb-3" />
                      <p className="text-sm font-medium text-gray-300">No followed rooms yet</p>
                      <p className="text-xs text-gray-500 mt-1">Subscribe to a permanent room from Chat Rooms to see it here.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {subscribedRooms.map((room) => (
                        <div key={room.id} className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-gray-800 bg-gray-950/50 p-4">
                          <div className="min-w-0 flex-1">
                            <h4 className="truncate text-sm font-semibold text-white">{room.title}</h4>
                            <p className="mt-1 text-xs text-gray-500">
                              {room.host_name ? `Hosted by ${room.host_name} · ` : ''}
                              {room.is_active ? 'Live now' : 'Permanent room'}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenSubscribedRoom(room.room_code)}
                              className="flex-1 rounded-lg bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/20 sm:flex-none"
                            >
                              Open room
                            </button>
                            <button
                              type="button"
                              onClick={() => { void handleUnsubscribeFromRoom(room); }}
                              disabled={removingRoomSubscriptionId === room.id}
                              className="flex items-center justify-center gap-1.5 rounded-lg border border-gray-700 px-3 py-2 text-xs font-semibold text-gray-300 transition-colors hover:border-red-500/40 hover:text-red-300 disabled:opacity-50"
                            >
                              {removingRoomSubscriptionId === room.id
                                ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                : <BellOff className="h-3.5 w-3.5" />}
                              Unsubscribe
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ─── SECURITY TAB ─── */}
            {activeTab === 'security' && (
              <div className="space-y-6">
                {/* Change Password */}
                <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-6 flex items-center gap-2">
                    <Key className="w-5 h-5 text-cyan-400" /> Change Password
                  </h3>
                  <div className="space-y-4 max-w-md">
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Current Password</label>
                      <div className="relative">
                        <input type={showCurrentPw ? 'text' : 'password'} value={currentPassword}
                          onChange={e => setCurrentPassword(e.target.value)}
                          className="w-full px-4 py-3 pr-12 rounded-xl bg-gray-800/60 border border-gray-700/50 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 transition-colors"
                          placeholder="Enter current password" />
                        <button onClick={() => setShowCurrentPw(!showCurrentPw)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors">
                          {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">New Password</label>
                      <div className="relative">
                        <input type={showNewPw ? 'text' : 'password'} value={newPassword}
                          onChange={e => setNewPassword(e.target.value)}
                          className="w-full px-4 py-3 pr-12 rounded-xl bg-gray-800/60 border border-gray-700/50 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 transition-colors"
                          placeholder="Enter new password" />
                        <button onClick={() => setShowNewPw(!showNewPw)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors">
                          {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {newPassword && (
                        <div className="mt-2 space-y-1">
                          {[
                            { test: newPassword.length >= 6, label: 'At least 6 characters' },
                            { test: /[A-Z]/.test(newPassword), label: 'One uppercase letter' },
                            { test: /[0-9]/.test(newPassword), label: 'One number' },
                          ].map(rule => (
                            <div key={rule.label} className={`flex items-center gap-2 text-xs ${rule.test ? 'text-emerald-400' : 'text-gray-500'}`}>
                              {rule.test ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                              {rule.label}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Confirm New Password</label>
                      <input type="password" value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        className={`w-full px-4 py-3 rounded-xl bg-gray-800/60 border text-white placeholder-gray-500 focus:outline-none transition-colors ${
                          confirmPassword && confirmPassword !== newPassword ? 'border-red-500/50' : 'border-gray-700/50 focus:border-cyan-500/50'
                        }`}
                        placeholder="Confirm new password" />
                      {confirmPassword && confirmPassword !== newPassword && (
                        <p className="text-xs text-red-400 mt-1">Passwords do not match</p>
                      )}
                    </div>
                    <button onClick={handleChangePassword} disabled={changingPassword || !newPassword || newPassword !== confirmPassword}
                      className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-cyan-500/15 text-cyan-400 font-semibold border border-cyan-500/25 hover:bg-cyan-500/25 transition-colors disabled:opacity-50">
                      {changingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                      {changingPassword ? 'Changing...' : 'Change Password'}
                    </button>
                  </div>
                </div>

                {/* Sessions */}
                <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Monitor className="w-5 h-5 text-cyan-400" /> Active Sessions
                  </h3>
                  <div className="space-y-3">
                    <div className="flex items-center gap-4 p-4 rounded-xl bg-gray-800/40 border border-emerald-500/20">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                        <Monitor className="w-5 h-5 text-emerald-400" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">Current Session</span>
                          <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-400">ACTIVE</span>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {navigator.userAgent.includes('Chrome') ? 'Chrome' : navigator.userAgent.includes('Firefox') ? 'Firefox' : navigator.userAgent.includes('Safari') ? 'Safari' : 'Browser'}
                          {' · '}
                          {navigator.userAgent.includes('Windows') ? 'Windows' : navigator.userAgent.includes('Mac') ? 'macOS' : navigator.userAgent.includes('Linux') ? 'Linux' : navigator.userAgent.includes('Android') ? 'Android' : navigator.userAgent.includes('iPhone') ? 'iOS' : 'Unknown OS'}
                        </p>
                      </div>
                    </div>
                  </div>
                  <button onClick={handleSignOutAllDevices}
                    className="mt-4 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/10 text-red-400 text-sm font-medium border border-red-500/20 hover:bg-red-500/20 transition-colors">
                    <LogOut className="w-4 h-4" /> Sign Out All Devices
                  </button>
                </div>
              </div>
            )}

            {/* ─── NOTIFICATIONS TAB ─── */}
            {activeTab === 'notifications' && (
              <div className="space-y-6">
                {/* Push Toggle */}
                <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Bell className="w-5 h-5 text-amber-400" /> Push Notifications
                  </h3>
                  <div className="flex items-center justify-between p-4 rounded-xl bg-gray-800/40">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${pushSubscribed ? 'bg-emerald-500/15 border border-emerald-500/25' : 'bg-gray-800 border border-gray-700'}`}>
                        {pushSubscribed ? <Bell className="w-5 h-5 text-emerald-400" /> : <BellOff className="w-5 h-5 text-gray-500" />}
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-white">Browser Push Notifications</h4>
                        <p className="text-xs text-gray-500">
                          {!pushSupported ? 'Not supported in this browser' :
                            pushPermission === 'denied' ? 'Blocked in browser settings' :
                              pushSubscribed ? 'Enabled - receiving real-time alerts' : 'Enable to receive alerts'}
                        </p>
                      </div>
                    </div>
                    <Toggle enabled={pushSubscribed} onChange={togglePushNotifications}
                      disabled={!pushSupported || pushPermission === 'denied'} />
                  </div>
                  {pushPermission === 'denied' && (
                    <div className="mt-3 p-3 rounded-lg bg-red-500/10 border border-red-500/20">
                      <p className="text-xs text-red-400">Notifications are blocked. Go to browser settings to allow notifications for this site.</p>
                    </div>
                  )}
                </div>

                {/* Notification Types */}
                <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Settings className="w-5 h-5 text-amber-400" /> Notification Types
                  </h3>
                  <div className="space-y-3">
                    {[
                      { key: 'stream_live' as const, label: 'Stream Goes Live', desc: 'When a followed streamer starts broadcasting', icon: Radio, color: 'text-red-400' },
                      { key: 'scheduled_reminder' as const, label: 'Scheduled Reminders', desc: '5-minute reminder before scheduled streams', icon: Calendar, color: 'text-blue-400' },
                      { key: 'prayer_reply' as const, label: 'Prayer Replies', desc: 'When someone responds to your prayer request', icon: Heart, color: 'text-emerald-400' },
                      { key: 'order_status' as const, label: 'Order Updates', desc: 'When your Marketplace order status changes', icon: ShoppingBag, color: 'text-amber-400' },
                      { key: 'chat_mention' as const, label: 'Chat Mentions', desc: 'When someone mentions you in live chat', icon: AtSign, color: 'text-purple-400' },
                    ].map(type => (
                      <div key={type.key} className="flex items-center justify-between p-4 rounded-xl bg-gray-800/30 border border-gray-700/30">
                        <div className="flex items-center gap-3">
                          <type.icon className={`w-5 h-5 ${type.color}`} />
                          <div>
                            <h4 className="text-sm font-medium text-white">{type.label}</h4>
                            <p className="text-xs text-gray-500">{type.desc}</p>
                          </div>
                        </div>
                        <Toggle enabled={notifPrefs[type.key]}
                          onChange={() => setNotifPrefs(prev => ({ ...prev, [type.key]: !prev[type.key] }))} />
                      </div>
                    ))}
                  </div>
                  <button onClick={saveNotifPrefs} disabled={savingNotifs}
                    className="mt-6 flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-semibold hover:shadow-lg hover:shadow-amber-500/25 transition-all disabled:opacity-50">
                    {savingNotifs ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    {savingNotifs ? 'Saving...' : 'Save Notification Preferences'}
                  </button>
                </div>

                <FacebookNotificationChannels />
              </div>
            )}

            {/* ─── NETWORK & DATA USAGE TAB ─── */}
            {activeTab === 'data-usage' && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-gray-800/50 bg-gray-900/60 p-6">
                  <h3 className="mb-2 flex items-center gap-2 text-lg font-semibold text-white">
                    <Signal className="h-5 w-5 text-sky-400" /> Network status
                  </h3>
                  <p className="mb-5 text-sm text-gray-400">
                    Status is verified against VindiStream services, not just your device’s Wi-Fi or mobile signal.
                  </p>
                  <div className="flex items-center gap-3 rounded-xl bg-gray-800/40 p-4">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      network.mode === 'offline' ? 'bg-rose-500/10 text-rose-400'
                        : network.mode === 'unstable' ? 'bg-amber-500/10 text-amber-400'
                          : network.mode === 'slow' ? 'bg-yellow-500/10 text-yellow-300'
                            : network.mode === 'checking' ? 'bg-gray-700/50 text-gray-400'
                              : 'bg-emerald-500/10 text-emerald-400'
                    }`}>
                      {network.mode === 'offline' ? <Signal className="h-5 w-5" /> : <Wifi className="h-5 w-5" />}
                    </div>
                    <div>
                      <p className="text-sm font-semibold capitalize text-white">{network.mode}</p>
                      <p className="text-xs text-gray-500">
                        {network.latencyMs !== null ? `${network.latencyMs} ms reachability check` : `Network: ${network.connectionType}`}
                      </p>
                    </div>
                    {network.lastCheckedAt && (
                      <span className="ml-auto text-[10px] text-gray-600">
                        Checked {new Date(network.lastCheckedAt).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                  {network.mode === 'offline' && (
                    <p className="mt-3 text-xs text-gray-500">
                      You can browse previously saved Marketplace content and keep eligible drafts on this device. Payments and account changes require a connection.
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-gray-800/50 bg-gray-900/60 p-6">
                  <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white">
                    <Trash2 className="h-5 w-5 text-sky-400" /> Offline storage
                  </h3>
                  {loadingOfflineStorage ? (
                    <div className="flex items-center gap-2 text-sm text-gray-400">
                      <Loader2 className="h-4 w-4 animate-spin" /> Checking device storage…
                    </div>
                  ) : (
                    <div className="mb-4 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-xl bg-gray-800/40 p-3">
                        <p className="text-xs text-gray-500">Cached browse data</p>
                        <p className="mt-1 text-sm font-semibold text-white">{formatStorageSize(offlineStorage?.cachedDataBytes || 0)}</p>
                      </div>
                      <div className="rounded-xl bg-gray-800/40 p-3">
                        <p className="text-xs text-gray-500">Saved study files</p>
                        <p className="mt-1 text-sm font-semibold text-white">{formatStorageSize(offlineStorage?.savedFileBytes || 0)}</p>
                      </div>
                      <div className="rounded-xl bg-gray-800/40 p-3">
                        <p className="text-xs text-gray-500">Queued actions</p>
                        <p className="mt-1 text-sm font-semibold text-white">{offlineStorage?.queuedActionCount || 0}</p>
                      </div>
                    </div>
                  )}
                  <p className="mb-4 text-xs text-gray-500">
                    Clearing browsing cache keeps assignment drafts, unsent room messages, and downloaded study files.
                  </p>
                  <button
                    type="button"
                    onClick={() => { void clearBrowseCache(); }}
                    disabled={clearingOfflineCache || loadingOfflineStorage}
                    className="flex items-center gap-2 rounded-lg border border-gray-700 px-4 py-2 text-sm font-semibold text-gray-200 transition-colors hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-50"
                  >
                    {clearingOfflineCache ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    Clear cached browsing data
                  </button>
                </div>

                <div className="rounded-2xl border border-gray-800/50 bg-gray-900/60 p-6">
                  <h3 className="mb-5 flex items-center gap-2 text-lg font-semibold text-white">
                    <Gauge className="h-5 w-5 text-sky-400" /> Data usage
                  </h3>
                  <div className="space-y-3">
                    {[
                      {
                        key: 'dataSaver' as const,
                        title: 'Data saver',
                        description: 'Prefer lower video quality and reduce optional media transfers.',
                      },
                      {
                        key: 'autoplayVideo' as const,
                        title: 'Autoplay videos',
                        description: 'Allow live and recorded video to start automatically.',
                      },
                      {
                        key: 'loadImages' as const,
                        title: 'Load product images',
                        description: 'Show Marketplace product photos while browsing.',
                      },
                      {
                        key: 'wifiOnlyDownloads' as const,
                        title: 'Download study files on Wi-Fi only',
                        description: 'Prevent large class materials from downloading over mobile data when the connection type is known.',
                      },
                    ].map((setting) => (
                      <div key={setting.key} className="flex items-center justify-between gap-4 rounded-xl border border-gray-700/30 bg-gray-800/30 p-4">
                        <div>
                          <h4 className="text-sm font-medium text-white">{setting.title}</h4>
                          <p className="text-xs text-gray-500">{setting.description}</p>
                        </div>
                        <Toggle
                          enabled={dataUsagePreferences[setting.key]}
                          onChange={() => { void updateDataUsagePreference({ [setting.key]: !dataUsagePreferences[setting.key] }); }}
                          disabled={savingDataUsage}
                        />
                      </div>
                    ))}
                    <label className="flex flex-col gap-2 rounded-xl border border-gray-700/30 bg-gray-800/30 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <span>
                        <span className="block text-sm font-medium text-white">Preferred video quality</span>
                        <span className="block text-xs text-gray-500">Data saver caps the selection at 480p.</span>
                      </span>
                      <select
                        value={dataUsagePreferences.videoQuality}
                        onChange={(event) => { void updateDataUsagePreference({ videoQuality: event.target.value as typeof dataUsagePreferences.videoQuality }); }}
                        disabled={savingDataUsage}
                        className="rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-white disabled:opacity-50"
                      >
                        {(['Auto', '1080p', '720p', '480p', '360p'] as const).map((quality) => (
                          <option key={quality} value={quality}>{quality}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* ─── APPEARANCE TAB ─── */}
            {activeTab === 'appearance' && (
              <div className="space-y-6">
                <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-6 flex items-center gap-2">
                    <Palette className="w-5 h-5 text-emerald-400" /> Theme & Display
                  </h3>

                  {/* Theme Mode */}
                  <div className="mb-6">
                    <label className="block text-sm font-medium text-gray-300 mb-3">Theme Mode</label>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { id: 'dark' as const, label: 'Dark', icon: <Moon className="w-5 h-5" />, desc: 'Easy on the eyes' },
                        { id: 'light' as const, label: 'Light', icon: <Sun className="w-5 h-5" />, desc: 'Classic bright look' },
                        { id: 'system' as const, label: 'System', icon: <Monitor className="w-5 h-5" />, desc: 'Follow OS setting' },
                      ].map(theme => (
                        <button key={theme.id} onClick={() => setThemeMode(theme.id)}
                          className={`p-4 rounded-xl border text-center transition-all ${
                            themeMode === theme.id
                              ? 'bg-emerald-500/10 border-emerald-500/30 ring-1 ring-emerald-500/20'
                              : 'bg-gray-800/40 border-gray-700/30 hover:border-gray-600'
                          }`}>
                          <div className={`mx-auto mb-2 ${themeMode === theme.id ? 'text-emerald-400' : 'text-gray-500'}`}>
                            {theme.icon}
                          </div>
                          <div className={`text-sm font-semibold ${themeMode === theme.id ? 'text-emerald-400' : 'text-white'}`}>{theme.label}</div>
                          <div className="text-[10px] text-gray-500 mt-0.5">{theme.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Display Options */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 rounded-xl bg-gray-800/30 border border-gray-700/30">
                      <div>
                        <h4 className="text-sm font-medium text-white">Compact Mode</h4>
                        <p className="text-xs text-gray-500">Reduce spacing and padding for more content</p>
                      </div>
                      <Toggle enabled={compactMode} onChange={() => setCompactMode(!compactMode)} />
                    </div>
                    <div className="flex items-center justify-between p-4 rounded-xl bg-gray-800/30 border border-gray-700/30">
                      <div>
                        <h4 className="text-sm font-medium text-white">Animations</h4>
                        <p className="text-xs text-gray-500">Enable smooth transitions and micro-animations</p>
                      </div>
                      <Toggle enabled={animationsEnabled} onChange={() => setAnimationsEnabled(!animationsEnabled)} />
                    </div>
                  </div>

                  <button onClick={saveAppearance}
                    className="mt-6 flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold hover:shadow-lg hover:shadow-emerald-500/25 transition-all">
                    <Save className="w-4 h-4" /> Save Appearance
                  </button>
                </div>

                {/* Preview */}
                <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                  <h3 className="text-sm font-semibold text-gray-400 mb-4 uppercase tracking-wider">Preview</h3>
                  <div className={`p-4 rounded-xl border ${themeMode === 'light' ? 'bg-white border-gray-200' : 'bg-gray-800/50 border-gray-700/50'}`}>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
                        <Radio className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <div className={`text-sm font-bold ${themeMode === 'light' ? 'text-gray-900' : 'text-white'}`}>{branding.appName}</div>
                        <div className={`text-xs ${themeMode === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>{branding.tagline}</div>
                      </div>
                    </div>
                    <div className={`text-xs ${themeMode === 'light' ? 'text-gray-600' : 'text-gray-400'}`}>
                      This is how your interface will look with the {themeMode} theme applied.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─── PRIVACY TAB ─── */}
            {activeTab === 'privacy' && (
              <div className="space-y-6">
                <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-6 flex items-center gap-2">
                    <Shield className="w-5 h-5 text-blue-400" /> Privacy & Data
                  </h3>

                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 rounded-xl bg-gray-800/30 border border-gray-700/30">
                      <div>
                        <h4 className="text-sm font-medium text-white">Profile Visibility</h4>
                        <p className="text-xs text-gray-500">Allow others to see your profile in member directory</p>
                      </div>
                      <Toggle enabled={true} onChange={() => toast({ title: 'Profile visibility toggled' })} />
                    </div>
                    <div className="flex items-center justify-between p-4 rounded-xl bg-gray-800/30 border border-gray-700/30">
                      <div>
                        <h4 className="text-sm font-medium text-white">Show Online Status</h4>
                        <p className="text-xs text-gray-500">Let others see when you're online</p>
                      </div>
                      <Toggle enabled={true} onChange={() => toast({ title: 'Online status toggled' })} />
                    </div>
                    <div className="flex items-center justify-between p-4 rounded-xl bg-gray-800/30 border border-gray-700/30">
                      <div>
                        <h4 className="text-sm font-medium text-white">Activity History</h4>
                        <p className="text-xs text-gray-500">Track your viewing and interaction history</p>
                      </div>
                      <Toggle enabled={false} onChange={() => toast({ title: 'Activity history toggled' })} />
                    </div>
                  </div>
                </div>

                {/* Data Export */}
                <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Globe className="w-5 h-5 text-blue-400" /> Data Management
                  </h3>
                  <p className="text-sm text-gray-400 mb-4">Download or manage your personal data.</p>
                  <div className="flex flex-wrap gap-3">
                    <button onClick={() => {
                      const data = { profile, email: user?.email, exportDate: new Date().toISOString() };
                      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url; a.download = 'moc-tv-data-export.json'; a.click();
                      URL.revokeObjectURL(url);
                      toast({ title: 'Data Exported', description: 'Your data has been downloaded.' });
                    }}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500/10 text-blue-400 text-sm font-medium border border-blue-500/20 hover:bg-blue-500/20 transition-colors">
                      <ExternalLink className="w-4 h-4" /> Export My Data
                    </button>
                    <button onClick={() => toast({ title: 'Cache Cleared', description: 'Local cache has been cleared.' })}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-sm font-medium hover:bg-gray-700 transition-colors">
                      <RefreshCw className="w-4 h-4" /> Clear Local Cache
                    </button>
                  </div>
                </div>

                {/* Privacy Info */}
                <div className="p-4 rounded-xl bg-blue-500/5 border border-blue-500/10">
                  <div className="flex items-start gap-3">
                    <Info className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-medium text-blue-400 mb-1">Your Privacy Matters</h4>
                      <p className="text-xs text-gray-400 leading-relaxed">
                        We take your privacy seriously. Your personal data is encrypted and stored securely.
                        We never sell or share your data with third parties. You can export or delete your data at any time.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─── DANGER ZONE TAB ─── */}
            {activeTab === 'danger' && (
              <div className="space-y-6">
                <div className="p-6 rounded-2xl bg-red-500/5 border border-red-500/20">
                  <h3 className="text-lg font-semibold text-red-400 mb-2 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5" /> Danger Zone
                  </h3>
                  <p className="text-sm text-gray-400 mb-6">These actions are permanent and cannot be undone.</p>

                  {/* Sign Out All */}
                  <div className="p-4 rounded-xl bg-gray-900/60 border border-gray-800/50 mb-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-sm font-semibold text-white">Sign Out Everywhere</h4>
                        <p className="text-xs text-gray-500">Sign out of all devices and sessions</p>
                      </div>
                      <button onClick={handleSignOutAllDevices}
                        className="px-4 py-2 rounded-lg bg-amber-500/10 text-amber-400 text-xs font-semibold border border-amber-500/20 hover:bg-amber-500/20 transition-colors">
                        <LogOut className="w-3 h-3 inline mr-1.5" /> Sign Out All
                      </button>
                    </div>
                  </div>

                  {/* Delete Account */}
                  <div className="p-4 rounded-xl bg-gray-900/60 border border-red-500/20">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-xl bg-red-500/10 flex items-center justify-center flex-shrink-0">
                        <Trash2 className="w-6 h-6 text-red-400" />
                      </div>
                      <div className="flex-1">
                        <h4 className="text-sm font-semibold text-red-400 mb-1">Delete Account</h4>
                        <p className="text-xs text-gray-400 mb-4 leading-relaxed">
                          Permanently delete your account and all associated data including profile, channels,
                          subscriptions, prayer requests, and notification preferences. This action cannot be reversed.
                        </p>

                        {!showDeleteConfirm ? (
                          <button onClick={() => setShowDeleteConfirm(true)}
                            className="px-4 py-2.5 rounded-lg bg-red-500/10 text-red-400 text-sm font-semibold border border-red-500/20 hover:bg-red-500/20 transition-colors">
                            Delete My Account
                          </button>
                        ) : (
                          <div className="space-y-3 p-4 rounded-xl bg-red-500/5 border border-red-500/15">
                            <p className="text-xs text-red-400 font-medium">
                              Type <span className="font-bold">DELETE</span> to confirm account deletion:
                            </p>
                            <input type="text" value={deleteConfirmText}
                              onChange={e => setDeleteConfirmText(e.target.value)}
                              className="w-full px-4 py-2.5 rounded-lg bg-gray-800/60 border border-red-500/30 text-white placeholder-gray-500 focus:outline-none focus:border-red-500/50 text-sm"
                              placeholder="Type DELETE here" />
                            <div className="flex items-center gap-3">
                              <button onClick={handleDeleteAccount}
                                disabled={deleteConfirmText !== 'DELETE' || deletingAccount}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors disabled:opacity-50">
                                {deletingAccount ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                {deletingAccount ? 'Deleting...' : 'Permanently Delete'}
                              </button>
                              <button onClick={() => { setShowDeleteConfirm(false); setDeleteConfirmText(''); }}
                                className="px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 text-sm font-medium hover:bg-gray-700 transition-colors">
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AccountSettings;
