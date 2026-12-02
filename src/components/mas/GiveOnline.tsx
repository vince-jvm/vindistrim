import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import {
  Heart, DollarSign, Send, History, Target, TrendingUp,
  CreditCard, Phone, Globe, Copy, Check, ExternalLink,
  Loader2, ChevronDown, Gift, Users, Award, Smartphone, Wallet
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface Donation {
  id: string;
  amount: number;
  currency: string;
  method: string;
  reference: string | null;
  message: string | null;
  donor_name: string | null;
  status: 'pending' | 'received';
  received_at: string | null;
  created_at: string;
}

const GIVING_METHODS = [
  {
    id: 'mtn-momo',
    name: 'MTN MoMo',
    icon: <Phone className="w-6 h-6" />,
    color: 'from-amber-500 to-yellow-600',
    bgGlow: 'bg-amber-500/10',
    borderColor: 'border-amber-500/30',
    textColor: 'text-amber-400',
    details: 'Vincent Miyende\n+260 769 218 841',
    instructions: 'Send via MTN Mobile Money (MoMo) to the number above. Please include your name in the transaction reference.',
  },
  {
    id: 'airtel-money',
    name: 'Airtel Money',
    icon: <Smartphone className="w-6 h-6" />,
    color: 'from-red-500 to-rose-600',
    bgGlow: 'bg-red-500/10',
    borderColor: 'border-red-500/30',
    textColor: 'text-red-400',
    details: 'Vincent Miyende\n+260 769 218 841',
    instructions: 'Send via Airtel Money to the number above. Please include your name in the transaction reference.',
  },
  {
    id: 'zamtel-kwacha',
    name: 'Zamtel Kwacha',
    icon: <Wallet className="w-6 h-6" />,
    color: 'from-green-500 to-emerald-600',
    bgGlow: 'bg-green-500/10',
    borderColor: 'border-green-500/30',
    textColor: 'text-green-400',
    details: 'Vincent Miyende\n+260 769 218 841',
    instructions: 'Send via Zamtel Kwacha to the number above. Please include your name in the transaction reference.',
  },
  {
    id: 'mukuru',
    name: 'Mukuru',
    icon: <Send className="w-6 h-6" />,
    color: 'from-orange-500 to-amber-600',
    bgGlow: 'bg-orange-500/10',
    borderColor: 'border-orange-500/30',
    textColor: 'text-orange-400',
    details: 'Vincent Miyende\nMTN +260 769 218 841',
    instructions: 'Send to Vincent Miyende via Mukuru using the phone number above. Available at any Mukuru agent or via the Mukuru app.',
  },
  {
    id: 'paypal',
    name: 'PayPal',
    icon: <Globe className="w-6 h-6" />,
    color: 'from-blue-500 to-blue-600',
    bgGlow: 'bg-blue-500/10',
    borderColor: 'border-blue-500/30',
    textColor: 'text-blue-400',
    details: 'vincejvm1993@gmail.com',
    link: 'https://paypal.me/vincejvm1993',
    instructions: 'Click the button below to send via PayPal.me or send directly to the email address. (For international donors)',
  },
];

const MONTHLY_GOAL = 5000000; // K50,000 in ngwee (cents)

const formatKwacha = (ngwee: number) => `K${(ngwee / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const GiveOnline: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [selectedMethod, setSelectedMethod] = useState('mtn-momo');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [donorName, setDonorName] = useState('');
  const [donorEmail, setDonorEmail] = useState('');
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [myDonations, setMyDonations] = useState<Donation[]>([]);
  const [totalGiven, setTotalGiven] = useState(0);
  const [monthlyTotal, setMonthlyTotal] = useState(0);
  const [donorCount, setDonorCount] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState('');

  const fetchDonations = useCallback(async () => {
    const { data: summaryData, error: summaryError } = await supabase.rpc('get_public_donation_summary');
    if (summaryError) {
      console.error('Error fetching public donation summary:', summaryError.message);
      setMonthlyTotal(0);
      setDonorCount(0);
    } else {
      const summary = summaryData?.[0];
      setMonthlyTotal(Number(summary?.monthly_total ?? 0));
      setDonorCount(Number(summary?.donor_count ?? 0));
    }

    if (user?.id) {
      const { data, error } = await supabase.from('donations').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (error) {
        console.error('Error fetching donation history:', error.message);
        setMyDonations([]);
        setTotalGiven(0);
      } else {
        const donations = (data || []) as Donation[];
        setMyDonations(donations);
        setTotalGiven(donations.filter(donation => donation.status === 'received').reduce((sum, donation) => sum + donation.amount, 0));
      }
    }
  }, [user?.id]);

  useEffect(() => { fetchDonations(); }, [fetchDonations]);

  const handleSubmitDonation = async () => {
    if (!amount || parseFloat(amount) <= 0) { toast({ title: 'Enter amount', description: 'Please enter a valid donation amount.' }); return; }
    if (!donorName.trim()) { toast({ title: 'Enter name', description: 'Please enter your name.' }); return; }

    setSubmitting(true);
    try {
      const { error } = await supabase.from('donations').insert({
        user_id: user?.id || null,
        amount: Math.round(parseFloat(amount) * 100),
        currency: 'ZMW',
        method: selectedMethod,
        reference: reference.trim() || null,
        message: message.trim() || null,
        donor_name: donorName.trim(),
        donor_email: donorEmail.trim() || null,
        status: 'pending',
      });
      if (error) {
        console.error('Error recording donation:', error.message);
        toast({
          title: 'Donation not recorded',
          description: 'Your transfer may still have completed. Please keep your transaction reference and try again.',
          variant: 'destructive',
        });
        return;
      }

      toast({ title: 'Donation Submitted', description: 'Thank you. An admin will confirm receipt after verifying the transfer.' });
      setAmount(''); setMessage(''); setReference('');
      await fetchDonations();
    } catch (err) {
      console.error('Unexpected error recording donation:', err);
      toast({ title: 'Error', description: 'Failed to record donation. Please try again.', variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopied(label);
    toast({ title: 'Copied!', description: `${label} copied to clipboard.` });
    setTimeout(() => setCopied(''), 2000);
  };

  const progressPercent = Math.min((monthlyTotal / MONTHLY_GOAL) * 100, 100);
  const currentMethod = GIVING_METHODS.find(m => m.id === selectedMethod)!;

  return (
    <div className="min-h-screen bg-gray-950 pt-16 pb-12">
      {/* Hero */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute top-0 left-1/4 w-[600px] h-[300px] bg-emerald-500/8 rounded-full blur-[150px]" />
          <div className="absolute bottom-0 right-1/4 w-[500px] h-[250px] bg-purple-500/8 rounded-full blur-[120px]" />
        </div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-6">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <div className="flex items-center justify-center gap-2 mb-4">
              <div className="px-4 py-2 rounded-full bg-emerald-500/15 border border-emerald-500/30">
                <span className="text-sm font-bold text-emerald-400 flex items-center gap-2"><Heart className="w-4 h-4" /> GIVE ONLINE</span>
              </div>
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white mb-3">Support the Ministry</h1>
            <p className="text-gray-400 text-lg">Your generous giving helps us spread the gospel and support communities across Zambia and beyond.</p>
          </div>

          {/* Community Thermometer */}
          <div className="max-w-xl mx-auto mb-8">
            <div className="p-6 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Target className="w-5 h-5 text-emerald-400" />
                  <span className="text-sm font-semibold text-white">Monthly Giving Goal</span>
                </div>
                <span className="text-sm text-emerald-400 font-bold">{progressPercent.toFixed(0)}%</span>
              </div>
              <div className="w-full h-4 rounded-full bg-gray-800 overflow-hidden mb-3">
                <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-green-400 transition-all duration-1000"
                  style={{ width: `${progressPercent}%` }} />
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400">{formatKwacha(monthlyTotal)} raised</span>
                <span className="text-gray-500">Goal: {formatKwacha(MONTHLY_GOAL)}</span>
              </div>
              <div className="grid grid-cols-3 gap-3 mt-4">
                <div className="text-center p-3 rounded-xl bg-gray-800/50">
                  <Wallet className="w-5 h-5 text-emerald-400 mx-auto mb-1" />
                  <div className="text-lg font-bold text-white">{formatKwacha(monthlyTotal)}</div>
                  <div className="text-[10px] text-gray-500">This Month</div>
                </div>
                <div className="text-center p-3 rounded-xl bg-gray-800/50">
                  <Users className="w-5 h-5 text-purple-400 mx-auto mb-1" />
                  <div className="text-lg font-bold text-white">{donorCount}</div>
                  <div className="text-[10px] text-gray-500">Donors</div>
                </div>
                <div className="text-center p-3 rounded-xl bg-gray-800/50">
                  <Award className="w-5 h-5 text-amber-400 mx-auto mb-1" />
                  <div className="text-lg font-bold text-white">{donorCount > 0 ? formatKwacha(Math.round(monthlyTotal / donorCount)) : 'K0'}</div>
                  <div className="text-[10px] text-gray-500">Avg Gift</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Giving Methods */}
          <div className="lg:col-span-2 space-y-6">
            <h2 className="text-xl font-bold text-white">Choose Giving Method</h2>
            <div className="grid sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {GIVING_METHODS.map(method => (
                <button key={method.id} onClick={() => setSelectedMethod(method.id)}
                  className={`relative text-left p-4 rounded-2xl border-2 transition-all ${
                    selectedMethod === method.id ? `${method.bgGlow} ${method.borderColor}` : 'bg-gray-900/60 border-gray-800/50 hover:border-gray-700'
                  }`}>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-2 ${
                    selectedMethod === method.id ? `bg-gradient-to-br ${method.color} text-white` : 'bg-gray-800 text-gray-400'
                  }`}>{method.icon}</div>
                  <h3 className={`text-xs font-bold ${selectedMethod === method.id ? method.textColor : 'text-white'}`}>{method.name}</h3>
                  {selectedMethod === method.id && (
                    <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 text-white" />
                    </div>
                  )}
                </button>
              ))}
            </div>

            {/* Method Details */}
            <div className={`p-6 rounded-2xl ${currentMethod.bgGlow} border ${currentMethod.borderColor}`}>
              <h3 className={`text-lg font-bold ${currentMethod.textColor} mb-3`}>{currentMethod.name} Details</h3>
              <p className="text-sm text-gray-400 mb-4">{currentMethod.instructions}</p>
              <div className="p-4 rounded-xl bg-gray-900/80 border border-gray-700/50 mb-4">
                <pre className="text-sm text-white whitespace-pre-wrap font-mono">{currentMethod.details}</pre>
                <button onClick={() => copyText(currentMethod.details.replace(/\n/g, ' '), currentMethod.name)}
                  className="mt-3 flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:bg-gray-700 transition-colors">
                  {copied === currentMethod.name ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  {copied === currentMethod.name ? 'Copied!' : 'Copy Details'}
                </button>
              </div>
              {currentMethod.link && (
                <a href={currentMethod.link} target="_blank" rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r ${currentMethod.color} text-white font-semibold hover:shadow-lg transition-all`}>
                  <ExternalLink className="w-4 h-4" /> Send via PayPal.me
                </a>
              )}
            </div>

            {/* Donation Form */}
            <div className="p-6 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <h3 className="text-lg font-bold text-white mb-4">Submit Your Donation</h3>
              <p className="text-sm text-gray-400 mb-6">After sending your donation, submit it here so an admin can verify and confirm receipt.</p>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Your Name</label>
                  <input value={donorName} onChange={e => setDonorName(e.target.value)} placeholder="Full name"
                    className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Email (optional)</label>
                  <input value={donorEmail} onChange={e => setDonorEmail(e.target.value)} placeholder="email@example.com"
                    className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Amount (K)</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 font-bold">K</span>
                    <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" min="0" step="0.01"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Reference / Transaction ID</label>
                  <input value={reference} onChange={e => setReference(e.target.value)} placeholder="Optional"
                    className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm text-gray-400 mb-1">Message (optional)</label>
                  <textarea value={message} onChange={e => setMessage(e.target.value)} placeholder="Leave a message..." rows={2}
                    className="w-full px-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-purple-500 resize-none" />
                </div>
              </div>
              {/* Quick amounts in Kwacha */}
              <div className="flex flex-wrap gap-2 mt-4 mb-4">
                {['50', '100', '200', '500', '1000', '5000'].map(a => (
                  <button key={a} onClick={() => setAmount(a)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                      amount === a ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-gray-800 text-gray-400 border border-gray-700 hover:text-white'
                    }`}>K{a}</button>
                ))}
              </div>
              <button onClick={handleSubmitDonation} disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 text-white font-bold hover:shadow-lg hover:shadow-emerald-500/25 transition-all disabled:opacity-50">
                {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Gift className="w-5 h-5" />}
                Submit for Confirmation
              </button>
            </div>
          </div>

          {/* Sidebar - Giving History */}
          <div className="space-y-6">
            {isAuthenticated && (
              <div className="p-6 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <History className="w-5 h-5 text-purple-400" /> My Giving History
                </h3>
                <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/20 mb-4">
                  <div className="text-2xl font-bold text-purple-400">{formatKwacha(totalGiven)}</div>
                  <div className="text-xs text-gray-500">Total Given</div>
                </div>
                {myDonations.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-4">No donations recorded yet.</p>
                ) : (
                  <div className="space-y-3 max-h-[400px] overflow-y-auto">
                    {myDonations.slice(0, 10).map(d => (
                      <div key={d.id} className="flex items-center justify-between p-3 rounded-xl bg-gray-800/50 border border-gray-700/30">
                        <div>
                          <div className="text-sm font-medium text-white">{formatKwacha(d.amount)}</div>
                          <div className="text-[10px] text-gray-500">{new Date(d.created_at).toLocaleDateString()} · {d.method}</div>
                          <div className={`text-[10px] mt-1 font-semibold uppercase ${d.status === 'received' ? 'text-emerald-400' : 'text-amber-400'}`}>
                            {d.status === 'received' ? 'Received' : 'Awaiting confirmation'}
                          </div>
                          {d.message && <div className="text-xs text-gray-400 mt-1 italic">"{d.message}"</div>}
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          d.method === 'paypal' ? 'bg-blue-500/15 text-blue-400' :
                          d.method === 'mukuru' ? 'bg-orange-500/15 text-orange-400' :
                          d.method === 'airtel-money' ? 'bg-red-500/15 text-red-400' :
                          d.method === 'zamtel-kwacha' ? 'bg-green-500/15 text-green-400' :
                          'bg-amber-500/15 text-amber-400'
                        }`}>{d.method.replace('-', ' ')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Scripture */}
            <div className="p-6 rounded-2xl bg-gradient-to-br from-purple-500/10 to-indigo-500/10 border border-purple-500/20">
              <p className="text-sm text-gray-300 italic leading-relaxed mb-3">
                "Each of you should give what you have decided in your heart to give, not reluctantly or under compulsion, for God loves a cheerful giver."
              </p>
              <p className="text-xs text-purple-400 font-semibold">2 Corinthians 9:7</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GiveOnline;
