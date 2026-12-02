import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { SUBSCRIPTION_PLANS, getUserSubscriptionInfo, checkAndRevertExpiredSubscriptions, normalizeSubscriptionPlan } from '@/lib/adminService';
import { toast } from '@/components/ui/use-toast';

interface FeatureLimits {
  tvChannels: number;
  videoStorage: number;
  interactiveServiceMinutes: number;
  interactiveServiceParticipants: number;
  customBranding: boolean;
  apiAccess: boolean;
}

export const useSubscriptionLimits = () => {
  const { user, profile } = useAuth();
  const [limits, setLimits] = useState<FeatureLimits | null>(null);
  const [isExpired, setIsExpired] = useState(false);
  const [daysRemaining, setDaysRemaining] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const checkSubscriptionStatus = useCallback(async () => {
    if (!user?.id) return;

    // First check for expired subscriptions globally
    await checkAndRevertExpiredSubscriptions();

    // Get user's subscription info
    const subInfo = await getUserSubscriptionInfo(user.id);
    if (!subInfo) {
      const freeLimits: FeatureLimits = {
        tvChannels: SUBSCRIPTION_PLANS['free'].limits.tvChannels ?? 1,
        videoStorage: SUBSCRIPTION_PLANS['free'].limits.videoStorage ?? 10,
        interactiveServiceMinutes: SUBSCRIPTION_PLANS['free'].limits.interactiveServiceMinutes ?? 60,
        interactiveServiceParticipants: SUBSCRIPTION_PLANS['free'].limits.interactiveServiceParticipants ?? 50,
        customBranding: SUBSCRIPTION_PLANS['free'].limits.customBranding ?? false,
        apiAccess: SUBSCRIPTION_PLANS['free'].limits.apiAccess ?? false,
      };
      setLimits(freeLimits);
      setIsExpired(false);
      setLoading(false);
      return;
    }

    setLimits(subInfo.limits as FeatureLimits);
    setIsExpired(subInfo.isExpired);

    // Calculate days remaining
    if (subInfo.endsAt) {
      const now = new Date();
      const daysLeft = Math.ceil((subInfo.endsAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      setDaysRemaining(daysLeft);

      // Show warning if expiring soon
      if (!subInfo.isExpired && daysLeft <= 3 && daysLeft > 0) {
        const activePlan = normalizeSubscriptionPlan(profile?.subscription);
        toast({
          title: 'Subscription Expiring Soon',
          description: `Your ${activePlan} plan expires in ${daysLeft} day${daysLeft > 1 ? 's' : ''}.`,
          variant: 'default',
        });
      }
    }

    setLoading(false);
  }, [user?.id, profile?.subscription]);

  useEffect(() => {
    checkSubscriptionStatus();
    // Check every 5 minutes
    const interval = setInterval(checkSubscriptionStatus, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [checkSubscriptionStatus]);

  return { limits, isExpired, daysRemaining, loading };
};

// Hook for tracking interactive service usage
export const useInteractiveServiceLimits = () => {
  const { user } = useAuth();
  const [sessionMinutesUsed, setSessionMinutesUsed] = useState(0);
  const [participantCountPeak, setParticipantCountPeak] = useState(0);
  const [getAccessibleTime, setGetAccessibleTime] = useState<(() => void) | null>(null);

  const { limits: subLimits } = useSubscriptionLimits();
  const maxMinutes = subLimits?.interactiveServiceMinutes || 50;
  const maxParticipants = subLimits?.interactiveServiceParticipants || 50;

  const addSessionDuration = useCallback((minutes: number) => {
    setSessionMinutesUsed(prev => prev + minutes);
  }, []);

  const updateParticipantCount = useCallback((count: number) => {
    setParticipantCountPeak(prev => Math.max(prev, count));
  }, []);

  const canContinueSession = useCallback((currentMinutes: number, currentParticipants: number): boolean => {
    if (currentMinutes >= maxMinutes) {
      toast({
        title: 'Interactive Service Limit Reached',
        description: `Your plan allows ${maxMinutes} minutes per session. Upgrade to continue.`,
        variant: 'destructive',
      });
      return false;
    }

    if (currentParticipants > maxParticipants) {
      toast({
        title: 'Participant Limit Exceeded',
        description: `Your plan allows ${maxParticipants} participants. Upgrade to add more.`,
        variant: 'destructive',
      });
      return false;
    }

    return true;
  }, [maxMinutes, maxParticipants]);

  return {
    sessionMinutesUsed,
    participantCountPeak,
    maxMinutes,
    maxParticipants,
    addSessionDuration,
    updateParticipantCount,
    canContinueSession,
  };
};
