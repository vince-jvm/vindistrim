import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Sparkles, Grid3X3, List, Search, Filter, SlidersHorizontal,
  RefreshCw, Eye, Share2, Clock, Zap, TrendingUp, Film,
  ChevronDown, X, Download, ArrowUpDown
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/use-toast';
import HighlightCard, { HighlightData } from './HighlightCard';
import HighlightTimeline from './HighlightTimeline';
import ShareHighlightModal from './ShareHighlightModal';

const EVENT_TYPES = [
  { id: 'all', label: 'All Events', color: 'text-gray-400', bg: 'bg-gray-800/60' },
  { id: 'goal', label: 'Goals', color: 'text-emerald-400', bg: 'bg-emerald-500/15' },
  { id: 'red_card', label: 'Red Cards', color: 'text-red-400', bg: 'bg-red-500/15' },
  { id: 'yellow_card', label: 'Yellow Cards', color: 'text-yellow-400', bg: 'bg-yellow-500/15' },
  { id: 'substitution', label: 'Substitutions', color: 'text-blue-400', bg: 'bg-blue-500/15' },
  { id: 'half_time', label: 'Half Time', color: 'text-orange-400', bg: 'bg-orange-500/15' },
  { id: 'full_time', label: 'Full Time', color: 'text-purple-400', bg: 'bg-purple-500/15' },
];

const SORT_OPTIONS = [
  { id: 'newest', label: 'Newest First' },
  { id: 'oldest', label: 'Oldest First' },
  { id: 'most_viewed', label: 'Most Viewed' },
  { id: 'most_shared', label: 'Most Shared' },
  { id: 'highest_confidence', label: 'Highest Confidence' },
];

interface StreamOption {
  id: string;
  title: string;
}

