import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { toast } from '@/components/ui/use-toast';
import {
  Heart, Send, Clock, CheckCircle, AlertTriangle, Filter,
  User, ChevronDown, Loader2, BookOpen, HandMetal, Search, X, Plus
} from 'lucide-react';

interface PrayerRequest {
  id: string;
  user_id: string | null;
  channel_id: string | null;
  name: string;
  request_text: string;
  is_urgent: boolean;
  status: 'pending' | 'prayed';
  created_at: string;
  prayed_at: string | null;
  prayed_by: string | null;
}

const PrayerRequests: React.FC = () => {
  const { isAuthenticated, user, profile } = useAuth();
  const { setShowAuthModal } = useAppContext();
  const [requests, setRequests] = useState<PrayerRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'prayed' | 'urgent'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Form state
  const [formName, setFormName] = useState('');
  const [formText, setFormText] = useState('');
  const [formUrgent, setFormUrgent] = useState(false);

  const isHost = profile?.role === 'admin' || profile?.role === 'broadcaster';

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('prayer_requests')
        .select('*')
        .is('room_code', null)
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      setRequests(data || []);
    } catch (err: any) {
      console.error('Error fetching prayer requests:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests();

    // Real-time subscription
    const channel = supabase
      .channel('prayer-requests-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'prayer_requests' }, () => {
        fetchRequests();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [fetchRequests]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }
    if (!formName.trim() || !formText.trim()) {
      toast({ title: 'Missing fields', description: 'Please fill in your name and prayer request.' });
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.from('prayer_requests').insert({
        user_id: user?.id,
        name: formName.trim(),
        request_text: formText.trim(),
        is_urgent: formUrgent,
        status: 'pending',
      });

      if (error) throw error;

      toast({ title: 'Prayer Request Submitted', description: 'Your prayer request has been submitted. We are praying with you.' });
      setFormName('');
      setFormText('');
      setFormUrgent(false);
      setShowForm(false);
      fetchRequests();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  const markAsPrayed = async (id: string) => {
    try {
      const { error } = await supabase
        .from('prayer_requests')
        .update({ status: 'prayed', prayed_at: new Date().toISOString(), prayed_by: user?.id })
        .eq('id', id);

      if (error) throw error;
      toast({ title: 'Marked as Prayed', description: 'This prayer request has been marked as prayed for.' });
      fetchRequests();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const deleteRequest = async (id: string) => {
    try {
      const { error } = await supabase.from('prayer_requests').delete().eq('id', id);
      if (error) throw error;
      toast({ title: 'Deleted', description: 'Prayer request removed.' });
      fetchRequests();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
  };

  const filteredRequests = requests.filter(r => {
    if (filter === 'pending' && r.status !== 'pending') return false;
    if (filter === 'prayed' && r.status !== 'prayed') return false;
    if (filter === 'urgent' && !r.is_urgent) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return r.name.toLowerCase().includes(q) || r.request_text.toLowerCase().includes(q);
    }
    return true;
  });

  const stats = {
    total: requests.length,
    pending: requests.filter(r => r.status === 'pending').length,
    prayed: requests.filter(r => r.status === 'prayed').length,
    urgent: requests.filter(r => r.is_urgent && r.status === 'pending').length,
  };

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-12">
      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-br from-purple-900/40 via-gray-950 to-indigo-900/30 border-b border-purple-500/10">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGRlZnM+PHBhdHRlcm4gaWQ9ImciIHdpZHRoPSI2MCIgaGVpZ2h0PSI2MCIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+PHBhdGggZD0iTTAgMGg2MHY2MEgweiIgZmlsbD0ibm9uZSIvPjxjaXJjbGUgY3g9IjMwIiBjeT0iMzAiIHI9IjEiIGZpbGw9InJnYmEoMTY4LDg1LDI0NywwLjA4KSIvPjwvcGF0dGVybj48L2RlZnM+PHJlY3QgZmlsbD0idXJsKCNnKSIgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIvPjwvc3ZnPg==')] opacity-50" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center shadow-lg shadow-purple-500/25">
                  <HandMetal className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl sm:text-4xl font-bold text-white">Prayer Requests</h1>
                  <p className="text-purple-300/70 text-sm mt-1">Submit your prayer requests and stand in faith together</p>
                </div>
              </div>
              <p className="text-gray-400 max-w-xl mt-2">
                "Again, truly I tell you that if two of you on earth agree about anything they ask for, it will be done for them by my Father in heaven." — Matthew 18:19
              </p>
            </div>
            <button
              onClick={() => {
                if (!isAuthenticated) { setShowAuthModal(true); return; }
                setShowForm(true);
              }}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 text-white font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all"
            >
              <Plus className="w-5 h-5" />
              Submit Prayer Request
            </button>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8">
            {[
              { label: 'Total Requests', value: stats.total, icon: BookOpen, color: 'purple' },
              { label: 'Pending Prayer', value: stats.pending, icon: Clock, color: 'amber' },
              { label: 'Prayed For', value: stats.prayed, icon: CheckCircle, color: 'emerald' },
              { label: 'Urgent', value: stats.urgent, icon: AlertTriangle, color: 'red' },
            ].map((stat) => (
              <div key={stat.label} className="bg-gray-900/60 backdrop-blur-sm border border-gray-800/50 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <stat.icon className={`w-4 h-4 ${stat.color === 'purple' ? 'text-purple-400' : stat.color === 'amber' ? 'text-amber-400' : stat.color === 'emerald' ? 'text-emerald-400' : 'text-red-400'}`} />
                  <span className="text-xs text-gray-500 uppercase tracking-wider">{stat.label}</span>
                </div>
                <div className="text-2xl font-bold text-white">{stat.value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        {/* Filters */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-2 flex-wrap">
            {(['all', 'pending', 'prayed', 'urgent'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  filter === f
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                    : 'bg-gray-900/60 text-gray-400 border border-gray-800/50 hover:text-white hover:bg-gray-800/60'
                }`}
              >
                {f === 'all' ? 'All' : f === 'pending' ? 'Pending' : f === 'prayed' ? 'Prayed For' : 'Urgent'}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              type="text"
              placeholder="Search requests..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-gray-900/60 border border-gray-800/50 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50"
            />
          </div>
        </div>

        {/* Submit Form Modal */}
        {showForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-lg shadow-2xl">
              <div className="flex items-center justify-between p-6 border-b border-gray-800/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center">
                    <HandMetal className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-white">Submit Prayer Request</h3>
                    <p className="text-xs text-gray-500">Your request will be shared with the prayer team</p>
                  </div>
                </div>
                <button onClick={() => setShowForm(false)} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Your Name</label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Prayer Request</label>
                  <textarea
                    value={formText}
                    onChange={(e) => setFormText(e.target.value)}
                    placeholder="Share your prayer request..."
                    rows={4}
                    className="w-full px-4 py-2.5 bg-gray-800/60 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500/50 resize-none"
                    required
                  />
                </div>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formUrgent}
                    onChange={(e) => setFormUrgent(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-red-500 focus:ring-red-500"
                  />
                  <div>
                    <span className="text-sm font-medium text-white">Mark as Urgent</span>
                    <p className="text-xs text-gray-500">This will prioritize your request for immediate prayer</p>
                  </div>
                </label>
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="flex-1 px-4 py-2.5 rounded-lg bg-gray-800 text-gray-300 hover:text-white transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-pink-600 text-white font-semibold hover:shadow-lg disabled:opacity-50"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    {submitting ? 'Submitting...' : 'Submit Request'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Prayer Requests List */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="text-center py-20">
            <HandMetal className="w-16 h-16 text-gray-700 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-400 mb-2">No Prayer Requests</h3>
            <p className="text-gray-500 mb-6">
              {filter !== 'all' ? 'No requests match this filter.' : 'Be the first to submit a prayer request.'}
            </p>
            <button
              onClick={() => {
                if (!isAuthenticated) { setShowAuthModal(true); return; }
                setShowForm(true);
              }}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 text-white font-semibold"
            >
              Submit Prayer Request
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRequests.map((req) => (
              <div
                key={req.id}
                className={`bg-gray-900/60 backdrop-blur-sm border rounded-xl p-5 transition-all hover:border-purple-500/30 ${
                  req.is_urgent && req.status === 'pending'
                    ? 'border-red-500/30 bg-red-950/10'
                    : req.status === 'prayed'
                    ? 'border-emerald-500/20 bg-emerald-950/5'
                    : 'border-gray-800/50'
                }`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                      req.status === 'prayed' ? 'bg-emerald-500/15' : req.is_urgent ? 'bg-red-500/15' : 'bg-purple-500/15'
                    }`}>
                      <User className={`w-4 h-4 ${
                        req.status === 'prayed' ? 'text-emerald-400' : req.is_urgent ? 'text-red-400' : 'text-purple-400'
                      }`} />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white">{req.name}</h4>
                      <p className="text-[10px] text-gray-500">
                        {new Date(req.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {req.is_urgent && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-red-500/15 text-red-400 border border-red-500/25">
                        URGENT
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                      req.status === 'prayed'
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                        : 'bg-amber-500/15 text-amber-400 border border-amber-500/25'
                    }`}>
                      {req.status === 'prayed' ? 'PRAYED' : 'PENDING'}
                    </span>
                  </div>
                </div>

                <p className="text-sm text-gray-300 leading-relaxed mb-4 line-clamp-4">{req.request_text}</p>

                {req.status === 'prayed' && req.prayed_at && (
                  <p className="text-xs text-emerald-400/70 mb-3">
                    Prayed for on {new Date(req.prayed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </p>
                )}

                {isHost && req.status === 'pending' && (
                  <div className="flex gap-2 pt-2 border-t border-gray-800/50">
                    <button
                      onClick={() => markAsPrayed(req.id)}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/10 text-emerald-400 text-xs font-medium hover:bg-emerald-500/20 transition-colors"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      Mark as Prayed
                    </button>
                    <button
                      onClick={() => deleteRequest(req.id)}
                      className="px-3 py-2 rounded-lg bg-red-500/10 text-red-400 text-xs font-medium hover:bg-red-500/20 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default PrayerRequests;
