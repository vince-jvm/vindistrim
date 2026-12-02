import React, { useState, useEffect, useCallback } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { supabase } from '@/lib/supabase';
import {
  Play, Eye, Clock, Radio, Wifi, Search, Filter, RefreshCw,
  Zap, Camera, Monitor, Smartphone, MapPin, Users, ChevronDown,
  Loader2, Signal, TrendingUp, ArrowRight, X, Tv, Share2, Code,
  Copy, Check, ExternalLink, Globe
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { getSiteOrigin } from '@/lib/site';

interface LiveStream {
  id: string;
  title: string;
  status: string;
  sport_type: string;
  camera_type: string;
  viewer_count: number;
  venue: string | null;
  description: string | null;
  start_time: string;
  thumbnail_url: string | null;
  isOwn?: boolean;
}

const sportColors: Record<string, { bg: string; text: string; border: string; gradient: string }> = {
  football: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30', gradient: 'from-emerald-500 to-green-600' },
  basketball: { bg: 'bg-orange-500/10', text: 'text-orange-400', border: 'border-orange-500/30', gradient: 'from-orange-500 to-amber-600' },
  tennis: { bg: 'bg-yellow-500/10', text: 'text-yellow-400', border: 'border-yellow-500/30', gradient: 'from-yellow-500 to-lime-600' },
  cricket: { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/30', gradient: 'from-blue-500 to-indigo-600' },
  mma: { bg: 'bg-red-500/10', text: 'text-red-400', border: 'border-red-500/30', gradient: 'from-red-500 to-rose-600' },
  rugby: { bg: 'bg-teal-500/10', text: 'text-teal-400', border: 'border-teal-500/30', gradient: 'from-teal-500 to-cyan-600' },
  hockey: { bg: 'bg-sky-500/10', text: 'text-sky-400', border: 'border-sky-500/30', gradient: 'from-sky-500 to-blue-600' },
  baseball: { bg: 'bg-violet-500/10', text: 'text-violet-400', border: 'border-violet-500/30', gradient: 'from-violet-500 to-purple-600' },
  church: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30', gradient: 'from-amber-500 to-yellow-600' },
};


const getElapsedTime = (startTime: string) => {
  const diff = Date.now() - new Date(startTime).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  return `${minutes}m`;
};

const getCameraIcon = (type: string) => {
  switch (type) {
    case 'phone': return <Smartphone className="w-3.5 h-3.5" />;
    case 'webcam': return <Monitor className="w-3.5 h-3.5" />;
    case 'screen': return <Tv className="w-3.5 h-3.5" />;
    default: return <Camera className="w-3.5 h-3.5" />;
  }
};

const LiveStreamsPage: React.FC = () => {
  const { setCurrentView, setActiveStreamId, isStreaming, liveStreamId, liveMediaStream, selectedCamera } = useAppContext();
  const [streams, setStreams] = useState<LiveStream[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sportFilter, setSportFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'viewers' | 'newest' | 'oldest'>('viewers');
  const [showSportFilter, setShowSportFilter] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showEmbedModal, setShowEmbedModal] = useState(false);
  const [selectedStreamForEmbed, setSelectedStreamForEmbed] = useState<LiveStream | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const fetchStreams = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('streams')
        .select('*')
        .eq('status', 'live')
        .order('viewer_count', { ascending: false });

      if (error) throw error;

      let allStreams: LiveStream[] = (data || []).map(s => ({
        ...s,
        isOwn: liveStreamId ? s.id === liveStreamId : false,
      }));

      // If user is streaming with a local ID (DB insert failed), add a synthetic entry
      if (isStreaming && liveStreamId && liveStreamId.startsWith('local_')) {
        const localStream: LiveStream = {
          id: liveStreamId,
          title: 'My Live Stream',
          status: 'live',
          sport_type: 'football',
          camera_type: selectedCamera || 'webcam',
          viewer_count: 0,
          venue: null,
          description: null,
          start_time: new Date().toISOString(),
          thumbnail_url: null,
          isOwn: true,
        };
        allStreams = [localStream, ...allStreams];
      }

      setStreams(allStreams);
    } catch (err) {
      console.error('Error fetching live streams:', err);

      // Even if DB fails, show local stream if user is streaming
      if (isStreaming && liveStreamId) {
        setStreams([{
          id: liveStreamId,
          title: 'My Live Stream',
          status: 'live',
          sport_type: 'football',
          camera_type: selectedCamera || 'webcam',
          viewer_count: 0,
          venue: null,
          description: null,
          start_time: new Date().toISOString(),
          thumbnail_url: null,
          isOwn: true,
        }]);
      }
    } finally {
      setLoading(false);
    }
  }, [isStreaming, liveStreamId, selectedCamera]);

  useEffect(() => {
    fetchStreams();
    // Poll every 15 seconds
    const interval = setInterval(fetchStreams, 15000);

    // Real-time subscription to catch stream status changes immediately
    const channel = supabase
      .channel('live-streams-realtime')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'streams' }, (payload) => {
        const updated = payload.new as any;
        if (updated.status === 'ended') {
          // Remove ended stream from list immediately
          setStreams(prev => prev.filter(s => s.id !== updated.id));
        } else {
          // Refresh full list for other updates
          fetchStreams();
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'streams' }, () => {
        fetchStreams();
      })
      .subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [fetchStreams]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchStreams();
    setRefreshing(false);
    toast({ title: 'Refreshed', description: 'Live streams updated.' });
  };

  const handleWatchStream = (stream: LiveStream) => {
    setActiveStreamId(stream.id);
    setCurrentView('viewer');
    toast({ title: 'Joining Stream', description: `Watching: ${stream.title}` });
  };

  const handleEmbedStream = (stream: LiveStream) => {
    setSelectedStreamForEmbed(stream);
    setShowEmbedModal(true);
  };

  const copyToClipboard = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
      toast({ title: 'Copied!', description: `${field} copied to clipboard` });
    } catch (err) {
      toast({ title: 'Copy Failed', description: 'Could not copy to clipboard' });
    }
  };

  const getEmbedUrl = (stream: LiveStream) => `${getSiteOrigin()}/embed/${stream.id}`;
  const getIframeCode = (stream: LiveStream) => `<iframe src="${getEmbedUrl(stream)}" width="100%" height="500" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen style="border: none; border-radius: 12px;"></iframe>`;
  const getDirectLink = (stream: LiveStream) => `${getSiteOrigin()}/watch/${stream.id}`;

  const filteredStreams = streams
    .filter(s => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return s.title.toLowerCase().includes(q) ||
          s.sport_type?.toLowerCase().includes(q) ||
          s.venue?.toLowerCase().includes(q);
      }
      return true;
    })
    .filter(s => sportFilter === 'all' || s.sport_type === sportFilter)
    .sort((a, b) => {
      // Always put own stream first
      if (a.isOwn && !b.isOwn) return -1;
      if (!a.isOwn && b.isOwn) return 1;
      if (sortBy === 'viewers') return (b.viewer_count || 0) - (a.viewer_count || 0);
      if (sortBy === 'newest') return new Date(b.start_time).getTime() - new Date(a.start_time).getTime();
      return new Date(a.start_time).getTime() - new Date(b.start_time).getTime();
    });

  const totalViewers = streams.reduce((sum, s) => sum + (s.viewer_count || 0), 0);
  const uniqueSports = [...new Set(streams.map(s => s.sport_type).filter(Boolean))];

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      {/* Hero Banner */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute top-0 left-1/3 w-[500px] h-[300px] bg-red-500/10 rounded-full blur-[120px]" />
          <div className="absolute bottom-0 right-1/3 w-[400px] h-[250px] bg-cyan-500/10 rounded-full blur-[100px]" />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-10">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-500/15 border border-red-500/30">
                  <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                  <span className="text-sm font-bold text-red-400">LIVE NOW</span>
                </div>
                <span className="text-sm text-gray-500">{streams.length} streams</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-white mb-2">Live Streams</h1>
              <p className="text-gray-400 max-w-lg">Watch live sports matches being broadcast right now. AI-powered event detection and real-time analytics included.</p>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-center px-5 py-3 rounded-xl bg-gray-900/80 border border-gray-800/50">
                <div className="text-2xl font-bold text-white">{streams.length}</div>
                <div className="text-xs text-gray-500">Live Streams</div>
              </div>
              <div className="text-center px-5 py-3 rounded-xl bg-gray-900/80 border border-gray-800/50">
                <div className="text-2xl font-bold text-cyan-400">{totalViewers.toLocaleString()}</div>
                <div className="text-xs text-gray-500">Total Viewers</div>
              </div>
              <div className="text-center px-5 py-3 rounded-xl bg-gray-900/80 border border-gray-800/50">
                <div className="text-2xl font-bold text-emerald-400">{uniqueSports.length}</div>
                <div className="text-xs text-gray-500">Sports</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Filters Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-6">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search live streams..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 transition-colors"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="relative">
            <button
              onClick={() => setShowSportFilter(!showSportFilter)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                sportFilter !== 'all'
                  ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
                  : 'bg-gray-900/80 border-gray-800/50 text-gray-400 hover:text-white'
              }`}
            >
              <Filter className="w-4 h-4" />
              {sportFilter === 'all' ? 'All Sports' : sportFilter.charAt(0).toUpperCase() + sportFilter.slice(1)}
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showSportFilter ? 'rotate-180' : ''}`} />
            </button>
            {showSportFilter && (
              <div className="absolute top-full left-0 mt-2 w-48 bg-gray-900 border border-gray-800 rounded-xl shadow-xl z-20 overflow-hidden">
                <button
                  onClick={() => { setSportFilter('all'); setShowSportFilter(false); }}
                  className={`block w-full px-4 py-2.5 text-left text-sm transition-colors ${
                    sportFilter === 'all' ? 'bg-cyan-500/10 text-cyan-400' : 'text-gray-300 hover:bg-gray-800'
                  }`}
                >
                  All Sports
                </button>
                {uniqueSports.map(sport => (
                  <button
                    key={sport}
                    onClick={() => { setSportFilter(sport); setShowSportFilter(false); }}
                    className={`block w-full px-4 py-2.5 text-left text-sm capitalize transition-colors ${
                      sportFilter === sport ? 'bg-cyan-500/10 text-cyan-400' : 'text-gray-300 hover:bg-gray-800'
                    }`}
                  >
                    {sport}
                  </button>
                ))}
              </div>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-4 py-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-gray-400 text-sm focus:outline-none focus:border-cyan-500/50"
          >
            <option value="viewers">Most Viewers</option>
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-gray-400 hover:text-white text-sm transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-24">
            <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mb-4" />
            <p className="text-gray-400">Loading live streams...</p>
          </div>
        )}

        {/* Empty state */}
        {!loading && filteredStreams.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="w-20 h-20 rounded-2xl bg-gray-800/50 flex items-center justify-center mb-6">
              <Radio className="w-10 h-10 text-gray-600" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">
              {searchQuery || sportFilter !== 'all' ? 'No Matching Streams' : 'No Live Streams'}
            </h3>
            <p className="text-gray-400 max-w-md mb-6">
              {searchQuery || sportFilter !== 'all'
                ? 'Try adjusting your filters or search query.'
                : 'There are no live streams right now. Check back soon or start your own broadcast!'}
            </p>
            {(searchQuery || sportFilter !== 'all') && (
              <button
                onClick={() => { setSearchQuery(''); setSportFilter('all'); }}
                className="px-5 py-2.5 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors text-sm"
              >
                Clear Filters
              </button>
            )}
          </div>
        )}

        {/* Featured Stream (first/top stream) */}
        {!loading && filteredStreams.length > 0 && (
          <>
            <div className="mb-8">
              <FeaturedStreamCard stream={filteredStreams[0]} onWatch={handleWatchStream} onEmbed={handleEmbedStream} />
            </div>

            {filteredStreams.length > 1 && (
              <div>
                <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">
                  More Live Streams ({filteredStreams.length - 1})
                </h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredStreams.slice(1).map((stream) => (
                    <StreamCard key={stream.id} stream={stream} onWatch={handleWatchStream} onEmbed={handleEmbedStream} />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* EMBED MODAL */}
      {showEmbedModal && selectedStreamForEmbed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Code className="w-5 h-5 text-cyan-400" />
                  Embed Stream
                </h3>
                <button
                  onClick={() => setShowEmbedModal(false)}
                  className="p-2 text-gray-500 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <h4 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                    <ExternalLink className="w-4 h-4 text-purple-400" />
                    Direct Link
                  </h4>
                  <div className="p-3 rounded-xl bg-gray-800/50 border border-gray-700/50">
                    <code className="text-xs text-cyan-400 font-mono break-all">{getDirectLink(selectedStreamForEmbed)}</code>
                  </div>
                  <button
                    onClick={() => copyToClipboard(getDirectLink(selectedStreamForEmbed), 'Direct Link')}
                    className={`mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg transition-colors ${
                      copiedField === 'Direct Link' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                    }`}
                  >
                    {copiedField === 'Direct Link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedField === 'Direct Link' ? 'Copied!' : 'Copy Link'}
                  </button>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-purple-400" />
                    Embed URL
                  </h4>
                  <div className="p-3 rounded-xl bg-gray-800/50 border border-gray-700/50">
                    <code className="text-xs text-cyan-400 font-mono break-all">{getEmbedUrl(selectedStreamForEmbed)}</code>
                  </div>
                  <button
                    onClick={() => copyToClipboard(getEmbedUrl(selectedStreamForEmbed), 'Embed URL')}
                    className={`mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg transition-colors ${
                      copiedField === 'Embed URL' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                    }`}
                  >
                    {copiedField === 'Embed URL' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedField === 'Embed URL' ? 'Copied!' : 'Copy URL'}
                  </button>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                    <Code className="w-4 h-4 text-purple-400" />
                    iframe Code
                  </h4>
                  <div className="p-3 rounded-xl bg-gray-800/50 border border-gray-700/50 max-h-32 overflow-y-auto">
                    <code className="text-[10px] text-cyan-400 font-mono break-all">{getIframeCode(selectedStreamForEmbed)}</code>
                  </div>
                  <button
                    onClick={() => copyToClipboard(getIframeCode(selectedStreamForEmbed), 'iframe Code')}
                    className={`mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg transition-colors ${
                      copiedField === 'iframe Code' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                    }`}
                  >
                    {copiedField === 'iframe Code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedField === 'iframe Code' ? 'Copied!' : 'Copy Code'}
                  </button>
                </div>
              </div>

              <button
                onClick={() => setShowEmbedModal(false)}
                className="w-full mt-6 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const FeaturedStreamCard: React.FC<{ stream: LiveStream; onWatch: (s: LiveStream) => void; onEmbed: (s: LiveStream) => void }> = ({ stream, onWatch, onEmbed }) => {
  const sport = sportColors[stream.sport_type] || sportColors.football;
  const [elapsed, setElapsed] = useState(getElapsedTime(stream.start_time));

  useEffect(() => {
    const interval = setInterval(() => setElapsed(getElapsedTime(stream.start_time)), 10000);
    return () => clearInterval(interval);
  }, [stream.start_time]);

  return (
    <div className="group relative rounded-2xl overflow-hidden bg-gray-900/80 border border-gray-800/50 hover:border-cyan-500/30 transition-all duration-300">
      <div className="flex flex-col lg:flex-row">
        <div className="relative lg:w-3/5 aspect-video lg:aspect-auto lg:min-h-[320px] bg-gradient-to-br from-gray-800 via-gray-900 to-gray-800 flex items-center justify-center overflow-hidden">
          {stream.thumbnail_url && (
            <img
              src={stream.thumbnail_url}
              alt={stream.title}
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          {stream.thumbnail_url && <div className="absolute inset-0 bg-black/50" />}
          <div className="absolute inset-0 opacity-30">
            <div className={`absolute inset-0 bg-gradient-to-br ${sport.gradient} opacity-20`} />
            <div className="absolute top-1/4 left-1/4 w-32 h-32 bg-white/5 rounded-full blur-3xl animate-pulse" />
            <div className="absolute bottom-1/4 right-1/4 w-40 h-40 bg-white/5 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
          </div>

          <div className="relative text-center z-10 px-6">
            {stream.title.includes(' vs ') || stream.title.includes(': ') ? (
              <div className="space-y-3">
                <div className="text-xs text-gray-400 uppercase tracking-wider">
                  {stream.title.includes(': ') ? stream.title.split(': ')[0] : stream.sport_type}
                </div>
                <div className="flex items-center justify-center gap-6">
                  {(() => {
                    const matchPart = stream.title.includes(': ') ? stream.title.split(': ')[1] : stream.title;
                    const teams = matchPart.split(' vs ');
                    return teams.length === 2 ? (
                      <>
                        <div className="text-2xl sm:text-3xl font-bold text-white text-right">{teams[0]}</div>
                        <div className="px-4 py-2 rounded-lg bg-gray-800/80 border border-gray-700/50">
                          <div className="text-xs text-gray-400 mb-0.5">LIVE</div>
                          <div className="text-xl font-bold text-white">VS</div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-bold text-white text-left">{teams[1]}</div>
                      </>
                    ) : (
                      <div className="text-2xl sm:text-3xl font-bold text-white">{stream.title}</div>
                    );
                  })()}
                </div>
              </div>
            ) : (
              <div className="text-2xl sm:text-3xl font-bold text-white">{stream.title}</div>
            )}
          </div>

          <div className="absolute top-4 left-4 flex items-center gap-2">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-500/90 backdrop-blur-sm shadow-lg shadow-red-500/20">
              <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
              <span className="text-xs font-bold text-white">LIVE</span>
            </div>
            <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg backdrop-blur-sm ${sport.bg} border ${sport.border}`}>
              <span className={`text-xs font-semibold capitalize ${sport.text}`}>{stream.sport_type}</span>
            </div>
            {stream.isOwn && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg backdrop-blur-sm bg-cyan-500/20 border border-cyan-500/40">
                <Camera className="w-3 h-3 text-cyan-400" />
                <span className="text-xs font-semibold text-cyan-400">Your Stream</span>
              </div>
            )}
          </div>

          <div className="absolute top-4 right-4 flex flex-col gap-2">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/60 backdrop-blur-sm">
              <Eye className="w-3.5 h-3.5 text-white" />
              <span className="text-xs font-medium text-white">{(stream.viewer_count || 0).toLocaleString()}</span>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/30 backdrop-blur-sm">
              <Zap className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-xs font-medium text-emerald-400">AI Active</span>
            </div>
          </div>

          <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-all duration-300 cursor-pointer" onClick={() => onWatch(stream)}>
            <div className="w-16 h-16 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 scale-75 group-hover:scale-100 border border-white/20">
              <Play className="w-7 h-7 text-white ml-1" />
            </div>
          </div>
        </div>

        <div className="lg:w-2/5 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <h2 className="text-xl font-bold text-white group-hover:text-cyan-400 transition-colors">{stream.title}</h2>
              {stream.isOwn && (
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-[10px] font-bold text-cyan-400">YOU</span>
              )}
            </div>
            {stream.description && (
              <p className="text-sm text-gray-400 mb-4 line-clamp-2">{stream.description}</p>
            )}

            <div className="space-y-3 mb-6">
              <div className="flex items-center gap-3 text-sm text-gray-400">
                <Eye className="w-4 h-4 text-cyan-400" />
                <span><strong className="text-white">{(stream.viewer_count || 0).toLocaleString()}</strong> watching now</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-gray-400">
                <Clock className="w-4 h-4 text-cyan-400" />
                <span>Started <strong className="text-white">{elapsed}</strong> ago</span>
              </div>
              {stream.venue && (
                <div className="flex items-center gap-3 text-sm text-gray-400">
                  <MapPin className="w-4 h-4 text-cyan-400" />
                  <span>{stream.venue}</span>
                </div>
              )}
              <div className="flex items-center gap-3 text-sm text-gray-400">
                {getCameraIcon(stream.camera_type)}
                <span className="capitalize">{stream.camera_type === 'multi' ? 'Multi-Camera' : stream.camera_type} Setup</span>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => onWatch(stream)}
              className="flex-1 flex items-center justify-center gap-3 px-6 py-3.5 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 text-white font-bold text-sm hover:shadow-lg hover:shadow-red-500/25 transition-all group/btn"
            >
              <Play className="w-5 h-5" />
              {stream.isOwn ? 'Watch Your Stream' : 'Watch Live'}
              <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
            </button>
            <button
              onClick={() => onEmbed(stream)}
              className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-gray-800/80 border border-gray-700/50 text-gray-300 hover:text-white hover:border-cyan-500/50 transition-all"
              title="Embed this stream"
            >
              <Code className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const StreamCard: React.FC<{ stream: LiveStream; onWatch: (s: LiveStream) => void; onEmbed: (s: LiveStream) => void }> = ({ stream, onWatch, onEmbed }) => {
  const sport = sportColors[stream.sport_type] || sportColors.football;
  const [elapsed, setElapsed] = useState(getElapsedTime(stream.start_time));

  useEffect(() => {
    const interval = setInterval(() => setElapsed(getElapsedTime(stream.start_time)), 10000);
    return () => clearInterval(interval);
  }, [stream.start_time]);

  return (
    <button
      onClick={() => onWatch(stream)}
      className="group text-left rounded-xl overflow-hidden bg-gray-900/60 border border-gray-800/50 hover:border-cyan-500/30 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/30"
    >
      <div className="relative aspect-video bg-gradient-to-br from-gray-800 via-gray-900 to-gray-800 flex items-center justify-center overflow-hidden">
        {stream.thumbnail_url && (
          <img
            src={stream.thumbnail_url}
            alt={stream.title}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        {stream.thumbnail_url && <div className="absolute inset-0 bg-black/50" />}
        <div className={`absolute inset-0 bg-gradient-to-br ${sport.gradient} opacity-10`} />

        <div className="relative text-center px-4 z-10">
          {(() => {
            const matchPart = stream.title.includes(': ') ? stream.title.split(': ')[1] : stream.title;
            const teams = matchPart.split(' vs ');
            return teams.length === 2 ? (
              <div className="space-y-1">
                <div className="text-xs text-gray-400 uppercase tracking-wider">
                  {stream.title.includes(': ') ? stream.title.split(': ')[0] : stream.sport_type}
                </div>
                <div className="flex items-center justify-center gap-3">
                  <span className="text-lg font-bold text-white">{teams[0]}</span>
                  <span className="text-sm text-gray-500 font-medium">vs</span>
                  <span className="text-lg font-bold text-white">{teams[1]}</span>
                </div>
              </div>
            ) : (
              <div className="text-lg font-bold text-white">{stream.title}</div>
            );
          })()}
        </div>

        <div className="absolute top-3 left-3 flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-red-500/90 backdrop-blur-sm">
            <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
            <span className="text-[10px] font-bold text-white">LIVE</span>
          </div>
          {stream.isOwn && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-cyan-500/80 backdrop-blur-sm">
              <Camera className="w-2.5 h-2.5 text-white" />
              <span className="text-[10px] font-bold text-white">YOU</span>
            </div>
          )}
        </div>

        <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2 py-1 rounded-md bg-black/60 backdrop-blur-sm">
          <Eye className="w-3 h-3 text-white" />
          <span className="text-[10px] font-medium text-white">{(stream.viewer_count || 0).toLocaleString()}</span>
        </div>

        <div className="absolute bottom-3 left-3">
          <span className={`px-2 py-1 rounded-md text-[10px] font-semibold capitalize backdrop-blur-sm ${sport.bg} ${sport.text} border ${sport.border}`}>
            {stream.sport_type}
          </span>
        </div>

        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 px-2 py-1 rounded-md bg-black/60 backdrop-blur-sm text-gray-300">
          <Clock className="w-3 h-3" />
          <span className="text-[10px]">{elapsed}</span>
        </div>

        <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-all duration-300">
          <div className="flex items-center gap-3 opacity-0 group-hover:opacity-100 transition-all duration-300 scale-75 group-hover:scale-100">
            <button
              onClick={(e) => { e.stopPropagation(); onWatch(stream); }}
              className="w-12 h-12 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center border border-white/20 hover:bg-white/20 transition-colors"
            >
              <Play className="w-5 h-5 text-white ml-0.5" />
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onEmbed(stream); }}
              className="w-10 h-10 rounded-full bg-gray-800/80 backdrop-blur-sm flex items-center justify-center border border-gray-600/50 hover:bg-gray-700/80 transition-colors"
              title="Embed this stream"
            >
              <Code className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>
      </div>

      <div className="p-4">
        <div className="flex items-center gap-2 mb-1.5">
          <h3 className="text-sm font-semibold text-white group-hover:text-cyan-400 transition-colors truncate">
            {stream.title}
          </h3>
          {stream.isOwn && (
            <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-[9px] font-bold text-cyan-400 flex-shrink-0">YOU</span>
          )}
        </div>
        <div className="flex items-center justify-between text-xs text-gray-500">
          <div className="flex items-center gap-3">
            {stream.venue && (
              <span className="flex items-center gap-1 truncate max-w-[140px]">
                <MapPin className="w-3 h-3 flex-shrink-0" />
                {stream.venue}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 text-gray-500">
            {getCameraIcon(stream.camera_type)}
            <span className="capitalize text-[10px]">{stream.camera_type === 'multi' ? 'Multi' : stream.camera_type}</span>
          </div>
        </div>
      </div>
    </button>
  );
};

export default LiveStreamsPage;
