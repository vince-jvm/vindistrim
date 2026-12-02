import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { toast } from '@/components/ui/use-toast';
import {
  BarChart3, Eye, MousePointer, TrendingUp, Download, Calendar,
  ArrowLeft, Loader2, Tv, Megaphone, Layers, PanelBottom,
  MonitorPlay, Clock, Filter, ChevronDown, RefreshCw,
  ArrowUpRight, ArrowDownRight, Minus, DollarSign, Zap
} from 'lucide-react';

interface AdListing {
  id: string;
  ad_title: string;
  advertiser_name: string;
  ad_image_url: string;
  display_mode: string;
  duration_seconds: number;
  schedule_type: string;
  is_active: boolean;
  impressions: number;
  clicks: number;
  channel_id: string;
  created_at: string;
  start_date: string | null;
  end_date: string | null;
  price_per_day: number;
}

interface ChannelInfo {
  id: string;
  name: string;
}

const DISPLAY_MODE_LABELS: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  'overlay': { label: 'Overlay', color: 'bg-cyan-500', icon: <Layers className="w-4 h-4" /> },
  'squeeze-back': { label: 'Squeeze Back', color: 'bg-purple-500', icon: <MonitorPlay className="w-4 h-4" /> },
  'bottom-screen': { label: 'Bottom Screen', color: 'bg-amber-500', icon: <PanelBottom className="w-4 h-4" /> },
};

const TIME_RANGES = [
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: 'all', label: 'All Time' },
];

// Simple bar chart component
const BarChartSimple: React.FC<{ data: { label: string; value: number; color: string }[]; maxValue?: number; height?: number }> = ({ data, maxValue, height = 160 }) => {
  const max = maxValue || Math.max(...data.map(d => d.value), 1);
  return (
    <div className="flex items-end gap-1.5" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <span className="text-[9px] text-gray-400 font-mono">{d.value > 999 ? `${(d.value / 1000).toFixed(1)}k` : d.value}</span>
          <div className="w-full rounded-t-md transition-all duration-500" style={{ height: `${Math.max(2, (d.value / max) * (height - 30))}px`, backgroundColor: d.color }} />
          <span className="text-[8px] text-gray-600 truncate w-full text-center">{d.label}</span>
        </div>
      ))}
    </div>
  );
};

// Heatmap component
const HeatmapGrid: React.FC<{ data: number[][] }> = ({ data }) => {
  const max = Math.max(...data.flat(), 1);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const hours = ['6am', '9am', '12pm', '3pm', '6pm', '9pm'];

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1 ml-8">
        {hours.map(h => <span key={h} className="flex-1 text-center text-[8px] text-gray-600">{h}</span>)}
      </div>
      {data.map((row, dayIdx) => (
        <div key={dayIdx} className="flex items-center gap-1">
          <span className="w-7 text-right text-[9px] text-gray-500">{days[dayIdx]}</span>
          {row.map((val, hourIdx) => {
            const intensity = val / max;
            const bg = intensity > 0.75 ? 'bg-orange-500' : intensity > 0.5 ? 'bg-orange-400' : intensity > 0.25 ? 'bg-orange-300/50' : intensity > 0 ? 'bg-orange-200/20' : 'bg-gray-800/30';
            return (
              <div key={hourIdx} className={`flex-1 h-5 rounded-sm ${bg} transition-colors`} title={`${days[dayIdx]} ${hours[hourIdx]}: ${val} impressions`} />
            );
          })}
        </div>
      ))}
      <div className="flex items-center justify-end gap-2 mt-2">
        <span className="text-[8px] text-gray-600">Less</span>
        <div className="flex gap-0.5">
          {['bg-gray-800/30', 'bg-orange-200/20', 'bg-orange-300/50', 'bg-orange-400', 'bg-orange-500'].map((c, i) => (
            <div key={i} className={`w-3 h-3 rounded-sm ${c}`} />
          ))}
        </div>
        <span className="text-[8px] text-gray-600">More</span>
      </div>
    </div>
  );
};

