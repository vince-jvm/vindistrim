import React, { useState, useEffect, useCallback } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { ensureFreshSession, supabase } from '@/lib/supabase';
import { getSiteOrigin } from '@/lib/site';
import { normalizeChannelSlug } from '@/lib/channelSlug';
import {
  Tv, Plus, Edit3, Trash2, Eye, Globe, Radio, Search,
  Play, Users, Settings, Loader2, Bell, Video,
  ToggleLeft, ToggleRight, ArrowLeft, Check, X,
  TrendingUp, Clock, Hash, BarChart3, AlertTriangle,
  ChevronDown, Code, Copy, ExternalLink, Zap
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface TVChannel {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  banner_url: string | null;
  sport_type: string;
  is_active: boolean;
  viewer_count: number;
  created_at: string;
  user_id: string | null;
}

const serviceCategories: Record<string, { gradient: string; label: string }> = {
  'church-service': { gradient: 'from-purple-500 to-indigo-600', label: 'Church Service' },
  'online-service': { gradient: 'from-cyan-500 to-blue-600', label: 'Online Service' },
  'prophetic-service': { gradient: 'from-amber-500 to-orange-600', label: 'Prophetic Service' },
};

const MyChannels: React.FC = () => {
  const { setCurrentView, setActiveChannelId, setActiveChannelSlug, isStreaming, liveStreamId, setShowGoLiveModal } = useAppContext();
  const { user, isAuthenticated } = useAuth();

  const [channels, setChannels] = useState<TVChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedChannels, setSelectedChannels] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState('');
  const [stats, setStats] = useState<Record<string, { subscribers: number; videos: number; liveStreams: number }>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [editingUrlChannel, setEditingUrlChannel] = useState<TVChannel | null>(null);
  const [urlSlug, setUrlSlug] = useState('');
  const [savingUrl, setSavingUrl] = useState(false);

  const getShareableUrl = (slug: string) => `${getSiteOrigin()}/channels/${slug}`;

  const handleCopyShareUrl = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(getShareableUrl(slug));
      toast({ title: 'Share link copied' });
    } catch (error) {
      console.error('Could not copy channel share link:', error);
      toast({ title: 'Copy failed', description: 'Your browser could not copy the share link.', variant: 'destructive' });
    }
  };

  const handleSaveShareUrl = async () => {
    if (!editingUrlChannel || !user?.id) return;
    const slug = normalizeChannelSlug(urlSlug);
    if (!slug) {
      toast({ title: 'Invalid share URL', description: 'Enter a URL name using letters and numbers.', variant: 'destructive' });
      return;
    }

    setSavingUrl(true);
    try {
      await ensureFreshSession();
      const { data, error } = await supabase.from('tv_channels')
        .update({ slug, updated_at: new Date().toISOString() })
        .eq('id', editingUrlChannel.id)
        .eq('user_id', user.id)
        .select('id, slug')
        .maybeSingle();
      if (error?.code === '23505') {
        toast({ title: 'Share URL already in use', description: 'Choose a different channel URL.', variant: 'destructive' });
        return;
      }
      if (error) throw error;
      if (!data) throw new Error('This channel could not be updated. Confirm that you still own it.');

      setChannels((current) => current.map((channel) => channel.id === data.id ? { ...channel, slug: data.slug } : channel));
      setEditingUrlChannel(null);
      toast({ title: 'Share link updated', description: getShareableUrl(data.slug) });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update the channel share link.';
      toast({ title: 'Update failed', description: message, variant: 'destructive' });
    } finally {
      setSavingUrl(false);
    }
  };

  const fetchChannels = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.from('tv_channels').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (error) throw error;
      setChannels(data || []);

      // Fetch stats for all channels
      if (data && data.length > 0) {
        const channelIds = data.map(c => c.id);
        const statsMap: Record<string, { subscribers: number; videos: number; liveStreams: number }> = {};
        channelIds.forEach(id => { statsMap[id] = { subscribers: 0, videos: 0, liveStreams: 0 }; });

        // Subscribers
        const { data: subs } = await supabase.from('channel_subscriptions').select('channel_id').in('channel_id', channelIds);
        (subs || []).forEach((s: any) => { if (statsMap[s.channel_id]) statsMap[s.channel_id].subscribers++; });

        // Videos
        const { data: videos } = await supabase.from('channel_videos').select('channel_id').in('channel_id', channelIds);
        (videos || []).forEach((v: any) => { if (statsMap[v.channel_id]) statsMap[v.channel_id].videos++; });

        // Live streams
        const { data: live } = await supabase.from('streams').select('channel_id').eq('status', 'live').in('channel_id', channelIds);
        (live || []).forEach((s: any) => { if (statsMap[s.channel_id]) statsMap[s.channel_id].liveStreams++; });

        setStats(statsMap);
      }
    } catch (err) {
      console.error('Error fetching channels:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { if (isAuthenticated) fetchChannels(); }, [isAuthenticated, fetchChannels]);

  const handleDelete = async (channel: TVChannel) => {
    setDeletingId(channel.id);
    try {
      // Delete related data first
      await supabase.from('channel_subscriptions').delete().eq('channel_id', channel.id);
      await supabase.from('channel_streams').delete().eq('channel_id', channel.id);
      await supabase.from('ad_listings').delete().eq('channel_id', channel.id);
      const { error } = await supabase.from('tv_channels').delete().eq('id', channel.id);
      if (error) throw error;
      toast({ title: 'Channel Deleted', description: `"${channel.name}" has been permanently deleted.` });
      setChannels(prev => prev.filter(c => c.id !== channel.id));
      setSelectedChannels(prev => { const n = new Set(prev); n.delete(channel.id); return n; });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to delete channel.', variant: 'destructive' });
    } finally {
      setDeletingId(null);
      setShowDeleteConfirm(null);
    }
  };

  const handleToggleActive = async (channel: TVChannel) => {
    try {
      const { error } = await supabase.from('tv_channels').update({ is_active: !channel.is_active }).eq('id', channel.id);
      if (error) throw error;
      setChannels(prev => prev.map(c => c.id === channel.id ? { ...c, is_active: !c.is_active } : c));
      toast({ title: channel.is_active ? 'Channel Deactivated' : 'Channel Activated' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const handleBulkAction = async () => {
    if (selectedChannels.size === 0 || !bulkAction) return;
    const ids = Array.from(selectedChannels);

    if (bulkAction === 'deactivate') {
      await supabase.from('tv_channels').update({ is_active: false }).in('id', ids);
      setChannels(prev => prev.map(c => ids.includes(c.id) ? { ...c, is_active: false } : c));
      toast({ title: 'Channels Deactivated', description: `${ids.length} channels deactivated.` });
    } else if (bulkAction === 'activate') {
      await supabase.from('tv_channels').update({ is_active: true }).in('id', ids);
      setChannels(prev => prev.map(c => ids.includes(c.id) ? { ...c, is_active: true } : c));
      toast({ title: 'Channels Activated', description: `${ids.length} channels activated.` });
    } else if (bulkAction === 'delete') {
      if (!confirm(`Delete ${ids.length} channels? This cannot be undone.`)) return;
      for (const id of ids) {
        await supabase.from('channel_subscriptions').delete().eq('channel_id', id);
        await supabase.from('channel_streams').delete().eq('channel_id', id);
        await supabase.from('ad_listings').delete().eq('channel_id', id);
        await supabase.from('tv_channels').delete().eq('id', id);
      }
      setChannels(prev => prev.filter(c => !ids.includes(c.id)));
      toast({ title: 'Channels Deleted', description: `${ids.length} channels deleted.` });
    }
    setSelectedChannels(new Set());
    setBulkAction('');
  };

  const toggleSelect = (id: string) => {
    setSelectedChannels(prev => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  const toggleSelectAll = () => {
    if (selectedChannels.size === channels.length) setSelectedChannels(new Set());
    else setSelectedChannels(new Set(channels.map(c => c.id)));
  };

  const totalSubs = Object.values(stats).reduce((s, v) => s + v.subscribers, 0);
  const totalVideos = Object.values(stats).reduce((s, v) => s + v.videos, 0);
  const totalLive = Object.values(stats).reduce((s, v) => s + v.liveStreams, 0);
  const activeCount = channels.filter(c => c.is_active).length;

  const getCat = (sport: string) => serviceCategories[sport] || { gradient: 'from-gray-500 to-gray-600', label: sport };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-12 flex items-center justify-center">
        <div className="text-center"><Tv className="w-16 h-16 text-gray-700 mx-auto mb-4" /><h2 className="text-2xl font-bold text-white mb-2">Sign In Required</h2><p className="text-gray-400 mb-6">Please sign in to manage your channels.</p></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      {/* Header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-purple-900/30 via-gray-950 to-indigo-900/20 border-b border-purple-500/10">
        <div className="absolute inset-0"><div className="absolute top-0 left-1/4 w-[500px] h-[300px] bg-purple-500/8 rounded-full blur-[120px]" /></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <div className="flex items-center gap-3 mb-6">
            <button onClick={() => setCurrentView('dashboard')} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors group">
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Dashboard
            </button>
          </div>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-purple-500/25">
                <Tv className="w-7 h-7 text-white" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white">My Channels</h1>
                <p className="text-gray-400 text-sm mt-1">Manage all your TV channels in one place</p>
              </div>
            </div>
            <button onClick={() => setCurrentView('channels')}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all">
              <Plus className="w-5 h-5" /> Create Channel
            </button>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-8">
            {[
              { label: 'Total Channels', value: channels.length, icon: Tv, color: 'text-purple-400' },
              { label: 'Active', value: activeCount, icon: Zap, color: 'text-emerald-400' },
              { label: 'Subscribers', value: totalSubs.toLocaleString(), icon: Bell, color: 'text-cyan-400' },
              { label: 'Videos', value: totalVideos, icon: Video, color: 'text-amber-400' },
              { label: 'Live Now', value: totalLive, icon: Radio, color: 'text-red-400' },
            ].map(s => (
              <div key={s.label} className="bg-gray-900/60 backdrop-blur-sm border border-gray-800/50 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-1">
                  <s.icon className={`w-4 h-4 ${s.color}`} />
                  <span className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">{s.label}</span>
                </div>
                <div className="text-xl font-bold text-white">{s.value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8">
        {/* Bulk Actions */}
        {channels.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={selectedChannels.size === channels.length && channels.length > 0}
                onChange={toggleSelectAll} className="accent-purple-500 w-4 h-4" />
              <span className="text-sm text-gray-400">Select All</span>
            </label>
            {selectedChannels.size > 0 && (
              <>
                <span className="text-xs text-purple-400 font-medium">{selectedChannels.size} selected</span>
                <select value={bulkAction} onChange={e => setBulkAction(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-gray-900/60 border border-gray-800/50 text-white text-sm focus:outline-none focus:border-purple-500/50 [color-scheme:dark]">
                  <option value="">Bulk Action...</option>
                  <option value="activate">Activate</option>
                  <option value="deactivate">Deactivate</option>
                  <option value="delete">Delete</option>
                </select>
                <button onClick={handleBulkAction} disabled={!bulkAction}
                  className="px-4 py-2 rounded-lg bg-purple-500/15 text-purple-400 text-sm font-medium border border-purple-500/25 hover:bg-purple-500/25 transition-colors disabled:opacity-50">
                  Apply
                </button>
              </>
            )}
          </div>
        )}

        {loading && <div className="flex items-center justify-center py-24"><Loader2 className="w-10 h-10 text-purple-400 animate-spin" /></div>}

        {!loading && channels.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-24 h-24 rounded-3xl bg-gray-800/50 flex items-center justify-center mb-6"><Tv className="w-12 h-12 text-gray-600" /></div>
            <h3 className="text-2xl font-bold text-white mb-2">No Channels Yet</h3>
            <p className="text-gray-400 max-w-md mb-8">Create your first TV channel to start broadcasting church services, online services, and more.</p>
            <button onClick={() => setCurrentView('channels')}
              className="flex items-center gap-2 px-8 py-4 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold text-lg hover:shadow-lg hover:shadow-purple-500/25 transition-all">
              <Plus className="w-5 h-5" /> Create Your First Channel
            </button>
          </div>
        )}

        {/* Channel List */}
        {!loading && channels.length > 0 && (
          <div className="space-y-4">
            {channels.map(channel => {
              const cat = getCat(channel.sport_type);
              const channelStats = stats[channel.id] || { subscribers: 0, videos: 0, liveStreams: 0 };
              const isSelected = selectedChannels.has(channel.id);
              const isDeleting = deletingId === channel.id;

              return (
                <div key={channel.id} className={`rounded-2xl border overflow-hidden transition-all ${isSelected ? 'border-purple-500/40 bg-purple-500/5' : channel.is_active ? 'bg-gray-900/60 border-gray-800/50 hover:border-gray-700' : 'bg-gray-900/30 border-gray-800/30 opacity-70'}`}>
                  <div className="flex flex-col lg:flex-row">
                    {/* Banner/Logo */}
                    <div className="lg:w-56 h-32 lg:h-auto flex-shrink-0 relative overflow-hidden cursor-pointer"
                      onClick={() => { setActiveChannelId(channel.id); setActiveChannelSlug(channel.slug); setCurrentView('channel-viewer'); }}>
                      {channel.banner_url ? (
                        <img src={channel.banner_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className={`w-full h-full bg-gradient-to-br ${cat.gradient} opacity-30`} />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-r from-gray-900/60 to-transparent flex items-center justify-center">
                        {channel.logo_url ? (
                          <img src={channel.logo_url} alt={channel.name} className="w-16 h-16 rounded-xl object-contain bg-black/30 backdrop-blur-sm border border-white/10 p-1" />
                        ) : (
                          <div className={`w-16 h-16 rounded-xl bg-gradient-to-br ${cat.gradient} flex items-center justify-center`}>
                            <Tv className="w-7 h-7 text-white" />
                          </div>
                        )}
                      </div>
                      {channelStats.liveStreams > 0 && (
                        <div className="absolute top-3 left-3 flex items-center gap-1 px-2 py-1 rounded-lg bg-red-500/90 backdrop-blur-sm">
                          <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                          <span className="text-[10px] font-bold text-white">LIVE</span>
                        </div>
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 p-5">
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div className="flex items-center gap-3">
                          <input type="checkbox" checked={isSelected} onChange={() => toggleSelect(channel.id)} className="accent-purple-500 w-4 h-4" />
                          <div>
                            <div className="flex items-center gap-2 mb-0.5">
                              <h3 className="text-lg font-bold text-white">{channel.name}</h3>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${channel.is_active ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-gray-500/15 text-gray-400 border border-gray-500/25'}`}>
                                {channel.is_active ? 'Active' : 'Inactive'}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold bg-gradient-to-r ${cat.gradient} text-white`}>
                                {cat.label}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-gray-500">
                              <Hash className="w-3 h-3" />
                              <span className="font-mono">{channel.slug}</span>
                              <span>·</span>
                              <span>Created {new Date(channel.created_at).toLocaleDateString()}</span>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <a href={getShareableUrl(channel.slug)} target="_blank" rel="noreferrer" className="break-all text-xs text-cyan-300 hover:text-cyan-200">
                                {getShareableUrl(channel.slug)}
                              </a>
                              <button onClick={() => void handleCopyShareUrl(channel.slug)} className="inline-flex items-center gap-1 rounded-md bg-gray-800 px-2 py-1 text-xs text-gray-300 hover:bg-gray-700">
                                <Copy className="h-3 w-3" /> Copy link
                              </button>
                              <button onClick={() => { setEditingUrlChannel(channel); setUrlSlug(channel.slug); }} className="inline-flex items-center gap-1 rounded-md bg-purple-500/10 px-2 py-1 text-xs text-purple-300 hover:bg-purple-500/20">
                                <Edit3 className="h-3 w-3" /> Edit URL
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {channel.description && <p className="text-sm text-gray-400 mb-3 line-clamp-1">{channel.description}</p>}

                      {/* Stats */}
                      <div className="flex flex-wrap items-center gap-4 mb-4">
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800/40">
                          <Bell className="w-3.5 h-3.5 text-cyan-400" />
                          <span className="text-sm font-semibold text-white">{channelStats.subscribers.toLocaleString()}</span>
                          <span className="text-xs text-gray-500">subscribers</span>
                        </div>
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800/40">
                          <Video className="w-3.5 h-3.5 text-amber-400" />
                          <span className="text-sm font-semibold text-white">{channelStats.videos}</span>
                          <span className="text-xs text-gray-500">videos</span>
                        </div>
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800/40">
                          <Eye className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-sm font-semibold text-white">{channel.viewer_count.toLocaleString()}</span>
                          <span className="text-xs text-gray-500">viewers</span>
                        </div>
                        {channelStats.liveStreams > 0 && (
                          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20">
                            <Radio className="w-3.5 h-3.5 text-red-400" />
                            <span className="text-sm font-semibold text-red-400">{channelStats.liveStreams} Live</span>
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button onClick={() => { setActiveChannelId(channel.id); setActiveChannelSlug(channel.slug); setCurrentView('channel-viewer'); }}
                          className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-all bg-gradient-to-r ${cat.gradient} text-white hover:shadow-lg`}>
                          <Play className="w-3.5 h-3.5" /> Watch
                        </button>
                        <button onClick={() => setShowGoLiveModal(true)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500/10 text-cyan-400 text-xs font-semibold border border-cyan-500/20 hover:bg-cyan-500/20 transition-colors">
                          <Radio className="w-3.5 h-3.5" /> Go Live
                        </button>
                        <button onClick={() => setCurrentView('channels')}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:bg-gray-700 transition-colors">
                          <Edit3 className="w-3.5 h-3.5" /> Edit details
                        </button>
                        <button onClick={() => handleToggleActive(channel)}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:bg-gray-700 transition-colors">
                          {channel.is_active ? <ToggleRight className="w-3.5 h-3.5 text-emerald-400" /> : <ToggleLeft className="w-3.5 h-3.5" />}
                          {channel.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button onClick={() => setCurrentView('ad-manager')}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:bg-gray-700 transition-colors">
                          <BarChart3 className="w-3.5 h-3.5" /> Ads
                        </button>

                        {/* Delete */}
                        {showDeleteConfirm === channel.id ? (
                          <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20">
                            <span className="text-xs text-red-400 font-medium">Confirm delete?</span>
                            <button onClick={() => handleDelete(channel)} disabled={isDeleting}
                              className="px-2 py-1 rounded bg-red-500 text-white text-[10px] font-bold hover:bg-red-600 disabled:opacity-50">
                              {isDeleting ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Yes'}
                            </button>
                            <button onClick={() => setShowDeleteConfirm(null)}
                              className="px-2 py-1 rounded bg-gray-700 text-gray-300 text-[10px] font-bold hover:bg-gray-600">No</button>
                          </div>
                        ) : (
                          <button onClick={() => setShowDeleteConfirm(channel.id)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-500/10 text-red-400 text-xs font-medium hover:bg-red-500/20 transition-colors border border-red-500/20">
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {editingUrlChannel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="edit-channel-url-title" className="w-full max-w-lg rounded-2xl border border-gray-700 bg-gray-900 p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 id="edit-channel-url-title" className="text-lg font-semibold text-white">Edit shareable URL</h2>
              <button onClick={() => setEditingUrlChannel(null)} disabled={savingUrl} aria-label="Close dialog" className="rounded-md p-2 text-gray-400 hover:bg-gray-800 hover:text-white disabled:opacity-50">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-sm text-gray-400">{editingUrlChannel.name}</p>
            <label htmlFor="channel-share-url" className="mb-2 block text-sm text-gray-300">Channel URL</label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <span className="break-all text-xs text-gray-500">{getSiteOrigin()}/channels/</span>
              <input id="channel-share-url" type="text" maxLength={80} value={urlSlug} onChange={(event) => setUrlSlug(normalizeChannelSlug(event.target.value))} autoFocus
                className="min-w-0 flex-1 rounded-xl border border-gray-700 bg-gray-800 px-4 py-2.5 font-mono text-sm text-white focus:border-purple-500 focus:outline-none" />
            </div>
            <p className="mt-2 break-all text-xs text-cyan-300">{getShareableUrl(normalizeChannelSlug(urlSlug) || editingUrlChannel.slug)}</p>
            <p className="mt-3 text-xs text-amber-300">Changing the URL invalidates the previous share link.</p>
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => setEditingUrlChannel(null)} disabled={savingUrl} className="rounded-xl bg-gray-800 px-4 py-2.5 text-sm text-gray-300 hover:bg-gray-700 disabled:opacity-50">Cancel</button>
              <button onClick={() => void handleSaveShareUrl()} disabled={savingUrl || !normalizeChannelSlug(urlSlug)} className="rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                {savingUrl ? 'Saving…' : 'Save URL'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyChannels;
