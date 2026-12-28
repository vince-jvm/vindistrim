import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext, ViewType } from '@/contexts/AppContext';
import { navigateToNotification } from '@/lib/notification-navigation';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { useBrandingSettings } from '@/lib/branding';
import { useSubscriptionAccess } from '@/hooks/useSubscriptionAccess';
import type { SubscriptionTier } from '@/lib/adminService';
import {
  Radio, LayoutDashboard, Play, BarChart3, Shield,
  Menu, X, Zap, Users, Bell, BellOff, BellRing, Search, ChevronDown, Tv, LogOut,
  User, Settings, Crown, CalendarDays, Sparkles, Monitor, Film,
  Heart, Video, CheckCircle2, Lightbulb, Megaphone, ShoppingBag, Gift,
  Package, ClipboardList, ChevronRight, Home, Loader2, Check, Lock, BookOpen, Building2,
  CreditCard, DollarSign, FileText, ShieldCheck, Bot, Music2, Activity, Target
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import {
  isPushSupported,
  getCurrentSubscription,
  subscribeToPush,
  unsubscribeFromPush,
} from '@/lib/push-notifications';

const hasPlatformAdminAccess = (profile: { role: string; is_admin?: boolean } | null) =>
  ['true', 't', '1'].includes(String(profile?.is_admin ?? '').toLowerCase())
  || ['admin', 'super_admin', 'super'].includes(profile?.role || '');

// Items shown in the TOP navbar (desktop only - limited set)
const topNavItems: { label: string; view: ViewType; icon: React.ReactNode; matches?: ViewType[] }[] = [
  { label: 'Home', view: 'home', icon: <Home className="w-4 h-4" /> },
  { label: 'Watch TV', view: 'tv-channels', icon: <Tv className="w-4 h-4" />, matches: ['tv-channels', 'channels', 'channel-viewer'] },
  { label: 'Marketplace', view: 'estore', icon: <ShoppingBag className="w-4 h-4" /> },
  { label: 'Chat Room', view: 'interactive-service', icon: <Video className="w-4 h-4" /> },
];


// ALL items in the sidebar (grouped)
const sidebarGroups: { title: string; items: { label: string; view: ViewType; icon: React.ReactNode; protected?: boolean; requiredRole?: string; requiredPlan?: SubscriptionTier }[] }[] = [
  {
    title: 'Discover',
    items: [
      { label: 'Watch TV', view: 'tv-channels', icon: <Tv className="w-4 h-4" /> },
      { label: 'Marketplace', view: 'estore', icon: <ShoppingBag className="w-4 h-4" /> },
      { label: 'Chat Room', view: 'interactive-service', icon: <Video className="w-4 h-4" /> },
      { label: 'Schedule', view: 'schedule', icon: <CalendarDays className="w-4 h-4" /> },
    ],
  },
  {
    title: 'Business Tools',
    items: [
      { label: 'Marketing Studio', view: 'ai-marketing', icon: <Bot className="w-4 h-4" />, protected: true },
      { label: 'Do List', view: 'do-list', icon: <CheckCircle2 className="w-4 h-4" />, protected: true },
      { label: 'Vision Board', view: 'vision-board', icon: <Lightbulb className="w-4 h-4" />, protected: true },
      { label: 'Player Development', view: 'player-development', icon: <Activity className="w-4 h-4" />, protected: true },
      { label: 'VindiEducation', view: 'vindi-edu', icon: <BookOpen className="w-4 h-4" />, protected: false },
    ],
  },
  {
    title: 'My Account',
    items: [
      { label: 'Dashboard', view: 'dashboard', icon: <LayoutDashboard className="w-4 h-4" />, protected: true },
      { label: 'My Channels', view: 'my-channels', icon: <Tv className="w-4 h-4" />, protected: true },
      { label: 'My Store Office', view: 'store-office', icon: <ShoppingBag className="w-4 h-4" />, protected: true },
      { label: 'My Orders', view: 'my-orders', icon: <ClipboardList className="w-4 h-4" />, protected: true },
      //{ label: 'Tithes & Offerings', view: 'tithes', icon: <Heart className="w-4 h-4" />, protected: true },
      { label: 'Account Settings', view: 'account-settings', icon: <Settings className="w-4 h-4" />, protected: true },
      { label: 'Subscription', view: 'subscription', icon: <Crown className="w-4 h-4" />, protected: true },
    ],
  },


  {
    title: 'Education',
    items: [
      { label: 'AI Usage', view: 'admin-usage', icon: <BarChart3 className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
    ],
  },

  {
    title: 'Admin',
    items: [
      { label: 'Overview', view: 'admin-dashboard', icon: <Shield className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'VindiEducation', view: 'admin-education', icon: <Building2 className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'AI Marketing Studio', view: 'ai-marketing', icon: <Bot className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Music Maker', view: 'music-maker', icon: <Music2 className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Users', view: 'admin-users', icon: <Users className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Ad Usage', view: 'admin-ad-usage', icon: <BarChart3 className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Subscriptions', view: 'admin-subscriptions', icon: <Crown className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Stores', view: 'admin-stores', icon: <Package className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'TV Channels', view: 'admin-channels', icon: <Tv className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Rooms', view: 'admin-rooms', icon: <Video className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Orders', view: 'admin-orders', icon: <ClipboardList className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Payments', view: 'admin-payments', icon: <CreditCard className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Donations', view: 'admin-donations', icon: <Heart className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Billing', view: 'admin-billing', icon: <FileText className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Branding', view: 'admin-branding', icon: <Settings className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Privacy Policy', view: 'admin-privacy-policy', icon: <ShieldCheck className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Security', view: 'admin-security', icon: <Lock className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Store Admin', view: 'store-admin', icon: <Package className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Ad Manager', view: 'ad-manager', icon: <Megaphone className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Analytics', view: 'analytics', icon: <BarChart3 className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Stream Analytics', view: 'stream-analytics', icon: <BarChart3 className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Ad Analytics', view: 'ad-analytics', icon: <BarChart3 className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'Marketing Agent', view: 'ai-marketing-agent', icon: <Bot className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
      { label: 'AI Seller Hunter', view: 'ai-seller-hunter', icon: <Target className="w-4 h-4" />, protected: true, requiredRole: 'admin' },
    ],
  },
];



const Navbar: React.FC = () => {
  const navigate = useNavigate();
  const { currentView, setCurrentView, setActiveStreamId, sidebarOpen, toggleSidebar, isStreaming, setShowAuthModal, setShowGoLiveModal } = useAppContext();
  const { isAuthenticated, profile, signOut, isLoading, user } = useAuth();
  const { canAccessPlan } = useSubscriptionAccess();
  const [accountPlan, setAccountPlan] = useState<'free' | 'pro' | 'enterprise'>('free');
  const [adminMenuOpen, setAdminMenuOpen] = useState(true);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const { branding } = useBrandingSettings();

  // Search state
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{
    streams: any[]; channels: any[]; rooms: any[]; products: any[];
  }>({ streams: [], channels: [], rooms: [], products: [] });
  const [searchLoading, setSearchLoading] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Notification dropdown state
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [notifList, setNotifList] = useState<any[]>([]);
  const [isPushSubscribed, setIsPushSubscribed] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  // Fetch unread notification count
  useEffect(() => {
    if (!isAuthenticated || !user?.id) { setUnreadCount(0); return; }
    const fetchUnread = async () => {
      try {
        const { count, error } = await supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('is_read', false);
        if (!error) setUnreadCount(count ?? 0);
      } catch {}
    };
    fetchUnread();
    const interval = setInterval(fetchUnread, 30000);
    return () => clearInterval(interval);
  }, [isAuthenticated, user?.id]);

  // Realtime notifications listener with 5s vibration and 3-minute reminder logic
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;

    const channel = supabase
      .channel(`navbar-notifications:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const newNotif = payload.new as any;
          setNotifList(prev => [newNotif, ...prev]);
          setUnreadCount(prev => prev + 1);

          const eventType = (newNotif.event_type || newNotif.type || '').toLowerCase();
          if (eventType.includes('livestream') || eventType.includes('chat') || eventType.includes('call')) {
            // Trigger 5-second vibration
            if (typeof navigator.vibrate === 'function') {
              navigator.vibrate(5000);
            }
            toast({
              title: newNotif.title || 'New Live Alert',
              description: newNotif.body || newNotif.message || 'Check your notifications.',
            });

            // 3-minute reminder check for livestreams
            if (eventType.includes('livestream')) {
              const streamId = newNotif.resource_id;
              setTimeout(async () => {
                try {
                  await supabase.from('notifications').insert({
                    user_id: user.id,
                    title: `⏰ Reminder: ${newNotif.title || 'Live Stream'} is still active`,
                    body: `You haven't joined yet. Click here to join the live broadcast now!`,
                    type: 'livestream_reminder',
                    event_type: 'livestream_reminder',
                    resource_type: 'stream',
                    resource_id: streamId,
                    action_url: newNotif.action_url,
                    is_read: false,
                  });
                } catch (err) {
                  console.error('Could not send 3-minute stream reminder notification:', err);
                }
              }, 180000); // 3 minutes = 180,000 ms
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isAuthenticated, user?.id]);

  // Fetch active subscription plan for account badge display
  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setAccountPlan('free');
      return;
    }

    let mounted = true;

    const fetchAccountPlan = async () => {
      try {
        const { data } = await supabase
          .from('app_subscriptions')
          .select('plan, status')
          .eq('user_id', user.id)
          .eq('status', 'active')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!mounted) return;
        const nextPlan = (data?.plan as 'free' | 'pro' | 'enterprise' | undefined) || 'free';
        setAccountPlan(nextPlan);
      } catch {
        if (mounted) setAccountPlan('free');
      }
    };

    fetchAccountPlan();

    const channel = supabase
      .channel(`subscription-plan-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'app_subscriptions',
        filter: `user_id=eq.${user.id}`,
      }, () => {
        fetchAccountPlan();
      })
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, [isAuthenticated, user?.id]);


  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close sidebar / search / notif on escape
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showSearch) { setShowSearch(false); setSearchQuery(''); setSearchResults({ streams: [], channels: [], rooms: [], products: [] }); }
        else if (showNotifDropdown) { setShowNotifDropdown(false); }
        else if (sidebarOpen) { toggleSidebar(); }
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [sidebarOpen, toggleSidebar, showSearch, showNotifDropdown]);

  const handleSignOut = async () => {
    setShowUserMenu(false);
    await signOut();
    setCurrentView('home');
    toast({ title: 'Signed out', description: 'You have been signed out successfully.' });
  };

  const handleProtectedNav = (view: ViewType) => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      toast({ title: 'Sign in required', description: 'Please sign in to access this feature.' });
      return;
    }
    setCurrentView(view);
  };

  const handleGoLive = () => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      toast({ title: 'Sign in required', description: 'Please sign in to go live.' });
      return;
    }
    setShowGoLiveModal(true);
  };

  const handleSidebarNav = (view: ViewType, isProtected?: boolean, requiredPlan?: SubscriptionTier) => {
    if (requiredPlan && !canAccessPlan(requiredPlan)) {
      if (!isAuthenticated) {
        setShowAuthModal(true);
      } else {
        toast({
          title: 'Upgrade required',
          description: `${requiredPlan.charAt(0).toUpperCase() + requiredPlan.slice(1)} plan is required for this feature.`,
        });
        setCurrentView('subscription');
      }
      if (sidebarOpen) toggleSidebar();
      return;
    }

    if (isProtected) {
      handleProtectedNav(view);
    } else {
      setCurrentView(view);
    }
    if (sidebarOpen) toggleSidebar();
  };

  const handleVindiEducationNav = () => {
    setCurrentView('vindi-edu');
    navigate('/vindi-edu');
    if (sidebarOpen) toggleSidebar();
  };

  // ── Search ────────────────────────────────────────────────────────────────
  const runSearch = useCallback(async (q: string) => {
    const pattern = `%${q}%`;
    try {
      const [streamsRes, channelsRes, roomsRes, productsRes] = await Promise.all([
        supabase.from('streams').select('id,title,status,sport_type').ilike('title', pattern).limit(5),
        supabase.from('tv_channels').select('id,name,description,logo_url').ilike('name', pattern).eq('is_active', true).limit(5),
        supabase.from('interactive_service_rooms').select('id,room_code,title,service_type').ilike('title', pattern).limit(4),
        supabase.from('ecom_products').select('id,name,price,images').ilike('name', pattern).eq('status', 'active').limit(4),
      ]);
      setSearchResults({
        streams: streamsRes.data || [],
        channels: channelsRes.data || [],
        rooms: roomsRes.data || [],
        products: productsRes.data || [],
      });
    } catch {
      // silently ignore search errors
    } finally {
      setSearchLoading(false);
    }
  }, []);

  const handleSearchInput = (value: string) => {
    setSearchQuery(value);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    if (!value.trim() || value.length < 2) {
      setSearchResults({ streams: [], channels: [], rooms: [], products: [] });
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    searchTimeoutRef.current = setTimeout(() => runSearch(value), 400);
  };

  const toggleSearch = () => {
    const next = !showSearch;
    setShowSearch(next);
    if (!next) {
      setSearchQuery('');
      setSearchResults({ streams: [], channels: [], rooms: [], products: [] });
    } else {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
    setShowNotifDropdown(false);
    setShowUserMenu(false);
  };

  // ── Notification dropdown ────────────────────────────────────────────────
  const openNotifDropdown = async () => {
    const next = !showNotifDropdown;
    setShowNotifDropdown(next);
    setShowSearch(false);
    setShowUserMenu(false);
    if (next) {
      if (isAuthenticated && user?.id) {
        const [{ data: notifs }, sub] = await Promise.all([
          supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(8),
          getCurrentSubscription(),
        ]);
        setNotifList(notifs || []);
        setIsPushSubscribed(!!sub);
      } else {
        const sub = await getCurrentSubscription();
        setIsPushSubscribed(!!sub);
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (!user?.id) return;
    await supabase.from('notifications').update({ is_read: true }).eq('user_id', user.id).eq('is_read', false);
    setNotifList(prev => prev.map(n => ({ ...n, is_read: true })));
    setUnreadCount(0);
  };

  const getNotificationModuleBadge = (notification: { type?: string | null; event_type?: string | null }) => {
    const eventType = (notification.event_type || notification.type || '').toLowerCase();
    if (eventType.includes('order')) return { label: 'Orders', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
    if (eventType.includes('product') || eventType.includes('store_')) return { label: 'Store', color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };
    if (eventType.includes('chat') || eventType.includes('room') || eventType.includes('prayer')) return { label: 'Chat & Service', color: 'bg-purple-500/15 text-purple-300 border-purple-500/30' };
    if (eventType.includes('call')) return { label: 'Calls', color: 'bg-blue-500/15 text-blue-300 border-blue-500/30' };
    if (eventType.includes('edu') || eventType.includes('school') || eventType.includes('assignment')) return { label: 'Education', color: 'bg-cyan-500/15 text-cyan-300 border-cyan-355/30' };
    return { label: 'Livestream', color: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' };
  };

  const handleNotificationClick = async (notification: {
    id: string;
    is_read: boolean;
    type?: string | null;
    event_type?: string | null;
    event_id?: string | null;
    action_url?: string | null;
  }) => {
    if (!user?.id) return;
    if (!notification.is_read) {
      const { error } = await supabase.from('notifications')
        .update({ is_read: true })
        .eq('id', notification.id)
        .eq('user_id', user.id);
      if (error) {
        toast({ title: 'Could not mark notification as read', description: error.message, variant: 'destructive' });
        return;
      }
      setNotifList(prev => prev.map(n => n.id === notification.id ? { ...n, is_read: true } : n));
      setUnreadCount(count => Math.max(0, count - 1));
    }
    if (notification.event_id) {
      const { error } = await supabase.rpc('record_store_campaign_click', { p_event_id: notification.event_id });
      if (error) console.error('Could not record store campaign click:', error);
    }
    setShowNotifDropdown(false);
    const actionUrl = notification.action_url;
    if (actionUrl && actionUrl.startsWith('/') && !actionUrl.startsWith('//')) {
      navigateToNotification(actionUrl, navigate, setCurrentView, setActiveStreamId);
      return;
    }
    const eventType = (notification.event_type || notification.type || '').toLowerCase();
    if (eventType.includes('order')) setCurrentView('my-orders');
    else if (eventType.includes('product') || eventType.includes('store_')) setCurrentView('estore');
    else if (eventType.includes('chat') || eventType.includes('room') || eventType.includes('prayer')) setCurrentView('interactive-service');
    else setCurrentView('live-streams');
  };

  const handlePushToggle = async () => {
    if (!isPushSupported()) {
      toast({ title: 'Not supported', description: 'Push notifications are not supported in this browser.', variant: 'destructive' });
      return;
    }
    setPushLoading(true);
    try {
      if (isPushSubscribed) {
        await unsubscribeFromPush();
        setIsPushSubscribed(false);
        toast({ title: 'Notifications off', description: 'Push notifications disabled.' });
      } else {
        const ok = await subscribeToPush(user?.id ?? null);
        setIsPushSubscribed(ok);
        if (ok) {
          toast({ title: 'Notifications on', description: 'You will now receive push notifications.' });
        } else {
          toast({ title: 'Permission denied', description: 'Please allow notifications in your browser settings.', variant: 'destructive' });
        }
      }
    } finally {
      setPushLoading(false);
    }
  };

  const getUserInitials = () => {
    if (profile?.name) return profile.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
    if (profile?.email) return profile.email[0].toUpperCase();
    return 'U';
  };

  const getRoleBadgeColor = () => {
    switch (profile?.role) {
      case 'admin': return 'bg-red-500/15 text-red-400 border-red-500/25';
      case 'broadcaster': return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/25';
      default: return 'bg-gray-700/50 text-gray-400 border-gray-600/50';
    }
  };

  const getPlanBadgeColor = () => {
    switch (accountPlan) {
      case 'enterprise': return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      case 'pro': return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
      default: return 'bg-gray-700/50 text-gray-300 border-gray-600/50';
    }
  };

  const getPlanLabel = () => {
    switch (accountPlan) {
      case 'enterprise': return 'Enterprise';
      case 'pro': return 'Pro';
      default: return 'Free';
    }
  };

  const canSeeGroup = (group: typeof sidebarGroups[0]) => {
    if (group.title === 'Admin') {
      return isAuthenticated && hasPlatformAdminAccess(profile);
    }
    if (group.title === 'My Account') {
      return isAuthenticated;
    }
    return true;
  };

  return (
    <>
      {/* ─── Top Navbar ─── */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-gray-950/95 backdrop-blur-xl border-b border-gray-800/50">
        <div className="max-w-[1920px] mx-auto px-4 lg:px-6">
          <div className="flex items-center justify-between h-16">
            {/* Left: Hamburger + Logo */}
            <div className="flex items-center gap-3">
              <button
                onClick={toggleSidebar}
                className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
                aria-label="Toggle sidebar"
              >
                {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>

              <div className="flex items-center gap-3 cursor-pointer" onClick={() => setCurrentView('home')}>
                <div className="relative">
                  {branding.logoUrl ? (
                    <img src={branding.logoUrl} alt={branding.appName} className="w-10 h-10 flex-shrink-0 aspect-square rounded-xl object-cover border border-purple-500/30" />
                  ) : (
                    <div className="w-10 h-10 flex-shrink-0 aspect-square rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-purple-500/25">
                      <Radio className="w-5 h-5 text-white" />
                    </div>
                  )}
                  {isStreaming && (
                    <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full animate-pulse border-2 border-gray-950" />
                  )}
                </div>
                <div className="hidden sm:block">
                  <h1 className="text-lg font-bold text-white tracking-tight">{branding.appName}</h1>
                  <p className="text-[10px] text-purple-400 font-medium -mt-1 tracking-widest">{branding.tagline}</p>
                </div>
              </div>
            </div>

            {/* Center: Desktop top nav items */}
            <div className="hidden lg:flex items-center gap-1">
              {topNavItems.map((item) => (
                <button
                  key={item.view}
                  onClick={() => setCurrentView(item.view)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                    (item.matches || [item.view]).includes(currentView)
                      ? 'bg-purple-500/15 text-purple-400 shadow-inner'
                      : 'text-gray-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
              
              {/* VindiEducation Button */}
              <button
                onClick={handleVindiEducationNav}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  currentView === 'vindi-edu'
                    ? 'bg-purple-500/15 text-purple-400 shadow-inner'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
                title="Go to VindiEducation"
              >
                <BookOpen className="w-4 h-4" />
                VindiEducation
              </button>
              
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-1 sm:gap-2 lg:gap-3 min-w-0 flex-shrink-0">
              {isAuthenticated && !isStreaming && (
                <button
                  onClick={handleGoLive}
                  className="hidden md:flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all"
                >
                  <Radio className="w-4 h-4" />
                  Go Live
                </button>
              )}

              {isStreaming && (
                <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-500/15 border border-red-500/30">
                  <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                  <span className="text-xs font-semibold text-red-400">LIVE</span>
                </div>
              )}

              <button
                onClick={() => setCurrentView('give-online')}
                className={`p-2 rounded-lg transition-colors ${
                  currentView === 'give-online'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'text-emerald-400 hover:bg-emerald-500/10'
                }`}
                aria-label="Donate"
                title="Donate"
              >
                <DollarSign className="w-5 h-5" />
              </button>

              <button
                onClick={() => setCurrentView('tv-channels')}
                className={`lg:hidden flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  ['tv-channels', 'channels', 'channel-viewer'].includes(currentView)
                    ? 'bg-purple-500/15 text-purple-400'
                    : 'text-gray-300 hover:text-white hover:bg-white/5'
                }`}
                aria-label="Watch TV"
              >
                <Tv className="w-5 h-5" />
                <span className="hidden sm:inline">Watch TV</span>
              </button>

              <button
                onClick={toggleSearch}
                className={`flex p-2 rounded-lg transition-colors ${showSearch ? 'text-purple-400 bg-purple-500/10' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}
                aria-label="Search"
              >
                <Search className="w-5 h-5" />
              </button>

              <button
                onClick={handleVindiEducationNav}
                className={`md:hidden flex items-center justify-center p-2 rounded-xl transition-all ${
                  currentView === 'vindi-edu'
                    ? 'bg-purple-500/15 text-purple-300'
                    : 'bg-gradient-to-r from-purple-500 to-indigo-600 text-white shadow-lg shadow-purple-500/20 hover:shadow-xl'
                }`}
                title="Open VindiEducation"
              >
                <BookOpen className="w-5 h-5" />
              </button>

              {isAuthenticated && (
                <div className="relative" ref={notifRef}>
                  <button
                    onClick={openNotifDropdown}
                    className={`relative p-2 rounded-lg transition-colors ${showNotifDropdown ? 'text-purple-400 bg-purple-500/10' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}
                    aria-label="Notifications"
                  >
                    <Bell className="w-5 h-5" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-purple-500 text-white text-[10px] font-bold px-1 border-2 border-gray-950">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {showNotifDropdown && (
                    <div className="absolute right-0 top-12 w-80 bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden z-50">
                      {/* Header */}
                      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800/60">
                        <span className="text-sm font-semibold text-white">Notifications</span>
                        <div className="flex items-center gap-2">
                          {unreadCount > 0 && (
                            <button onClick={handleMarkAllRead} className="text-[11px] text-purple-400 hover:text-purple-300 transition-colors">
                              Mark all read
                            </button>
                          )}
                          <button onClick={() => { setShowNotifDropdown(false); handleProtectedNav('notifications' as ViewType); }} className="text-[11px] text-gray-500 hover:text-gray-300 transition-colors">
                            View all
                          </button>
                        </div>
                      </div>

                      {/* Push subscribe toggle */}
                      {isPushSupported() && (
                        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800/40 bg-gray-900/60">
                          <div className="flex items-center gap-2">
                            {isPushSubscribed ? (
                              <BellRing className="w-4 h-4 text-purple-400" />
                            ) : (
                              <BellOff className="w-4 h-4 text-gray-500" />
                            )}
                            <div>
                              <p className="text-xs font-medium text-white">Push notifications</p>
                              <p className="text-[10px] text-gray-500">{isPushSubscribed ? 'Enabled on this device' : 'Get notified when offline'}</p>
                            </div>
                          </div>
                          <button
                            onClick={handlePushToggle}
                            disabled={pushLoading}
                            className={`relative w-10 h-5 rounded-full transition-colors flex-shrink-0 ${isPushSubscribed ? 'bg-purple-600' : 'bg-gray-700'} ${pushLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                          >
                            {pushLoading ? (
                              <Loader2 className="w-3 h-3 text-white absolute top-1 left-3.5 animate-spin" />
                            ) : (
                              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${isPushSubscribed ? 'translate-x-5' : 'translate-x-0.5'}`} />
                            )}
                          </button>
                        </div>
                      )}

                      {/* Notifications list */}
                      <div className="max-h-64 overflow-y-auto">
                        {notifList.length === 0 ? (
                          <div className="px-4 py-6 text-center text-gray-500 text-sm">
                            No notifications yet
                          </div>
                        ) : (
                          notifList.map((n) => {
                            const badge = getNotificationModuleBadge(n);
                            return (
                              <button
                                key={n.id}
                                type="button"
                                onClick={() => handleNotificationClick(n)}
                                className={`w-full text-left px-4 py-3 border-b border-gray-800/30 last:border-0 hover:bg-white/5 ${!n.is_read ? 'bg-purple-500/5' : ''}`}
                              >
                                <div className="flex items-start gap-2">
                                  {!n.is_read && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-purple-400 flex-shrink-0" />}
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <p className={`text-xs font-medium truncate ${!n.is_read ? 'text-white' : 'text-gray-300'}`}>{n.title}</p>
                                      <span className={`text-[9px] px-1.5 py-0.5 rounded border flex-shrink-0 font-medium ${badge.color}`}>{badge.label}</span>
                                    </div>
                                    {(n.body || n.message) && <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-2">{n.body || n.message}</p>}
                                    <p className="text-[10px] text-gray-600 mt-1">
                                      {new Date(n.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                    </p>
                                  </div>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {isLoading ? (
                <div className="w-8 h-8 rounded-full bg-gray-800 animate-pulse" />
              ) : isAuthenticated ? (
                <div className="relative" ref={menuRef}>
                  <button
                    onClick={() => setShowUserMenu(!showUserMenu)}
                    className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-xl hover:bg-white/5 transition-colors"
                  >
                    {profile?.avatar_url ? (
                      <img src={profile.avatar_url} alt={profile.name || 'User'} className="w-8 h-8 rounded-lg object-cover border border-gray-700" />
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center border border-purple-500/30">
                        <span className="text-xs font-bold text-white">{getUserInitials()}</span>
                      </div>
                    )}
                    <ChevronDown className={`w-3.5 h-3.5 text-gray-500 transition-transform hidden sm:block ${showUserMenu ? 'rotate-180' : ''}`} />
                  </button>

                  {showUserMenu && (
                    <div className="absolute right-0 top-16 mt-2 w-72 bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl shadow-black/40 overflow-hidden z-50">
                      <div className="px-4 py-4 border-b border-gray-800/50">
                        <div className="flex items-center gap-3">
                          {profile?.avatar_url ? (
                            <img src={profile.avatar_url} alt={profile.name || 'User'} className="w-10 h-10 rounded-xl object-cover border border-gray-700" />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
                              <span className="text-sm font-bold text-white">{getUserInitials()}</span>
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-white truncate">{profile?.name || 'User'}</div>
                            <div className="text-xs text-gray-500 truncate">{profile?.email}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 mt-3">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase border ${getRoleBadgeColor()}`}>
                            {profile?.role || 'viewer'}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase border ${getPlanBadgeColor()}`}>
                            {getPlanLabel()}
                          </span>
                        </div>
                      </div>
                      <div className="py-1.5">
                        {[
                          { label: 'My Dashboard', view: 'dashboard' as ViewType, icon: <LayoutDashboard className="w-4 h-4 text-gray-500" /> },
                          { label: 'My Orders', view: 'my-orders' as ViewType, icon: <ClipboardList className="w-4 h-4 text-gray-500" /> },
                          { label: 'Tithes & Offerings', view: 'tithes' as ViewType, icon: <Heart className="w-4 h-4 text-gray-500" /> },
                        ].map(item => (
                          <button key={item.view} onClick={() => { setShowUserMenu(false); handleProtectedNav(item.view); }}
                            className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-300 hover:text-white hover:bg-white/5 transition-colors">
                            {item.icon}{item.label}
                          </button>
                        ))}
                        <button onClick={() => { setShowUserMenu(false); handleProtectedNav('account-settings' as ViewType); }}
                          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-300 hover:text-white hover:bg-white/5 transition-colors">
                          <Settings className="w-4 h-4 text-gray-500" /> Account Settings
                        </button>
                        <button onClick={() => { setShowUserMenu(false); handleProtectedNav('subscription' as ViewType); }}
                          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-amber-400 hover:text-amber-300 hover:bg-amber-500/5 transition-colors border-t border-gray-800/50 mt-1.5 pt-1.5">
                          <Crown className="w-4 h-4" /> Subscription
                        </button>
                      </div>
                      <div className="border-t border-gray-800/50 py-1.5">
                        <button onClick={handleSignOut}
                          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-red-400 hover:text-red-300 hover:bg-red-500/5 transition-colors">
                          <LogOut className="w-4 h-4" /> Sign Out
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <button onClick={() => setShowAuthModal(true)}
                    className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all duration-200">
                    Sign In
                  </button>
                  <button onClick={() => setShowAuthModal(true)}
                    className="sm:hidden p-2 rounded-lg text-purple-400 hover:bg-purple-500/10 transition-colors">
                    <User className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* ─── Search Overlay ─── */}
      {showSearch && (
        <div className="fixed top-16 left-0 right-0 z-[48] bg-gray-950/98 backdrop-blur-xl border-b border-gray-800/50 shadow-2xl">
          <div className="max-w-2xl mx-auto px-4 py-4">
            {/* Input */}
            <div className="relative">
              {searchLoading ? (
                <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-purple-400 animate-spin" />
              ) : (
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              )}
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchInput(e.target.value)}
                placeholder="Search streams, channels, products, rooms…"
                className="w-full pl-10 pr-10 py-3 bg-gray-900 border border-gray-700 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/60 text-sm"
              />
              {searchQuery && (
                <button
                  onClick={() => { setSearchQuery(''); setSearchResults({ streams: [], channels: [], rooms: [], products: [] }); searchInputRef.current?.focus(); }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Results */}
            {searchQuery.length >= 2 && (
              <div className="mt-3 space-y-3 max-h-[60vh] overflow-y-auto pb-2">
                {/* Streams */}
                {searchResults.streams.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1.5 px-1">Live Streams</p>
                    {searchResults.streams.map((s) => (
                      <button key={s.id} onClick={() => { setCurrentView('live-streams'); toggleSearch(); }}
                        className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg hover:bg-white/5 transition-colors text-left">
                        <div className="w-8 h-8 rounded-lg bg-red-500/15 flex items-center justify-center flex-shrink-0">
                          <Radio className="w-4 h-4 text-red-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-white font-medium truncate">{s.title}</p>
                          <p className="text-xs text-gray-500 capitalize">{s.status} · {s.sport_type}</p>
                        </div>
                        {s.status === 'live' && <span className="text-[10px] font-bold text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded-full">LIVE</span>}
                      </button>
                    ))}
                  </div>
                )}

                {/* TV Channels */}
                {searchResults.channels.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1.5 px-1">TV Channels</p>
                    {searchResults.channels.map((c) => (
                      <button key={c.id} onClick={() => { setCurrentView('channels'); toggleSearch(); }}
                        className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg hover:bg-white/5 transition-colors text-left">
                        <div className="w-8 h-8 rounded-lg bg-cyan-500/15 flex items-center justify-center flex-shrink-0 overflow-hidden">
                          {c.logo_url ? <img src={c.logo_url} alt={c.name} className="w-full h-full object-cover" /> : <Tv className="w-4 h-4 text-cyan-400" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-white font-medium truncate">{c.name}</p>
                          {c.description && <p className="text-xs text-gray-500 truncate">{c.description}</p>}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Chat Rooms */}
                {searchResults.rooms.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1.5 px-1">Chat Rooms</p>
                    {searchResults.rooms.map((r) => (
                      <button key={r.id} onClick={() => { setCurrentView('interactive-service'); toggleSearch(); }}
                        className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg hover:bg-white/5 transition-colors text-left">
                        <div className="w-8 h-8 rounded-lg bg-purple-500/15 flex items-center justify-center flex-shrink-0">
                          <Video className="w-4 h-4 text-purple-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-white font-medium truncate">{r.title || r.room_code}</p>
                          <p className="text-xs text-gray-500 capitalize">{r.service_type?.replace(/-/g, ' ')}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Products */}
                {searchResults.products.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-600 mb-1.5 px-1">Products</p>
                    {searchResults.products.map((p) => (
                      <button key={p.id} onClick={() => { setCurrentView('estore'); toggleSearch(); }}
                        className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg hover:bg-white/5 transition-colors text-left">
                        <div className="w-8 h-8 rounded-lg bg-amber-500/15 flex items-center justify-center flex-shrink-0 overflow-hidden">
                          {p.images?.[0] ? <img src={p.images[0]} alt={p.name} className="w-full h-full object-cover" /> : <ShoppingBag className="w-4 h-4 text-amber-400" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-white font-medium truncate">{p.name}</p>
                          <p className="text-xs text-gray-500">${Number(p.price).toFixed(2)}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* No results */}
                {!searchLoading &&
                  !searchResults.streams.length &&
                  !searchResults.channels.length &&
                  !searchResults.rooms.length &&
                  !searchResults.products.length && (
                    <div className="text-center py-8 text-gray-500 text-sm">
                      No results for "<span className="text-gray-400">{searchQuery}</span>"
                    </div>
                  )}
              </div>
            )}

            {searchQuery.length < 2 && (
              <p className="mt-3 text-xs text-gray-600 text-center">Type at least 2 characters to search</p>
            )}
          </div>
        </div>
      )}

      {/* ─── Sidebar Overlay ─── */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" onClick={toggleSidebar} />
      )}

      {/* ─── Sidebar Panel ─── */}
      <aside
        className={`fixed top-0 left-0 z-[45] h-full w-72 bg-gray-950 border-r border-gray-800/50 transform transition-transform duration-300 ease-in-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Sidebar Header */}
        <div className="flex items-center justify-between px-5 h-16 border-b border-gray-800/50">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => { setCurrentView('home'); toggleSidebar(); }}>
            {branding.logoUrl ? (
              <img src={branding.logoUrl} alt={branding.appName} className="w-9 h-9 flex-shrink-0 aspect-square rounded-xl object-cover border border-purple-500/30" />
            ) : (
              <div className="w-9 h-9 flex-shrink-0 aspect-square rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
                <Radio className="w-4 h-4 text-white" />
              </div>
            )}
            <div>
              <h2 className="text-sm font-bold text-white">{branding.appName}</h2>
              <p className="text-[9px] text-purple-400 tracking-widest">NAVIGATION</p>
            </div>
          </div>
          <button onClick={toggleSidebar} className="p-2 rounded-lg text-gray-500 hover:text-white hover:bg-white/5 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="lg:hidden px-4 py-4">
          <button
            onClick={handleVindiEducationNav}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white px-4 py-3 text-sm font-semibold shadow-lg shadow-purple-500/20 hover:shadow-xl transition-all"
            title="Go to VindiEducation"
          >
            <BookOpen className="w-5 h-5" />
            VindiEducation
          </button>
        </div>

        {/* User card in sidebar */}
        {isAuthenticated && profile && (
          <div className="mx-4 mt-4 mb-2 p-3 rounded-xl bg-gray-900/80 border border-gray-800/50">
            <div className="flex items-center gap-3">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.name || ''} className="w-9 h-9 rounded-lg object-cover border border-gray-700" />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
                  <span className="text-xs font-bold text-white">{getUserInitials()}</span>
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-white truncate">{profile.name || 'User'}</div>
                <div className="text-[10px] text-gray-500 truncate">{profile.email}</div>
              </div>
            </div>
          </div>
        )}

        {/* Sidebar Navigation Groups */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5" style={{ maxHeight: 'calc(100vh - 10rem)' }}>
          {sidebarGroups.filter(canSeeGroup).map((group) => (
            <div key={group.title}>
              {group.title === 'Admin' ? (
                <button
                  type="button"
                  onClick={() => setAdminMenuOpen((open) => !open)}
                  aria-expanded={adminMenuOpen}
                  aria-controls="admin-navigation-submenu"
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-gray-400 transition-colors hover:bg-white/5 hover:text-white"
                >
                  <span>Admin</span>
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${adminMenuOpen ? 'rotate-180' : ''}`} />
                </button>
              ) : (
                <p className="px-3 mb-1.5 text-[10px] font-bold text-gray-600 uppercase tracking-wider">{group.title}</p>
              )}
              {(group.title !== 'Admin' || adminMenuOpen) && (
                <div
                  id={group.title === 'Admin' ? 'admin-navigation-submenu' : undefined}
                  className={`space-y-0.5 ${group.title === 'Admin' ? 'ml-2 border-l border-gray-800 pl-2' : ''}`}
                >
                  {group.items.filter(item => {
                    if (item.requiredRole === 'admin' && !hasPlatformAdminAccess(profile)) return false;
                    if (item.requiredRole === 'teacher' && profile?.role !== 'teacher' && !hasPlatformAdminAccess(profile)) return false;
                    if (item.requiredRole === 'student' && profile?.role !== 'student' && !hasPlatformAdminAccess(profile)) return false;
                    return true;
                  }).map((item) => {
                    const isLockedByPlan = !!item.requiredPlan && !canAccessPlan(item.requiredPlan);
                    return (
                      <button
                        key={item.view}
                        onClick={() => handleSidebarNav(item.view, item.protected, item.requiredPlan)}
                        className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                          currentView === item.view
                            ? 'bg-purple-500/15 text-purple-400'
                            : isLockedByPlan
                            ? 'text-gray-500 hover:text-gray-300 hover:bg-white/5'
                            : 'text-gray-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        {item.icon}
                        <span className="flex-1 text-left">{item.label}</span>
                        {isLockedByPlan && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                        {currentView === item.view && (
                          <div className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Sidebar Footer */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-gray-800/50 bg-gray-950">
          {isAuthenticated ? (
            <div className="space-y-2">
              {!isStreaming && (
                <button onClick={() => { handleGoLive(); toggleSidebar(); }}
                  className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold hover:shadow-lg transition-all">
                  <Radio className="w-4 h-4" /> Go Live
                </button>
              )}
              <button onClick={() => { handleSignOut(); toggleSidebar(); }}
                className="flex items-center justify-center gap-2 w-full px-4 py-2 rounded-xl text-sm text-red-400 hover:bg-red-500/5 transition-colors">
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          ) : (
            <button onClick={() => { setShowAuthModal(true); toggleSidebar(); }}
              className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold hover:shadow-lg transition-all">
              <User className="w-4 h-4" /> Sign In / Sign Up
            </button>
          )}
        </div>
      </aside>
    </>
  );
};

export default Navbar;
