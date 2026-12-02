import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase, ensureFreshSession } from '@/lib/supabase';
import { toast } from '@/components/ui/use-toast';
import { MARKETING_STUDIO_PLANS } from '@/lib/marketingStudioPlans';
import {
  X, Crown, Check, Zap, Shield, Tv, Users, Loader2, Star, Sparkles,
  Radio, Lock, ArrowRight, Phone, Wallet,
  ArrowLeft, AlertCircle
} from 'lucide-react';

export type AppPlan = 'free' | 'starter' | 'pro' | 'premium' | 'enterprise';
type PaymentMethod = 'mobile_money' | 'mukuru';
type MobileProvider = 'airtel' | 'mtn';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const plans = [
  {
    id: 'free' as AppPlan,
    name: 'Free',
    price: 'K0',
    period: '/forever',
    description: 'Get started with basic creative tools',
    icon: <Radio className="w-6 h-6" />,
    gradient: 'from-gray-600 to-gray-700',
    borderColor: 'border-gray-700/50',
    bgGlow: 'bg-gray-500/5',
    features: [
      { text: 'Editable marketing templates', included: true },
      { text: 'PNG poster export', included: true },
      { text: 'AI text, posters, and videos', included: false },
    ],
  },
  {
    id: 'starter' as AppPlan,
    name: 'Starter Pack',
    price: `$${MARKETING_STUDIO_PLANS.starter.priceUsd}`,
    period: '/month',
    description: 'Monthly AI marketing package',
    icon: <Users className="w-6 h-6" />,
    gradient: 'from-cyan-500 to-blue-600',
    borderColor: 'border-cyan-500/40',
    bgGlow: 'bg-cyan-500/5',
    features: [
      { text: `${MARKETING_STUDIO_PLANS.starter.videos} AI videos per month`, included: true },
      { text: `${MARKETING_STUDIO_PLANS.starter.posters} posters per month`, included: true },
      { text: `${MARKETING_STUDIO_PLANS.starter.text} AI text generations per month`, included: true },
    ],
  },
  {
    id: 'pro' as AppPlan,
    name: 'Pro',
    price: `$${MARKETING_STUDIO_PLANS.pro.priceUsd}`,
    period: '/month',
    description: 'More room to grow your marketing',
    icon: <Users className="w-6 h-6" />,
    gradient: 'from-amber-500 to-orange-600',
    borderColor: 'border-amber-500/40',
    bgGlow: 'bg-amber-500/5',
    features: [
      { text: `${MARKETING_STUDIO_PLANS.pro.videos} AI videos per month`, included: true },
      { text: `${MARKETING_STUDIO_PLANS.pro.posters} posters per month`, included: true },
      { text: `${MARKETING_STUDIO_PLANS.pro.text.toLocaleString()} AI text generations per month`, included: true },
    ],
  },
  {
    id: 'premium' as AppPlan,
    name: 'Premium',
    price: `$${MARKETING_STUDIO_PLANS.premium.priceUsd}`,
    period: '/month',
    description: 'High-volume monthly marketing',
    icon: <Crown className="w-6 h-6" />,
    gradient: 'from-purple-500 to-indigo-600',
    borderColor: 'border-purple-500/40',
    bgGlow: 'bg-purple-500/5',
    features: [
      { text: `${MARKETING_STUDIO_PLANS.premium.videos} AI videos per month`, included: true },
      { text: `${MARKETING_STUDIO_PLANS.premium.posters} posters per month`, included: true },
      { text: `${MARKETING_STUDIO_PLANS.premium.text.toLocaleString()} AI text generations per month`, included: true },
    ],
  },
  {
    id: 'enterprise' as AppPlan,
    name: 'Enterprise',
    price: `$${MARKETING_STUDIO_PLANS.enterprise.priceUsd}`,
    period: '/month',
    description: 'Unlimited monthly marketing generation',
    icon: <Shield className="w-6 h-6" />,
    gradient: 'from-amber-500 to-orange-600',
    borderColor: 'border-amber-500/40',
    bgGlow: 'bg-amber-500/5',
    features: [
      { text: 'Unlimited AI videos', included: true },
      { text: 'Unlimited posters', included: true },
      { text: 'Unlimited AI text generations', included: true },
    ],
  },
];

