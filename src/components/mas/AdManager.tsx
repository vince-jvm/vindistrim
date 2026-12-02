import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { toast } from '@/components/ui/use-toast';
import { uploadLocalFileToBucket, STORAGE_BUCKETS } from '@/lib/storage-buckets';
import {
  Megaphone, Plus, X, Loader2, Eye, MousePointer,
  Calendar, Clock, Edit3, Trash2, BarChart3,
  Image, Link, Monitor, Play, Pause, Tv,
  Layers, ArrowLeft, ToggleLeft, ToggleRight,
  ShrinkIcon, PanelBottom, MonitorPlay, Timer,
  ChevronDown, Search, Filter, Copy, ExternalLink,
  AlertCircle, CheckCircle, Settings2
} from 'lucide-react';

interface AdListing {
  id: string;
  advertiser_name: string;
  advertiser_email: string;
  ad_title: string;
  ad_description: string;
  ad_image_url: string;
  ad_link: string;
  placement: string;
  price_per_day: number;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  impressions: number;
  clicks: number;
  status: string;
  created_at: string;
  channel_id: string | null;
  display_mode: string;
  duration_seconds: number;
  schedule_type: string;
  schedule_times: any;
  home_queue_position: number | null;
  home_interval_seconds: number | null;
  user_id: string | null;
}

interface TVChannel {
  id: string;
  name: string;
  slug: string;
  logo_url: string;
  user_id: string;
}

const DISPLAY_MODES = [
  { value: 'overlay', label: 'Overlay Banner', icon: Layers, desc: 'Semi-transparent banner over the video', color: 'from-cyan-500 to-blue-600' },
  { value: 'squeeze-back', label: 'Squeeze Back', icon: MonitorPlay, desc: 'Shrinks video to make room for the ad', color: 'from-purple-500 to-indigo-600' },
  { value: 'bottom-screen', label: 'Bottom Screen', icon: PanelBottom, desc: 'Lower-third banner at the bottom', color: 'from-amber-500 to-orange-600' },
  { value: 'home-popup', label: 'Home Popup', icon: Monitor, desc: 'Right-side popup on the home page with countdown', color: 'from-rose-500 to-orange-600' },
];

const SCHEDULE_TYPES = [
  { value: 'always', label: 'Always Active', desc: 'Show whenever stream is live' },
  { value: 'interval', label: 'Interval', desc: 'Show at regular intervals' },
  { value: 'scheduled', label: 'Scheduled', desc: 'Show at specific times' },
  { value: 'manual', label: 'Manual', desc: 'Trigger manually during stream' },
];

