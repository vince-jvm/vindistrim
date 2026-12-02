import React, { useState, useEffect, useCallback } from 'react';
import { supabase, invokeSupabaseFunction, ensureFreshSession } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { BrandingSettings, DEFAULT_BRANDING, fetchBrandingSettings, updateBrandingSettings } from '@/lib/branding';
import {
  Shield, Users, Radio, Settings, Search,
  Edit3, Trash2, Ban, RefreshCw,
  Activity, Server, Database, Cpu, HardDrive, Globe, Lock, AlertTriangle,
  Heart, Clock, CheckCircle2, X, Wifi, TrendingUp, Plus, MapPin
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  subscription: string;
  created_at: string;
}

interface Stream {
  id: string;
  title: string;
  status: string;
  camera_type: string;
  viewer_count: number;
  total_views?: number;
  sport_type: string;
  start_time: string;
  tv_channels?: {
    name?: string | null;
    slug?: string | null;
  } | null;
}

interface PrayerRequest {
  id: string;
  user_id: string | null;
  name: string;
  request_text: string;
  is_urgent: boolean;
  status: 'pending' | 'prayed';
  created_at: string;
  prayed_at: string | null;
}

interface ActivityStats {
  onlineNow: number;
  daily: number;
  weekly: number;
  monthly: number;
  roleBreakdown: { role: string; count: number }[];
  newToday: number;
  newThisWeek: number;
  newThisMonth: number;
  overallViews: number;
  channelViewBreakdown: { id: string; name: string; slug?: string | null; totalViews: number; streamViews: number; videoViews: number }[];
  topVideos: { id: string; title: string; channelId: string | null; views: number }[];
}

interface RefundRequest {
  id: string;
  user_id: string;
  subscription_id: string | null;
  plan: string;
  reason: string | null;
  status: 'pending' | 'approved' | 'rejected';
  requested_at: string;
  resolved_at: string | null;
  review_notes: string | null;
  users?: { name?: string | null; email?: string | null } | null;
}

interface VisitorEvent {
  id: string;
  visitor_session_id: string;
  user_id: string | null;
  event_type: 'session_start' | 'page_view' | 'user_action';
  action_name: string | null;
  path: string | null;
  country: string | null;
  country_code: string | null;
  region: string | null;
  city: string | null;
  metadata: Record<string, any> | null;
  created_at: string;
}

