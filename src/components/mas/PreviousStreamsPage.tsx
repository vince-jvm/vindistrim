import React, { useState, useEffect, useCallback } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import VideoPlayer from '@/components/mas/VideoPlayer';
import VideoTrimModal from '@/components/mas/VideoTrimModal';
import { Play, Eye, Clock, Search, Filter, RefreshCw, Loader2, Radio, MapPin, Camera, Monitor, Smartphone, Tv, X, ChevronDown, Film, Sparkles, Lock, Share2 } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { getSiteOrigin } from '@/lib/site';

interface EndedStream {
  id: string;
  title: string;
  status: string;
  sport_type: string;
  camera_type: string;
  viewer_count: number;
  venue: string | null;
  description: string | null;
  start_time: string;
  ended_at: string | null;
  recording_url: string | null;
  channel_id: string | null;
  thumbnail_url?: string | null;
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
};

const getDuration = (start: string, end: string | null) => {
  if (!end) return 'N/A';
  const diff = new Date(end).getTime() - new Date(start).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  return `${minutes}m`;
};

const getTimeAgo = (date: string) => {
  const diff = Date.now() - new Date(date).getTime();
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`;
  if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const minutes = Math.floor(diff / 60000);
  return `${minutes} min${minutes > 1 ? 's' : ''} ago`;
};

const PreviousStreamsPage: React.FC = () => {
  const { setCurrentView, setActiveStreamId } = useAppContext();
  const { profile } = useAuth();
  const [streams, setStreams] = useState<EndedStream[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sportFilter, setSportFilter] = useState('all');
  const [refreshing, setRefreshing] = useState(false);
  const [selectedStream, setSelectedStream] = useState<EndedStream | null>(null);
  const [trimTarget, setTrimTarget] = useState<EndedStream | null>(null);
  const [highlightTarget, setHighlightTarget] = useState<EndedStream | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  const isPremium = profile?.subscription && profile.subscription !== 'free';

  const fetchStreams = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('streams')
        .select('*')
        .eq('status', 'ended')
        .order('ended_at', { ascending: false });
      if (error) throw error;
      setStreams(data || []);
    } catch (err) {
      console.error('Error fetching previous streams:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchStreams(); }, [fetchStreams]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchStreams();
    setRefreshing(false);
    toast({ title: 'Refreshed', description: 'Previous streams updated.' });
  };

  const filteredStreams = streams
    .filter(s => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return s.title.toLowerCase().includes(q) || s.sport_type?.toLowerCase().includes(q) || s.venue?.toLowerCase().includes(q);
      }
      return true;
    })
    .filter(s => sportFilter === 'all' || s.sport_type === sportFilter);

  const uniqueSports = [...new Set(streams.map(s => s.sport_type).filter(Boolean))];

  const handlePlayStream = (stream: EndedStream) => {
    if (!stream.recording_url) {
      toast({
        title: 'Recording Not Ready',
        description: 'This stream ended, but its replay URL is not available yet.',
        variant: 'destructive',
      });
      return;
    }

    setSelectedStream(stream);
  };

  const handleShareStream = async (stream: EndedStream) => {
    try {
      await navigator.clipboard.writeText(`${getSiteOrigin()}/watch/${encodeURIComponent(stream.id)}`);
      toast({ title: 'Link copied', description: 'Video link copied to clipboard.' });
    } catch (error) {
      console.error('Unable to copy previous stream link:', error);
      toast({ title: 'Share failed', description: 'Could not copy the video link.', variant: 'destructive' });
    }
  };

  const handleCreateHighlight = (stream: EndedStream, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (!isPremium) {
      setShowUpgradeModal(true);
      toast({
        title: 'Premium Feature',
        description: 'Highlight creation is available on paid plans.',
        variant: 'destructive',
      });
      return;
    }

    if (!stream.recording_url) {
      toast({
        title: 'Recording Not Ready',
        description: 'Replay URL is not available yet.',
        variant: 'destructive',
      });
      return;
    }

    setHighlightTarget(stream);
  };

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      <div className="relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute top-0 left-1/3 w-[500px] h-[300px] bg-indigo-500/10 rounded-full blur-[120px]" />
          <div className="absolute bottom-0 right-1/3 w-[400px] h-[250px] bg-purple-500/10 rounded-full blur-[100px]" />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-10">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/30">
                  <Film className="w-4 h-4 text-indigo-400" />
                  <span className="text-sm font-bold text-indigo-400">VIDEO LIBRARY</span>
                </div>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-white mb-2">Previous Streams</h1>
              <p className="text-gray-400 max-w-lg">Browse past broadcasts. Ended streams are automatically saved here for replay.</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-center px-5 py-3 rounded-xl bg-gray-900/80 border border-gray-800/50">
                <div className="text-2xl font-bold text-white">{streams.length}</div>
                <div className="text-xs text-gray-500">Past Streams</div>
              </div>
              <div className="text-center px-5 py-3 rounded-xl bg-gray-900/80 border border-gray-800/50">
                <div className="text-2xl font-bold text-indigo-400">{uniqueSports.length}</div>
                <div className="text-xs text-gray-500">Sports</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-6">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search previous streams..." className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-indigo-500/50 transition-colors" />
            {searchQuery && <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"><X className="w-4 h-4" /></button>}
          </div>
          {uniqueSports.length > 0 && (
            <select value={sportFilter} onChange={(e) => setSportFilter(e.target.value)}
              className="px-4 py-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-gray-400 text-sm focus:outline-none focus:border-indigo-500/50">
              <option value="all">All Sports</option>
              {uniqueSports.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
            </select>
          )}
          <button onClick={handleRefresh} disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900/80 border border-gray-800/50 text-gray-400 hover:text-white text-sm transition-colors disabled:opacity-50">
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        {loading && (
          <div className="flex flex-col items-center justify-center py-24">
            <Loader2 className="w-10 h-10 text-indigo-400 animate-spin mb-4" />
            <p className="text-gray-400">Loading previous streams...</p>
          </div>
        )}

        {!loading && filteredStreams.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="w-20 h-20 rounded-2xl bg-gray-800/50 flex items-center justify-center mb-6">
              <Film className="w-10 h-10 text-gray-600" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">
              {searchQuery || sportFilter !== 'all' ? 'No Matching Streams' : 'No Previous Streams'}
            </h3>
            <p className="text-gray-400 max-w-md mb-6">
              {searchQuery || sportFilter !== 'all'
                ? 'Try adjusting your filters or search query.'
                : 'Streams that have ended will appear here. Go live to create your first broadcast!'}
            </p>
            {(searchQuery || sportFilter !== 'all') ? (
              <button onClick={() => { setSearchQuery(''); setSportFilter('all'); }}
                className="px-5 py-2.5 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors text-sm">Clear Filters</button>
            ) : (
              <button onClick={() => setCurrentView('dashboard')}
                className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-medium hover:shadow-lg transition-all text-sm">Go to Dashboard</button>
            )}
          </div>
        )}

        {!loading && filteredStreams.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredStreams.map((stream) => {
              const sport = sportColors[stream.sport_type] || sportColors.football;
              return (
                <div
                  key={stream.id}
                  onClick={() => handlePlayStream(stream)}
                  className={`group text-left rounded-xl overflow-hidden bg-gray-900/60 border border-gray-800/50 hover:border-indigo-500/30 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/30 ${!stream.recording_url ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handlePlayStream(stream);
                    }
                  }}
                >
                  <div className="relative aspect-video bg-gradient-to-br from-gray-800 via-gray-900 to-gray-800 flex items-center justify-center overflow-hidden">
                    <div className={`absolute inset-0 bg-gradient-to-br ${sport.gradient} opacity-10`} />
                    <div className="relative text-center px-4 z-10">
                      {(() => {
                        const matchPart = stream.title.includes(': ') ? stream.title.split(': ')[1] : stream.title;
                        const teams = matchPart.split(' vs ');
                        return teams.length === 2 ? (
                          <div className="space-y-1">
                            <div className="text-xs text-gray-400 uppercase tracking-wider">{stream.title.includes(': ') ? stream.title.split(': ')[0] : stream.sport_type}</div>
                            <div className="flex items-center justify-center gap-3">
                              <span className="text-lg font-bold text-white">{teams[0]}</span>
                              <span className="text-sm text-gray-500 font-medium">vs</span>
                              <span className="text-lg font-bold text-white">{teams[1]}</span>
                            </div>
                          </div>
                        ) : (<div className="text-lg font-bold text-white">{stream.title}</div>);
                      })()}
                    </div>
                    <div className="absolute top-3 left-3 flex items-center gap-2">
                      <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-gray-700/80 backdrop-blur-sm">
                        <span className="text-[10px] font-bold text-gray-300">ENDED</span>
                      </div>
                    </div>
                    <div className="absolute bottom-3 left-3">
                      <span className={`px-2 py-1 rounded-md text-[10px] font-semibold capitalize backdrop-blur-sm ${sport.bg} ${sport.text} border ${sport.border}`}>{stream.sport_type}</span>
                    </div>
                    <div className="absolute bottom-3 right-3 flex items-center gap-1.5 px-2 py-1 rounded-md bg-black/60 backdrop-blur-sm text-gray-300">
                      <Clock className="w-3 h-3" />
                      <span className="text-[10px]">{getDuration(stream.start_time, stream.ended_at)}</span>
                    </div>
                    <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-all duration-300">
                      <div className="w-12 h-12 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 scale-75 group-hover:scale-100 border border-white/20">
                        <Play className="w-5 h-5 text-white ml-0.5" />
                      </div>
                    </div>
                  </div>
                  <div className="p-4">
                    <h3 className="text-sm font-semibold text-white group-hover:text-indigo-400 transition-colors truncate mb-1">{stream.title}</h3>
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>{stream.ended_at ? getTimeAgo(stream.ended_at) : getTimeAgo(stream.start_time)}</span>
                      {stream.venue && <span className="flex items-center gap-1 truncate max-w-[140px]"><MapPin className="w-3 h-3 flex-shrink-0" />{stream.venue}</span>}
                    </div>
                    <div className="mt-3 flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePlayStream(stream);
                        }}
                        disabled={!stream.recording_url}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                      >
                        Watch
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleShareStream(stream);
                        }}
                        disabled={!stream.recording_url}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-800 text-gray-300 text-xs font-semibold hover:bg-gray-700 hover:text-white disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                      >
                        <Share2 className="w-3 h-3" /> Share
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!stream.recording_url) {
                            toast({ title: 'Recording Not Ready', description: 'Replay URL is not available yet.', variant: 'destructive' });
                            return;
                          }
                          setTrimTarget(stream);
                        }}
                        disabled={!stream.recording_url}
                        className="px-3 py-1.5 rounded-lg bg-gray-800 text-cyan-400 text-xs font-semibold hover:bg-gray-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                      >
                        Trim
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleCreateHighlight(stream, e)}
                        disabled={!stream.recording_url}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 ${
                          isPremium
                            ? 'bg-amber-600/20 text-amber-400 hover:bg-amber-600/30 disabled:opacity-60 disabled:cursor-not-allowed border border-amber-500/30'
                            : 'bg-purple-600/20 text-purple-400 hover:bg-purple-600/30 disabled:opacity-60 disabled:cursor-not-allowed border border-purple-500/30'
                        }`}
                      >
                        {isPremium ? <Sparkles className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        Highlight
                      </button>
                    </div>
                    {!stream.recording_url && (
                      <p className="text-[11px] text-amber-400 mt-2">Replay is still processing.</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {selectedStream && selectedStream.recording_url && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm p-4 sm:p-6">
          <div className="max-w-6xl mx-auto h-full flex flex-col">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-bold text-white truncate">{selectedStream.title}</h2>
                <p className="text-sm text-gray-400 truncate">{selectedStream.description || 'Previous stream replay'}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStream(null)}
                className="w-10 h-10 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 rounded-2xl overflow-hidden border border-gray-800 bg-gray-950">
              <VideoPlayer
                src={selectedStream.recording_url}
                title={selectedStream.title}
                poster={selectedStream.thumbnail_url || undefined}
                autoPlay
                onClose={() => setSelectedStream(null)}
                className="w-full h-full"
              />
            </div>
          </div>
        </div>
      )}

      {trimTarget?.recording_url && (
        <VideoTrimModal
          isOpen={!!trimTarget}
          src={trimTarget.recording_url}
          title={trimTarget.title}
          onClose={() => setTrimTarget(null)}
        />
      )}

      {showUpgradeModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden shadow-2xl shadow-black/50">
            <div className="px-6 py-8 text-center">
              <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
                <Lock className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Premium Feature</h3>
              <p className="text-gray-400 text-sm mb-6">
                Create highlights from recorded videos with our Pro or Enterprise plans. Upgrade now to unlock this feature.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowUpgradeModal(false)}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    setShowUpgradeModal(false);
                    setCurrentView('subscription');
                  }}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-medium hover:shadow-lg hover:shadow-purple-500/25 transition-all flex items-center justify-center gap-2"
                >
                  <Crown className="w-4 h-4" />
                  Upgrade Plan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {highlightTarget?.recording_url && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden shadow-2xl shadow-black/50">
            <div className="px-6 py-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl flex items-center justify-center">
                  <Sparkles className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Create Highlight</h3>
                  <p className="text-xs text-gray-500">From: {highlightTarget.title}</p>
                </div>
              </div>
              
              <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4 mb-6">
                <p className="text-sm text-gray-300 mb-3">Select the key moments from this recording and create a highlight clip:</p>
                <input
                  type="text"
                  placeholder="Highlight title (e.g., Best Plays)"
                  className="w-full px-3 py-2 rounded-lg bg-gray-900 border border-gray-700 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-amber-500/50"
                />
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setHighlightTarget(null)}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    setHighlightTarget(null);
                    toast({
                      title: 'Feature Coming Soon',
                      description: 'Advanced highlight creation editor will be available soon.',
                    });
                  }}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 text-white font-medium hover:shadow-lg hover:shadow-amber-500/25 transition-all flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  Create
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PreviousStreamsPage;