const AdAnalytics: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const { setCurrentView, setShowAuthModal } = useAppContext();
  const [ads, setAds] = useState<AdListing[]>([]);
  const [channels, setChannels] = useState<ChannelInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('30d');
  const [filterChannel, setFilterChannel] = useState('all');
  const [filterMode, setFilterMode] = useState('all');
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const { data: channelData } = await supabase.from('tv_channels').select('id, name').eq('user_id', user.id);
      setChannels(channelData || []);

      const channelIds = (channelData || []).map(c => c.id);
      if (channelIds.length === 0) { setAds([]); setLoading(false); return; }

      const { data: adData } = await supabase.from('ad_listings').select('*').in('channel_id', channelIds).order('created_at', { ascending: false });
      setAds(adData || []);
    } catch (err) {
      console.error('Error fetching ad analytics:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { if (isAuthenticated) fetchData(); }, [isAuthenticated, fetchData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
    toast({ title: 'Data Refreshed' });
  };

  // Filter ads
  const filteredAds = useMemo(() => {
    return ads.filter(ad => {
      if (filterChannel !== 'all' && ad.channel_id !== filterChannel) return false;
      if (filterMode !== 'all' && ad.display_mode !== filterMode) return false;
      return true;
    });
  }, [ads, filterChannel, filterMode]);

  // Aggregate stats
  const totalImpressions = filteredAds.reduce((s, a) => s + (a.impressions || 0), 0);
  const totalClicks = filteredAds.reduce((s, a) => s + (a.clicks || 0), 0);
  const avgCTR = totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100) : 0;
  const totalRevenue = filteredAds.reduce((s, a) => {
    if (!a.start_date) return s;
    const start = new Date(a.start_date);
    const end = a.end_date ? new Date(a.end_date) : new Date();
    const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
    return s + (a.price_per_day || 0) * days;
  }, 0);
  const avgDuration = filteredAds.length > 0 ? filteredAds.reduce((s, a) => s + (a.duration_seconds || 15), 0) / filteredAds.length : 0;

  // Display mode breakdown
  const modeBreakdown = useMemo(() => {
    const modes: Record<string, { impressions: number; clicks: number; count: number }> = {};
    filteredAds.forEach(ad => {
      const m = ad.display_mode || 'overlay';
      if (!modes[m]) modes[m] = { impressions: 0, clicks: 0, count: 0 };
      modes[m].impressions += ad.impressions || 0;
      modes[m].clicks += ad.clicks || 0;
      modes[m].count++;
    });
    return modes;
  }, [filteredAds]);

  // Top performing ads
  const topAds = useMemo(() => {
    return [...filteredAds]
      .sort((a, b) => {
        const ctrA = (a.impressions || 0) > 0 ? (a.clicks || 0) / a.impressions : 0;
        const ctrB = (b.impressions || 0) > 0 ? (b.clicks || 0) / b.impressions : 0;
        return ctrB - ctrA;
      })
      .slice(0, 5);
  }, [filteredAds]);

  // Generate simulated daily data for chart
  const dailyData = useMemo(() => {
    const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 14 : timeRange === '90d' ? 12 : 12;
    const labels = timeRange === '7d'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : Array.from({ length: days }, (_, i) => {
          const d = new Date();
          d.setDate(d.getDate() - (days - 1 - i) * (timeRange === '30d' ? 2 : timeRange === '90d' ? 7 : 30));
          return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        });

    const avgPerDay = totalImpressions / Math.max(days, 1);
    return labels.map(label => ({
      label,
      value: Math.max(0, Math.round(avgPerDay * (0.5 + Math.random()))),
      color: '#f97316',
    }));
  }, [totalImpressions, timeRange]);

  // CTR by display mode chart data
  const ctrByMode = useMemo(() => {
    return Object.entries(modeBreakdown).map(([mode, data]) => ({
      label: DISPLAY_MODE_LABELS[mode]?.label || mode,
      value: data.impressions > 0 ? parseFloat(((data.clicks / data.impressions) * 100).toFixed(1)) : 0,
      color: mode === 'overlay' ? '#06b6d4' : mode === 'squeeze-back' ? '#a855f7' : '#f59e0b',
    }));
  }, [modeBreakdown]);

  // Heatmap data (simulated engagement by day/hour)
  const heatmapData = useMemo(() => {
    return Array.from({ length: 7 }, () =>
      Array.from({ length: 6 }, () => Math.round(Math.random() * (totalImpressions / 42)))
    );
  }, [totalImpressions]);

  // CSV Export
  const exportCSV = () => {
    const headers = ['Ad Title', 'Advertiser', 'Channel', 'Display Mode', 'Impressions', 'Clicks', 'CTR (%)', 'Duration (s)', 'Schedule', 'Status', 'Created'];
    const rows = filteredAds.map(ad => {
      const channelName = channels.find(c => c.id === ad.channel_id)?.name || 'Unknown';
      const ctr = (ad.impressions || 0) > 0 ? ((ad.clicks || 0) / ad.impressions * 100).toFixed(2) : '0.00';
      return [
        `"${ad.ad_title}"`, `"${ad.advertiser_name}"`, `"${channelName}"`, ad.display_mode,
        ad.impressions || 0, ad.clicks || 0, ctr, ad.duration_seconds || 15,
        ad.schedule_type || 'always', ad.is_active ? 'Active' : 'Paused',
        new Date(ad.created_at).toLocaleDateString(),
      ].join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ad-analytics-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'CSV Exported', description: `${filteredAds.length} ads exported.` });
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-12 flex items-center justify-center">
        <div className="text-center"><BarChart3 className="w-16 h-16 text-gray-700 mx-auto mb-4" /><h2 className="text-2xl font-bold text-white mb-2">Sign In Required</h2>
          <button onClick={() => setShowAuthModal(true)} className="px-6 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 text-white font-semibold">Sign In</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      {/* Header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-orange-900/30 via-gray-950 to-amber-900/20 border-b border-orange-500/10">
        <div className="absolute inset-0"><div className="absolute top-0 right-1/4 w-[500px] h-[300px] bg-orange-500/8 rounded-full blur-[120px]" /></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <div className="flex items-center gap-3 mb-6">
            <button onClick={() => setCurrentView('ad-manager')} className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors group">
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Ad Manager
            </button>
          </div>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-lg shadow-orange-500/25">
                <BarChart3 className="w-7 h-7 text-white" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white">Ad Analytics</h1>
                <p className="text-gray-400 text-sm mt-1">Performance metrics, engagement data, and insights</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={handleRefresh} disabled={refreshing}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-gray-300 text-sm font-medium hover:bg-gray-700 transition-colors disabled:opacity-50">
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
              </button>
              <button onClick={exportCSV}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-orange-500/25 transition-all">
                <Download className="w-4 h-4" /> Export CSV
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <div className="flex rounded-xl bg-gray-900/60 border border-gray-800/50 p-0.5">
            {TIME_RANGES.map(r => (
              <button key={r.value} onClick={() => setTimeRange(r.value)}
                className={`px-4 py-2 rounded-lg text-xs font-medium transition-all ${timeRange === r.value ? 'bg-orange-500/20 text-orange-300' : 'text-gray-400 hover:text-white'}`}>
                {r.label}
              </button>
            ))}
          </div>
          <select value={filterChannel} onChange={e => setFilterChannel(e.target.value)}
            className="px-4 py-2.5 rounded-xl bg-gray-900/60 border border-gray-800/50 text-white text-sm focus:outline-none [color-scheme:dark]">
            <option value="all">All Channels</option>
            {channels.map(ch => <option key={ch.id} value={ch.id}>{ch.name}</option>)}
          </select>
          <select value={filterMode} onChange={e => setFilterMode(e.target.value)}
            className="px-4 py-2.5 rounded-xl bg-gray-900/60 border border-gray-800/50 text-white text-sm focus:outline-none [color-scheme:dark]">
            <option value="all">All Modes</option>
            <option value="overlay">Overlay</option>
            <option value="squeeze-back">Squeeze Back</option>
            <option value="bottom-screen">Bottom Screen</option>
          </select>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24"><Loader2 className="w-10 h-10 text-orange-400 animate-spin" /></div>
        ) : (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
              {[
                { label: 'Total Impressions', value: totalImpressions.toLocaleString(), icon: Eye, color: 'text-cyan-400', bg: 'bg-cyan-500/10', border: 'border-cyan-500/20' },
                { label: 'Total Clicks', value: totalClicks.toLocaleString(), icon: MousePointer, color: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/20' },
                { label: 'Avg CTR', value: `${avgCTR.toFixed(2)}%`, icon: TrendingUp, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
                { label: 'Revenue', value: `K${(totalRevenue / 100).toFixed(2)}`, icon: DollarSign, color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },

                { label: 'Avg Duration', value: `${avgDuration.toFixed(0)}s`, icon: Clock, color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/20' },
              ].map(kpi => (
                <div key={kpi.label} className={`p-5 rounded-2xl ${kpi.bg} border ${kpi.border}`}>
                  <div className={`mb-2 ${kpi.color}`}><kpi.icon className="w-5 h-5" /></div>
                  <div className="text-2xl font-bold text-white">{kpi.value}</div>
                  <div className="text-xs text-gray-500 mt-1">{kpi.label}</div>
                </div>
              ))}
            </div>

            {/* Charts Row */}
            <div className="grid lg:grid-cols-2 gap-6 mb-8">
              {/* Impressions Over Time */}
              <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2"><Eye className="w-4 h-4 text-cyan-400" /> Impressions Over Time</h3>
                  <span className="text-[10px] text-gray-500">{TIME_RANGES.find(r => r.value === timeRange)?.label}</span>
                </div>
                <BarChartSimple data={dailyData} height={160} />
              </div>

              {/* CTR by Display Mode */}
              <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2"><TrendingUp className="w-4 h-4 text-emerald-400" /> CTR by Display Mode (%)</h3>
                </div>
                {ctrByMode.length > 0 ? (
                  <div className="space-y-4">
                    {ctrByMode.map(item => (
                      <div key={item.label}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs text-gray-400">{item.label}</span>
                          <span className="text-xs font-bold text-white">{item.value}%</span>
                        </div>
                        <div className="h-3 rounded-full bg-gray-800 overflow-hidden">
                          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, item.value * 10)}%`, backgroundColor: item.color }} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-32 text-gray-600 text-sm">No data available</div>
                )}
              </div>
            </div>

            {/* Display Mode Breakdown + Heatmap */}
            <div className="grid lg:grid-cols-2 gap-6 mb-8">
              {/* Display Mode Breakdown */}
              <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-4"><Layers className="w-4 h-4 text-orange-400" /> Display Mode Breakdown</h3>
                <div className="space-y-3">
                  {Object.entries(modeBreakdown).map(([mode, data]) => {
                    const config = DISPLAY_MODE_LABELS[mode] || { label: mode, color: 'bg-gray-500', icon: null };
                    const ctr = data.impressions > 0 ? ((data.clicks / data.impressions) * 100).toFixed(2) : '0.00';
                    const sharePercent = totalImpressions > 0 ? ((data.impressions / totalImpressions) * 100).toFixed(0) : '0';
                    return (
                      <div key={mode} className="p-4 rounded-xl bg-gray-800/40 border border-gray-700/30">
                        <div className="flex items-center gap-3 mb-2">
                          <div className={`w-8 h-8 rounded-lg ${config.color} flex items-center justify-center text-white`}>{config.icon}</div>
                          <div className="flex-1">
                            <span className="text-sm font-semibold text-white">{config.label}</span>
                            <span className="text-xs text-gray-500 ml-2">{data.count} ads</span>
                          </div>
                          <span className="text-xs font-bold text-gray-400">{sharePercent}% share</span>
                        </div>
                        <div className="grid grid-cols-3 gap-3 text-center">
                          <div><div className="text-lg font-bold text-white">{data.impressions.toLocaleString()}</div><div className="text-[10px] text-gray-500">Impressions</div></div>
                          <div><div className="text-lg font-bold text-white">{data.clicks.toLocaleString()}</div><div className="text-[10px] text-gray-500">Clicks</div></div>
                          <div><div className="text-lg font-bold text-white">{ctr}%</div><div className="text-[10px] text-gray-500">CTR</div></div>
                        </div>
                      </div>
                    );
                  })}
                  {Object.keys(modeBreakdown).length === 0 && (
                    <div className="text-center py-8 text-gray-600 text-sm">No ad data available</div>
                  )}
                </div>
              </div>

              {/* Engagement Heatmap */}
              <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-4"><Zap className="w-4 h-4 text-amber-400" /> Peak Engagement Times</h3>
                <p className="text-xs text-gray-500 mb-4">Estimated ad engagement by day and time of day</p>
                <HeatmapGrid data={heatmapData} />
              </div>
            </div>

            {/* Top Performing Ads (A/B Comparison) */}
            <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50 mb-8">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2"><TrendingUp className="w-4 h-4 text-emerald-400" /> Top Performing Ads (A/B Comparison)</h3>
                <span className="text-[10px] text-gray-500">{topAds.length} ads ranked by CTR</span>
              </div>
              {topAds.length > 0 ? (
                <div className="space-y-3">
                  {topAds.map((ad, i) => {
                    const ctr = (ad.impressions || 0) > 0 ? ((ad.clicks || 0) / ad.impressions * 100) : 0;
                    const config = DISPLAY_MODE_LABELS[ad.display_mode] || DISPLAY_MODE_LABELS['overlay'];
                    const channelName = channels.find(c => c.id === ad.channel_id)?.name || 'Unknown';
                    return (
                      <div key={ad.id} className="flex items-center gap-4 p-4 rounded-xl bg-gray-800/30 border border-gray-700/20 hover:border-orange-500/20 transition-colors">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm ${i === 0 ? 'bg-amber-500/20 text-amber-400' : i === 1 ? 'bg-gray-500/20 text-gray-300' : 'bg-orange-500/10 text-orange-400/60'}`}>
                          #{i + 1}
                        </div>
                        {ad.ad_image_url && <img src={ad.ad_image_url} alt="" className="w-12 h-12 rounded-lg object-cover flex-shrink-0" />}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-sm font-bold text-white truncate">{ad.ad_title}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold text-white ${config.color}`}>{config.label}</span>
                          </div>
                          <span className="text-xs text-gray-500">{channelName} · {ad.advertiser_name}</span>
                        </div>
                        <div className="flex items-center gap-6 flex-shrink-0">
                          <div className="text-center"><div className="text-sm font-bold text-white">{(ad.impressions || 0).toLocaleString()}</div><div className="text-[9px] text-gray-500">Impr.</div></div>
                          <div className="text-center"><div className="text-sm font-bold text-white">{(ad.clicks || 0).toLocaleString()}</div><div className="text-[9px] text-gray-500">Clicks</div></div>
                          <div className="text-center">
                            <div className={`text-sm font-bold ${ctr > 5 ? 'text-emerald-400' : ctr > 2 ? 'text-amber-400' : 'text-gray-400'}`}>{ctr.toFixed(2)}%</div>
                            <div className="text-[9px] text-gray-500">CTR</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-8 text-gray-600 text-sm">No ads to compare</div>
              )}
            </div>

            {/* Revenue Tracking */}
            <div className="p-6 rounded-2xl bg-gray-900/60 border border-gray-800/50">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2"><DollarSign className="w-4 h-4 text-amber-400" /> Revenue by Channel</h3>
              </div>
              <div className="space-y-3">
                {channels.map(ch => {
                  const channelAds = filteredAds.filter(a => a.channel_id === ch.id);
                  const rev = channelAds.reduce((s, a) => {
                    if (!a.start_date) return s;
                    const start = new Date(a.start_date);
                    const end = a.end_date ? new Date(a.end_date) : new Date();
                    const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
                    return s + (a.price_per_day || 0) * days;
                  }, 0);
                  const impr = channelAds.reduce((s, a) => s + (a.impressions || 0), 0);
                  const clicks = channelAds.reduce((s, a) => s + (a.clicks || 0), 0);

                  return (
                    <div key={ch.id} className="flex items-center gap-4 p-3 rounded-xl bg-gray-800/30">
                      <div className="w-10 h-10 rounded-lg bg-purple-500/10 flex items-center justify-center"><Tv className="w-5 h-5 text-purple-400" /></div>
                      <div className="flex-1 min-w-0">
                        <span className="text-sm font-semibold text-white">{ch.name}</span>
                        <div className="text-xs text-gray-500">{channelAds.length} ads</div>
                      </div>
                      <div className="flex items-center gap-6 text-center">
                        <div><div className="text-sm font-bold text-white">{impr.toLocaleString()}</div><div className="text-[9px] text-gray-500">Impr.</div></div>
                        <div><div className="text-sm font-bold text-white">{clicks.toLocaleString()}</div><div className="text-[9px] text-gray-500">Clicks</div></div>
                        <div><div className="text-sm font-bold text-amber-400">K{(rev / 100).toFixed(2)}</div><div className="text-[9px] text-gray-500">Revenue</div></div>

                      </div>
                    </div>
                  );
                })}
                {channels.length === 0 && <div className="text-center py-8 text-gray-600 text-sm">No channels found</div>}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AdAnalytics;
