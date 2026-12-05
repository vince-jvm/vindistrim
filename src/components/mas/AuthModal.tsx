import React, { useEffect, useState } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { useBrandingSettings } from '@/lib/branding';
import { X, Mail, Lock, User, Radio, Eye, EyeOff, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { useLocation, useNavigate } from 'react-router-dom';

const AuthModal: React.FC = () => {
  const { showAuthModal, setShowAuthModal, currentView } = useAppContext();
  const { signIn, signUp } = useAuth();
  const { branding } = useBrandingSettings();
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const invitedUserId = searchParams.get('dm')
    || (searchParams.get('invite') === 'direct-message' ? searchParams.get('from') : null);
  const chatRoomDestination = invitedUserId
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(invitedUserId)
    ? `/chat-room?dm=${encodeURIComponent(invitedUserId)}`
    : '/chat-room';

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [showRegistrationSuccess, setShowRegistrationSuccess] = useState(false);

  useEffect(() => {
    if (location.pathname === '/register') {
      setIsLogin(false);
      setShowAuthModal(true);
    }
  }, [location.pathname, setShowAuthModal]);

  useEffect(() => {
    if (showAuthModal && currentView === 'interactive-service') {
      setIsLogin(false);
    }
  }, [showAuthModal, currentView]);

  useEffect(() => {
    if (!showRegistrationSuccess) return;

    const redirectTimeout = window.setTimeout(() => {
      setShowRegistrationSuccess(false);
      navigate(chatRoomDestination);
    }, 30_000);

    return () => window.clearTimeout(redirectTimeout);
  }, [chatRoomDestination, showRegistrationSuccess, navigate]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const intervalId = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [cooldownSeconds]);

  const applyRateLimitCountdown = (message: string) => {
    const match = message.match(/wait\s+(\d+)\s+seconds/i);
    if (match) {
      const seconds = Number(match[1]);
      if (Number.isFinite(seconds) && seconds > 0) {
        setCooldownSeconds(seconds);
      }
    }
  };

  if (!showAuthModal && !showRegistrationSuccess) return null;

  const resetForm = () => {
    setEmail('');
    setPassword('');
    setName('');
    setErrorMsg('');
    setSuccessMsg('');
    setCooldownSeconds(0);
  };

  const handleClose = () => {
    setShowAuthModal(false);
    resetForm();
  };

  const handleToggleMode = () => {
    setIsLogin(!isLogin);
    setErrorMsg('');
    setSuccessMsg('');
    setCooldownSeconds(0);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    // Validation
    if (!isLogin && cooldownSeconds > 0) {
      setErrorMsg(`Too many signup email requests. Please wait ${cooldownSeconds} seconds, then try again.`);
      return;
    }

    if (!email.trim()) {
      setErrorMsg('Email address is required');
      return;
    }
    if (!password) {
      setErrorMsg('Password is required');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters');
      return;
    }
    if (!isLogin && !name.trim()) {
      setErrorMsg('Full name is required');
      return;
    }

    setLoading(true);

    if (isLogin) {
      // Sign In
      const { error } = await signIn(email.trim(), password);
      setLoading(false);

      if (error) {
        setErrorMsg(error);
        applyRateLimitCountdown(error);
      } else {
        if (currentView !== 'checkout') {
          navigate(chatRoomDestination);
        }
        toast({
          title: 'Welcome back!',
          description: `Signed in as ${email}`,
        });
        handleClose();
      }
    } else {
      // Sign Up
      const { error } = await signUp(email.trim(), password, name.trim());
      setLoading(false);

      if (error) {
        setErrorMsg(error);
        applyRateLimitCountdown(error);
      } else {
        setShowAuthModal(false);
        resetForm();
        setShowRegistrationSuccess(true);
      }
    }
  };

  return (
    <>
      {showAuthModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm" onClick={handleClose}>
          <div
            className="bg-gray-900 border border-gray-800 rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
          onClick={handleClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Logo */}
        <div className="flex items-center justify-center gap-3 mb-6">
          {branding.logoUrl ? (
            <img src={branding.logoUrl} alt={branding.appName} className="w-12 h-12 rounded-xl object-cover border border-purple-500/30" />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-purple-500/25">
              <Radio className="w-6 h-6 text-white" />
            </div>
          )}
          <div>
            <h2 className="text-xl font-bold text-white">{branding.appName}</h2>
            <p className="text-xs text-purple-400 tracking-widest">{branding.tagline}</p>
          </div>

        </div>

        <h3 className="text-lg font-semibold text-white text-center mb-1">
          {isLogin ? 'Welcome Back' : 'Create Account'}
        </h3>
        <p className="text-sm text-gray-400 text-center mb-6">
          {isLogin ? 'Sign in to your account' : 'Start streaming with AI-powered detection'}
        </p>

        {/* Error Message */}
        {errorMsg && (
          <div className="flex items-center gap-2 p-3 mb-4 rounded-xl bg-red-500/10 border border-red-500/20">
            <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
            <p className="text-sm text-red-400">{errorMsg}</p>
          </div>
        )}

        {!isLogin && cooldownSeconds > 0 && (
          <div className="p-3 mb-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
            <p className="text-sm text-amber-300">You can request another signup email in {cooldownSeconds}s.</p>
          </div>
        )}

        {/* Success Message */}
        {successMsg && (
          <div className="flex items-center gap-2 p-3 mb-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <p className="text-sm text-emerald-400">{successMsg}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                disabled={loading}
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-cyan-500 transition-colors disabled:opacity-50"
              />
            </div>
          )}
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              disabled={loading}
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-cyan-500 transition-colors disabled:opacity-50"
            />
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 characters)"
              disabled={loading}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              className="w-full pl-10 pr-10 py-3 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-cyan-500 transition-colors disabled:opacity-50"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {isLogin && (
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="accent-cyan-500 w-3.5 h-3.5" />
                <span className="text-xs text-gray-400">Remember me</span>
              </label>
              <button
                type="button"
                onClick={() => toast({ title: 'Password Reset', description: 'Check your email for reset instructions.' })}
                className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                Forgot password?
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || (!isLogin && cooldownSeconds > 0)}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold hover:shadow-lg hover:shadow-cyan-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading
              ? (isLogin ? 'Signing in...' : 'Creating account...')
              : (!isLogin && cooldownSeconds > 0
                ? `Try again in ${cooldownSeconds}s`
                : (isLogin ? 'Sign In' : 'Create Account'))
            }
          </button>
        </form>

        {!isLogin && (
          <p className="text-[11px] text-gray-500 text-center mt-3">
            By creating an account, you agree to our Terms of Service and{' '}
            <a href="/privacy-policy" className="text-cyan-400 hover:text-cyan-300 underline">
              Privacy Policy
            </a>.
          </p>
        )}

        <div className="mt-6 text-center">
          <span className="text-sm text-gray-400">
            {isLogin ? "Don't have an account? " : 'Already have an account? '}
          </span>
          <button
            onClick={handleToggleMode}
            disabled={loading}
            className="text-sm text-cyan-400 font-medium hover:text-cyan-300 transition-colors disabled:opacity-50"
          >
            {isLogin ? 'Sign Up' : 'Sign In'}
          </button>
        </div>
          </div>
        </div>
      )}
      {showRegistrationSuccess && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="registration-success-title">
          <div className="relative w-full max-w-lg rounded-2xl border border-emerald-500/30 bg-gray-900 p-8 text-center shadow-2xl">
            <button
              onClick={() => {
                setShowRegistrationSuccess(false);
                navigate(chatRoomDestination);
              }}
              aria-label="Go to live chat room"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-gray-500 transition-colors hover:bg-gray-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-emerald-400" />
            <h2 id="registration-success-title" className="mb-3 text-2xl font-bold text-white">
              Congratulations, your registration was successful!
            </h2>
            <p className="mb-3 text-sm leading-6 text-gray-300">
              Are you a business? Create a store and start running your business.
            </p>
            <p className="text-sm leading-6 text-gray-300">
              Are you a streamer? Create your TV channel and start streaming your content to your audience.
            </p>
            <p className="mt-6 text-xs text-gray-500">Taking you to the chat room in 30 seconds...</p>
          </div>
        </div>
      )}
    </>
  );
};

export default AuthModal;