const MOBILE_MONEY_PROVIDERS = [
  { id: 'airtel' as MobileProvider, name: 'Airtel Money', color: 'from-red-500 to-red-600' },
  { id: 'mtn' as MobileProvider, name: 'MTN Money', color: 'from-yellow-500 to-amber-600' },
];

const PAYMENT_NUMBER = '+260 769 218 841';

export const useAppSubscription = () => {
  const { user } = useAuth();
  const [plan, setPlan] = useState<AppPlan>('free');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPlan = async () => {
      if (!user?.id) {
        setPlan('free');
        setLoading(false);
        return;
      }
      try {
        const { data } = await supabase
          .from('app_subscriptions')
          .select('plan, status')
          .eq('user_id', user.id)
          .eq('status', 'active')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        setPlan((data?.plan as AppPlan) || 'free');
      } catch {
        setPlan('free');
      } finally {
        setLoading(false);
      }
    };
    fetchPlan();
  }, [user?.id]);

  const isPro = plan === 'pro' || plan === 'premium' || plan === 'enterprise';
  const isEnterprise = plan === 'enterprise';
  const canUseAdvancedAds = isPro;
  const canMonetize = isPro;
  const canDisplayProducts = isPro;

  return { plan, isPro, isEnterprise, canUseAdvancedAds, canMonetize, canDisplayProducts, loading };
};

