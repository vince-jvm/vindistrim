import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Clock, DollarSign, RefreshCw } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';

type DonationStatus = 'pending' | 'received';
type DonationFilter = 'all' | DonationStatus;

interface AdminDonation {
  id: string;
  user_id: string | null;
  donor_name: string | null;
  donor_email: string | null;
  amount: number;
  currency: string;
  method: string;
  reference: string | null;
  message: string | null;
  status: DonationStatus;
  created_at: string;
  received_at: string | null;
  received_by: string | null;
}

const formatDonationAmount = (amount: number, currency: string) => {
  const formattedAmount = (Number(amount) / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency === 'ZMW' ? `K${formattedAmount}` : `${currency} ${formattedAmount}`;
};

const formatMethod = (method: string) =>
  method.replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const AdminDonations: React.FC = () => {
  const { user } = useAuth();
  const [donations, setDonations] = useState<AdminDonation[]>([]);
  const [filter, setFilter] = useState<DonationFilter>('pending');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const fetchDonations = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const { data, error } = await supabase
        .from('donations')
        .select('id,user_id,donor_name,donor_email,amount,currency,method,reference,message,status,created_at,received_at,received_by')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setDonations((data || []) as AdminDonation[]);
    } catch (error) {
      console.error('Error loading admin donations:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Could not load donations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDonations();
  }, [fetchDonations]);

  const filteredDonations = useMemo(
    () => donations.filter((donation) => filter === 'all' || donation.status === filter),
    [donations, filter],
  );
  const pendingCount = donations.filter((donation) => donation.status === 'pending').length;
  const receivedTotal = donations
    .filter((donation) => donation.status === 'received')
    .reduce((total, donation) => total + Number(donation.amount), 0);

  const handleConfirmReceived = async (donation: AdminDonation) => {
    if (!user?.id || donation.status !== 'pending') return;
    const donorName = donation.donor_name?.trim() || 'this donor';
    if (!window.confirm(`Confirm you received ${formatDonationAmount(donation.amount, donation.currency)} from ${donorName}?`)) {
      return;
    }

    setConfirmingId(donation.id);
    try {
      const receivedAt = new Date().toISOString();
      const { data, error } = await supabase
        .from('donations')
        .update({
          status: 'received',
          received_at: receivedAt,
          received_by: user.id,
        })
        .eq('id', donation.id)
        .eq('status', 'pending')
        .select('id,status,received_at,received_by')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('This donation was already updated. Refresh the list and try again.');

      setDonations((current) => current.map((item) => item.id === donation.id
        ? { ...item, status: 'received', received_at: data.received_at, received_by: data.received_by }
        : item));
      toast({
        title: 'Donation confirmed',
        description: `${formatDonationAmount(donation.amount, donation.currency)} from ${donorName} is marked received.`,
      });
    } catch (error) {
      console.error('Error confirming donation receipt:', error);
      toast({
        title: 'Could not confirm donation',
        description: error instanceof Error ? error.message : 'Please refresh and try again.',
        variant: 'destructive',
      });
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <section className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white">Donation review</h2>
          <p className="mt-1 text-sm text-gray-400">Verify transfers before confirming them as received.</p>
        </div>
        <button
          type="button"
          onClick={() => void fetchDonations()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm text-gray-200 transition-colors hover:bg-gray-700 disabled:cursor-wait disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
          <div className="flex items-center gap-2 text-sm text-amber-300">
            <Clock className="h-4 w-4" /> Awaiting confirmation
          </div>
          <p className="mt-2 text-2xl font-bold text-white">{pendingCount}</p>
        </div>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5">
          <div className="flex items-center gap-2 text-sm text-emerald-300">
            <DollarSign className="h-4 w-4" /> Confirmed donations
          </div>
          <p className="mt-2 text-2xl font-bold text-white">{formatDonationAmount(receivedTotal, 'ZMW')}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" aria-label="Filter donations">
        {([
          ['pending', 'Pending'],
          ['received', 'Received'],
          ['all', 'All donations'],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            aria-pressed={filter === value}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              filter === value
                ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                : 'bg-gray-900 text-gray-400 border border-gray-800 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {errorMessage && (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          Could not load donations: {errorMessage}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-800 bg-gray-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left">
            <thead className="bg-gray-800/60 text-xs uppercase tracking-wide text-gray-400">
              <tr>
                <th className="px-4 py-3">Donor</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3">Status / action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {filteredDonations.map((donation) => (
                <tr key={donation.id} className="align-top text-sm text-gray-200">
                  <td className="px-4 py-4">
                    <p className="font-semibold text-white">{donation.donor_name || 'Anonymous donor'}</p>
                    <p className="mt-1 text-xs text-gray-400">{donation.donor_email || 'No email provided'}</p>
                    {donation.message && <p className="mt-2 max-w-xs whitespace-pre-wrap text-xs text-gray-400">{donation.message}</p>}
                  </td>
                  <td className="px-4 py-4 font-semibold text-white">
                    {formatDonationAmount(donation.amount, donation.currency)}
                  </td>
                  <td className="px-4 py-4 capitalize">{formatMethod(donation.method || 'other')}</td>
                  <td className="px-4 py-4 text-gray-300">{donation.reference || '—'}</td>
                  <td className="px-4 py-4 text-gray-400">
                    {new Date(donation.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-4">
                    {donation.status === 'received' ? (
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                          <Check className="h-3.5 w-3.5" /> Received
                        </span>
                        {donation.received_at && (
                          <p className="text-xs text-gray-500">{new Date(donation.received_at).toLocaleString()}</p>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleConfirmReceived(donation)}
                        disabled={confirmingId === donation.id}
                        title="Confirm only after verifying the transfer was received"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 disabled:cursor-wait disabled:opacity-60"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {confirmingId === donation.id ? 'Saving...' : 'Confirm received'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && filteredDonations.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-gray-500">
                    {filter === 'pending' ? 'No donations are awaiting confirmation.' : 'No donations found.'}
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-gray-500">
                    Loading donations...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};

export default AdminDonations;
