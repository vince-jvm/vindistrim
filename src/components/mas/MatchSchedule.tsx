import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calendar, List, Filter, Search, Plus, RefreshCw, Loader2,
  Radio, Clock, Trophy, ChevronDown, SlidersHorizontal, X,
  Eye, Users, Tv, ArrowUpDown, CalendarDays
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { toast } from '@/components/ui/use-toast';
import ScheduleCalendar from './ScheduleCalendar';
import ScheduleStreamCard from './ScheduleStreamCard';
import CreateStreamModal from './CreateStreamModal';
import type { ScheduleStream } from './ScheduleCalendar';

type ViewMode = 'list' | 'calendar';
type StatusFilter = 'all' | 'live' | 'scheduled' | 'ended';
type SortOption = 'date_asc' | 'date_desc' | 'viewers' | 'title';

const sportFilters = [
  { value: 'all', label: 'All Services' },
  { value: 'church-service', label: 'Church Service' },
  { value: 'online-service', label: 'Online Service' },
  { value: 'prophetic-service', label: 'Live Prophetic Service' },
];


const statusFilters: { value: StatusFilter; label: string; icon: React.ReactNode; color: string }[] = [
  { value: 'all', label: 'All', icon: <Tv className="w-4 h-4" />, color: 'text-gray-400' },
  { value: 'live', label: 'Live Now', icon: <Radio className="w-4 h-4" />, color: 'text-red-400' },
  { value: 'scheduled', label: 'Upcoming', icon: <Clock className="w-4 h-4" />, color: 'text-cyan-400' },
  { value: 'ended', label: 'Completed', icon: <Trophy className="w-4 h-4" />, color: 'text-gray-400' },
];

const sortOptions: { value: SortOption; label: string }[] = [
  { value: 'date_asc', label: 'Date (Earliest)' },
  { value: 'date_desc', label: 'Date (Latest)' },
  { value: 'viewers', label: 'Most Viewers' },
  { value: 'title', label: 'Title (A-Z)' },
];