const AIHighlights: React.FC = () => {
  const [highlights, setHighlights] = useState<HighlightData[]>([]);
  const [streams, setStreams] = useState<StreamOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEventType, setSelectedEventType] = useState('all');
  const [selectedStream, setSelectedStream] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [showFilters, setShowFilters] = useState(false);
  const [showSortDropdown, setShowSortDropdown] = useState(false);

  // Selection & modals
  const [selectedHighlight, setSelectedHighlight] = useState<HighlightData | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<HighlightData | null>(null);

  // Fetch highlights from database
  const fetchHighlights = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const { data: highlightsData, error: hError } = await supabase
        .from('highlights')
        .select('*')
        .order('created_at', { ascending: false });

      if (hError) throw hError;

      // Fetch stream titles
      const streamIds = [...new Set((highlightsData || []).map(h => h.stream_id).filter(Boolean))];
      let streamMap: Record<string, string> = {};

      if (streamIds.length > 0) {
        const { data: streamsData } = await supabase
          .from('streams')
          .select('id, title')
          .in('id', streamIds);

        if (streamsData) {
          streamMap = Object.fromEntries(streamsData.map(s => [s.id, s.title]));
          setStreams(streamsData.map(s => ({ id: s.id, title: s.title })));
        }
      }

      const enriched: HighlightData[] = (highlightsData || []).map(h => ({
        ...h,
        shared_to: h.shared_to || [],
        social_share_count: h.social_share_count || 0,
        views: h.views || 0,
        confidence: h.confidence || 0,
        stream_title: streamMap[h.stream_id] || 'Unknown Stream',
      }));

      setHighlights(enriched);
    } catch (err) {
      console.error('Error fetching highlights:', err);
      toast({ title: 'Error', description: 'Failed to load highlights.' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchHighlights();
  }, [fetchHighlights]);

  // Filtered & sorted highlights
  const filteredHighlights = useMemo(() => {
    let result = [...highlights];

    // Event type filter
    if (selectedEventType !== 'all') {
      result = result.filter(h => h.event_type === selectedEventType);
    }

    // Stream filter
    if (selectedStream !== 'all') {
      result = result.filter(h => h.stream_id === selectedStream);
    }

    // Search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(h =>
        h.title?.toLowerCase().includes(q) ||
        h.team?.toLowerCase().includes(q) ||
        h.player_name?.toLowerCase().includes(q) ||
        h.stream_title?.toLowerCase().includes(q)
      );
    }

    // Sort
    switch (sortBy) {
      case 'newest':
        result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        break;
      case 'oldest':
        result.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        break;
      case 'most_viewed':
        result.sort((a, b) => (b.views || 0) - (a.views || 0));
        break;
      case 'most_shared':
        result.sort((a, b) => (b.social_share_count || 0) - (a.social_share_count || 0));
        break;
      case 'highest_confidence':
        result.sort((a, b) => (b.confidence || 0) - (a.confidence || 0));
        break;
    }

    return result;
  }, [highlights, selectedEventType, selectedStream, searchQuery, sortBy]);

  // Timeline highlights for selected stream
  const timelineHighlights = useMemo(() => {
    if (selectedStream !== 'all') {
      return filteredHighlights.filter(h => h.stream_id === selectedStream);
    }
    // Show timeline for the stream with most highlights
    const streamCounts: Record<string, number> = {};
    highlights.forEach(h => {
      if (h.stream_id) streamCounts[h.stream_id] = (streamCounts[h.stream_id] || 0) + 1;
    });
    const topStream = Object.entries(streamCounts).sort((a, b) => b[1] - a[1])[0];
    if (topStream) {
      return highlights.filter(h => h.stream_id === topStream[0]);
    }
    return highlights.slice(0, 10);
  }, [highlights, filteredHighlights, selectedStream]);

  const timelineStreamTitle = useMemo(() => {
    if (selectedStream !== 'all') {
      return streams.find(s => s.id === selectedStream)?.title;
    }
    if (timelineHighlights.length > 0) {
      return timelineHighlights[0].stream_title;
    }
    return undefined;
  }, [selectedStream, streams, timelineHighlights]);

  // Stats
  const stats = useMemo(() => {
    const totalViews = highlights.reduce((sum, h) => sum + (h.views || 0), 0);
    const totalShares = highlights.reduce((sum, h) => sum + (h.social_share_count || 0), 0);
    const goalCount = highlights.filter(h => h.event_type === 'goal').length;
    const avgConfidence = highlights.length > 0
      ? highlights.reduce((sum, h) => sum + (h.confidence || 0), 0) / highlights.length
      : 0;
    return { totalViews, totalShares, goalCount, avgConfidence, total: highlights.length };
  }, [highlights]);

  const handleShare = (highlight: HighlightData) => {
    setShareTarget(highlight);
    setShareModalOpen(true);
  };

  const handleShareComplete = (id: string, platform: string) => {
    setHighlights(prev => prev.map(h => {
      if (h.id === id) {
        const newSharedTo = [...(h.shared_to || [])];
        if (!newSharedTo.includes(platform)) newSharedTo.push(platform);
        return { ...h, shared_to: newSharedTo, social_share_count: (h.social_share_count || 0) + 1 };
      }
      return h;
    }));
  };

  const handleSelect = (highlight: HighlightData) => {
    setSelectedHighlight(prev => prev?.id === highlight.id ? null : highlight);
  };

  const activeFiltersCount = [
    selectedEventType !== 'all',
    selectedStream !== 'all',
    searchQuery.trim() !== '',
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSelectedEventType('all');
    setSelectedStream('all');
    setSearchQuery('');
  };

  return (
    <div className="min-h-screen pt-20 pb-12 px-4 lg:px-6">
      <div className="max-w-[1600px] mx-auto">
        {/* Page Header */}
        <div className="mb-8">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-lg shadow-violet-500/25">
                  <Sparkles className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-white">AI Highlights</h1>
                  <p className="text-sm text-gray-500">Auto-generated highlight clips from AI event detection</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => fetchHighlights(true)}
                disabled={refreshing}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800/60 border border-gray-700/40 text-sm text-gray-300 hover:text-white hover:bg-gray-800 transition-all"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                onClick={() => {
                  toast({ title: 'Export Started', description: 'Generating highlights export...' });
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 text-sm font-semibold text-white hover:shadow-lg hover:shadow-violet-500/25 transition-all"
              >
                <Download className="w-4 h-4" />
                Export All
              </button>
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
          {[
            { label: 'Total Highlights', value: stats.total, icon: <Film className="w-4 h-4" />, color: 'from-violet-500/15 to-purple-500/15', textColor: 'text-violet-400', borderColor: 'border-violet-500/20' },
            { label: 'Goals Captured', value: stats.goalCount, icon: <Zap className="w-4 h-4" />, color: 'from-emerald-500/15 to-green-500/15', textColor: 'text-emerald-400', borderColor: 'border-emerald-500/20' },
            { label: 'Total Views', value: stats.totalViews.toLocaleString(), icon: <Eye className="w-4 h-4" />, color: 'from-cyan-500/15 to-blue-500/15', textColor: 'text-cyan-400', borderColor: 'border-cyan-500/20' },
            { label: 'Total Shares', value: stats.totalShares.toLocaleString(), icon: <Share2 className="w-4 h-4" />, color: 'from-pink-500/15 to-rose-500/15', textColor: 'text-pink-400', borderColor: 'border-pink-500/20' },
            { label: 'Avg Confidence', value: `${Math.round(stats.avgConfidence * 100)}%`, icon: <TrendingUp className="w-4 h-4" />, color: 'from-amber-500/15 to-orange-500/15', textColor: 'text-amber-400', borderColor: 'border-amber-500/20' },
          ].map((stat, i) => (
            <div key={i} className={`p-4 rounded-xl bg-gradient-to-br ${stat.color} border ${stat.borderColor}`}>
              <div className={`flex items-center gap-2 mb-2 ${stat.textColor}`}>
                {stat.icon}
                <span className="text-[10px] font-semibold uppercase tracking-wider">{stat.label}</span>
              </div>
              <p className="text-2xl font-bold text-white">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Timeline Section */}
        {timelineHighlights.length > 0 && (
          <div className="mb-6">
            <HighlightTimeline
              highlights={timelineHighlights}
              selectedHighlight={selectedHighlight}
              onSelectHighlight={handleSelect}
              streamTitle={timelineStreamTitle}
            />
          </div>
        )}

        {/* Filters Bar */}
        <div className="mb-6 space-y-3">
          {/* Main filter row */}
          <div className="flex flex-col lg:flex-row gap-3">
            {/* Search */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search highlights by title, team, player..."
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-gray-900/60 border border-gray-800/50 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20 transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded text-gray-500 hover:text-white transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Stream filter */}
            <div className="relative">
              <select
                value={selectedStream}
                onChange={(e) => setSelectedStream(e.target.value)}
                className="appearance-none w-full lg:w-64 px-4 py-2.5 pr-10 rounded-xl bg-gray-900/60 border border-gray-800/50 text-sm text-white focus:outline-none focus:border-violet-500/50 transition-all cursor-pointer"
              >
                <option value="all">All Streams</option>
                {streams.map(s => (
                  <option key={s.id} value={s.id}>{s.title}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
            </div>

            {/* Sort */}
            <div className="relative">
              <button
                onClick={() => setShowSortDropdown(!showSortDropdown)}
                className="flex items-center gap-2 w-full lg:w-auto px-4 py-2.5 rounded-xl bg-gray-900/60 border border-gray-800/50 text-sm text-gray-300 hover:text-white transition-all"
              >
                <ArrowUpDown className="w-4 h-4" />
                <span>{SORT_OPTIONS.find(s => s.id === sortBy)?.label}</span>
                <ChevronDown className={`w-3.5 h-3.5 ml-auto transition-transform ${showSortDropdown ? 'rotate-180' : ''}`} />
              </button>
              {showSortDropdown && (
                <div className="absolute right-0 top-full mt-1 w-52 bg-gray-900 border border-gray-800 rounded-xl shadow-2xl shadow-black/40 z-20 overflow-hidden">
                  {SORT_OPTIONS.map(opt => (
                    <button
                      key={opt.id}
                      onClick={() => { setSortBy(opt.id); setShowSortDropdown(false); }}
                      className={`w-full px-4 py-2.5 text-sm text-left transition-colors ${
                        sortBy === opt.id ? 'bg-violet-500/10 text-violet-400' : 'text-gray-400 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* View toggle */}
            <div className="flex items-center bg-gray-900/60 border border-gray-800/50 rounded-xl overflow-hidden">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-2.5 transition-colors ${viewMode === 'grid' ? 'bg-violet-500/15 text-violet-400' : 'text-gray-500 hover:text-white'}`}
              >
                <Grid3X3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-2.5 transition-colors ${viewMode === 'list' ? 'bg-violet-500/15 text-violet-400' : 'text-gray-500 hover:text-white'}`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>

            {/* Filter toggle */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm transition-all ${
                showFilters || activeFiltersCount > 0
                  ? 'bg-violet-500/10 border-violet-500/30 text-violet-400'
                  : 'bg-gray-900/60 border-gray-800/50 text-gray-400 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters
              {activeFiltersCount > 0 && (
                <span className="w-5 h-5 rounded-full bg-violet-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {activeFiltersCount}
                </span>
              )}
            </button>
          </div>

          {/* Event type filter chips */}
          {showFilters && (
            <div className="flex items-center gap-2 flex-wrap p-4 rounded-xl bg-gray-900/30 border border-gray-800/30">
              <span className="text-xs text-gray-500 font-semibold uppercase tracking-wider mr-2">Event Type:</span>
              {EVENT_TYPES.map(et => (
                <button
                  key={et.id}
                  onClick={() => setSelectedEventType(et.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    selectedEventType === et.id
                      ? `${et.bg} ${et.color} border border-current/30`
                      : 'bg-gray-800/40 text-gray-500 hover:text-gray-300 border border-transparent'
                  }`}
                >
                  {et.label}
                  {selectedEventType !== et.id && (
                    <span className="ml-1.5 text-gray-600">
                      ({highlights.filter(h => et.id === 'all' ? true : h.event_type === et.id).length})
                    </span>
                  )}
                </button>
              ))}
              {activeFiltersCount > 0 && (
                <button
                  onClick={clearFilters}
                  className="ml-auto flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  <X className="w-3 h-3" />
                  Clear All
                </button>
              )}
            </div>
          )}

          {/* Active filter chips */}
          {activeFiltersCount > 0 && !showFilters && (
            <div className="flex items-center gap-2 flex-wrap">
              {selectedEventType !== 'all' && (
                <span className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-violet-500/10 text-violet-400 border border-violet-500/20">
                  {EVENT_TYPES.find(e => e.id === selectedEventType)?.label}
                  <button onClick={() => setSelectedEventType('all')} className="hover:text-white transition-colors">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {selectedStream !== 'all' && (
                <span className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                  {streams.find(s => s.id === selectedStream)?.title || 'Stream'}
                  <button onClick={() => setSelectedStream('all')} className="hover:text-white transition-colors">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {searchQuery && (
                <span className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-pink-500/10 text-pink-400 border border-pink-500/20">
                  "{searchQuery}"
                  <button onClick={() => setSearchQuery('')} className="hover:text-white transition-colors">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <button
                onClick={clearFilters}
                className="text-xs text-gray-500 hover:text-white transition-colors underline"
              >
                Clear all
              </button>
            </div>
          )}
        </div>

        {/* Results count */}
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-gray-500">
            Showing <span className="text-white font-semibold">{filteredHighlights.length}</span> of{' '}
            <span className="text-white font-semibold">{highlights.length}</span> highlights
          </p>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-12 h-12 border-3 border-gray-700 border-t-violet-500 rounded-full animate-spin mb-4" />
            <p className="text-sm text-gray-500">Loading AI highlights...</p>
          </div>
        )}

        {/* Empty State */}
        {!loading && filteredHighlights.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 rounded-2xl bg-gray-900/20 border border-gray-800/30">
            <div className="w-16 h-16 rounded-2xl bg-gray-800/50 flex items-center justify-center mb-4">
              <Sparkles className="w-8 h-8 text-gray-600" />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">No highlights found</h3>
            <p className="text-sm text-gray-500 mb-4">
              {activeFiltersCount > 0
                ? 'Try adjusting your filters to see more results.'
                : 'Highlights will appear here as AI detects match events.'}
            </p>
            {activeFiltersCount > 0 && (
              <button
                onClick={clearFilters}
                className="px-4 py-2 rounded-lg bg-violet-500/15 text-violet-400 text-sm font-semibold hover:bg-violet-500/25 transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>
        )}

        {/* Highlights Grid/List */}
        {!loading && filteredHighlights.length > 0 && (
          <div className={
            viewMode === 'grid'
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4'
              : 'space-y-2'
          }>
            {filteredHighlights.map(highlight => (
              <HighlightCard
                key={highlight.id}
                highlight={highlight}
                onShare={handleShare}
                onSelect={handleSelect}
                isSelected={selectedHighlight?.id === highlight.id}
                viewMode={viewMode}
              />
            ))}
          </div>
        )}

        {/* Selected Highlight Detail Panel */}
        {selectedHighlight && (
          <div className="fixed bottom-0 left-0 right-0 z-40 bg-gray-900/95 backdrop-blur-xl border-t border-gray-800/60 shadow-2xl shadow-black/50">
            <div className="max-w-[1600px] mx-auto px-4 lg:px-6 py-4">
              <div className="flex items-center gap-4">
                {/* Preview */}
                <div className="w-24 h-16 rounded-lg bg-gray-800 flex-shrink-0 overflow-hidden relative">
                  <div className={`absolute inset-0 bg-gradient-to-br ${
                    selectedHighlight.event_type === 'goal' ? 'from-emerald-500/30 to-emerald-600/10' :
                    selectedHighlight.event_type === 'red_card' ? 'from-red-500/30 to-red-600/10' :
                    selectedHighlight.event_type === 'yellow_card' ? 'from-yellow-500/30 to-yellow-600/10' :
                    'from-gray-500/30 to-gray-600/10'
                  }`} />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Film className="w-5 h-5 text-gray-400" />
                  </div>
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-bold text-white truncate">{selectedHighlight.title}</h4>
                  <p className="text-xs text-gray-500 truncate">
                    {selectedHighlight.stream_title}
                    {selectedHighlight.team && ` · ${selectedHighlight.team}`}
                    {selectedHighlight.minute && ` · ${selectedHighlight.minute}'`}
                  </p>
                </div>

                {/* Stats */}
                <div className="hidden md:flex items-center gap-6">
                  <div className="text-center">
                    <div className="text-sm font-bold text-white">{Math.round((selectedHighlight.confidence || 0) * 100)}%</div>
                    <div className="text-[10px] text-gray-500">Confidence</div>
                  </div>
                  <div className="text-center">
                    <div className="text-sm font-bold text-white">{selectedHighlight.views?.toLocaleString()}</div>
                    <div className="text-[10px] text-gray-500">Views</div>
                  </div>
                  <div className="text-center">
                    <div className="text-sm font-bold text-white">{selectedHighlight.duration}s</div>
                    <div className="text-[10px] text-gray-500">Duration</div>
                  </div>
                  <div className="text-center">
                    <div className="text-sm font-bold text-white">{selectedHighlight.social_share_count}</div>
                    <div className="text-[10px] text-gray-500">Shares</div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => handleShare(selectedHighlight)}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-violet-500 to-purple-600 text-sm font-semibold text-white hover:shadow-lg hover:shadow-violet-500/25 transition-all"
                  >
                    <Share2 className="w-4 h-4" />
                    <span className="hidden sm:inline">Share</span>
                  </button>
                  <button
                    onClick={() => setSelectedHighlight(null)}
                    className="p-2 rounded-lg text-gray-500 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Shared platforms */}
              {selectedHighlight.shared_to && selectedHighlight.shared_to.length > 0 && (
                <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-800/30">
                  <span className="text-[10px] text-gray-600 uppercase font-semibold tracking-wider">Shared to:</span>
                  {selectedHighlight.shared_to.map(platform => (
                    <span key={platform} className="px-2 py-0.5 rounded text-[10px] font-semibold bg-gray-800/60 text-gray-400 border border-gray-700/30 capitalize">
                      {platform}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Share Modal */}
        <ShareHighlightModal
          highlight={shareTarget}
          isOpen={shareModalOpen}
          onClose={() => { setShareModalOpen(false); setShareTarget(null); }}
          onShareComplete={handleShareComplete}
        />
      </div>
    </div>
  );
};

export default AIHighlights;
