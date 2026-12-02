import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { hasPlanAccess, normalizeSubscriptionPlan, type SubscriptionTier } from '@/lib/adminService';

export type SubscriptionFeature =
  | 'do-list'
  | 'vision-board'
  | 'my-channels'
  | 'previous-streams'
  | 'analytics'
  | 'stream-analytics'
  | 'ad-manager'
  | 'ad-analytics';

const FEATURE_REQUIREMENTS: Record<SubscriptionFeature, SubscriptionTier> = {
  'do-list': 'free',
  'vision-board': 'pro',
  'my-channels': 'pro',
  'previous-streams': 'pro',
  'analytics': 'pro',
  'stream-analytics': 'enterprise',
  'ad-manager': 'pro',
  'ad-analytics': 'enterprise',
};

export const useSubscriptionAccess = () => {
  const { user, profile } = useAuth();
  const [livePlan, setLivePlan] = useState<SubscriptionTier>(normalizeSubscriptionPlan(profile?.subscription));

  useEffect(() => {
    setLivePlan(normalizeSubscriptionPlan(profile?.subscription));
  }, [profile?.subscription]);

  useEffect(() => {
    if (!user?.id) {
      setLivePlan('free');
      return;
    }

    let mounted = true;

    const refreshPlan = async () => {
      try {
        const [{ data: userData }, { data: appSubData }] = await Promise.all([
          supabase
            .from('users')
            .select('subscription')
            .eq('id', user.id)
            .maybeSingle(),
          supabase
            .from('app_subscriptions')
            .select('plan, status')
            .eq('user_id', user.id)
            .eq('status', 'active')
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        if (!mounted) return;
        const merged = normalizeSubscriptionPlan(appSubData?.plan ?? userData?.subscription ?? profile?.subscription);
        setLivePlan(merged);
      } catch {
        if (mounted) {
          setLivePlan(normalizeSubscriptionPlan(profile?.subscription));
        }
      }
    };

    refreshPlan();

    const channelSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const usersChannel = supabase
      .channel(`sub-users-${user.id}-${channelSuffix}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'users',
        filter: `id=eq.${user.id}`,
      }, refreshPlan)
      .subscribe();

    const appSubsChannel = supabase
      .channel(`sub-appsubs-${user.id}-${channelSuffix}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'app_subscriptions',
        filter: `user_id=eq.${user.id}`,
      }, refreshPlan)
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(usersChannel);
      supabase.removeChannel(appSubsChannel);
    };
  }, [user?.id]);

  const helpers = useMemo(() => {
    const canAccessPlan = (requiredPlan: SubscriptionTier) => hasPlanAccess(livePlan, requiredPlan);

    const canAccessFeature = (feature: SubscriptionFeature) => {
      return canAccessPlan(FEATURE_REQUIREMENTS[feature]);
    };

    return {
      canAccessPlan,
      canAccessFeature,
      requiredPlanForFeature: (feature: SubscriptionFeature) => FEATURE_REQUIREMENTS[feature],
    };
  }, [livePlan]);

  return {
    plan: livePlan,
    ...helpers,
  };
};