const AdminPanel: React.FC = () => {
  const { user: currentUser, profile } = useAuth();
  const [activeTab, setActiveTab] = useState<'users' | 'streams' | 'system' | 'prayer' | 'activity' | 'visitors'>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [streams, setStreams] = useState<Stream[]>([]);
  const [prayerRequests, setPrayerRequests] = useState<PrayerRequest[]>([]);
  const [prayerFilter, setPrayerFilter] = useState<'all' | 'pending' | 'prayed' | 'urgent'>('all');
  const [prayerSearch, setPrayerSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [assignLoadingMap, setAssignLoadingMap] = useState<Record<string, boolean>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editSub, setEditSub] = useState('');
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'viewer' | 'broadcaster' | 'admin' | 'teacher' | 'student'>('viewer');
  const [newUserPlan, setNewUserPlan] = useState<'free' | 'pro' | 'enterprise'>('free');
  const [activityStats, setActivityStats] = useState<ActivityStats | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [termsText, setTermsText] = useState('');
  const [policyText, setPolicyText] = useState('');
  const [savingLegal, setSavingLegal] = useState(false);
  const [refundRequests, setRefundRequests] = useState<RefundRequest[]>([]);
  const [loadingRefunds, setLoadingRefunds] = useState(false);
  const [visitorEvents, setVisitorEvents] = useState<VisitorEvent[]>([]);
  const [loadingVisitors, setLoadingVisitors] = useState(false);
  const [brandingSettings, setBrandingSettings] = useState<BrandingSettings>(DEFAULT_BRANDING);
  const [savingBranding, setSavingBranding] = useState(false);

  const fetchBranding = useCallback(async () => {
    const value = await fetchBrandingSettings();
    setBrandingSettings(value);
  }, []);

  const saveBranding = async () => {
    setSavingBranding(true);
    try {
      const payload: BrandingSettings = {
        ...brandingSettings,
        appName: brandingSettings.appName.trim() || DEFAULT_BRANDING.appName,
        tagline: brandingSettings.tagline.trim() || DEFAULT_BRANDING.tagline,
        slug: brandingSettings.slug.trim() || DEFAULT_BRANDING.slug,
        logoUrl: brandingSettings.logoUrl.trim(),
        description: brandingSettings.description.trim() || DEFAULT_BRANDING.description,
      };

      await updateBrandingSettings(payload);
      setBrandingSettings(payload);
      toast({ title: 'Branding Saved', description: 'App name, logo, tagline, slug, and description updated.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to save branding settings.', variant: 'destructive' });
    } finally {
      setSavingBranding(false);
    }
  };

  const fetchVisitorEvents = useCallback(async () => {
    setLoadingVisitors(true);
    try {
      const { data } = await supabase
        .from('site_visitor_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);
      setVisitorEvents((data || []) as VisitorEvent[]);
    } finally {
      setLoadingVisitors(false);
    }
  }, []);

  const fetchPrayerRequests = useCallback(async () => {
    const { data } = await supabase
      .from('prayer_requests')
      .select('*')
      .order('is_urgent', { ascending: false })
      .order('created_at', { ascending: false });
    if (data) setPrayerRequests(data as PrayerRequest[]);
  }, []);

  const fetchActivityStats = useCallback(async () => {
    setActivityLoading(true);
    try {
      const now = new Date();
      const t5m   = new Date(now.getTime() -  5 * 60 * 1000).toISOString();
      const t24h  = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
      const t7d   = new Date(now.getTime() -  7 * 24 * 60 * 60 * 1000).toISOString();
      const t30d  = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

      const [allUsersRes, onlineRes, dailyRes, weeklyRes, monthlyRes, channelsRes, videosRes, streamsRes] = await Promise.all([
        supabase.from('users').select('id, role, created_at'),
        supabase.from('users').select('id', { count: 'exact', head: true }).gte('last_seen', t5m),
        supabase.from('users').select('id', { count: 'exact', head: true }).gte('last_seen', t24h),
        supabase.from('users').select('id', { count: 'exact', head: true }).gte('last_seen', t7d),
        supabase.from('users').select('id', { count: 'exact', head: true }).gte('last_seen', t30d),
        supabase.from('tv_channels').select('id, name, slug, total_views'),
        supabase.from('channel_videos').select('id, title, channel_id, view_count').order('view_count', { ascending: false }).limit(50),
        supabase.from('streams').select('id, title, channel_id, total_views').order('total_views', { ascending: false }).limit(300),
      ]);

      const allUsers = (allUsersRes.data || []) as { id: string; role: string; created_at: string }[];

      const roleCounts: Record<string, number> = {};
      let newToday = 0, newThisWeek = 0, newThisMonth = 0;
      allUsers.forEach(u => {
        roleCounts[u.role] = (roleCounts[u.role] || 0) + 1;
        const created = new Date(u.created_at).getTime();
        if (created >= new Date(t24h).getTime()) newToday++;
        if (created >= new Date(t7d).getTime()) newThisWeek++;
        if (created >= new Date(t30d).getTime()) newThisMonth++;
      });

      const channels = (channelsRes.data || []) as { id: string; name: string; slug?: string | null; total_views?: number }[];
      const videos = (videosRes.data || []) as { id: string; title: string; channel_id: string | null; view_count?: number }[];
      const streams = (streamsRes.data || []) as { id: string; title: string; channel_id: string | null; total_views?: number }[];

      const streamViewByChannel: Record<string, number> = {};
      streams.forEach(s => {
        if (!s.channel_id) return;
        streamViewByChannel[s.channel_id] = (streamViewByChannel[s.channel_id] || 0) + (s.total_views || 0);
      });

      const videoViewByChannel: Record<string, number> = {};
      videos.forEach(v => {
        if (!v.channel_id) return;
        videoViewByChannel[v.channel_id] = (videoViewByChannel[v.channel_id] || 0) + (v.view_count || 0);
      });

      const channelViewBreakdown = channels
        .map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          totalViews: c.total_views || 0,
          streamViews: streamViewByChannel[c.id] || 0,
          videoViews: videoViewByChannel[c.id] || 0,
        }))
        .sort((a, b) => b.totalViews - a.totalViews);

      const overallViews = channelViewBreakdown.reduce((sum, c) => sum + c.totalViews, 0);

      const topVideos = videos
        .map(v => ({ id: v.id, title: v.title, channelId: v.channel_id, views: v.view_count || 0 }))
        .sort((a, b) => b.views - a.views)
        .slice(0, 10);

      setActivityStats({
        onlineNow:  onlineRes.count  ?? 0,
        daily:      dailyRes.count   ?? 0,
        weekly:     weeklyRes.count  ?? 0,
        monthly:    monthlyRes.count ?? 0,
        roleBreakdown: Object.entries(roleCounts).map(([role, count]) => ({ role, count })),
        newToday,
        newThisWeek,
        newThisMonth,
        overallViews,
        channelViewBreakdown,
        topVideos,
      });
    } finally {
      setActivityLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    fetchPrayerRequests();
    fetchActivityStats();
    fetchLegalContent();
    fetchRefundRequests();
    fetchVisitorEvents();
    fetchBranding();
  }, [fetchPrayerRequests, fetchActivityStats, fetchVisitorEvents, fetchBranding]);

  const fetchLegalContent = async () => {
    const { data } = await supabase
      .from('store_settings')
      .select('key, value')
      .in('key', ['terms_of_service', 'refund_policy']);

    const rows = data || [];
    const terms = rows.find(r => r.key === 'terms_of_service')?.value as string | undefined;
    const policy = rows.find(r => r.key === 'refund_policy')?.value as string | undefined;

    setTermsText(terms || 'Terms of Service\n\nPlease add terms of service here.');
    setPolicyText(policy || 'Refund Policy\n\nRefunds are available within 14 days of subscription start. Policy and terms apply.');
  };

  const saveLegalContent = async () => {
    setSavingLegal(true);
    try {
      const { error } = await supabase.from('store_settings').upsert([
        { key: 'terms_of_service', value: termsText, updated_at: new Date().toISOString() },
        { key: 'refund_policy', value: policyText, updated_at: new Date().toISOString() },
      ], { onConflict: 'key' });

      if (error) throw error;
      toast({ title: 'Saved', description: 'Terms and policy updated successfully.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to save legal content.', variant: 'destructive' });
    } finally {
      setSavingLegal(false);
    }
  };

  const fetchRefundRequests = async () => {
    setLoadingRefunds(true);
    try {
      const { data } = await supabase
        .from('subscription_refund_requests')
        .select('*, users(name,email)')
        .order('requested_at', { ascending: false })
        .limit(100);
      setRefundRequests((data || []) as RefundRequest[]);
    } finally {
      setLoadingRefunds(false);
    }
  };

  const handleRefundDecision = async (id: string, status: 'approved' | 'rejected') => {
    const { error } = await supabase
      .from('subscription_refund_requests')
      .update({
        status,
        review_notes: status === 'approved' ? 'Approved by admin' : 'Rejected by admin',
        resolved_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (!error) {
      toast({ title: `Refund ${status}`, description: `Request has been ${status}.` });
      fetchRefundRequests();
    } else {
      toast({ title: 'Error', description: 'Failed to update refund request.', variant: 'destructive' });
    }
  };

  const fetchData = async () => {
    setLoading(true);
    const [usersRes, streamsRes] = await Promise.all([
      supabase.from('users').select('*').order('created_at', { ascending: false }),
      supabase.from('streams').select('*, tv_channels(name, slug)').order('created_at', { ascending: false }),
    ]);
    if (usersRes.data) setUsers(usersRes.data);
    if (streamsRes.data) setStreams(streamsRes.data as Stream[]);
    setLoading(false);
  };

  const resetCreateUserForm = () => {
    setNewUserName('');
    setNewUserEmail('');
    setNewUserPassword('');
    setNewUserRole('viewer');
    setNewUserPlan('free');
  };

  const handleCreateUser = async () => {
    const email = newUserEmail.trim().toLowerCase();
    const name = newUserName.trim();

    if (!name || !email || !newUserPassword) {
      toast({ title: 'Missing fields', description: 'Name, email and password are required.', variant: 'destructive' });
      return;
    }

    if (newUserPassword.length < 6) {
      toast({ title: 'Invalid password', description: 'Password must be at least 6 characters.', variant: 'destructive' });
      return;
    }

    setCreatingUser(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password: newUserPassword,
        options: {
          data: { name, role: newUserRole },
        },
      });

      if (error) {
        toast({ title: 'Create user failed', description: error.message, variant: 'destructive' });
        return;
      }

      if (!data.user) {
        toast({ title: 'Create user failed', description: 'No user returned from auth signup.', variant: 'destructive' });
        return;
      }

      const durationDays = newUserPlan === 'free' ? 0 : 30;
      const subscriptionEndsAt = durationDays > 0
        ? new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString()
        : null;

      const { error: profileError } = await supabase.from('users').upsert(
        {
          id: data.user.id,
          name,
          email,
          role: newUserRole,
          subscription: newUserPlan,
          is_admin: newUserRole === 'admin',
          subscription_ends_at: subscriptionEndsAt,
        },
        { onConflict: 'id' },
      );

      if (profileError) {
        toast({ title: 'User profile setup failed', description: profileError.message, variant: 'destructive' });
        return;
      }

      toast({ title: 'User created', description: `${name} has been created successfully.` });
      setShowCreateUserModal(false);
      resetCreateUserForm();
      fetchData();
    } finally {
      setCreatingUser(false);
    }
  };

  const updatePrayerStatus = async (id: string, status: 'pending' | 'prayed') => {
    const { error } = await supabase
      .from('prayer_requests')
      .update({ status, prayed_at: status === 'prayed' ? new Date().toISOString() : null })
      .eq('id', id);
    if (!error) {
      toast({ title: status === 'prayed' ? 'Marked as Prayed' : 'Reopened as Pending' });
      fetchPrayerRequests();
    }
  };

  const deletePrayerRequest = async (id: string) => {
    const { error } = await supabase.from('prayer_requests').delete().eq('id', id);
    if (!error) {
      toast({ title: 'Prayer request deleted' });
      fetchPrayerRequests();
    }
  };

  const handleUpdateUser = async () => {
    if (!editingUser) return;

    // Calculate subscription expiry — free plan has no expiry
    const planDurations: Record<string, number> = { free: 0, pro: 30, enterprise: 30 };
    const durationDays = planDurations[editSub] ?? 0;
    const subscriptionEndsAt = durationDays > 0
      ? new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

    const { error } = await supabase.from('users').update({
      role: editRole,
      subscription: editSub,
      is_admin: editRole === 'admin',
      subscription_ends_at: subscriptionEndsAt,
    }).eq('id', editingUser.id);

    if (!error) {
      toast({
        title: 'User Updated',
        description: `${editingUser.name} — role: ${editRole}, plan: ${editSub}${subscriptionEndsAt ? `, expires ${new Date(subscriptionEndsAt).toLocaleDateString()}` : ''}`,
      });
      fetchData();
    } else {
      toast({ title: 'Error', description: 'Failed to update user', variant: 'destructive' });
    }
    setEditingUser(null);
  };

  const handleDeleteUser = async (user: User) => {
    const { error } = await supabase.from('users').delete().eq('id', user.id);
    if (!error) {
      toast({ title: 'User Removed', description: `${user.name} has been removed` });
      fetchData();
    }
  };

  const assignStudentRole = async (targetUserId: string) => {
    setAssignLoadingMap(prev => ({ ...prev, [targetUserId]: true }));
    try {
      const session = await ensureFreshSession();
      if (!session) {
        toast({ title: 'Not signed in', description: 'Please sign in to perform this action.', variant: 'destructive' });
        return;
      }

      await invokeSupabaseFunction('assign-role', { user_id: targetUserId, role: 'student' }, session.access_token);
      toast({ title: 'Assigned', description: 'Student role assigned.' });
      fetchData();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to assign role', variant: 'destructive' });
    } finally {
      setAssignLoadingMap(prev => ({ ...prev, [targetUserId]: false }));
    }
  };

  const handleEndStream = async (stream: Stream) => {
    const { error } = await supabase.from('streams').update({ status: 'ended' }).eq('id', stream.id);
    if (!error) {
      toast({ title: 'Stream Ended', description: `${stream.title} has been terminated` });
      fetchData();
    }
  };

  const filteredUsers = users.filter(u =>
    u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const systemMetrics = [
    { label: 'CPU Usage', value: '34%', pct: 34, icon: <Cpu className="w-5 h-5" />, color: 'text-cyan-400' },
    { label: 'Memory', value: '6.2 GB / 16 GB', pct: 39, icon: <Server className="w-5 h-5" />, color: 'text-emerald-400' },
    { label: 'Storage', value: '234 GB / 500 GB', pct: 47, icon: <HardDrive className="w-5 h-5" />, color: 'text-blue-400' },
    { label: 'Database', value: '1.2 GB', pct: 12, icon: <Database className="w-5 h-5" />, color: 'text-purple-400' },
    { label: 'Bandwidth', value: '45 Mbps', pct: 56, icon: <Globe className="w-5 h-5" />, color: 'text-orange-400' },
    { label: 'Uptime', value: '99.97%', pct: 99, icon: <Activity className="w-5 h-5" />, color: 'text-pink-400' },
  ];

  const roleColor = (role: string) => {
    switch (role) {
      case 'admin': return 'bg-red-500/15 text-red-400 border-red-500/20';
      case 'broadcaster': return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20';
      case 'teacher': return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/20';
      case 'student': return 'bg-amber-500/15 text-amber-300 border-amber-500/20';
      default: return 'bg-gray-700/50 text-gray-400 border-gray-600/50';
    }
  };

  const statusColor = (status: string) => {
    switch (status) {
      case 'live': return 'bg-red-500/15 text-red-400';
      case 'paused': return 'bg-yellow-500/15 text-yellow-400';
      case 'ended': return 'bg-gray-700/50 text-gray-400';
      default: return 'bg-gray-700/50 text-gray-500';
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-8 px-4 lg:px-6">
      <div className="max-w-[1920px] mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-3">
              <Shield className="w-7 h-7 text-cyan-400" />
              Admin Panel
            </h1>
            <p className="text-sm text-gray-400 mt-1">Manage users, streams, and system configuration</p>
          </div>
          <button
            onClick={() => { fetchData(); toast({ title: 'Refreshed' }); }}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 text-sm hover:text-white transition-colors"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-1 mb-6 bg-gray-900 rounded-xl border border-gray-800 p-1">
          {[
            { key: 'users' as const, label: 'Users', icon: <Users className="w-4 h-4" />, count: users.length },
            { key: 'streams' as const, label: 'Streams', icon: <Radio className="w-4 h-4" />, count: streams.length },
            { key: 'prayer' as const, label: 'Prayer Requests', icon: <Heart className="w-4 h-4" />, count: prayerRequests.filter(r => r.status === 'pending').length },
            { key: 'activity' as const, label: 'User Activity', icon: <TrendingUp className="w-4 h-4" />, count: activityStats?.onlineNow },
            { key: 'visitors' as const, label: 'Site Visitors', icon: <Globe className="w-4 h-4" />, count: visitorEvents.length },
            { key: 'system' as const, label: 'System', icon: <Settings className="w-4 h-4" /> },
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === tab.key ? 'bg-cyan-500/15 text-cyan-400' : 'text-gray-400 hover:text-white'
              }`}
            >
              {tab.icon}
              {tab.label}
              {tab.count !== undefined && (
                <span className="px-1.5 py-0.5 rounded text-[10px] bg-gray-800 text-gray-500">{tab.count}</span>
              )}
            </button>
          ))}
        </div>

        {/* Users Tab */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <div className="relative w-full sm:w-96">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search users..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-900 border border-gray-800 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-cyan-500/50"
                />
              </div>
              <button
                onClick={() => setShowCreateUserModal(true)}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-cyan-500/20 transition-all"
              >
                <Plus className="w-4 h-4" /> Create User
              </button>
            </div>

            <div className="rounded-2xl bg-gray-900/80 border border-gray-800/50 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-800">
                      <th className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase">User</th>
                      <th className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Email</th>
                      <th className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Role</th>
                      <th className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Plan</th>
                      <th className="text-left py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Joined</th>
                      <th className="text-right py-3 px-4 text-xs font-semibold text-gray-500 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      Array.from({ length: 5 }).map((_, i) => (
                        <tr key={i} className="border-b border-gray-800/50">
                          <td colSpan={6} className="py-4 px-4"><div className="h-4 bg-gray-800 rounded animate-pulse" /></td>
                        </tr>
                      ))
                    ) : filteredUsers.map(user => (
                      <tr key={user.id} className="border-b border-gray-800/50 hover:bg-gray-800/30 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
                              <span className="text-xs font-bold text-white">{user.name[0]}</span>
                            </div>
                            <span className="text-sm font-medium text-white">{user.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-400">{user.email}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${roleColor(user.role)}`}>
                            {user.role}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-300 capitalize">{user.subscription}</td>
                        <td className="py-3 px-4 text-sm text-gray-500">
                          {new Date(user.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {profile?.role === 'teacher' && user.role !== 'student' && (
                              <button
                                onClick={() => assignStudentRole(user.id)}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                                title="Assign student role"
                                disabled={!!assignLoadingMap[user.id]}
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setEditingUser(user);
                                setEditRole(user.role);
                                setEditSub(user.subscription);
                              }}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteUser(user)}
                              className="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Streams Tab */}
        {activeTab === 'streams' && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="p-5 rounded-2xl bg-gray-900/50 border border-gray-800/50 animate-pulse">
                  <div className="h-6 bg-gray-800 rounded w-3/4 mb-3" />
                  <div className="h-4 bg-gray-800 rounded w-1/2 mb-4" />
                  <div className="h-24 bg-gray-800 rounded" />
                </div>
              ))
            ) : streams.map(stream => (
              <div key={stream.id} className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-white truncate">{stream.title}</h3>
                  <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase ${statusColor(stream.status)}`}>
                    {stream.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 mb-4">
                  <div className="p-2 rounded-lg bg-gray-800/50">
                    <div className="text-xs text-gray-500">Viewers</div>
                    <div className="text-sm font-bold text-white">{stream.viewer_count.toLocaleString()}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-gray-800/50">
                    <div className="text-xs text-gray-500">Camera</div>
                    <div className="text-sm font-bold text-white capitalize">{stream.camera_type}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-gray-800/50">
                    <div className="text-xs text-gray-500">Service Type</div>
                    <div className="text-sm font-bold text-white capitalize">{stream.sport_type}</div>
                  </div>

                  <div className="p-2 rounded-lg bg-gray-800/50">
                    <div className="text-xs text-gray-500">TV Channel</div>
                    <div className="text-sm font-bold text-white truncate">{stream.tv_channels?.name || 'Unknown channel'}</div>
                  </div>

                  <div className="p-2 rounded-lg bg-gray-800/50">
                    <div className="text-xs text-gray-500">Started</div>
                    <div className="text-sm font-bold text-white">
                      {stream.start_time ? new Date(stream.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-gray-800/50">
                    <div className="text-xs text-gray-500">Total Views</div>
                    <div className="text-sm font-bold text-white">{(stream.total_views || 0).toLocaleString()}</div>
                  </div>
                </div>
                {stream.status === 'live' && (
                  <button
                    onClick={() => handleEndStream(stream)}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 text-red-400 text-xs font-medium hover:bg-red-500/20 transition-colors border border-red-500/20"
                  >
                    <Ban className="w-3 h-3" /> Terminate Stream
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* User Activity Tab */}
        {activeTab === 'activity' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-400">Last refreshed: {new Date().toLocaleTimeString()}</p>
              <button
                onClick={fetchActivityStats}
                disabled={activityLoading}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 text-xs hover:text-white transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${activityLoading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>

            {/* Active users grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                {
                  label: 'Online Now',
                  value: activityStats?.onlineNow ?? '—',
                  sub: 'Active in last 5 min',
                  icon: <Wifi className="w-5 h-5" />,
                  color: 'text-emerald-400',
                  bg: 'bg-emerald-500/10 border-emerald-500/20',
                  dot: true,
                },
                {
                  label: 'Daily Active',
                  value: activityStats?.daily ?? '—',
                  sub: 'Seen in last 24 h',
                  icon: <Activity className="w-5 h-5" />,
                  color: 'text-cyan-400',
                  bg: 'bg-cyan-500/10 border-cyan-500/20',
                  dot: false,
                },
                {
                  label: 'Weekly Active',
                  value: activityStats?.weekly ?? '—',
                  sub: 'Seen in last 7 days',
                  icon: <TrendingUp className="w-5 h-5" />,
                  color: 'text-purple-400',
                  bg: 'bg-purple-500/10 border-purple-500/20',
                  dot: false,
                },
                {
                  label: 'Monthly Active',
                  value: activityStats?.monthly ?? '—',
                  sub: 'Seen in last 30 days',
                  icon: <Users className="w-5 h-5" />,
                  color: 'text-amber-400',
                  bg: 'bg-amber-500/10 border-amber-500/20',
                  dot: false,
                },
              ].map(card => (
                <div key={card.label} className={`p-4 rounded-2xl border ${card.bg}`}>
                  <div className={`flex items-center gap-2 mb-2 ${card.color}`}>
                    {card.dot && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />}
                    {card.icon}
                    <span className="text-xs font-medium">{card.label}</span>
                  </div>
                  <div className={`text-3xl font-bold ${card.color}`}>{card.value}</div>
                  <div className="text-xs text-gray-500 mt-1">{card.sub}</div>
                </div>
              ))}
            </div>

            {/* New registrations */}
            <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" /> New Registrations
              </h3>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Today', value: activityStats?.newToday ?? '—', color: 'text-cyan-400' },
                  { label: 'This Week', value: activityStats?.newThisWeek ?? '—', color: 'text-purple-400' },
                  { label: 'This Month', value: activityStats?.newThisMonth ?? '—', color: 'text-amber-400' },
                ].map(s => (
                  <div key={s.label} className="text-center p-3 rounded-xl bg-gray-800/50">
                    <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{s.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Role breakdown */}
            <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Shield className="w-4 h-4 text-red-400" /> Users by Role
              </h3>
              {activityLoading ? (
                <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-8 bg-gray-800 rounded-lg animate-pulse" />)}</div>
              ) : (
                <div className="space-y-3">
                  {(activityStats?.roleBreakdown || []).map(({ role, count }) => {
                    const total = activityStats?.roleBreakdown.reduce((s, r) => s + r.count, 0) || 1;
                    const pct = Math.round((count / total) * 100);
                    const colorMap: Record<string, string> = {
                      admin: 'bg-red-500',
                      broadcaster: 'bg-cyan-500',
                      viewer: 'bg-purple-500',
                    };
                    const bar = colorMap[role] || 'bg-gray-500';
                    return (
                      <div key={role}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="capitalize text-gray-300 font-medium">{role}</span>
                          <span className="text-gray-500">{count} ({pct}%)</span>
                        </div>
                        <div className="h-2 rounded-full bg-gray-800 overflow-hidden">
                          <div className={`h-full rounded-full ${bar} transition-all`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Views analytics */}
            <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cyan-400" /> Views Analytics
              </h3>

              <div className="mb-4 p-4 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                <div className="text-xs text-cyan-300 uppercase tracking-wide">Total Views Overall</div>
                <div className="text-3xl font-bold text-cyan-400 mt-1">{(activityStats?.overallViews || 0).toLocaleString()}</div>
              </div>

              <div className="grid lg:grid-cols-2 gap-4">
                <div className="rounded-xl border border-gray-800 overflow-hidden">
                  <div className="px-4 py-3 bg-gray-800/50 text-xs font-semibold text-gray-300 uppercase">Views Per Channel</div>
                  <div className="divide-y divide-gray-800 max-h-72 overflow-auto">
                    {(activityStats?.channelViewBreakdown || []).length === 0 ? (
                      <div className="px-4 py-6 text-sm text-gray-500">No channel view data yet.</div>
                    ) : (activityStats?.channelViewBreakdown || []).map(channel => (
                      <div key={channel.id} className="px-4 py-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white truncate">{channel.name}</div>
                            <div className="text-xs text-gray-500 truncate">/{channel.slug || 'no-slug'}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-bold text-cyan-400">{channel.totalViews.toLocaleString()}</div>
                            <div className="text-[11px] text-gray-500">total</div>
                          </div>
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                          <div className="px-2 py-1 rounded bg-gray-800/70 text-gray-400">Stream: {channel.streamViews.toLocaleString()}</div>
                          <div className="px-2 py-1 rounded bg-gray-800/70 text-gray-400">Video: {channel.videoViews.toLocaleString()}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-gray-800 overflow-hidden">
                  <div className="px-4 py-3 bg-gray-800/50 text-xs font-semibold text-gray-300 uppercase">Top Videos</div>
                  <div className="divide-y divide-gray-800 max-h-72 overflow-auto">
                    {(activityStats?.topVideos || []).length === 0 ? (
                      <div className="px-4 py-6 text-sm text-gray-500">No video view data yet.</div>
                    ) : (activityStats?.topVideos || []).map(video => {
                      const channelName = activityStats?.channelViewBreakdown.find(c => c.id === video.channelId)?.name || 'Unknown channel';
                      return (
                        <div key={video.id} className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white truncate">{video.title}</div>
                            <div className="text-xs text-gray-500 truncate">{channelName}</div>
                          </div>
                          <div className="text-sm font-bold text-purple-400">{video.views.toLocaleString()}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Prayer Requests Tab */}
        {activeTab === 'prayer' && (() => {
          const pendingCount = prayerRequests.filter(r => r.status === 'pending').length;
          const prayedCount = prayerRequests.filter(r => r.status === 'prayed').length;
          const urgentCount = prayerRequests.filter(r => r.is_urgent && r.status === 'pending').length;

          const filtered = prayerRequests.filter(r => {
            if (prayerFilter === 'pending' && r.status !== 'pending') return false;
            if (prayerFilter === 'prayed' && r.status !== 'prayed') return false;
            if (prayerFilter === 'urgent' && !(r.is_urgent && r.status === 'pending')) return false;
            if (prayerSearch) {
              const q = prayerSearch.toLowerCase();
              return r.name.toLowerCase().includes(q) || r.request_text.toLowerCase().includes(q);
            }
            return true;
          });

          return (
            <div className="space-y-4">
              {/* Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Total', value: prayerRequests.length, color: 'text-white' },
                  { label: 'Pending', value: pendingCount, color: 'text-amber-400' },
                  { label: 'Prayed', value: prayedCount, color: 'text-emerald-400' },
                  { label: 'Urgent', value: urgentCount, color: 'text-red-400' },
                ].map(s => (
                  <div key={s.label} className="p-4 rounded-xl bg-gray-900/80 border border-gray-800/50">
                    <div className="text-xs text-gray-500 mb-1">{s.label}</div>
                    <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
                  </div>
                ))}
              </div>

              {/* Search + Filter */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                  <input
                    type="text"
                    value={prayerSearch}
                    onChange={e => setPrayerSearch(e.target.value)}
                    placeholder="Search by name or request..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-900 border border-gray-800 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500/50"
                  />
                </div>
                <div className="flex gap-1 bg-gray-900 rounded-xl border border-gray-800 p-1">
                  {(['all', 'pending', 'prayed', 'urgent'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setPrayerFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all ${
                        prayerFilter === f ? 'bg-purple-500/15 text-purple-400' : 'text-gray-400 hover:text-white'
                      }`}
                    >{f}</button>
                  ))}
                </div>
              </div>

              {/* Requests list */}
              <div className="space-y-3">
                {filtered.length === 0 ? (
                  <div className="text-center py-12 text-gray-500">No prayer requests found.</div>
                ) : filtered.map(req => (
                  <div
                    key={req.id}
                    className={`p-4 rounded-2xl border ${
                      req.is_urgent && req.status === 'pending'
                        ? 'bg-red-500/5 border-red-500/20'
                        : 'bg-gray-900/80 border-gray-800/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-semibold text-white">{req.name}</span>
                          {req.is_urgent && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-500/15 text-red-400 border border-red-500/20 uppercase">Urgent</span>
                          )}
                        </div>
                        <p className="text-sm text-gray-300 leading-relaxed">{req.request_text}</p>
                        <div className="flex items-center gap-3 mt-2 text-xs text-gray-500">
                          <span>{new Date(req.created_at).toLocaleDateString()} {new Date(req.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          {req.status === 'prayed' && req.prayed_at && (
                            <span className="text-emerald-500">Prayed {new Date(req.prayed_at).toLocaleDateString()}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {req.status === 'pending' ? (
                          <button
                            onClick={() => updatePrayerStatus(req.id, 'prayed')}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 text-xs font-medium transition-colors border border-emerald-500/20"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Mark Prayed
                          </button>
                        ) : (
                          <button
                            onClick={() => updatePrayerStatus(req.id, 'pending')}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 text-xs font-medium transition-colors border border-amber-500/20"
                          >
                            <Clock className="w-3.5 h-3.5" /> Reopen
                          </button>
                        )}
                        <button
                          onClick={() => deletePrayerRequest(req.id)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      {req.status === 'prayed' ? (
                        <span className="flex items-center gap-1 text-xs text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" /> Prayed
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs text-amber-400">
                          <Clock className="w-3 h-3" /> Pending
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Site Visitors Tab */}
        {activeTab === 'visitors' && (() => {
          const uniqueSessions = new Set(visitorEvents.map((event) => event.visitor_session_id)).size;
          const anonymousSessions = new Set(visitorEvents.filter((event) => !event.user_id).map((event) => event.visitor_session_id)).size;
          const authenticatedSessions = new Set(visitorEvents.filter((event) => !!event.user_id).map((event) => event.visitor_session_id)).size;
          const pageViews = visitorEvents.filter((event) => event.event_type === 'page_view').length;
          const userActions = visitorEvents.filter((event) => event.event_type === 'user_action').length;

          const topCountries = Object.entries(
            visitorEvents.reduce((acc, event) => {
              const key = event.country || 'Unknown';
              acc[key] = (acc[key] || 0) + 1;
              return acc;
            }, {} as Record<string, number>)
          )
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8);

          const topRegions = Object.entries(
            visitorEvents.reduce((acc, event) => {
              const key = [event.country || 'Unknown', event.region || 'Unknown'].join(' - ');
              acc[key] = (acc[key] || 0) + 1;
              return acc;
            }, {} as Record<string, number>)
          )
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8);

          const topActions = Object.entries(
            visitorEvents
              .filter((event) => event.event_type === 'user_action')
              .reduce((acc, event) => {
                const key = event.action_name || 'unknown_action';
                acc[key] = (acc[key] || 0) + 1;
                return acc;
              }, {} as Record<string, number>)
          )
            .sort((a, b) => b[1] - a[1])
            .slice(0, 12);

          return (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-400">Tracks registered and anonymous visitors, geo region, and on-site behavior.</p>
                <button
                  onClick={fetchVisitorEvents}
                  disabled={loadingVisitors}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 text-xs hover:text-white transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingVisitors ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                {[
                  { label: 'Unique Sessions', value: uniqueSessions, color: 'text-cyan-400' },
                  { label: 'Anonymous', value: anonymousSessions, color: 'text-amber-400' },
                  { label: 'Registered', value: authenticatedSessions, color: 'text-emerald-400' },
                  { label: 'Page Views', value: pageViews, color: 'text-purple-400' },
                  { label: 'User Actions', value: userActions, color: 'text-rose-400' },
                ].map((card) => (
                  <div key={card.label} className="p-4 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                    <div className="text-xs text-gray-500 mb-1">{card.label}</div>
                    <div className={`text-2xl font-bold ${card.color}`}>{card.value.toLocaleString()}</div>
                  </div>
                ))}
              </div>

              <div className="grid xl:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                  <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-cyan-400" /> Top Countries
                  </h3>
                  <div className="space-y-2">
                    {topCountries.length === 0 ? (
                      <div className="text-sm text-gray-500">No visitor data yet.</div>
                    ) : topCountries.map(([country, count]) => (
                      <div key={country} className="flex items-center justify-between px-3 py-2 rounded-xl bg-gray-800/50">
                        <span className="text-sm text-gray-200 truncate">{country}</span>
                        <span className="text-sm font-bold text-cyan-400">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                  <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-amber-400" /> Top Regions
                  </h3>
                  <div className="space-y-2">
                    {topRegions.length === 0 ? (
                      <div className="text-sm text-gray-500">No regional data yet.</div>
                    ) : topRegions.map(([region, count]) => (
                      <div key={region} className="flex items-center justify-between px-3 py-2 rounded-xl bg-gray-800/50">
                        <span className="text-sm text-gray-200 truncate">{region}</span>
                        <span className="text-sm font-bold text-amber-400">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                  <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-purple-400" /> Top Actions
                  </h3>
                  <div className="space-y-2 max-h-80 overflow-auto">
                    {topActions.length === 0 ? (
                      <div className="text-sm text-gray-500">No user actions recorded yet.</div>
                    ) : topActions.map(([action, count]) => (
                      <div key={action} className="flex items-center justify-between px-3 py-2 rounded-xl bg-gray-800/50">
                        <span className="text-sm text-gray-200 truncate pr-3">{action}</span>
                        <span className="text-sm font-bold text-purple-400">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-cyan-400" /> Recent Visitor Events
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-gray-800">
                        <th className="text-left py-3 px-3 text-xs font-semibold text-gray-500 uppercase">Time</th>
                        <th className="text-left py-3 px-3 text-xs font-semibold text-gray-500 uppercase">Type</th>
                        <th className="text-left py-3 px-3 text-xs font-semibold text-gray-500 uppercase">Action</th>
                        <th className="text-left py-3 px-3 text-xs font-semibold text-gray-500 uppercase">Path</th>
                        <th className="text-left py-3 px-3 text-xs font-semibold text-gray-500 uppercase">Location</th>
                        <th className="text-left py-3 px-3 text-xs font-semibold text-gray-500 uppercase">Visitor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visitorEvents.slice(0, 100).map((event) => (
                        <tr key={event.id} className="border-b border-gray-800/50 hover:bg-gray-800/20 transition-colors">
                          <td className="py-3 px-3 text-xs text-gray-400 whitespace-nowrap">{new Date(event.created_at).toLocaleString()}</td>
                          <td className="py-3 px-3 text-xs text-white">{event.event_type}</td>
                          <td className="py-3 px-3 text-xs text-gray-300">{event.action_name || '—'}</td>
                          <td className="py-3 px-3 text-xs text-gray-400">{event.path || '—'}</td>
                          <td className="py-3 px-3 text-xs text-gray-300">{[event.country, event.region, event.city].filter(Boolean).join(', ') || 'Unknown'}</td>
                          <td className="py-3 px-3 text-xs text-gray-500">{event.user_id ? 'Registered user' : 'Anonymous visitor'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()}

        {/* System Tab */}
        {activeTab === 'system' && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {systemMetrics.map((m, i) => (
                <div key={i} className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className={m.color}>{m.icon}</span>
                      <span className="text-sm font-medium text-gray-300">{m.label}</span>
                    </div>
                    <span className="text-sm font-bold text-white">{m.value}</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        m.pct > 80 ? 'bg-red-500' : m.pct > 60 ? 'bg-yellow-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${m.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Security Settings */}
            <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Lock className="w-4 h-4 text-cyan-400" /> Security Settings
              </h3>
              <div className="space-y-3">
                {[
                  { label: 'HTTPS Streaming', desc: 'Enforce encrypted connections', enabled: true },
                  { label: 'DDoS Protection', desc: 'Automatic traffic filtering', enabled: true },
                  { label: 'Stream Key Auth', desc: 'Require authentication for broadcasting', enabled: true },
                  { label: 'Viewer Access Control', desc: 'Restrict viewer access by region', enabled: false },
                  { label: 'Two-Factor Auth', desc: 'Require 2FA for admin accounts', enabled: true },
                  { label: 'Rate Limiting', desc: 'Limit API requests per user', enabled: true },
                ].map((setting, i) => (
                  <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-gray-800/30 hover:bg-gray-800/50 transition-colors">
                    <div>
                      <div className="text-sm font-medium text-white">{setting.label}</div>
                      <div className="text-xs text-gray-500">{setting.desc}</div>
                    </div>
                    <button
                      onClick={() => toast({ title: `${setting.label} toggled` })}
                      className={`w-10 h-5 rounded-full relative transition-colors ${setting.enabled ? 'bg-emerald-500' : 'bg-gray-700'}`}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${setting.enabled ? 'left-5' : 'left-0.5'}`} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Shield className="w-4 h-4 text-purple-400" /> Branding Management
              </h3>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-gray-400 mb-2">App Name</label>
                  <input
                    type="text"
                    value={brandingSettings.appName}
                    onChange={(e) => setBrandingSettings(prev => ({ ...prev, appName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500"
                    placeholder="Vindi Stream"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-2">Tagline</label>
                  <input
                    type="text"
                    value={brandingSettings.tagline}
                    onChange={(e) => setBrandingSettings(prev => ({ ...prev, tagline: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500"
                    placeholder="GLOBAL MARKETPLACE"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-2">Brand Slug</label>
                  <input
                    type="text"
                    value={brandingSettings.slug}
                    onChange={(e) => setBrandingSettings(prev => ({ ...prev, slug: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500"
                    placeholder="vindi-stream"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-2">Logo URL</label>
                  <input
                    type="url"
                    value={brandingSettings.logoUrl}
                    onChange={(e) => setBrandingSettings(prev => ({ ...prev, logoUrl: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500"
                    placeholder="https://example.com/logo.png"
                  />
                </div>
              </div>

              <div className="mt-4">
                <label className="block text-xs text-gray-400 mb-2">Brand Description</label>
                <textarea
                  value={brandingSettings.description}
                  onChange={(e) => setBrandingSettings(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full min-h-[120px] px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500"
                  placeholder="Global platform description..."
                />
              </div>

              {brandingSettings.logoUrl && (
                <div className="mt-4 p-3 rounded-xl bg-gray-800/40 border border-gray-700/50">
                  <div className="text-xs text-gray-500 mb-2">Logo Preview</div>
                  <img src={brandingSettings.logoUrl} alt={brandingSettings.appName} className="w-12 h-12 rounded-xl object-cover border border-purple-500/30" />
                </div>
              )}

              <div className="mt-4 flex gap-2">
                <button
                  onClick={saveBranding}
                  disabled={savingBranding}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {savingBranding ? 'Saving...' : 'Save Branding'}
                </button>
                <button
                  onClick={fetchBranding}
                  className="px-4 py-2 rounded-lg bg-gray-800 text-gray-300 text-sm font-medium border border-gray-700 hover:bg-gray-700"
                >
                  Reload
                </button>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Shield className="w-4 h-4 text-amber-400" /> Terms and Policy Management
              </h3>
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-gray-400 mb-2">Terms of Service</label>
                  <textarea
                    value={termsText}
                    onChange={(e) => setTermsText(e.target.value)}
                    className="w-full min-h-[220px] px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-2">Refund Policy</label>
                  <textarea
                    value={policyText}
                    onChange={(e) => setPolicyText(e.target.value)}
                    className="w-full min-h-[220px] px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
              <div className="mt-4">
                <button
                  onClick={saveLegalContent}
                  disabled={savingLegal}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {savingLegal ? 'Saving...' : 'Save Terms and Policy'}
                </button>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Clock className="w-4 h-4 text-purple-400" /> Refund Requests (14-day policy)
              </h3>
              {loadingRefunds ? (
                <div className="text-sm text-gray-500">Loading refund requests...</div>
              ) : refundRequests.length === 0 ? (
                <div className="text-sm text-gray-500">No refund requests found.</div>
              ) : (
                <div className="space-y-3">
                  {refundRequests.map((req) => (
                    <div key={req.id} className="p-4 rounded-xl bg-gray-800/40 border border-gray-700/50">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-white">{req.users?.name || 'Unknown user'} ({req.users?.email || 'no email'})</p>
                          <p className="text-xs text-gray-400">Plan: {req.plan} • Requested: {new Date(req.requested_at).toLocaleString()}</p>
                        </div>
                        <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase ${
                          req.status === 'approved' ? 'bg-emerald-500/20 text-emerald-300' :
                          req.status === 'rejected' ? 'bg-red-500/20 text-red-300' :
                          'bg-amber-500/20 text-amber-300'
                        }`}>
                          {req.status}
                        </span>
                      </div>
                      {req.reason && <p className="text-sm text-gray-300 mt-2">Reason: {req.reason}</p>}
                      {req.status === 'pending' && (
                        <div className="flex gap-2 mt-3">
                          <button onClick={() => handleRefundDecision(req.id, 'approved')} className="px-3 py-1.5 rounded bg-emerald-500/15 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/25">Approve</button>
                          <button onClick={() => handleRefundDecision(req.id, 'rejected')} className="px-3 py-1.5 rounded bg-red-500/15 text-red-300 text-xs font-semibold hover:bg-red-500/25">Reject</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 max-w-sm w-full mx-4 shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-4">Edit User: {editingUser.name}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500"
                >
                  <option value="viewer">Viewer</option>
                  <option value="broadcaster">Broadcaster</option>
                  <option value="teacher">Teacher</option>
                  <option value="student">Student</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Subscription</label>
                <select
                  value={editSub}
                  onChange={(e) => setEditSub(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500"
                >
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                  <option value="enterprise">Enterprise</option>
                </select>
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setEditingUser(null)} className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">
                Cancel
              </button>
              <button onClick={handleUpdateUser} className="flex-1 px-4 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold transition-all">
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {showCreateUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-4">Create New User</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Full Name</label>
                <input
                  type="text"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Email</label>
                <input
                  type="email"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="Enter email"
                  className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Temporary Password</label>
                <input
                  type="password"
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Role</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as 'viewer' | 'broadcaster' | 'admin' | 'teacher' | 'student')}
                    className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500"
                  >
                    <option value="viewer">Viewer</option>
                    <option value="broadcaster">Broadcaster</option>
                    <option value="teacher">Teacher</option>
                    <option value="student">Student</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Plan</label>
                  <select
                    value={newUserPlan}
                    onChange={(e) => setNewUserPlan(e.target.value as 'free' | 'pro' | 'enterprise')}
                    className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500"
                  >
                    <option value="free">Free</option>
                    <option value="pro">Pro</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>
              </div>
              <p className="text-xs text-gray-500">
                Note: Assign admin access only to trusted users.
              </p>
            </div>
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setShowCreateUserModal(false);
                  resetCreateUserForm();
                }}
                disabled={creatingUser}
                className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateUser}
                disabled={creatingUser}
                className="flex-1 px-4 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold transition-all disabled:opacity-50"
              >
                {creatingUser ? 'Creating...' : 'Create User'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
