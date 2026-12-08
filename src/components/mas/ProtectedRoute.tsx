import React from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { useBrandingSettings } from '@/lib/branding';
import { useSubscriptionAccess } from '@/hooks/useSubscriptionAccess';
import type { SubscriptionTier } from '@/lib/adminService';
import { Lock, Radio, ArrowRight, Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: 'broadcaster' | 'admin' | 'teacher' | 'student';
  requiredPlan?: SubscriptionTier;
  featureName?: string;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, requiredRole, requiredPlan, featureName }) => {
  const { isAuthenticated, isLoading, profile } = useAuth();
  const { setShowAuthModal, setCurrentView } = useAppContext();
  const { branding } = useBrandingSettings();
  const { plan, canAccessPlan } = useSubscriptionAccess();

  // Show loading state while checking auth
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mx-auto" />
          <p className="text-gray-400 text-sm">Checking authentication...</p>
        </div>
      </div>
    );
  }

  // Not authenticated — show sign-in prompt
  if (!isAuthenticated) {
    const isChatRoom = featureName === 'Live Chat Rooms';

    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center px-4">
        <div className="max-w-md w-full text-center space-y-6">
          {/* Lock icon with glow */}
          <div className="relative inline-flex">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/30 flex items-center justify-center mx-auto">
              <Lock className="w-9 h-9 text-cyan-400" />
            </div>
            <div className="absolute inset-0 w-20 h-20 rounded-2xl bg-cyan-500/10 blur-xl mx-auto" />
          </div>

          <div>
            <h2 className="text-2xl font-bold text-white mb-2">
              {isChatRoom ? 'Sign Up to Join Live Chat' : 'Authentication Required'}
            </h2>
            <p className="text-gray-400">
              {isChatRoom
                ? 'Create a free account or sign in to join live chat rooms.'
                : `Sign in to your ${branding.appName} account to access this feature. Create a free account to get started with broadcasting.`}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => setShowAuthModal(true)}
              className="group flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all"
            >
              {isChatRoom ? 'Sign Up / Sign In' : 'Sign In'}
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
            <button
              onClick={() => setCurrentView('home')}
              className="px-6 py-3 rounded-xl bg-white/5 border border-white/10 text-gray-300 font-medium hover:bg-white/10 transition-all"
            >
              Back to Home
            </button>
          </div>

          {!isChatRoom && (
            <div className="pt-4 border-t border-gray-800/50">
              <p className="text-xs text-gray-500 mb-3">With a {branding.appName} account you can:</p>

              <div className="grid grid-cols-2 gap-2 text-left max-w-sm mx-auto">
                {[
                  'Go live from any camera',
                  'AI event detection',
                  'Real-time analytics',
                  'Ad monetization',
                ].map((feature, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-gray-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 flex-shrink-0" />
                    {feature}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Check role-based access
  if (requiredRole) {
    const hasAdminAccess = ['true', 't', '1'].includes(String(profile?.is_admin ?? '').toLowerCase())
      || ['admin', 'super_admin', 'super'].includes(profile?.role || '');
    const hasAccess = requiredRole === 'admin'
      ? hasAdminAccess
      : (profile?.role === requiredRole || hasAdminAccess);

    if (!hasAccess) {
      return (
        <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center px-4">
          <div className="max-w-md w-full text-center space-y-6">
            <div className="w-20 h-20 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto">
              <Lock className="w-9 h-9 text-red-400" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white mb-2">Access Denied</h2>
              <p className="text-gray-400">
                You need <span className="text-cyan-400 font-medium capitalize">{requiredRole}</span> privileges to access this section.
                Your current role is <span className="text-gray-300 font-medium capitalize">{profile?.role || 'viewer'}</span>.
              </p>
            </div>
            <button
              onClick={() => setCurrentView('home')}
              className="px-6 py-3 rounded-xl bg-white/5 border border-white/10 text-gray-300 font-medium hover:bg-white/10 transition-all"
            >
              Back to Home
            </button>
          </div>
        </div>
      );
    }
  }

  if (requiredPlan && !canAccessPlan(requiredPlan)) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 flex items-center justify-center px-4">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="w-20 h-20 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center mx-auto">
            <Lock className="w-9 h-9 text-amber-400" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white mb-2">Subscription Required</h2>
            <p className="text-gray-400">
              {featureName || 'This feature'} is available on the
              <span className="text-amber-300 font-semibold"> {requiredPlan.charAt(0).toUpperCase() + requiredPlan.slice(1)} </span>
              plan and above. Your current plan is
              <span className="text-gray-200 font-semibold"> {plan.charAt(0).toUpperCase() + plan.slice(1)}</span>.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => setCurrentView('subscription')}
              className="group flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-semibold hover:shadow-lg hover:shadow-amber-500/25 transition-all"
            >
              Upgrade Plan
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </button>
            <button
              onClick={() => setCurrentView('home')}
              className="px-6 py-3 rounded-xl bg-white/5 border border-white/10 text-gray-300 font-medium hover:bg-white/10 transition-all"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default ProtectedRoute;