const AdManager: React.FC = () => {
  const { isAuthenticated, user, profile } = useAuth();
  const { setShowAuthModal, setCurrentView } = useAppContext();
  const [ads, setAds] = useState<AdListing[]>([]);
  const [channels, setChannels] = useState<TVChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingAd, setEditingAd] = useState<AdListing | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [filterChannel, setFilterChannel] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewMode, setPreviewMode] = useState<string | null>(null);

  // Form state
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formImage, setFormImage] = useState('');
  const [formLink, setFormLink] = useState('');
  const [formChannelId, setFormChannelId] = useState('');
  const [formDisplayMode, setFormDisplayMode] = useState('overlay');
  const [formDuration, setFormDuration] = useState(15);
  const [formScheduleType, setFormScheduleType] = useState('always');
  const [formIntervalMinutes, setFormIntervalMinutes] = useState(10);
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formAdvertiserName, setFormAdvertiserName] = useState('');
  const [formHomeQueuePosition, setFormHomeQueuePosition] = useState(1);

  // Fetch user's channels
  const fetchChannels = useCallback(async () => {
    if (!user?.id) return;
    try {
      const { data } = await supabase
        .from('tv_channels')
        .select('id, name, slug, logo_url, user_id')
        .eq('user_id', user.id)
        .order('name');
      setChannels(data || []);
      if (data && data.length > 0 && !formChannelId) {
        setFormChannelId(data[0].id);
      }
    } catch (err) {
      console.error('Error fetching channels:', err);
    }
  }, [user?.id]);

  // Fetch ads for user's channels only
  const fetchAds = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('ad_listings')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAds(data || []);
    } catch (err: any) {
      console.error('Error fetching ads:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (isAuthenticated && user?.id) {
      fetchChannels();
      fetchAds();
    }
  }, [isAuthenticated, user?.id, fetchChannels, fetchAds]);

  const resetForm = () => {
    setFormTitle(''); setFormDesc(''); setFormImage(''); setFormLink('');
    setFormDisplayMode('overlay'); setFormDuration(15); setFormScheduleType('always');
    setFormIntervalMinutes(10); setFormStartDate(''); setFormEndDate('');
    setFormAdvertiserName(''); setEditingAd(null);
    setFormHomeQueuePosition(1);
    if (channels.length > 0) setFormChannelId(channels[0].id);
  };

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const uploadAdImage = async (file: File): Promise<string> => {
    const result = await uploadLocalFileToBucket(file, {
      bucketName: STORAGE_BUCKETS.adImage,
      userId: user?.id,
      folder: 'ad-image',
      contentType: file.type || 'image/jpeg',
    });
    return result.publicUrl;
  };

  const handleAdImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid file', description: 'Please select an image file.', variant: 'destructive' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: 'File too large', description: 'Image must be under 10MB.', variant: 'destructive' });
      return;
    }
    setImageFile(file);
  };

  const handleEdit = (ad: AdListing) => {
    setEditingAd(ad);
    setFormTitle(ad.ad_title);
    setFormDesc(ad.ad_description || '');
    setFormImage(ad.ad_image_url || '');
    setFormLink(ad.ad_link || '');
    setFormChannelId(ad.channel_id || '');
    setFormDisplayMode(ad.display_mode || 'overlay');
    setFormDuration(ad.duration_seconds || 15);
    setFormScheduleType(ad.schedule_type || 'always');
    setFormIntervalMinutes(ad.schedule_times?.interval_minutes || 10);
    setFormStartDate(ad.start_date || '');
    setFormEndDate(ad.end_date || '');
    setFormAdvertiserName(ad.advertiser_name || '');
    setShowForm(true);
    setFormHomeQueuePosition(ad.schedule_times?.home_queue_position || 1);
    setImageFile(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !user?.id) { setShowAuthModal(true); return; }
    if (!formTitle.trim()) {
      toast({ title: 'Required', description: 'Ad title is required.' });
      return;
    }
    if (formDisplayMode !== 'home-popup' && !formChannelId) {
      toast({ title: 'Required', description: 'Please select a channel for this ad.' });
      return;
    }

    setSubmitting(true);
    try {
      let imageUrl = formImage.trim();
      if (imageFile) {
        setUploadingImage(true);
        const uploadedImageUrl = await uploadAdImage(imageFile);
        setFormImage(uploadedImageUrl);
        imageUrl = uploadedImageUrl;
      }
      const scheduleData: any = {};
      if (formScheduleType === 'interval') {
        scheduleData.interval_minutes = formIntervalMinutes;
      }
      if (formDisplayMode === 'home-popup') {
        scheduleData.home_queue_position = Math.max(1, formHomeQueuePosition || 1);
      }

      const payload: Record<string, any> = {
        advertiser_name: formAdvertiserName.trim() || profile?.name || 'Channel Admin',
        ad_title: formTitle.trim(),
        ad_description: formDesc.trim() || null,
        ad_image_url: imageUrl || null,
        ad_link: formLink.trim() || null,
        placement: formDisplayMode === 'home-popup' ? 'home-popup' : formDisplayMode,
        channel_id: formDisplayMode === 'home-popup' ? null : formChannelId,
        display_mode: formDisplayMode,
        duration_seconds: formDuration,
        schedule_type: formScheduleType,
        schedule_times: Object.keys(scheduleData).length > 0 ? scheduleData : null,
        home_queue_position: formDisplayMode === 'home-popup' ? Math.max(1, formHomeQueuePosition || 1) : null,
        home_interval_seconds: formDisplayMode === 'home-popup' ? 60 : null,
        start_date: formStartDate || null,
        end_date: formEndDate || null,
        user_id: user.id,
        price_per_day: 0,
        status: editingAd ? editingAd.status : 'active',
        is_active: editingAd ? editingAd.is_active : true,
      };

      // Only include advertiser_email if we have one
      if (profile?.email) {
        payload.advertiser_email = profile.email;
      }

      if (editingAd) {
        const { error } = await supabase.from('ad_listings').update(payload).eq('id', editingAd.id);
        if (error) throw error;
        toast({ title: 'Ad Updated', description: 'Your ad has been updated successfully.' });
      } else {
        const { error } = await supabase.from('ad_listings').insert(payload);
        if (error) {
          console.error('Ad insert error:', error);
          throw error;
        }
        toast({ title: 'Ad Created', description: 'Your ad is now active and will display on the selected channel.' });
      }

      setImageFile(null);
      if (imageInputRef.current) imageInputRef.current.value = '';

      setShowForm(false);
      resetForm();
      fetchAds();
    } catch (err: any) {
      console.error('Ad submit error:', err);
      toast({ title: 'Error', description: err.message || 'Failed to save ad. Please try again.', variant: 'destructive' });
    } finally {
      setSubmitting(false);
      setUploadingImage(false);
    }
  };


  const toggleAdActive = async (ad: AdListing) => {
    try {
      const { error } = await supabase.from('ad_listings').update({
        is_active: !ad.is_active,
        status: !ad.is_active ? 'active' : 'paused',
      }).eq('id', ad.id);
      if (error) throw error;
      toast({ title: ad.is_active ? 'Ad Paused' : 'Ad Activated', description: `"${ad.ad_title}" is now ${ad.is_active ? 'paused' : 'active'}.` });
      fetchAds();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const deleteAd = async (ad: AdListing) => {
    if (!confirm(`Delete "${ad.ad_title}"? This cannot be undone.`)) return;
    try {
      const { error } = await supabase.from('ad_listings').delete().eq('id', ad.id);
      if (error) throw error;
      toast({ title: 'Ad Deleted' });
      fetchAds();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const getChannelName = (channelId: string | null) => {
    if (!channelId) return 'No Channel';
    return channels.find(c => c.id === channelId)?.name || 'Unknown Channel';
  };

  const getDisplayModeConfig = (mode: string) => DISPLAY_MODES.find(d => d.value === mode) || DISPLAY_MODES[0];

  const filteredAds = ads.filter(ad => {
    if (filterChannel !== 'all' && ad.channel_id !== filterChannel) return false;
    if (filterStatus === 'active' && !ad.is_active) return false;
    if (filterStatus === 'paused' && ad.is_active) return false;
    if (searchQuery && !ad.ad_title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const stats = {
    total: ads.length,
    active: ads.filter(a => a.is_active).length,
    paused: ads.filter(a => !a.is_active).length,
    totalImpressions: ads.reduce((sum, a) => sum + (a.impressions || 0), 0),
    totalClicks: ads.reduce((sum, a) => sum + (a.clicks || 0), 0),
    ctr: ads.reduce((sum, a) => sum + (a.impressions || 0), 0) > 0
      ? ((ads.reduce((sum, a) => sum + (a.clicks || 0), 0) / ads.reduce((sum, a) => sum + (a.impressions || 0), 0)) * 100).toFixed(2)
      : '0.00',
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-12 flex items-center justify-center">
        <div className="text-center">
          <Megaphone className="w-16 h-16 text-gray-700 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-white mb-2">Sign In Required</h2>
          <p className="text-gray-400 mb-6">Please sign in to manage your channel ads.</p>
          <button onClick={() => setShowAuthModal(true)} className="px-6 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 text-white font-semibold">
            Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      {/* Header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-orange-900/30 via-gray-950 to-amber-900/20 border-b border-orange-500/10">
        <div className="absolute inset-0">
          <div className="absolute top-0 right-1/4 w-[500px] h-[300px] bg-orange-500/8 rounded-full blur-[120px]" />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
          <div className="flex items-center gap-3 mb-6">
            <button onClick={() => setCurrentView('dashboard')} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors group">
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Back to Dashboard
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-lg shadow-orange-500/25">
                <Megaphone className="w-7 h-7 text-white" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white">Channel Ad Manager</h1>
                <p className="text-gray-400 text-sm mt-1">Create, schedule, and manage ads for your TV channels</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setCurrentView('ad-analytics')}
                className="flex items-center gap-2 px-5 py-3 rounded-xl bg-gray-800 border border-gray-700 text-gray-300 font-medium hover:bg-gray-700 hover:text-white transition-colors"
              >
                <BarChart3 className="w-5 h-5" /> Analytics
              </button>
              <button
                onClick={() => {
                  if (channels.length === 0) {
                    toast({ title: 'No Channels', description: 'Create a TV channel first to add ads.', variant: 'destructive' });
                    return;
                  }
                  resetForm();
                  setShowForm(true);
                }}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 text-white font-semibold hover:shadow-lg hover:shadow-orange-500/25 transition-all"
              >
                <Plus className="w-5 h-5" /> Create Ad
              </button>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-8">
            {[
              { label: 'Total Ads', value: stats.total, icon: Megaphone, color: 'text-orange-400' },
              { label: 'Active', value: stats.active, icon: Play, color: 'text-emerald-400' },
              { label: 'Paused', value: stats.paused, icon: Pause, color: 'text-gray-400' },
              { label: 'Impressions', value: stats.totalImpressions.toLocaleString(), icon: Eye, color: 'text-cyan-400' },
              { label: 'CTR', value: `${stats.ctr}%`, icon: MousePointer, color: 'text-purple-400' },
            ].map((s) => (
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


      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        {/* No channels warning */}
        {channels.length === 0 && !loading && (
          <div className="mb-8 p-6 rounded-2xl bg-amber-500/5 border border-amber-500/20">
            <div className="flex items-start gap-4">
              <AlertCircle className="w-6 h-6 text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="text-lg font-semibold text-white mb-1">No TV Channels Found</h3>
                <p className="text-sm text-gray-400 mb-4">You need to create a TV channel before you can create ads. Ads are channel-specific and will only appear on the channel you assign them to.</p>
                <button onClick={() => setCurrentView('channels')} className="px-4 py-2 rounded-lg bg-amber-500/15 text-amber-400 text-sm font-medium border border-amber-500/30 hover:bg-amber-500/25 transition-colors">
                  Go to TV Channels
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search ads..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-900/60 border border-gray-800/50 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-orange-500/50" />
          </div>
          <select value={filterChannel} onChange={e => setFilterChannel(e.target.value)}
            className="px-4 py-2.5 rounded-xl bg-gray-900/60 border border-gray-800/50 text-white text-sm focus:outline-none focus:border-orange-500/50 [color-scheme:dark]">
            <option value="all">All Channels</option>
            {channels.map(ch => <option key={ch.id} value={ch.id}>{ch.name}</option>)}
          </select>
          <div className="flex rounded-xl bg-gray-900/60 border border-gray-800/50 p-0.5">
            {['all', 'active', 'paused'].map(s => (
              <button key={s} onClick={() => setFilterStatus(s)}
                className={`px-4 py-2 rounded-lg text-xs font-medium transition-all ${filterStatus === s ? 'bg-orange-500/20 text-orange-300' : 'text-gray-400 hover:text-white'}`}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Display Mode Info Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {DISPLAY_MODES.map((mode) => (
            <div key={mode.value} className="p-4 rounded-xl bg-gray-900/40 border border-gray-800/30 hover:border-gray-700/50 transition-all">
              <div className="flex items-center gap-3 mb-2">
                <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${mode.color} flex items-center justify-center`}>
                  <mode.icon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">{mode.label}</h4>
                  <p className="text-[11px] text-gray-500">{mode.desc}</p>
                </div>
              </div>
              {/* Mini preview */}
              <div className="mt-3 relative rounded-lg bg-gray-800/50 aspect-video overflow-hidden border border-gray-700/30">
                <div className="absolute inset-0 bg-gradient-to-br from-gray-700 to-gray-800 flex items-center justify-center">
                  <Monitor className="w-6 h-6 text-gray-600" />
                </div>
                {mode.value === 'overlay' && (
                  <div className="absolute inset-x-0 top-1/3 mx-2 p-1.5 rounded bg-black/60 backdrop-blur-sm">
                    <div className="h-1.5 w-16 bg-orange-400/60 rounded-full" />
                    <div className="h-1 w-10 bg-gray-400/40 rounded-full mt-1" />
                  </div>
                )}
                {mode.value === 'squeeze-back' && (
                  <div className="absolute inset-0 flex">
                    <div className="w-2/3 bg-gray-700/50 flex items-center justify-center border-r border-gray-600/30">
                      <Monitor className="w-4 h-4 text-gray-500" />
                    </div>
                    <div className="w-1/3 bg-orange-500/10 flex items-center justify-center">
                      <div className="w-6 h-6 rounded bg-orange-400/30" />
                    </div>
                  </div>
                )}
                {mode.value === 'bottom-screen' && (
                  <>
                    <div className="absolute bottom-0 inset-x-0 h-1/4 bg-black/70 backdrop-blur-sm flex items-center px-2 gap-2">
                      <div className="w-5 h-5 rounded bg-orange-400/40" />
                      <div>
                        <div className="h-1 w-12 bg-white/40 rounded-full" />
                        <div className="h-0.5 w-8 bg-gray-400/30 rounded-full mt-0.5" />
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Ads List */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-orange-400 animate-spin" />
          </div>
        ) : filteredAds.length === 0 ? (
          <div className="text-center py-20">
            <Megaphone className="w-16 h-16 text-gray-700 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-400 mb-2">
              {ads.length === 0 ? 'No Ads Created Yet' : 'No Matching Ads'}
            </h3>
            <p className="text-gray-500 mb-6 max-w-md mx-auto">
              {ads.length === 0
                ? 'Create your first ad to display on your TV channel streams. Choose from overlay, squeeze-back, or bottom-screen display modes.'
                : 'Try adjusting your filters to find ads.'}
            </p>
            {ads.length === 0 && channels.length > 0 && (
              <button onClick={() => { resetForm(); setShowForm(true); }}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 text-white font-semibold">
                Create Your First Ad
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredAds.map((ad) => {
              const modeConfig = getDisplayModeConfig(ad.display_mode);
              const ctr = (ad.impressions || 0) > 0 ? ((ad.clicks || 0) / ad.impressions * 100).toFixed(1) : '0.0';
              return (
                <div key={ad.id} className={`rounded-2xl border transition-all overflow-hidden ${ad.is_active ? 'bg-gray-900/60 border-gray-800/50 hover:border-orange-500/30' : 'bg-gray-900/30 border-gray-800/30 opacity-70'}`}>
                  <div className="flex flex-col lg:flex-row">
                    {/* Ad Image */}
                    {ad.ad_image_url && (
                      <div className="lg:w-48 h-32 lg:h-auto flex-shrink-0 bg-gray-800/40 overflow-hidden">
                        <img src={ad.ad_image_url} alt={ad.ad_title} className="w-full h-full object-cover" />
                      </div>
                    )}

                    {/* Ad Content */}
                    <div className="flex-1 p-5">
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <h3 className="text-lg font-bold text-white truncate">{ad.ad_title}</h3>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${ad.is_active ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-gray-500/15 text-gray-400 border border-gray-500/25'}`}>
                              {ad.is_active ? 'Active' : 'Paused'}
                            </span>
                          </div>
                          {ad.ad_description && <p className="text-sm text-gray-400 line-clamp-1">{ad.ad_description}</p>}
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <button onClick={() => toggleAdActive(ad)} title={ad.is_active ? 'Pause Ad' : 'Activate Ad'}
                            className={`p-2 rounded-lg transition-colors ${ad.is_active ? 'text-emerald-400 hover:bg-emerald-500/10' : 'text-gray-500 hover:bg-gray-700/50'}`}>
                            {ad.is_active ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
                          </button>
                          <button onClick={() => handleEdit(ad)} className="p-2 rounded-lg text-gray-400 hover:text-amber-400 hover:bg-amber-500/10 transition-colors">
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button onClick={() => deleteAd(ad)} className="p-2 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Meta Row */}
                      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                        <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-800/50">
                          <Tv className="w-3.5 h-3.5 text-cyan-400" />
                          <span className="text-gray-300 font-medium">{ad.display_mode === 'home-popup' ? 'Home Screen' : getChannelName(ad.channel_id)}</span>
                        </span>
                        <span className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r ${modeConfig.color} bg-opacity-10`}
                          style={{ background: `linear-gradient(135deg, rgba(255,255,255,0.05), rgba(255,255,255,0.02))` }}>
                          <modeConfig.icon className="w-3.5 h-3.5 text-orange-400" />
                          <span className="text-gray-300 font-medium">{modeConfig.label}</span>
                        </span>
                        <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-800/50">
                          <Timer className="w-3.5 h-3.5 text-purple-400" />
                          <span className="text-gray-300">{ad.duration_seconds || 15}s</span>
                        </span>
                        <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-800/50">
                          <Clock className="w-3.5 h-3.5 text-amber-400" />
                          <span className="text-gray-300 capitalize">{ad.schedule_type || 'always'}</span>
                        </span>
                        {ad.start_date && (
                          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-800/50">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{new Date(ad.start_date).toLocaleDateString()} - {ad.end_date ? new Date(ad.end_date).toLocaleDateString() : 'Ongoing'}</span>
                          </span>
                        )}
                      </div>

                      {/* Stats Row */}
                      <div className="flex items-center gap-6 mt-3 pt-3 border-t border-gray-800/30">
                        <div className="flex items-center gap-1.5">
                          <Eye className="w-3.5 h-3.5 text-cyan-400" />
                          <span className="text-sm font-semibold text-white">{(ad.impressions || 0).toLocaleString()}</span>
                          <span className="text-xs text-gray-500">impressions</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MousePointer className="w-3.5 h-3.5 text-purple-400" />
                          <span className="text-sm font-semibold text-white">{(ad.clicks || 0).toLocaleString()}</span>
                          <span className="text-xs text-gray-500">clicks</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <BarChart3 className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-sm font-semibold text-white">{ctr}%</span>
                          <span className="text-xs text-gray-500">CTR</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create/Edit Ad Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-2xl shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center">
                  <Megaphone className="w-4 h-4 text-white" />
                </div>
                <h3 className="text-lg font-bold text-white">{editingAd ? 'Edit Ad' : 'Create New Ad'}</h3>
              </div>
              <button onClick={() => { setShowForm(false); resetForm(); }} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Channel Selection */}
              {formDisplayMode !== 'home-popup' && (
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Target Channel <span className="text-red-400">*</span></label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {channels.map(ch => (
                    <button key={ch.id} type="button" onClick={() => setFormChannelId(ch.id)}
                      className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left ${formChannelId === ch.id ? 'bg-orange-500/10 border-orange-500/40' : 'bg-gray-800/40 border-gray-700/50 hover:border-gray-600'}`}>
                      {ch.logo_url ? (
                        <img src={ch.logo_url} alt={ch.name} className="w-10 h-10 rounded-lg object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-gray-700 flex items-center justify-center"><Tv className="w-5 h-5 text-gray-500" /></div>
                      )}
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold truncate ${formChannelId === ch.id ? 'text-orange-400' : 'text-white'}`}>{ch.name}</p>
                        <p className="text-[10px] text-gray-500">/{ch.slug}</p>
                      </div>
                      {formChannelId === ch.id && <CheckCircle className="w-5 h-5 text-orange-400 ml-auto flex-shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>
              )}

              {/* Ad Details */}
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Ad Title <span className="text-red-400">*</span></label>
                  <input type="text" value={formTitle} onChange={e => setFormTitle(e.target.value)} placeholder="Your ad headline"
                    className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white placeholder-gray-500 text-sm focus:outline-none focus:border-orange-500/50" required />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Advertiser Name</label>
                  <input type="text" value={formAdvertiserName} onChange={e => setFormAdvertiserName(e.target.value)} placeholder="Company or brand name"
                    className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white placeholder-gray-500 text-sm focus:outline-none focus:border-orange-500/50" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Description</label>
                <textarea value={formDesc} onChange={e => setFormDesc(e.target.value)} placeholder="Ad description or message..." rows={2}
                  className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white placeholder-gray-500 text-sm focus:outline-none focus:border-orange-500/50 resize-none" />
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Ad Image</label>
                  <div className="rounded-xl border border-dashed border-gray-700/70 bg-gray-800/40 p-3">
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      className="block w-full text-sm text-gray-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-orange-500/15 file:text-orange-300 hover:file:bg-orange-500/25"
                      onChange={handleAdImageSelect}
                    />
                    <p className="mt-2 text-[11px] text-gray-500">Upload from this device or phone and store it in the Supabase bucket. You can also paste an image URL below.</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Image URL</label>
                    <input type="url" value={formImage} onChange={e => setFormImage(e.target.value)} placeholder="https://..."
                      className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white placeholder-gray-500 text-sm focus:outline-none focus:border-orange-500/50" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Click-through URL</label>
                    <input type="url" value={formLink} onChange={e => setFormLink(e.target.value)} placeholder="https://..."
                      className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white placeholder-gray-500 text-sm focus:outline-none focus:border-orange-500/50" />
                  </div>
                </div>
              </div>

              {/* Display Mode */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Display Mode <span className="text-red-400">*</span></label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {DISPLAY_MODES.map((mode) => (
                    <button key={mode.value} type="button" onClick={() => setFormDisplayMode(mode.value)}
                      className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${formDisplayMode === mode.value ? 'bg-orange-500/10 border-orange-500/40' : 'bg-gray-800/40 border-gray-700/50 hover:border-gray-600'}`}>
                      <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${mode.color} flex items-center justify-center`}>
                        <mode.icon className="w-5 h-5 text-white" />
                      </div>
                      <span className={`text-xs font-semibold ${formDisplayMode === mode.value ? 'text-orange-400' : 'text-white'}`}>{mode.label}</span>
                      <span className="text-[10px] text-gray-500 text-center leading-tight">{mode.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Duration & Schedule */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Duration (seconds)</label>
                  <div className="flex items-center gap-2">
                    <input type="range" min={5} max={120} value={formDuration} onChange={e => setFormDuration(Number(e.target.value))}
                      className="flex-1 accent-orange-500 h-2" />
                    <span className="text-sm font-bold text-white w-12 text-right">{formDuration}s</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-gray-600 mt-1">
                    <span>5s</span><span>30s</span><span>60s</span><span>120s</span>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Schedule Type</label>
                  <select value={formScheduleType} onChange={e => setFormScheduleType(e.target.value)}
                    className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white text-sm focus:outline-none focus:border-orange-500/50 [color-scheme:dark]">
                    {SCHEDULE_TYPES.map(s => <option key={s.value} value={s.value}>{s.label} — {s.desc}</option>)}
                  </select>
                </div>
              </div>

              {formScheduleType === 'interval' && (
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Show every (minutes)</label>
                  <input type="number" min={1} max={120} value={formIntervalMinutes} onChange={e => setFormIntervalMinutes(Number(e.target.value))}
                    className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white text-sm focus:outline-none focus:border-orange-500/50" />
                </div>
              )}

              {formDisplayMode === 'home-popup' && (
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Queue Position (Home Popup)</label>
                  <input
                    type="number"
                    min={1}
                    value={formHomeQueuePosition}
                    onChange={e => setFormHomeQueuePosition(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white text-sm focus:outline-none focus:border-orange-500/50"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">Ads with lower queue position show first on the home popup and rotate in a loop.</p>
                </div>
              )}

              {/* Date Range */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Start Date (optional)</label>
                  <input type="date" value={formStartDate} onChange={e => setFormStartDate(e.target.value)}
                    className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white text-sm focus:outline-none focus:border-orange-500/50 [color-scheme:dark]" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">End Date (optional)</label>
                  <input type="date" value={formEndDate} onChange={e => setFormEndDate(e.target.value)}
                    className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white text-sm focus:outline-none focus:border-orange-500/50 [color-scheme:dark]" />
                </div>
              </div>

              {/* Preview */}
              {formImage && (
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Ad Preview</label>
                  <div className="relative rounded-xl bg-gray-800/50 aspect-video overflow-hidden border border-gray-700/30">
                    <div className="absolute inset-0 bg-gradient-to-br from-gray-700 to-gray-800 flex items-center justify-center">
                      <Monitor className="w-12 h-12 text-gray-600" />
                    </div>
                    {formDisplayMode === 'overlay' && (
                      <div className="absolute inset-x-4 top-1/3 p-3 rounded-lg bg-black/60 backdrop-blur-sm">
                        <div className="flex items-center gap-3">
                          <img src={formImage} alt="preview" className="w-12 h-12 rounded-lg object-cover" />
                          <div>
                            <p className="text-sm font-bold text-white">{formTitle || 'Ad Title'}</p>
                            <p className="text-xs text-gray-400">{formDesc || 'Ad description'}</p>
                          </div>
                        </div>
                      </div>
                    )}
                    {formDisplayMode === 'squeeze-back' && (
                      <div className="absolute inset-0 flex">
                        <div className="w-2/3 bg-gray-700/30 flex items-center justify-center">
                          <Monitor className="w-8 h-8 text-gray-500" />
                        </div>
                        <div className="w-1/3 bg-black/80 flex items-center justify-center p-2">
                          <img src={formImage} alt="preview" className="w-full h-full rounded-lg object-cover" />
                        </div>
                      </div>
                    )}
                    {formDisplayMode === 'bottom-screen' && (
                      <div className="absolute bottom-0 inset-x-0 p-3 bg-black/80 backdrop-blur-sm">
                        <div className="flex items-center gap-3">
                          <img src={formImage} alt="preview" className="w-10 h-10 rounded-lg object-cover" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-white truncate">{formTitle || 'Ad Title'}</p>
                            <p className="text-xs text-gray-400 truncate">{formDesc || 'Ad description'}</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Submit */}
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => { setShowForm(false); resetForm(); }}
                  className="flex-1 px-4 py-3 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={submitting}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 text-white font-semibold hover:shadow-lg disabled:opacity-50 transition-all">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : editingAd ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {submitting ? 'Saving...' : editingAd ? 'Update Ad' : 'Create Ad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdManager;
