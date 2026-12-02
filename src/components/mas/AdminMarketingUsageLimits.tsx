import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Loader2, RefreshCw, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Limit = number | null;
type AccountLimits = {
  user_id: string;
  name: string;
  email: string;
  role: string;
  subscription: string;
  store_names: string | null;
  daily_copy_limit: Limit;
  daily_image_limit: Limit;
  monthly_video_limit: Limit;
  default_daily_copy_limit: number;
  default_daily_image_limit: number;
  default_monthly_video_limit: number;
  copy_used_today: number;
  images_used_today: number;
  videos_used_month: number;
};
type LimitField = 'daily_copy_limit' | 'daily_image_limit' | 'monthly_video_limit';

const fields: Array<{ key: LimitField; label: string; defaultKey: keyof AccountLimits }> = [
  { key: 'daily_copy_limit', label: 'AI text / month', defaultKey: 'default_daily_copy_limit' },
  { key: 'daily_image_limit', label: 'Posters / month', defaultKey: 'default_daily_image_limit' },
  { key: 'monthly_video_limit', label: 'Video renders / month', defaultKey: 'default_monthly_video_limit' },
];

const AdminMarketingUsageLimits: React.FC = () => {
  const [accounts, setAccounts] = useState<AccountLimits[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingFor, setSavingFor] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setMessage('');
    const { data, error } = await supabase.rpc('admin_list_marketing_studio_account_limits');
    if (error) {
      setMessage(error.message || 'Could not load account usage limits.');
      setLoading(false);
      return;
    }
    setAccounts((data || []) as AccountLimits[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filteredAccounts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return accounts;
    return accounts.filter((account) => `${account.name} ${account.email}`.toLowerCase().includes(term));
  }, [accounts, search]);

  const updateLimit = (userId: string, field: LimitField, value: string) => {
    setAccounts((current) => current.map((account) => account.user_id === userId
      ? { ...account, [field]: value === '' ? null : Math.max(0, Math.floor(Number(value) || 0)) }
      : account));
  };

  const saveLimits = async (account: AccountLimits, useDefaults = false) => {
    setSavingFor(account.user_id);
    setMessage('');
    const { error } = await supabase.rpc('admin_set_marketing_studio_account_limits', {
      p_user_id: account.user_id,
      p_daily_copy_limit: useDefaults ? null : account.daily_copy_limit,
      p_daily_image_limit: useDefaults ? null : account.daily_image_limit,
      p_monthly_video_limit: useDefaults ? null : account.monthly_video_limit,
    });
    if (error) setMessage(`${account.name}: ${error.message}`);
    else {
      setMessage(useDefaults ? `Limits for ${account.name} now inherit system defaults.` : `Limits saved for ${account.name}.`);
      await load();
    }
    setSavingFor(null);
  };

  return <section className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="text-xl font-semibold text-white">Ad usage limits</h2>
        <p className="mt-1 max-w-3xl text-sm leading-5 text-gray-400">Set per-account monthly text, poster, and video allowances. Leave a field blank to inherit the plan allowance or system default.</p>
      </div>
      <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-gray-200 hover:bg-gray-800 disabled:opacity-50"><RefreshCw className="h-4 w-4" />Refresh</button>
    </div>

    {message && <p role="status" className="border-l-2 border-cyan-400 bg-gray-900 px-3 py-2 text-sm text-gray-200">{message}</p>}

    <label className="relative block max-w-md">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find an account by name or email" className="w-full rounded-lg border border-gray-700 bg-gray-900 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-gray-500 focus:border-cyan-500 focus:outline-none" />
    </label>

    {loading ? <div className="flex items-center gap-2 py-10 text-sm text-gray-400"><Loader2 className="h-4 w-4 animate-spin" />Loading accounts...</div> : (
      <div className="overflow-x-auto rounded-xl border border-gray-800 bg-gray-900">
        <table className="min-w-[980px] w-full text-left text-sm">
          <thead className="bg-gray-800/70 text-xs uppercase text-gray-400">
            <tr><th className="px-4 py-3">Account</th><th className="px-4 py-3">Usage this month</th>{fields.map((field) => <th key={field.key} className="px-4 py-3">{field.label}</th>)}<th className="px-4 py-3">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {filteredAccounts.map((account) => <tr key={account.user_id} className="align-top hover:bg-gray-800/30">
              <td className="px-4 py-4"><p className="font-medium text-white">{account.name}</p><p className="mt-1 text-xs text-gray-400">{account.email}</p><p className="mt-1 text-xs capitalize text-gray-500">{account.subscription} · {account.role}</p><p className="mt-1 text-xs text-cyan-300">Store: {account.store_names || 'Not linked'}</p></td>
              <td className="whitespace-nowrap px-4 py-4 text-xs leading-5 text-gray-300">Text {account.copy_used_today}<br />Posters {account.images_used_today}<br />Videos {account.videos_used_month}</td>
              {fields.map((field) => <td key={field.key} className="px-4 py-4">
                <input type="number" min="0" step="1" value={account[field.key] ?? ''} placeholder={`Default ${account[field.defaultKey] === 2147483647 ? 'Unlimited' : account[field.defaultKey]}`} onChange={(event) => updateLimit(account.user_id, field.key, event.target.value)} aria-label={`${field.label} limit for ${account.email}`} className="w-36 rounded-md border border-gray-700 bg-gray-950 px-3 py-2 text-white placeholder:text-gray-500 focus:border-cyan-500 focus:outline-none" />
                <p className="mt-1 text-[11px] text-gray-500">Default: {account[field.defaultKey] === 2147483647 ? 'Unlimited' : account[field.defaultKey]}</p>
              </td>)}
              <td className="px-4 py-4"><div className="flex flex-col items-start gap-2">
                <button onClick={() => void saveLimits(account)} disabled={savingFor === account.user_id} className="inline-flex items-center gap-1 rounded-md bg-cyan-600 px-3 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50">{savingFor === account.user_id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Save</button>
                <button onClick={() => void saveLimits(account, true)} disabled={savingFor === account.user_id} className="text-xs text-gray-400 hover:text-white disabled:opacity-50">Use defaults</button>
              </div></td>
            </tr>)}
            {!filteredAccounts.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-400">No matching accounts.</td></tr>}
          </tbody>
        </table>
      </div>
    )}
  </section>;
};

export default AdminMarketingUsageLimits;