const MatchSchedule: React.FC = () => {
  const { isAuthenticated, profile } = useAuth();
  const { setCurrentView, setActiveStreamId } = useAppContext();


  const [streams, setStreams] = useState<ScheduleStream[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sportFilter, setSportFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('date_asc');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showSortDropdown, setShowSortDropdown] = useState(false);

  const isBroadcaster = profile?.role === 'broadcaster' || profile?.role === 'admin';

  // Fetch streams from Supabase
  const fetchStreams = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('streams')
        .select('*')
        .order('start_time', { ascending: true });

      if (error) throw error;
      setStreams((data || []) as ScheduleStream[]);
    } catch (err: any) {
      console.error('Error fetching streams:', err);
      toast({ title: 'Error', description: 'Failed to load streams' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStreams();
  }, [fetchStreams]);

  // Auto-refresh every 30 seconds for live data
  useEffect(() => {
    const interval = setInterval(fetchStreams, 30000);
    return () => clearInterval(interval);
  }, [fetchStreams]);

  // Filter and sort streams
  const filteredStreams = useMemo(() => {
    let result = [...streams];

    // Status filter
    if (statusFilter !== 'all') {
      result = result.filter((s) => s.status === statusFilter);
    }

    // Sport filter
    if (sportFilter !== 'all') {
      result = result.filter((s) => s.sport_type === sportFilter);
    }

    // Search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          (s.description && s.description.toLowerCase().includes(q)) ||
          (s.venue && s.venue.toLowerCase().includes(q)) ||
          s.sport_type.toLowerCase().includes(q)
      );
    }

    // Sort
    switch (sortBy) {
      case 'date_asc':
        result.sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
        break;
      case 'date_desc':
        result.sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());
        break;
      case 'viewers':
        result.sort((a, b) => b.viewer_count - a.viewer_count);
        break;
      case 'title':
        result.sort((a, b) => a.title.localeCompare(b.title));
        break;
    }

    return result;
  }, [streams, statusFilter, sportFilter, searchQuery, sortBy]);

  // Stats
  const stats = useMemo(() => {
    const live = streams.filter((s) => s.status === 'live');
    const scheduled = streams.filter((s) => s.status === 'scheduled');
    const ended = streams.filter((s) => s.status === 'ended');
    const totalViewers = live.reduce((acc, s) => acc + s.viewer_count, 0);
    return { live: live.length, scheduled: scheduled.length, ended: ended.length, totalViewers };
  }, [streams]);

  const handleStreamClick = (stream: ScheduleStream) => {
    if (stream.status === 'live') {
      setActiveStreamId(stream.id);
      setCurrentView('viewer');
      toast({ title: 'Joining Stream', description: `Now watching: ${stream.title}` });
    } else if (stream.status === 'scheduled') {
      toast({ title: 'Reminder Set', description: `You'll be notified when "${stream.title}" goes live` });
    } else {
      toast({ title: 'Replay', description: `Opening replay for "${stream.title}"` });
    }
  };


  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      <div className="max-w-[1440px] mx-auto px-4 lg:px-8">
        {/* Page Header */}
        <div className="mb-8">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center">
                  <CalendarDays className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl md:text-3xl font-bold text-white">Match Schedule</h1>
                  <p className="text-sm text-gray-500">Browse upcoming, live, and completed streams</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={fetchStreams}
                disabled={loading}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800/50 border border-gray-700/50 text-gray-300 text-sm font-medium hover:bg-gray-800 transition-all disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              {isAuthenticated && isBroadcaster && (
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all"
                >
                  <Plus className="w-4 h-4" />
                  Schedule Stream
                </button>
              )}
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
            <div className="p-4 rounded-xl bg-red-500/5 border border-red-500/15">
              <div className="flex items-center gap-2 mb-1">
                <Radio className="w-4 h-4 text-red-400" />
                <span className="text-xs text-red-400 font-medium">Live Now</span>
              </div>
              <div className="text-2xl font-bold text-white">{stats.live}</div>
              <div className="text-xs text-gray-500 mt-0.5">
                {stats.totalViewers.toLocaleString()} viewers
              </div>
            </div>
            <div className="p-4 rounded-xl bg-cyan-500/5 border border-cyan-500/15">
              <div className="flex items-center gap-2 mb-1">
                <Clock className="w-4 h-4 text-cyan-400" />
                <span className="text-xs text-cyan-400 font-medium">Upcoming</span>
              </div>
              <div className="text-2xl font-bold text-white">{stats.scheduled}</div>
              <div className="text-xs text-gray-500 mt-0.5">scheduled streams</div>
            </div>
            <div className="p-4 rounded-xl bg-gray-800/30 border border-gray-700/30">
              <div className="flex items-center gap-2 mb-1">
                <Trophy className="w-4 h-4 text-yellow-500" />
                <span className="text-xs text-gray-400 font-medium">Completed</span>
              </div>
              <div className="text-2xl font-bold text-white">{stats.ended}</div>
              <div className="text-xs text-gray-500 mt-0.5">finished streams</div>
            </div>
            <div className="p-4 rounded-xl bg-gray-800/30 border border-gray-700/30">
              <div className="flex items-center gap-2 mb-1">
                <Eye className="w-4 h-4 text-purple-400" />
                <span className="text-xs text-gray-400 font-medium">Total</span>
              </div>
              <div className="text-2xl font-bold text-white">{streams.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">all streams</div>
            </div>
          </div>

          {/* Controls Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            {/* View Toggle */}
            <div className="flex items-center bg-gray-900/50 border border-gray-800/50 rounded-xl p-1">
              <button
                onClick={() => setViewMode('list')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  viewMode === 'list'
                    ? 'bg-cyan-500/15 text-cyan-400'
                    : 'text-gray-500 hover:text-white'
                }`}
              >
                <List className="w-4 h-4" />
                List
              </button>
              <button
                onClick={() => setViewMode('calendar')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  viewMode === 'calendar'
                    ? 'bg-cyan-500/15 text-cyan-400'
                    : 'text-gray-500 hover:text-white'
                }`}
              >
                <Calendar className="w-4 h-4" />
                Calendar
              </button>
            </div>

            {/* Status Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
              {statusFilters.map((sf) => (
                <button
                  key={sf.value}
                  onClick={() => setStatusFilter(sf.value)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
                    statusFilter === sf.value
                      ? `bg-gray-800 ${sf.color} border border-gray-700/50`
                      : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/30'
                  }`}
                >
                  {sf.icon}
                  {sf.label}
                  {sf.value === 'live' && stats.live > 0 && (
                    <span className="ml-1 px-1.5 py-0.5 rounded-full bg-red-500/20 text-red-400 text-[10px] font-bold">
                      {stats.live}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Spacer */}
            <div className="flex-1" />

            {/* Search + Filters */}
            <div className="flex items-center gap-2">
              {/* Search */}
              <div className="relative flex-1 lg:flex-none lg:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search streams..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-900/50 border border-gray-800/50 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/25 transition-all"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Sport Filter */}
              <button
                onClick={() => setShowFilters(!showFilters)}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                  sportFilter !== 'all'
                    ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
                    : 'bg-gray-900/50 border-gray-800/50 text-gray-400 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {sportFilter === 'all' ? 'Sport' : sportFilters.find((f) => f.value === sportFilter)?.label}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
              </button>

              {/* Sort */}
              <div className="relative">
                <button
                  onClick={() => setShowSortDropdown(!showSortDropdown)}
                  className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-gray-900/50 border border-gray-800/50 text-gray-400 text-sm font-medium hover:text-white transition-all"
                >
                  <ArrowUpDown className="w-4 h-4" />
                  <span className="hidden sm:inline">Sort</span>
                </button>
                {showSortDropdown && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowSortDropdown(false)} />
                    <div className="absolute right-0 top-full mt-2 w-48 bg-gray-900 border border-gray-800 rounded-xl shadow-2xl shadow-black/40 z-20 overflow-hidden">
                      {sortOptions.map((opt) => (
                        <button
                          key={opt.value}
                          onClick={() => {
                            setSortBy(opt.value);
                            setShowSortDropdown(false);
                          }}
                          className={`w-full px-4 py-2.5 text-left text-sm transition-colors ${
                            sortBy === opt.value
                              ? 'bg-cyan-500/10 text-cyan-400'
                              : 'text-gray-400 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Sport Filter Dropdown */}
          {showFilters && (
            <div className="mt-3 p-4 bg-gray-900/50 border border-gray-800/50 rounded-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-gray-300">Filter by Sport</span>
                {sportFilter !== 'all' && (
                  <button
                    onClick={() => setSportFilter('all')}
                    className="text-xs text-cyan-400 hover:text-cyan-300"
                  >
                    Clear filter
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {sportFilters.map((sf) => (
                  <button
                    key={sf.value}
                    onClick={() => {
                      setSportFilter(sf.value);
                      if (sf.value !== 'all') setShowFilters(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      sportFilter === sf.value
                        ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                        : 'bg-gray-800/50 text-gray-400 border border-gray-700/30 hover:text-white hover:border-gray-600'
                    }`}
                  >
                    {sf.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Active filters indicator */}
          {(sportFilter !== 'all' || searchQuery || statusFilter !== 'all') && (
            <div className="flex items-center gap-2 mt-3">
              <span className="text-xs text-gray-500">Active filters:</span>
              {statusFilter !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-800 text-xs text-gray-300 border border-gray-700/50">
                  {statusFilters.find((f) => f.value === statusFilter)?.label}
                  <button onClick={() => setStatusFilter('all')} className="ml-1 text-gray-500 hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {sportFilter !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-800 text-xs text-gray-300 border border-gray-700/50">
                  {sportFilters.find((f) => f.value === sportFilter)?.label}
                  <button onClick={() => setSportFilter('all')} className="ml-1 text-gray-500 hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              {searchQuery && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-800 text-xs text-gray-300 border border-gray-700/50">
                  "{searchQuery}"
                  <button onClick={() => setSearchQuery('')} className="ml-1 text-gray-500 hover:text-white">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
              <button
                onClick={() => {
                  setStatusFilter('all');
                  setSportFilter('all');
                  setSearchQuery('');
                }}
                className="text-xs text-cyan-400 hover:text-cyan-300 ml-2"
              >
                Clear all
              </button>
            </div>
          )}
        </div>

        {/* Content */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="text-center space-y-4">
              <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mx-auto" />
              <p className="text-gray-400 text-sm">Loading streams...</p>
            </div>
          </div>
        ) : viewMode === 'calendar' ? (
          <ScheduleCalendar streams={filteredStreams} onStreamClick={handleStreamClick} />
        ) : (
          <>
            {filteredStreams.length === 0 ? (
              <div className="text-center py-20">
                <div className="w-16 h-16 rounded-2xl bg-gray-800/50 border border-gray-700/30 flex items-center justify-center mx-auto mb-4">
                  <Calendar className="w-7 h-7 text-gray-600" />
                </div>
                <h3 className="text-lg font-semibold text-gray-300 mb-2">No streams found</h3>
                <p className="text-sm text-gray-500 max-w-md mx-auto mb-6">
                  {searchQuery || sportFilter !== 'all' || statusFilter !== 'all'
                    ? 'Try adjusting your filters or search query to find more streams.'
                    : 'There are no streams scheduled yet. Check back later!'}
                </p>
                {(searchQuery || sportFilter !== 'all' || statusFilter !== 'all') && (
                  <button
                    onClick={() => {
                      setStatusFilter('all');
                      setSportFilter('all');
                      setSearchQuery('');
                    }}
                    className="px-4 py-2 rounded-xl bg-cyan-500/10 text-cyan-400 text-sm font-medium border border-cyan-500/25 hover:bg-cyan-500/20 transition-all"
                  >
                    Clear all filters
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Results count */}
                <div className="flex items-center justify-between mb-4">
                  <p className="text-sm text-gray-500">
                    Showing <span className="text-gray-300 font-medium">{filteredStreams.length}</span> of{' '}
                    <span className="text-gray-300 font-medium">{streams.length}</span> streams
                  </p>
                </div>

                {/* Live Streams Section */}
                {statusFilter === 'all' && filteredStreams.some((s) => s.status === 'live') && (
                  <div className="mb-8">
                    <div className="flex items-center gap-2 mb-4">
                      <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                      <h2 className="text-lg font-bold text-white">Live Now</h2>
                      <span className="px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 text-xs font-bold">
                        {filteredStreams.filter((s) => s.status === 'live').length}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {filteredStreams
                        .filter((s) => s.status === 'live')
                        .map((stream) => (
                          <ScheduleStreamCard key={stream.id} stream={stream} onWatch={handleStreamClick} />
                        ))}
                    </div>
                  </div>
                )}

                {/* Upcoming Streams Section */}
                {statusFilter === 'all' && filteredStreams.some((s) => s.status === 'scheduled') && (
                  <div className="mb-8">
                    <div className="flex items-center gap-2 mb-4">
                      <Clock className="w-4 h-4 text-cyan-400" />
                      <h2 className="text-lg font-bold text-white">Upcoming</h2>
                      <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 text-xs font-bold">
                        {filteredStreams.filter((s) => s.status === 'scheduled').length}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {filteredStreams
                        .filter((s) => s.status === 'scheduled')
                        .map((stream) => (
                          <ScheduleStreamCard key={stream.id} stream={stream} onWatch={handleStreamClick} />
                        ))}
                    </div>
                  </div>
                )}

                {/* Completed Streams Section */}
                {statusFilter === 'all' && filteredStreams.some((s) => s.status === 'ended') && (
                  <div className="mb-8">
                    <div className="flex items-center gap-2 mb-4">
                      <Trophy className="w-4 h-4 text-yellow-500" />
                      <h2 className="text-lg font-bold text-white">Completed</h2>
                      <span className="px-2 py-0.5 rounded-full bg-gray-700/50 text-gray-400 text-xs font-bold">
                        {filteredStreams.filter((s) => s.status === 'ended').length}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {filteredStreams
                        .filter((s) => s.status === 'ended')
                        .map((stream) => (
                          <ScheduleStreamCard key={stream.id} stream={stream} onWatch={handleStreamClick} />
                        ))}
                    </div>
                  </div>
                )}

                {/* Other statuses (paused, offline) */}
                {statusFilter === 'all' && filteredStreams.some((s) => s.status === 'paused' || s.status === 'offline') && (
                  <div className="mb-8">
                    <div className="flex items-center gap-2 mb-4">
                      <Tv className="w-4 h-4 text-gray-500" />
                      <h2 className="text-lg font-bold text-white">Other</h2>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {filteredStreams
                        .filter((s) => s.status === 'paused' || s.status === 'offline')
                        .map((stream) => (
                          <ScheduleStreamCard key={stream.id} stream={stream} onWatch={handleStreamClick} />
                        ))}
                    </div>
                  </div>
                )}

                {/* When a specific filter is active, show flat grid */}
                {statusFilter !== 'all' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredStreams.map((stream) => (
                      <ScheduleStreamCard key={stream.id} stream={stream} onWatch={handleStreamClick} />
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* Create Stream Modal */}
      <CreateStreamModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreated={fetchStreams}
      />
    </div>
  );
};

export default MatchSchedule;
