import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

const AdminUsageDashboard: React.FC = () => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [usageRows, setUsageRows] = useState<any[]>([]);
  const [summary, setSummary] = useState<Record<string, { count: number; last: string }>>({});

  useEffect(() => {
    if (!profile || profile.role !== 'admin') return;
    const load = async () => {
      setLoading(true);
      try {
        // Fetch AI usage for the last 30 days (limit to 5000)
        const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const { data } = await supabase.from('ai_usage').select('*').gte('created_at', since).order('created_at', { ascending: false }).limit(5000);
        const rows = data || [];
        setUsageRows(rows);

        const map: Record<string, {count:number; last:string}> = {};
        for (const r of rows) {
          const u = r.user_id || 'unknown';
          if (!map[u]) map[u] = { count: 0, last: r.created_at };
          map[u].count += 1;
          if (new Date(r.created_at) > new Date(map[u].last)) map[u].last = r.created_at;
        }

        // Fetch user profiles for listed ids
        const userIds = Object.keys(map).filter(id => id && id !== 'unknown');
        let usersById: Record<string, any> = {};
        if (userIds.length) {
          const { data: users } = await supabase.from('users').select('id,name,email,subscription').in('id', userIds).limit(1000);
          usersById = (users || []).reduce((acc:any, u:any) => { acc[u.id] = u; return acc; }, {});
        }

        // attach names
        const final: Record<string, {count:number; last:string}> = {};
        for (const id of Object.keys(map)) {
          const info = map[id];
          const user = usersById[id];
          final[id] = { count: info.count, last: info.last };
          if (user) final[id].last = info.last;
        }

        setSummary(final);
      } catch (err) {
        console.error(err);
      } finally { setLoading(false); }
    };
    load();
  }, [profile]);

  if (!profile || profile.role !== 'admin') return <div className="p-6">Access denied</div>;

  return (
    <div className="relative">
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <h2 className="text-2xl font-bold mb-4">AI Usage Dashboard (30d)</h2>
        {loading && <div>Loading...</div>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-gray-900/50 border border-gray-800/50 p-4">
            <h3 className="font-semibold mb-2">Per-user summary</h3>
            <div className="space-y-2">
              {Object.keys(summary).length === 0 && <div className="text-sm text-gray-400">No usage in the selected period.</div>}
              {Object.keys(summary).map(uid => (
                <div key={uid} className="flex justify-between">
                  <div>
                    <div className="font-medium">{uid}</div>
                    <div className="text-xs text-gray-400">Last: {new Date(summary[uid].last).toLocaleString()}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold">{summary[uid].count}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-gray-900/50 border border-gray-800/50 p-4">
            <h3 className="font-semibold mb-2">Recent usage entries</h3>
            <div className="space-y-2 max-h-80 overflow-auto">
              {usageRows.length === 0 && <div className="text-sm text-gray-400">No recent entries.</div>}
              {usageRows.slice(0,200).map(r => (
                <div key={r.id} className="border-b border-gray-800 pb-2">
                  <div className="text-sm"><span className="font-medium">{r.user_id}</span> — {r.model}</div>
                  <div className="text-xs text-gray-400">{new Date(r.created_at).toLocaleString()} — tokens: {r.total_tokens ?? 'n/a'}</div>
                  <div className="text-xs text-gray-300 truncate">{r.prompt_summary}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminUsageDashboard;