const SubscriptionModal: React.FC<SubscriptionModalProps> = ({ isOpen, onClose }) => {
  const { user, isAuthenticated, refreshProfile } = useAuth();
  const [currentPlan, setCurrentPlan] = useState<AppPlan>('free');
  const [currentSubscription, setCurrentSubscription] = useState<{ id: string; created_at?: string | null; current_period_start?: string | null } | null>(null);
  const [hasPendingRefundRequest, setHasPendingRefundRequest] = useState(false);
  const [upgrading, setUpgrading] = useState<AppPlan | null>(null);
  const [step, setStep] = useState<'plans' | 'payment'>('plans');
  const [selectedPlan, setSelectedPlan] = useState<AppPlan | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mobile_money');
  const [mobileProvider, setMobileProvider] = useState<MobileProvider>('airtel');
  const [paymentRef, setPaymentRef] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [requestingRefund, setRequestingRefund] = useState(false);
  const [processing, setProcessing] = useState(false);

  const PLAN_RANK: Record<AppPlan, number> = { free: 0, starter: 1, pro: 2, premium: 3, enterprise: 4 };

  useEffect(() => {
    if (!isOpen || !user?.id) return;
    const fetch = async () => {
      const { data } = await supabase
        .from('app_subscriptions')
        .select('id, plan, created_at, current_period_start, updated_at')
        .eq('user_id', user.id)
        .eq('status', 'active')
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      setCurrentPlan((data?.plan as AppPlan) || 'free');
      setCurrentSubscription(data ? {
        id: data.id,
        created_at: data.created_at,
        current_period_start: data.current_period_start,
      } : null);

      const { data: pendingRefund } = await supabase
        .from('subscription_refund_requests')
        .select('id')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .order('requested_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      setHasPendingRefundRequest(!!pendingRefund);
    };
    fetch();
  }, [isOpen, user?.id]);

  const isWithinRefundWindow = (() => {
    if (!currentSubscription || currentPlan === 'free') return false;
    const baseDate = currentSubscription.current_period_start || currentSubscription.created_at;
    if (!baseDate) return false;
    const daysSince = Math.floor((Date.now() - new Date(baseDate).getTime()) / (1000 * 60 * 60 * 24));
    return daysSince <= 14;
  })();

  const canRequestRefund = isWithinRefundWindow && !hasPendingRefundRequest;

  const handleDowngradePlan = async (targetPlan: AppPlan) => {
    if (!user?.id) return;
    setUpgrading(targetPlan);
    try {
      const nowIso = new Date().toISOString();
      const periodEnd = targetPlan === 'free'
        ? null
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

      const downgradePayload = {
        user_id: user.id,
        plan: targetPlan,
        status: 'active',
        payment_method: targetPlan === 'free' ? 'none' : 'downgrade',
        current_period_start: nowIso,
        current_period_end: periodEnd,
        updated_at: nowIso,
      };

      const { error: upsertError } = await supabase
        .from('app_subscriptions')
        .upsert(downgradePayload, { onConflict: 'user_id' });

      if (upsertError) {
        const isMissingConflictTarget =
          (upsertError as { code?: string })?.code === '42P10' ||
          /no unique|conflict/i.test(upsertError.message || '');

        if (!isMissingConflictTarget) throw upsertError;

        const { error: deactivateError } = await supabase
          .from('app_subscriptions')
          .update({ status: 'inactive', updated_at: nowIso })
          .eq('user_id', user.id)
          .in('status', ['active', 'pending']);
        if (deactivateError) throw deactivateError;

        const { error: insertError } = await supabase
          .from('app_subscriptions')
          .insert(downgradePayload);
        if (insertError) throw insertError;
      }

      const { error: userPlanError } = await supabase
        .from('users')
        .update({
          subscription: targetPlan,
          subscription_ends_at: periodEnd,
        })
        .eq('id', user.id);
      if (userPlanError) throw userPlanError;

      await refreshProfile();
      setCurrentPlan(targetPlan);
      toast({ title: `Downgraded to ${targetPlan === 'free' ? 'Free' : 'Pro'}`, description: 'Your subscription has been updated.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setUpgrading(null);
    }
  };

  const handleSelectPlan = (planId: AppPlan) => {
    if (!isAuthenticated || !user?.id) {
      toast({ title: 'Sign in required', description: 'Please sign in to upgrade your plan.' });
      return;
    }
    if (planId === currentPlan) return;

    if (planId === 'free' && currentPlan !== 'free') {
      handleDowngradePlan(planId);
      return;
    }

    setSelectedPlan(planId);
    setStep('payment');
  };

  const handleRequestRefund = async () => {
    if (!user?.id || !currentSubscription) return;
    setRequestingRefund(true);
    try {
      const { error } = await supabase.from('subscription_refund_requests').insert({
        user_id: user.id,
        subscription_id: currentSubscription.id,
        plan: currentPlan,
        reason: refundReason.trim() || null,
        status: 'pending',
      });
      if (error) throw error;

      setHasPendingRefundRequest(true);
      setRefundReason('');
      toast({
        title: 'Refund request submitted',
        description: 'Your request is in review. Refunds are evaluated under our 14-day policy and terms.',
      });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to submit refund request.', variant: 'destructive' });
    } finally {
      setRequestingRefund(false);
    }
  };

  const handlePayment = async () => {
    if (!user?.id || !selectedPlan) return;
    if (!paymentRef.trim()) {
      toast({ title: 'Payment reference required', description: 'Enter the transaction ID or Mukuru voucher number.' });
      return;
    }

    setProcessing(true);
    try {
      await ensureFreshSession();
      const providerName = paymentMethod === 'mukuru'
        ? 'Mukuru'
        : MOBILE_MONEY_PROVIDERS.find((provider) => provider.id === mobileProvider)?.name || 'Mobile Money';
      const { error } = await supabase.from('subscription_requests').insert({
        user_id: user.id,
        requested_plan: selectedPlan,
        status: 'pending',
        payment_method: providerName,
        payment_proof: paymentRef.trim(),
      });
      if (error) throw error;

      toast({
        title: 'Payment submitted for verification',
        description: 'Your subscription will activate after an administrator verifies the payment reference.',
      });
      setStep('plans');
      setPaymentRef('');
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Payment failed', variant: 'destructive' });
    } finally {
      setProcessing(false);
    }
  };

  if (!isOpen) return null;

  const selectedPlanData = plans.find(p => p.id === selectedPlan);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-gray-950 border border-gray-800 rounded-3xl max-w-5xl w-full shadow-2xl max-h-[95vh] overflow-y-auto">
        {/* Header */}
        <div className="relative px-8 pt-8 pb-6 text-center">
          <button onClick={onClose} className="absolute top-4 right-4 p-2 text-gray-500 hover:text-white transition-colors rounded-lg hover:bg-white/5">
            <X className="w-5 h-5" />
          </button>
          {step === 'payment' && (
            <button onClick={() => setStep('plans')} className="absolute top-4 left-4 p-2 text-gray-500 hover:text-white transition-colors rounded-lg hover:bg-white/5">
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center mb-4 shadow-lg shadow-purple-500/25">
            <Crown className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-3xl font-bold text-white mb-2">
            {step === 'plans' ? 'Choose Your Plan' : `Subscribe to ${selectedPlanData?.name}`}
          </h2>
          <p className="text-gray-400 max-w-lg mx-auto">
            {step === 'plans'
              ? 'Choose monthly AI text, poster, and video generation limits for your business.'
              : `Complete your payment to activate ${selectedPlanData?.name} features.`}
          </p>
        </div>

        {step === 'plans' && (
          <div className="px-8 pb-8">
            <div className="grid md:grid-cols-3 gap-5">
              {plans.map((plan) => {
                const isCurrent = currentPlan === plan.id;
                const isPopular = plan.popular;
                return (
                  <div key={plan.id}
                    className={`relative rounded-2xl border-2 transition-all duration-300 ${
                      isCurrent ? `${plan.borderColor} ${plan.bgGlow} ring-1 ring-purple-500/20`
                        : isPopular ? `${plan.borderColor} ${plan.bgGlow} hover:shadow-xl hover:shadow-purple-500/10`
                        : 'border-gray-800/50 bg-gray-900/40 hover:border-gray-700'
                    }`}>
                    {isPopular && (
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-gradient-to-r from-purple-500 to-indigo-600 text-white text-xs font-bold shadow-lg">MOST POPULAR</div>
                    )}
                    {isCurrent && (
                      <div className="absolute -top-3 right-4 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold border border-emerald-500/30">CURRENT PLAN</div>
                    )}
                    <div className="p-6">
                      <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${plan.gradient} flex items-center justify-center text-white mb-4`}>{plan.icon}</div>
                      <h3 className="text-xl font-bold text-white mb-1">{plan.name}</h3>
                      <p className="text-sm text-gray-500 mb-4">{plan.description}</p>
                      <div className="flex items-baseline gap-1 mb-6">
                        <span className="text-4xl font-bold text-white">{plan.price}</span>
                        <span className="text-sm text-gray-500">{plan.period}</span>
                      </div>
                      <button onClick={() => handleSelectPlan(plan.id)}
                        disabled={isCurrent || upgrading !== null}
                        className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm transition-all disabled:cursor-not-allowed ${
                          isCurrent ? 'bg-gray-800 text-gray-500'
                            : isPopular ? `bg-gradient-to-r ${plan.gradient} text-white hover:shadow-lg hover:shadow-purple-500/25`
                            : 'bg-gray-800 text-white hover:bg-gray-700'
                        }`}>
                        {upgrading === plan.id ? <Loader2 className="w-4 h-4 animate-spin" />
                          : isCurrent ? 'Current Plan'
                          : plan.id === 'free' && PLAN_RANK[currentPlan] > PLAN_RANK.free ? 'Downgrade'
                          : <>{'Upgrade'}<ArrowRight className="w-4 h-4" /></>}
                      </button>
                      <div className="mt-6 space-y-3">
                        {plan.features.map((feature, idx) => (
                          <div key={idx} className="flex items-start gap-3">
                            {feature.included ? (
                              <div className="w-5 h-5 rounded-full bg-emerald-500/15 flex items-center justify-center flex-shrink-0 mt-0.5"><Check className="w-3 h-3 text-emerald-400" /></div>
                            ) : (
                              <div className="w-5 h-5 rounded-full bg-gray-800/50 flex items-center justify-center flex-shrink-0 mt-0.5"><Lock className="w-3 h-3 text-gray-600" /></div>
                            )}
                            <span className={`text-sm ${feature.included ? 'text-gray-300' : 'text-gray-600'}`}>{feature.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Refund policy section */}
            {currentPlan !== 'free' && (
              <div className="mt-8 p-6 rounded-2xl bg-gray-900/50 border border-gray-800/50">
                <h3 className="text-lg font-bold text-white mb-2">Refund Policy</h3>
                <p className="text-sm text-gray-400 mb-4">
                  Refund requests must be submitted within 14 days of subscription start. Policy and Terms of Service apply.
                </p>
                {canRequestRefund ? (
                  <div className="space-y-3">
                    <textarea
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      placeholder="Optional: tell us why you are requesting a refund"
                      className="w-full min-h-[88px] px-4 py-3 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500/50"
                    />
                    <button
                      onClick={handleRequestRefund}
                      disabled={requestingRefund}
                      className="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 font-semibold text-sm hover:bg-amber-500/25 transition-colors disabled:opacity-50"
                    >
                      {requestingRefund ? 'Submitting...' : 'Request Refund'}
                    </button>
                  </div>
                ) : hasPendingRefundRequest ? (
                  <p className="text-sm text-cyan-400">You already have a pending refund request under review.</p>
                ) : (
                  <p className="text-sm text-gray-500">Refund window expired (more than 14 days since subscription start).</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Payment Step */}
        {step === 'payment' && selectedPlanData && (
          <div className="px-8 pb-8">
            {/* Plan Summary */}
            <div className="p-4 rounded-2xl bg-gray-900/60 border border-gray-800/50 mb-6">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${selectedPlanData.gradient} flex items-center justify-center text-white`}>{selectedPlanData.icon}</div>
                <div className="flex-1">
                  <h4 className="text-lg font-bold text-white">{selectedPlanData.name} Plan</h4>
                  <p className="text-sm text-gray-400">{selectedPlanData.description}</p>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-bold text-white">{selectedPlanData.price}</span>
                  <span className="text-sm text-gray-500">{selectedPlanData.period}</span>
                </div>
              </div>
            </div>

            {/* Payment Method Selection */}
            <h3 className="text-lg font-bold text-white mb-4">Select Payment Method</h3>
            <div className="grid sm:grid-cols-2 gap-3 mb-6">
              {[
                { id: 'mobile_money' as PaymentMethod, label: 'Mobile Money', desc: 'MTN Money or Airtel Money', icon: <Phone className="w-5 h-5" />, color: 'from-green-500 to-emerald-600' },
                { id: 'mukuru' as PaymentMethod, label: 'Mukuru', desc: 'Mukuru transfer', icon: <Wallet className="w-5 h-5" />, color: 'from-orange-500 to-red-600' },
              ].map((method) => (
                <button key={method.id} onClick={() => setPaymentMethod(method.id)}
                  className={`flex items-center gap-3 p-4 rounded-xl border-2 transition-all text-left ${
                    paymentMethod === method.id ? 'bg-purple-500/10 border-purple-500/40' : 'bg-gray-900/40 border-gray-800/50 hover:border-gray-700'
                  }`}>
                  <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${method.color} flex items-center justify-center text-white`}>{method.icon}</div>
                  <div>
                    <p className={`text-sm font-semibold ${paymentMethod === method.id ? 'text-purple-400' : 'text-white'}`}>{method.label}</p>
                    <p className="text-[10px] text-gray-500">{method.desc}</p>
                  </div>
                  {paymentMethod === method.id && <Check className="w-5 h-5 text-purple-400 ml-auto" />}
                </button>
              ))}
            </div>

            {/* Mobile Money Form */}
            {paymentMethod === 'mobile_money' && (
              <div className="space-y-4 p-5 rounded-2xl bg-gray-900/40 border border-gray-800/50">
                <h4 className="text-sm font-bold text-white">Mobile Money Provider</h4>
                <div className="grid grid-cols-2 gap-2">
                  {MOBILE_MONEY_PROVIDERS.map((provider) => (
                    <button key={provider.id} onClick={() => setMobileProvider(provider.id)}
                      className={`p-3 rounded-xl border-2 text-center transition-all ${
                        mobileProvider === provider.id ? 'border-purple-500/40 bg-purple-500/10' : 'border-gray-700/50 bg-gray-800/40 hover:border-gray-600'
                      }`}>
                      <div className={`w-8 h-8 mx-auto rounded-lg bg-gradient-to-br ${provider.color} flex items-center justify-center text-white mb-1.5`}>
                        <Phone className="w-4 h-4" />
                      </div>
                      <p className={`text-xs font-semibold ${mobileProvider === provider.id ? 'text-purple-400' : 'text-white'}`}>{provider.name}</p>
                    </button>
                  ))}
                </div>
                <div className="p-4 rounded-xl bg-green-500/5 border border-green-500/20 space-y-1">
                  <p className="text-sm font-semibold text-green-300">Pay {MOBILE_MONEY_PROVIDERS.find((provider) => provider.id === mobileProvider)?.name} to {PAYMENT_NUMBER}</p>
                  <p className="text-sm text-gray-300">Account name: Vincent Miyende</p>
                  <p className="text-xs text-gray-400">Submit the transaction ID after paying. Access starts after verification.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Transaction ID</label>
                  <input type="text" value={paymentRef} onChange={e => setPaymentRef(e.target.value)}
                    placeholder="Enter your mobile money transaction ID"
                    className="w-full px-4 py-3 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500/50" />
                </div>
              </div>
            )}

            {/* Mukuru Form */}
            {paymentMethod === 'mukuru' && (
              <div className="space-y-4 p-5 rounded-2xl bg-gray-900/40 border border-gray-800/50">
                <h4 className="text-sm font-bold text-white">Mukuru Money Transfer</h4>
                <div className="p-4 rounded-xl bg-orange-500/5 border border-orange-500/20 space-y-2">
                  <p className="text-sm text-orange-400 font-semibold">Payment Instructions:</p>
                  <ol className="text-xs text-gray-400 space-y-1 list-decimal list-inside">
                    <li>Visit your nearest Mukuru agent or use the Mukuru app</li>
                    <li>Send <span className="text-white font-bold">{selectedPlanData.price}</span> to <span className="text-orange-400 font-mono">{PAYMENT_NUMBER}</span> for Vincent Miyende</li>
                    <li>Enter your Mukuru voucher number below</li>
                  </ol>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Mukuru Voucher Number</label>
                  <input type="text" value={paymentRef} onChange={e => setPaymentRef(e.target.value)}
                    placeholder="Enter your Mukuru voucher number"
                    className="w-full px-4 py-3 bg-gray-800/60 border border-gray-700/50 rounded-xl text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500/50" />
                </div>
                <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-400">Access starts after an administrator verifies your payment.</p>
                </div>
              </div>
            )}

            {/* Submit */}
            <div className="flex gap-3 mt-6">
              <button onClick={() => setStep('plans')}
                className="flex-1 px-4 py-3 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">
                Back
              </button>
              <button onClick={handlePayment}
                disabled={processing || !paymentRef.trim()}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg disabled:opacity-50 transition-all">
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {processing ? 'Submitting...' : 'Submit for Verification'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SubscriptionModal;
