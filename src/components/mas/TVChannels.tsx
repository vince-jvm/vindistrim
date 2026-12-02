import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase, ensureFreshSession } from '@/lib/supabase';
import {
  Tv, Plus, Edit3, Trash2, Eye, Globe, Code, Copy, Check,
  X, Radio, Search, Filter, ExternalLink, Play, Users,
  Zap, Settings, ChevronDown, Loader2, Link2, Share2,
  Monitor, Camera, ArrowRight, Hash, Image,
  TrendingUp, Clock, SortAsc, ChevronLeft, ChevronRight,
  Flame, Star, BookOpen, Heart, Video, Bell
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { getSiteOrigin } from '@/lib/site';
import { normalizeChannelSlug } from '@/lib/channelSlug';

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

const serviceCategories = [
  { value: 'all', label: 'All Sports', icon: <Tv className="w-5 h-5" />, gradient: 'from-gray-500 to-gray-600', bgGlow: 'bg-gray-500/10', borderColor: 'border-gray-500/30', textColor: 'text-gray-400' },
  { value: 'soccer', label: 'Soccer', icon: <Globe className="w-5 h-5" />, gradient: 'from-emerald-500 to-green-600', bgGlow: 'bg-emerald-500/10', borderColor: 'border-emerald-500/30', textColor: 'text-emerald-400' },
  { value: 'rugby', label: 'Rugby', icon: <Radio className="w-5 h-5" />, gradient: 'from-blue-500 to-indigo-600', bgGlow: 'bg-blue-500/10', borderColor: 'border-blue-500/30', textColor: 'text-blue-400' },
  { value: 'church', label: 'Church', icon: <Heart className="w-5 h-5" />, gradient: 'from-purple-500 to-indigo-600', bgGlow: 'bg-purple-500/10', borderColor: 'border-purple-500/30', textColor: 'text-purple-400' },
  { value: 'other', label: 'Other', icon: <BookOpen className="w-5 h-5" />, gradient: 'from-amber-500 to-orange-600', bgGlow: 'bg-amber-500/10', borderColor: 'border-amber-500/30', textColor: 'text-amber-400' },
];

const serviceOptions = serviceCategories.filter(s => s.value !== 'all');
type SortOption = 'viewers' | 'videos' | 'newest' | 'subscribers';

const TVChannels: React.FC = () => {
  const { setCurrentView, setActiveStreamId, setActiveChannelId, setActiveChannelSlug, isStreaming, liveStreamId } = useAppContext();
  const { user, isAuthenticated } = useAuth();

  const [channels, setChannels] = useState<TVChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEmbedModal, setShowEmbedModal] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState<TVChannel | null>(null);
  const [editingChannel, setEditingChannel] = useState<TVChannel | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState<SortOption>('viewers');
  const [liveStreamCounts, setLiveStreamCounts] = useState<Record<string, number>>({});
  const [videoStreamCounts, setVideoStreamCounts] = useState<Record<string, number>>({});
  const [subscriberCounts, setSubscriberCounts] = useState<Record<string, number>>({});

  const carouselRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const [formName, setFormName] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formLogoUrl, setFormLogoUrl] = useState('');
  const [formBannerUrl, setFormBannerUrl] = useState('');
  const [formSport, setFormSport] = useState('soccer');
  const [formActive, setFormActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchChannels = useCallback(async () => {
    try {
      const { data, error } = await supabase.from('tv_channels').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      const channelData = data || [];
      setChannels(channelData);

      const channelIds = channelData.map(channel => channel.id);
      if (channelIds.length > 0) {
        const videoCounts: Record<string, number> = {};
        await Promise.all(channelIds.map(async channelId => {
          const { count, error: videosError } = await supabase
            .from('channel_videos')
            .select('id', { count: 'exact', head: true })
            .eq('channel_id', channelId);
          if (videosError) throw videosError;
          videoCounts[channelId] = count || 0;
        }));
        setVideoStreamCounts(videoCounts);
      } else {
        setVideoStreamCounts({});
      }

      // Fetch subscriber counts for all channels
      if (channelData.length > 0) {
        const { data: subData } = await supabase
          .from('channel_subscriptions')
          .select('channel_id');
        if (subData) {
          const subCounts: Record<string, number> = {};
          subData.forEach((s: any) => { subCounts[s.channel_id] = (subCounts[s.channel_id] || 0) + 1; });
          setSubscriberCounts(subCounts);
        }
      }
    } catch (err) {
      console.error('Error fetching channels:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchStreamCounts = useCallback(async () => {
    try {
      const activeSince = new Date(Date.now() - 8 * 60 * 60 * 1000).toISOString();
      const { data: liveStreams } = await supabase
        .from('streams')
        .select('channel_id')
        .eq('status', 'live')
        .gte('start_time', activeSince)
        .not('channel_id', 'is', null);
      const liveCounts: Record<string, number> = {};
      (liveStreams || []).forEach((s: any) => { if (s.channel_id) liveCounts[s.channel_id] = (liveCounts[s.channel_id] || 0) + 1; });
      setLiveStreamCounts(liveCounts);

    } catch (err) {
      console.error('Error fetching stream counts:', err);
    }
  }, []);

  useEffect(() => { fetchChannels(); fetchStreamCounts(); }, [fetchChannels, fetchStreamCounts]);

  useEffect(() => {
    const interval = setInterval(fetchStreamCounts, 10000);
    const channel = supabase
      .channel('tv-channels-stream-counts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'streams' }, () => {
        fetchStreamCounts();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'channel_videos' }, () => {
        fetchChannels();
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'channel_videos' }, () => {
        fetchChannels();
      })
      .subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [fetchChannels, fetchStreamCounts]);

  const updateScrollButtons = useCallback(() => {
    if (carouselRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = carouselRef.current;
      setCanScrollLeft(scrollLeft > 5);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 5);
    }
  }, []);

  useEffect(() => {
    const el = carouselRef.current;
    if (el) { el.addEventListener('scroll', updateScrollButtons); updateScrollButtons(); return () => el.removeEventListener('scroll', updateScrollButtons); }
  }, [updateScrollButtons, channels]);

  const scrollCarousel = (direction: 'left' | 'right') => {
    if (carouselRef.current) carouselRef.current.scrollBy({ left: direction === 'left' ? -340 : 340, behavior: 'smooth' });
  };

  const resetForm = () => {
    setFormName(''); setFormSlug(''); setFormDescription('');
    setFormLogoUrl(''); setFormBannerUrl('');
    setFormSport('soccer'); setFormActive(true);
    setEditingChannel(null); setShowCreateModal(false);
  };

  const handleSave = async () => {
    if (!formName.trim()) { toast({ title: 'Error', description: 'Channel name is required' }); return; }
    const slug = normalizeChannelSlug(formSlug || formName);
    if (!slug) { toast({ title: 'Invalid share URL', description: 'Enter a URL name using letters and numbers.' }); return; }
    setSaving(true);
    try {
      await ensureFreshSession();
      if (editingChannel) {
        const { data, error } = await supabase.from('tv_channels').update({
          name: formName.trim(), slug, description: formDescription.trim() || null,
          logo_url: formLogoUrl.trim() || null, banner_url: formBannerUrl.trim() || null,
          sport_type: formSport, is_active: formActive, updated_at: new Date().toISOString(),
        }).eq('id', editingChannel.id).eq('user_id', user?.id || '').select('id').maybeSingle();
        if (error?.code === '23505') { toast({ title: 'Share URL already in use', description: 'Choose a different channel URL.' }); return; }
        if (error) throw error;
        if (!data) throw new Error('This channel could not be updated. Confirm that you still own it.');
        toast({ title: 'Channel Updated' });
      } else {
        if (user?.id) {
          const { data: existingUser } = await supabase
            .from('users')
            .select('id')
            .eq('id', user.id)
            .maybeSingle();

          if (!existingUser) {
            const { error: profileError } = await supabase.from('users').upsert({
              id: user.id,
              email: user.email || null,
              name: (user.user_metadata?.name as string | undefined) || user.email || 'User',
              role: 'viewer',
              subscription: 'free',
            }, { onConflict: 'id' });

            if (profileError) throw profileError;
          }
        }

        const { error } = await supabase.from('tv_channels').insert({
          name: formName.trim(), slug, description: formDescription.trim() || null,
          logo_url: formLogoUrl.trim() || null, banner_url: formBannerUrl.trim() || null,
          sport_type: formSport, is_active: formActive, viewer_count: 0, user_id: user?.id || null,
        });
        if (error) {
          if (error.code === '23505') { toast({ title: 'Slug Taken' }); setSaving(false); return; }
          throw error;
        }
        toast({ title: 'Channel Created', description: `${formName} is now live!` });
      }
      fetchChannels(); resetForm();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to save channel.' });
    } finally { setSaving(false); }
  };

  const handleDelete = async (channel: TVChannel) => {
    const { error } = await supabase.from('tv_channels').delete().eq('id', channel.id);
    if (!error) { toast({ title: 'Channel Deleted' }); fetchChannels(); }
  };

  const handleToggleActive = async (channel: TVChannel) => {
    const { error } = await supabase.from('tv_channels').update({ is_active: !channel.is_active }).eq('id', channel.id);
    if (!error) { toast({ title: channel.is_active ? 'Channel Deactivated' : 'Channel Activated' }); fetchChannels(); }
  };

  const startEdit = (channel: TVChannel) => {
    setEditingChannel(channel); setFormName(channel.name); setFormSlug(channel.slug);
    setFormDescription(channel.description || ''); setFormLogoUrl(channel.logo_url || '');
    setFormBannerUrl(channel.banner_url || ''); setFormSport(channel.sport_type);
    setFormActive(channel.is_active); setShowCreateModal(true);
  };

  const openEmbedModal = (channel: TVChannel) => { setSelectedChannel(channel); setShowEmbedModal(true); };

  const handleAssignStream = async (channel: TVChannel) => {
    if (!isStreaming || !liveStreamId) { toast({ title: 'No Active Stream' }); return; }
    try {
      await supabase.from('channel_streams').update({ is_primary: false }).eq('channel_id', channel.id);
      await supabase.from('channel_streams').insert({ channel_id: channel.id, stream_id: liveStreamId, is_primary: true });
      toast({ title: 'Stream Assigned', description: `Your live stream is now on ${channel.name}` });
    } catch { toast({ title: 'Assigned (Local)', description: `Stream linked to ${channel.name}` }); }
  };

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text).then(() => { setCopiedField(field); toast({ title: 'Copied!' }); setTimeout(() => setCopiedField(null), 2000); });
  };

  const filteredAndSortedChannels = channels
    .filter(ch => {
      const canViewChannel = ch.is_active || (isAuthenticated && ch.user_id === user?.id);
      const matchesCategory = selectedCategory === 'all'
        || (selectedCategory === 'live' ? (liveStreamCounts[ch.id] || 0) > 0 : ch.sport_type === selectedCategory);
      const matchesSearch = !searchQuery || ch.name.toLowerCase().includes(searchQuery.toLowerCase()) || ch.slug.toLowerCase().includes(searchQuery.toLowerCase()) || (ch.description || '').toLowerCase().includes(searchQuery.toLowerCase());
      return canViewChannel && matchesCategory && matchesSearch;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'viewers': return b.viewer_count - a.viewer_count;
        case 'videos': return (videoStreamCounts[b.id] || 0) - (videoStreamCounts[a.id] || 0);
        case 'subscribers': return (subscriberCounts[b.id] || 0) - (subscriberCounts[a.id] || 0);
        case 'newest': return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        default: return 0;
      }
    });

  const featuredChannels = [...channels]
    .filter(ch => ch.is_active && (liveStreamCounts[ch.id] || 0) > 0)
    .sort((a, b) => {
      const aScore = (liveStreamCounts[a.id] || 0) * 1000 + a.viewer_count + (videoStreamCounts[a.id] || 0) + (subscriberCounts[a.id] || 0) * 10;
      const bScore = (liveStreamCounts[b.id] || 0) * 1000 + b.viewer_count + (videoStreamCounts[b.id] || 0) + (subscriberCounts[b.id] || 0) * 10;
      return bScore - aScore;
    })
    .slice(0, 8);

  const getEmbedUrl = (channel: TVChannel) => `${getSiteOrigin()}/light/channel/${channel.slug}`;
  const getIframeCode = (channel: TVChannel) => `<iframe src="${getEmbedUrl(channel)}" width="100%" height="500" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen style="border: none; border-radius: 12px;"></iframe>`;
  const getWixHtmlCode = (channel: TVChannel) => `<!-- Vindi Stream Channel: ${channel.name} -->\n<div id="vindi-stream-player" style="width:100%;max-width:1200px;margin:0 auto;">\n  <iframe src="${getEmbedUrl(channel)}" width="100%" height="500" frameborder="0" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen scrolling="no" style="border:none;border-radius:12px;overflow:hidden;background:#0f172a;"></iframe>\n</div>`;

  const getCategoryForChannel = (sportType: string) => serviceCategories.find(c => c.value === sportType) || serviceCategories.find(c => c.value === 'other') || serviceCategories[0];

  return (
    <div className="min-h-screen bg-gray-950 pt-16 pb-12">
      {/* HERO */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute inset-0 bg-gradient-to-b from-gray-950/60 via-gray-950/80 to-gray-950" />
          <div className="absolute top-0 left-1/4 w-[600px] h-[300px] bg-purple-500/8 rounded-full blur-[150px]" />
          <div className="absolute bottom-0 right-1/4 w-[500px] h-[250px] bg-amber-500/8 rounded-full blur-[120px]" />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 mb-8">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-500/15 border border-purple-500/30">
                  <Tv className="w-4 h-4 text-purple-400" /><span className="text-sm font-bold text-purple-400 tracking-wide">DISCOVER</span>
                </div>
                {Object.values(liveStreamCounts).reduce((s, c) => s + c, 0) > 0 && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500/15 border border-red-500/30">
                    <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                    <span className="text-sm font-bold text-red-400">{Object.values(liveStreamCounts).reduce((s, c) => s + c, 0)} LIVE</span>
                  </div>
                )}
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white mb-2">Watch TV</h1>
              <p className="text-gray-400 max-w-xl text-base">Find a channel and watch what you love.</p>
            </div>
            {isAuthenticated && (
              <button onClick={() => { resetForm(); setShowCreateModal(true); }}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all flex-shrink-0">
                <Plus className="w-5 h-5" /> Create Channel
              </button>
            )}
          </div>

          {/* FEATURED CAROUSEL */}
          {featuredChannels.length > 0 && (
            <div className="mb-2">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500/20 to-orange-600/20 border border-amber-500/20 flex items-center justify-center"><Flame className="w-4 h-4 text-amber-400" /></div>
                  <div><h2 className="text-lg font-bold text-white">Live now</h2><p className="text-xs text-gray-500">Join a broadcast in progress</p></div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => scrollCarousel('left')} disabled={!canScrollLeft} className={`p-2 rounded-lg border transition-colors ${canScrollLeft ? 'bg-gray-800/80 border-gray-700/50 text-white hover:bg-gray-700' : 'bg-gray-900/50 border-gray-800/30 text-gray-700 cursor-not-allowed'}`}><ChevronLeft className="w-4 h-4" /></button>
                  <button onClick={() => scrollCarousel('right')} disabled={!canScrollRight} className={`p-2 rounded-lg border transition-colors ${canScrollRight ? 'bg-gray-800/80 border-gray-700/50 text-white hover:bg-gray-700' : 'bg-gray-900/50 border-gray-800/30 text-gray-700 cursor-not-allowed'}`}><ChevronRight className="w-4 h-4" /></button>
                </div>
              </div>
              <div ref={carouselRef} className="flex gap-4 overflow-x-auto scrollbar-hide pb-2 snap-x snap-mandatory" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                {featuredChannels.map((channel) => {
                  const cat = getCategoryForChannel(channel.sport_type);
                  const liveCount = liveStreamCounts[channel.id] || 0;
                  const videoCount = videoStreamCounts[channel.id] || 0;
                  const subCount = subscriberCounts[channel.id] || 0;
                  return (
                    <div key={channel.id} onClick={() => { setActiveChannelId(channel.id); setActiveChannelSlug(channel.slug); setCurrentView('channel-viewer'); }}
                      className="flex-shrink-0 w-[300px] sm:w-[320px] snap-start cursor-pointer group">
                      <div className="relative rounded-2xl overflow-hidden border border-gray-800/50 bg-gray-900/80 hover:border-purple-500/40 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-purple-500/10">
                        <div className="relative h-36 bg-gradient-to-br from-purple-600/30 via-indigo-600/20 to-blue-600/30 overflow-hidden">
                          {channel.banner_url ? (<img src={channel.banner_url} alt="" className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />) : (<div className="absolute inset-0"><div className={`absolute inset-0 bg-gradient-to-br ${cat.gradient} opacity-20`} /></div>)}
                          <div className="absolute inset-0 bg-gradient-to-t from-gray-900 via-transparent to-transparent" />
                          {liveCount > 0 && (<div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/90 backdrop-blur-sm"><span className="w-2 h-2 bg-white rounded-full animate-pulse" /><span className="text-[11px] font-bold text-white">{liveCount} LIVE</span></div>)}
                          <div className="absolute bottom-3 left-4">
                            {channel.logo_url ? (<img src={channel.logo_url} alt={channel.name} className="w-12 h-12 rounded-xl object-contain bg-black/40 backdrop-blur-sm border border-white/10 p-0.5" />) : (<div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${cat.gradient} flex items-center justify-center border border-white/10`}><Tv className="w-5 h-5 text-white" /></div>)}
                          </div>
                        </div>
                        <div className="p-4">
                          <h3 className="text-base font-bold text-white truncate mb-1 group-hover:text-purple-300 transition-colors">{channel.name}</h3>
                          {channel.description && <p className="text-xs text-gray-500 line-clamp-1 mb-3">{channel.description}</p>}
                          <div className="flex items-center gap-4 text-xs text-gray-500">
                            <span className="flex items-center gap-1"><Bell className="w-3.5 h-3.5" /> {subCount.toLocaleString()}</span>
                            <span className="flex items-center gap-1"><Play className="w-3.5 h-3.5" /> {videoCount} videos</span>
                            {liveCount > 0 && <span className="flex items-center gap-1 text-red-400"><Radio className="w-3.5 h-3.5" /> Live</span>}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* CATEGORY FILTERS */}
        <div className="mb-6 -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto scrollbar-hide" style={{ scrollbarWidth: 'none' }}>
          <div className="flex w-max gap-2">
            {[{ value: 'all', label: 'All' }, { value: 'live', label: 'Live now' }, ...serviceCategories.filter(category => category.value !== 'all').map(category => ({ value: category.value, label: category.label }))].map(category => {
              const isSelected = selectedCategory === category.value;
              return (
                <button key={category.value} onClick={() => setSelectedCategory(category.value)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${isSelected ? 'bg-white text-gray-950' : 'bg-gray-900 text-gray-300 hover:bg-gray-800'}`}>
                  {category.label}
                  {category.value === 'live' && Object.values(liveStreamCounts).reduce((sum, count) => sum + count, 0) > 0 && (
                    <span className="ml-2 inline-block h-2 w-2 rounded-full bg-red-500 align-middle" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* SEARCH & SORT */}
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search channels..."
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-gray-900 border border-gray-800 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-purple-500/50 transition-colors" />
          </div>
          <label className="flex items-center gap-2 rounded-xl bg-gray-900 border border-gray-800 px-3 text-sm text-gray-400">
            <span className="sr-only">Sort channels</span>
            <select value={sortBy} onChange={event => setSortBy(event.target.value as SortOption)} className="bg-transparent py-3 text-gray-200 focus:outline-none">
              <option value="viewers">Popular</option>
              <option value="newest">Newest</option>
              <option value="videos">Most videos</option>
              <option value="subscribers">Most followed</option>
            </select>
          </label>
        </div>

        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-gray-500">{filteredAndSortedChannels.length} {filteredAndSortedChannels.length === 1 ? 'channel' : 'channels'}
          {selectedCategory !== 'all' && <span> in <span className="text-white font-medium">{selectedCategory === 'live' ? 'Live now' : serviceCategories.find(c => c.value === selectedCategory)?.label}</span></span>}
          </p>
          {(selectedCategory !== 'all' || searchQuery) && (
            <button onClick={() => { setSelectedCategory('all'); setSearchQuery(''); }} className="text-xs text-purple-400 hover:text-purple-300 transition-colors font-medium">Clear Filters</button>
          )}
        </div>

        {loading && <div className="flex items-center justify-center py-24"><Loader2 className="w-10 h-10 text-purple-400 animate-spin" /></div>}

        {!loading && filteredAndSortedChannels.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-20 h-20 rounded-2xl bg-gray-800/50 flex items-center justify-center mb-6"><Tv className="w-10 h-10 text-gray-600" /></div>
            <h3 className="text-xl font-bold text-white mb-2">{channels.length === 0 ? 'No Channels Yet' : 'No Matching Channels'}</h3>
            <p className="text-gray-400 max-w-md mb-6">{channels.length === 0 ? 'Channels will appear here as soon as they are available.' : 'Try another category or search term.'}</p>
          </div>
        )}

        {/* CHANNEL GRID */}
        {!loading && filteredAndSortedChannels.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-8">
            {filteredAndSortedChannels.map((channel) => {
              const cat = getCategoryForChannel(channel.sport_type);
              const liveCount = liveStreamCounts[channel.id] || 0;
              const videoCount = videoStreamCounts[channel.id] || 0;
              const subCount = subscriberCounts[channel.id] || 0;
              const isOwner = isAuthenticated && user?.id && channel.user_id === user.id;
              return (
                <div key={channel.id} className={`group overflow-hidden rounded-xl transition-colors ${channel.is_active ? 'bg-gray-900/30 hover:bg-gray-900/70' : 'bg-gray-900/20 opacity-60'}`}>
                  <div className="relative aspect-video bg-gradient-to-br from-purple-600/30 via-indigo-600/20 to-blue-600/30 flex items-center justify-center overflow-hidden cursor-pointer rounded-xl"
                    onClick={() => { setActiveChannelId(channel.id); setActiveChannelSlug(channel.slug); setCurrentView('channel-viewer'); }}>
                    {channel.banner_url ? (<img src={channel.banner_url} alt="" className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />) : (<div className={`absolute inset-0 bg-gradient-to-br ${cat.gradient} opacity-40`} />)}
                    <div className="absolute inset-0 bg-gradient-to-t from-gray-950/60 via-transparent to-transparent" />
                    <div className="relative z-10">
                      {channel.logo_url ? (<img src={channel.logo_url} alt={channel.name} className="w-16 h-16 rounded-xl object-contain bg-black/30 backdrop-blur-sm border border-white/10 p-1" />) : (<div className={`w-16 h-16 rounded-xl bg-gradient-to-br ${cat.gradient} flex items-center justify-center border border-white/10`}><Tv className="w-7 h-7 text-white" /></div>)}
                    </div>
                    <div className="absolute top-3 right-3 flex items-center gap-2">
                      {liveCount > 0 && (<span className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold bg-red-500/90 text-white backdrop-blur-sm"><span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />{liveCount} LIVE</span>)}
                    </div>
                    <div className="absolute bottom-3 left-3 flex items-center gap-2">
                      <span title={`${videoCount} videos`} className="flex items-center gap-1 rounded-md bg-black/75 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                        <Play className="h-3 w-3" />{videoCount} videos
                      </span>
                      <span title={`${subCount.toLocaleString()} subscribers`} className="flex items-center gap-1 rounded-md bg-black/75 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                        <Users className="h-3 w-3" />{subCount.toLocaleString()} subscribers
                      </span>
                    </div>
                  </div>
                  <button onClick={() => { setActiveChannelId(channel.id); setActiveChannelSlug(channel.slug); setCurrentView('channel-viewer'); }}
                    className="flex w-full items-start gap-3 px-2 py-3 text-left">
                    {channel.logo_url
                      ? <img src={channel.logo_url} alt="" className="h-10 w-10 shrink-0 rounded-full bg-gray-800 object-cover" />
                      : <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${cat.gradient}`}><Tv className="h-5 w-5 text-white" /></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-white">{channel.name}</span>
                      {channel.description && <span className="mt-1 block line-clamp-2 text-xs text-gray-400">{channel.description}</span>}
                      <span className="mt-1 block text-xs text-gray-500">{cat.label}</span>
                    </span>
                    <span className={`mt-0.5 shrink-0 rounded-lg bg-gradient-to-r ${cat.gradient} px-3 py-1.5 text-xs font-semibold text-white`}>Watch</span>
                  </button>
                  <div className="px-2 pb-3">
                    {isOwner && (
                      <>
                        <div className="grid grid-cols-2 gap-2 mb-3">
                          <button onClick={() => openEmbedModal(channel)} className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-purple-500/10 text-purple-400 text-xs font-semibold border border-purple-500/20 hover:bg-purple-500/20 transition-colors"><Code className="w-3.5 h-3.5" /> Embed</button>
                          <button onClick={() => handleAssignStream(channel)} disabled={!isStreaming}
                            className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${isStreaming ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20 hover:bg-cyan-500/20' : 'bg-gray-800/50 text-gray-500 border-gray-700/50 cursor-not-allowed'}`}>
                            <Radio className="w-3.5 h-3.5" /> Send Stream
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => startEdit(channel)} className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:bg-gray-700 transition-colors"><Edit3 className="w-3 h-3" /> Edit</button>
                          <button onClick={() => handleToggleActive(channel)} className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:bg-gray-700 transition-colors">{channel.is_active ? 'Deactivate' : 'Activate'}</button>
                          <button onClick={() => handleDelete(channel)} className="flex items-center justify-center px-3 py-2 rounded-lg bg-red-500/10 text-red-400 text-xs font-medium hover:bg-red-500/20 transition-colors border border-red-500/20"><Trash2 className="w-3 h-3" /></button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* STATS */}
        {isAuthenticated && channels.some(channel => channel.user_id === user?.id) && <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-10 mb-8">
          {[
            { label: 'Total Channels', value: channels.length, icon: <Tv className="w-5 h-5" />, color: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/20' },
            { label: 'Total Subscribers', value: Object.values(subscriberCounts).reduce((s, c) => s + c, 0).toLocaleString(), icon: <Bell className="w-5 h-5" />, color: 'text-cyan-400', bg: 'bg-cyan-500/10', border: 'border-cyan-500/20' },
            { label: 'Total Viewers', value: channels.reduce((s, c) => s + c.viewer_count, 0).toLocaleString(), icon: <Users className="w-5 h-5" />, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
            { label: 'Live Now', value: Object.values(liveStreamCounts).reduce((s, c) => s + c, 0), icon: <Flame className="w-5 h-5" />, color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/20' },
          ].map((stat, i) => (
            <div key={i} className={`p-4 rounded-2xl ${stat.bg} border ${stat.border}`}>
              <div className={`mb-2 ${stat.color}`}>{stat.icon}</div>
              <div className="text-2xl font-bold text-white">{stat.value}</div>
              <div className="text-xs text-gray-500 mt-1">{stat.label}</div>
            </div>
          ))}
        </div>}
      </div>

      {/* CREATE/EDIT MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-lg w-full shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50">
              <h3 className="text-lg font-bold text-white">{editingChannel ? 'Edit Channel' : 'Create TV Channel'}</h3>
              <button onClick={resetForm} className="p-2 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Channel Name <span className="text-red-400">*</span></label>
                <input type="text" value={formName} onChange={(e) => { setFormName(e.target.value); if (!editingChannel) setFormSlug(normalizeChannelSlug(e.target.value)); }}
                  placeholder="e.g. MOC Prophetic Channel" className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Shareable Channel URL</label>
                <div className="flex items-center gap-2"><span className="break-all text-xs text-gray-500">{getSiteOrigin()}/channels/</span>
                  <input type="text" maxLength={80} value={formSlug} onChange={(e) => setFormSlug(normalizeChannelSlug(e.target.value))} placeholder="moc-prophetic-channel"
                    className="min-w-0 flex-1 px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm font-mono focus:outline-none focus:border-purple-500" />
                </div>
                <p className="mt-1 text-xs text-gray-500">Changing this updates the public link; previous links will stop working.</p>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Description</label>
                <textarea value={formDescription} onChange={(e) => setFormDescription(e.target.value)} placeholder="Describe your channel..." rows={2}
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500 resize-none" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Sport Type</label>
                <div className="flex flex-wrap gap-2">
                  {serviceOptions.map(svc => (
                    <button key={svc.value} onClick={() => setFormSport(svc.value)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${formSport === svc.value ? `${svc.bgGlow} ${svc.textColor} border ${svc.borderColor}` : 'bg-gray-800/60 text-gray-400 border border-gray-700/50 hover:text-white'}`}>{svc.label}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Logo URL (optional)</label>
                <input type="text" value={formLogoUrl} onChange={(e) => setFormLogoUrl(e.target.value)} placeholder="https://example.com/logo.png"
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500" />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">Banner URL (optional)</label>
                <input type="text" value={formBannerUrl} onChange={(e) => setFormBannerUrl(e.target.value)} placeholder="https://example.com/banner.jpg"
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500" />
              </div>
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={formActive} onChange={(e) => setFormActive(e.target.checked)} className="accent-purple-500 w-4 h-4" />
                <span className="text-sm text-gray-300">Channel is active</span>
              </label>
            </div>
            <div className="flex gap-3 px-6 py-4 border-t border-gray-800/50">
              <button onClick={resetForm} className="flex-1 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">Cancel</button>
              <button onClick={handleSave} disabled={saving}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all disabled:opacity-50">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}{editingChannel ? 'Update Channel' : 'Create Channel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EMBED MODAL */}
      {showEmbedModal && selectedChannel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-2xl w-full shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50">
              <h3 className="text-lg font-bold text-white">Embed {selectedChannel.name}</h3>
              <button onClick={() => setShowEmbedModal(false)} className="p-2 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-semibold text-white flex items-center gap-2"><Link2 className="w-4 h-4 text-cyan-400" /> Direct Link</h4>
                  <button onClick={() => copyToClipboard(getEmbedUrl(selectedChannel), 'direct')} className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-gray-800 text-gray-300 text-xs hover:bg-gray-700 transition-colors">
                    {copiedField === 'direct' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}{copiedField === 'direct' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <div className="p-3 rounded-xl bg-gray-800/50 border border-gray-700/50"><code className="text-xs text-cyan-400 font-mono break-all">{getEmbedUrl(selectedChannel)}</code></div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-semibold text-white flex items-center gap-2"><Code className="w-4 h-4 text-blue-400" /> Standard iFrame</h4>
                  <button onClick={() => copyToClipboard(getIframeCode(selectedChannel), 'iframe')} className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-gray-800 text-gray-300 text-xs hover:bg-gray-700 transition-colors">
                    {copiedField === 'iframe' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}{copiedField === 'iframe' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-gray-800/50 border border-gray-700/50 overflow-x-auto"><code className="text-xs text-blue-300 font-mono whitespace-pre">{getIframeCode(selectedChannel)}</code></pre>
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-semibold text-white flex items-center gap-2"><Globe className="w-4 h-4 text-purple-400" /> Wix HTML Embed</h4>
                  <button onClick={() => copyToClipboard(getWixHtmlCode(selectedChannel), 'wix-html')} className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-gray-800 text-gray-300 text-xs hover:bg-gray-700 transition-colors">
                    {copiedField === 'wix-html' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}{copiedField === 'wix-html' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-gray-800/50 border border-gray-700/50 overflow-x-auto"><code className="text-xs text-purple-300 font-mono whitespace-pre">{getWixHtmlCode(selectedChannel)}</code></pre>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-800/50">
              <button onClick={() => setShowEmbedModal(false)} className="w-full px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TVChannels;
