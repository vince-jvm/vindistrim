import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase, ensureFreshSession, invokeSupabaseFunction } from '@/lib/supabase';
import { trackSiteEvent } from '@/lib/site-visitor-tracking';
import type { User, Session } from '@supabase/supabase-js';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'viewer' | 'broadcaster' | 'admin' | 'super_admin' | 'super' | 'student' | 'teacher';
  subscription: 'free' | 'pro' | 'enterprise' | 'basic' | 'premium';
  avatar_url: string | null;
  created_at: string;
  school_id?: string | null;
  school_name?: string | null;
  is_admin?: boolean;
  subscription_ends_at?: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  signUp: (email: string, password: string, name: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null; targetView?: 'admin' | 'dashboard' | 'viewer' }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setRole: (role: UserProfile['role']) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  isAuthenticated: false,
  isLoading: true,
  signUp: async () => ({ error: null }),
  signIn: async () => ({ error: null, targetView: undefined }),
  signOut: async () => {},
  refreshProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

const EMAIL_RATE_LIMIT_WINDOW_MS = 60_000;
const normalizeEmail = (rawEmail: string) => {
  return rawEmail
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, '')
    .replace(/^['\"]+|['\"]+$/g, '')
    .toLowerCase();
};

const isEmailRateLimitError = (message: string) => {
  return /email rate limit exceeded|rate limit/i.test(message) && /email/i.test(message);
};

const mapAuthErrorMessage = (message: string, retryAfterMs?: number) => {
  if (/invalid email/i.test(message)) {
    return 'Please enter a valid email address (example: name@example.com).';
  }
  if (isEmailRateLimitError(message)) {
    const seconds = Math.max(1, Math.ceil((retryAfterMs ?? EMAIL_RATE_LIMIT_WINDOW_MS) / 1000));
    return `Too many signup email requests. Please wait ${seconds} seconds, then try again.`;
  }
  return message;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const signUpBlockedUntilRef = useRef<number>(0);
  const profileUserIdRef = useRef<string | null>(null);

  // Fetch user profile from public.users table
  const fetchProfile = useCallback(async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        if (/jwt expired/i.test(error.message)) {
          try {
            await ensureFreshSession();
            const { data: retryData, error: retryError } = await supabase
              .from('users')
              .select('*')
              .eq('id', userId)
              .single();
            if (!retryError) return retryData as UserProfile;
          } catch (refreshErr) {
            console.warn('Profile fetch retry after refresh failed:', refreshErr);
          }
        }
        console.error('Error fetching profile:', error.message);
        return null;
      }
      return data as UserProfile;
    } catch (err) {
      console.error('Error fetching profile:', err);
      return null;
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) {
      const p = await fetchProfile(user.id);
      if (p) setProfile(p);

      const referralToken = localStorage.getItem('vindistream_seller_referral');
      if (referralToken && data.session?.access_token) {
        await invokeSupabaseFunction('seller-conversion-sync', { referral_token: referralToken }, data.session.access_token)
          .then(() => localStorage.removeItem('vindistream_seller_referral'))
          .catch((conversionError) => console.warn('Seller referral conversion sync failed:', conversionError));
      }
    }
  }, [user, fetchProfile]);

  // Initialize auth state
  useEffect(() => {
    let mounted = true;
    const abortController = new AbortController();
    let initTimeout: NodeJS.Timeout;
    let profTimeouts: NodeJS.Timeout[] = [];

    // Get the current session on mount and refresh it if needed
    const initSession = async () => {
      try {
        // A stored session stays signed in even if its token is stale; getSession never signs out.
        const { data: { session: currentSession } } = await supabase.auth.getSession();

        if (mounted && !abortController.signal.aborted) {
          setSession(currentSession);
          setUser((prev) => (prev?.id === currentSession?.user?.id ? prev : currentSession?.user ?? null));

          if (currentSession?.user) {
            const p = await fetchProfile(currentSession.user.id);
            if (mounted && !abortController.signal.aborted && p) {
              profileUserIdRef.current = currentSession.user.id;
              setProfile(p);
            }
          } else {
            setProfile(null);
          }
          setIsLoading(false);
        }
      } catch (err) {
        if (mounted && !abortController.signal.aborted) {
          console.debug('Session initialization error (expected for unauthenticated users):', err instanceof Error ? err.message : err);
          setIsLoading(false);
        }
      }
    };

    // Add small delay to prevent lock contention in Strict Mode
    initTimeout = setTimeout(() => {
      if (mounted && !abortController.signal.aborted) {
        initSession();
      }
    }, 50);

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        if (!mounted || abortController.signal.aborted) return;

        // Only an explicit sign-out clears the user; empty or token events never do.
        if (!newSession && event !== 'SIGNED_OUT') {
          setIsLoading(false);
          return;
        }

        setSession(newSession);
        setUser((prev) => (prev?.id === newSession?.user?.id ? prev : newSession?.user ?? null));

        if (newSession?.user) {
          // Reload the profile only for a new user, not on every focus/token event.
          if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && profileUserIdRef.current !== newSession.user.id) {
            const timeout = setTimeout(async () => {
              if (!mounted || abortController.signal.aborted) return;
              const p = await fetchProfile(newSession.user.id);
              if (mounted && !abortController.signal.aborted && p) {
                profileUserIdRef.current = newSession.user.id;
                setProfile(p);
              }
            }, event === 'SIGNED_IN' ? 500 : 0);
            profTimeouts.push(timeout);
          }
        } else {
          profileUserIdRef.current = null;
          setProfile(null);
        }

        if (event === 'SIGNED_OUT') {
          profileUserIdRef.current = null;
          setProfile(null);
        }

        setIsLoading(false);
      }
    );

    return () => {
      mounted = false;
      abortController.abort();
      clearTimeout(initTimeout);
      profTimeouts.forEach(clearTimeout);
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signUp = useCallback(async (email: string, password: string, name: string) => {
    try {
      const now = Date.now();
      if (now < signUpBlockedUntilRef.current) {
        return { error: mapAuthErrorMessage('email rate limit exceeded', signUpBlockedUntilRef.current - now) };
      }

      const normalizedEmail = normalizeEmail(email);

      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: { name, role: 'viewer' },
        },
      });

      if (error) {
        if (isEmailRateLimitError(error.message)) {
          signUpBlockedUntilRef.current = Date.now() + EMAIL_RATE_LIMIT_WINDOW_MS;
        }
        const retryAfterMs = Math.max(0, signUpBlockedUntilRef.current - Date.now());
        return { error: mapAuthErrorMessage(error.message, retryAfterMs) };
      }

      // data.user exists whether or not email confirmation is required.
      // The DB trigger (handle_new_user) creates the public.users row immediately.
      if (data.user) {
        // Give the trigger up to 1.5 s to complete, then fall back to a manual upsert
        // in case the trigger has not been deployed on this Supabase instance yet.
        let profile: UserProfile | null = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          await new Promise(r => setTimeout(r, 500));
          profile = await fetchProfile(data.user!.id);
          if (profile) break;
        }

        if (!profile) {
          await supabase.from('users').upsert(
            { 
              id: data.user.id, 
              name, 
              email: normalizedEmail, 
              role: 'viewer', 
              subscription: 'free',
            },
            { onConflict: 'id' },
          );
          profile = await fetchProfile(data.user.id);
        }

        if (profile) setProfile(profile);
        void trackSiteEvent('conversion', 'registration', { conversion_type: 'registration' }, data.user.id)
          .catch((trackingError) => console.warn('Registration conversion tracking failed:', trackingError));

        const referralToken = localStorage.getItem('vindistream_seller_referral');
        if (referralToken && data.session?.access_token) {
          await invokeSupabaseFunction('seller-conversion-sync', { referral_token: referralToken }, data.session.access_token)
            .then(() => localStorage.removeItem('vindistream_seller_referral'))
            .catch((conversionError) => console.warn('Seller referral conversion sync failed:', conversionError));
        }
      }

      // If Supabase requires email confirmation there will be no session yet —
      // that is still a successful sign-up from the user's perspective.
      return { error: null };
    } catch (err: any) {
      const message = err.message || 'An unexpected error occurred';
      if (isEmailRateLimitError(message)) {
        signUpBlockedUntilRef.current = Date.now() + EMAIL_RATE_LIMIT_WINDOW_MS;
      }
      const retryAfterMs = Math.max(0, signUpBlockedUntilRef.current - Date.now());
      return { error: mapAuthErrorMessage(message, retryAfterMs) };
    }
  }, [fetchProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      const normalizedEmail = normalizeEmail(email);

      const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });

      if (error) {
        const message = error.message || 'Authentication failed';
        return { error: mapAuthErrorMessage(message), targetView: undefined };
      }

      if (data.user) {
        let p = await fetchProfile(data.user.id);

        // Profile row missing (pre-trigger account) – create it now with the
        // authenticated session so the INSERT policy permits it.
        if (!p) {
          await supabase.from('users').upsert(
            {
              id: data.user.id,
              email: data.user.email || normalizedEmail,
              name: (data.user.user_metadata?.name as string | undefined) || normalizedEmail.split('@')[0],
              role: 'viewer',
              subscription: 'free',
            },
            { onConflict: 'id' },
          );
          p = await fetchProfile(data.user.id);
        }

        if (p) setProfile(p);

        if (p?.role === 'admin') {
          return { error: null, targetView: 'admin' as const };
        }

        if (p?.role === 'broadcaster') {
          return { error: null, targetView: 'dashboard' as const };
        }

        return { error: null, targetView: 'viewer' as const };
      }

      return { error: null, targetView: 'dashboard' as const };
    } catch (err: any) {
      return { error: mapAuthErrorMessage(err.message || 'An unexpected error occurred'), targetView: undefined };
    }
  }, [fetchProfile]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
  }, []);

  const setRole = useCallback(async (role: UserProfile['role']) => {
    if (!user?.id) return false;
    try {
      await supabase.from('users').update({ role }).eq('id', user.id);
      const p = await fetchProfile(user.id);
      if (p) setProfile(p);
      return true;
    } catch (err) {
      console.error('Error setting role:', err);
      return false;
    }
  }, [user?.id, fetchProfile]);

  const isAuthenticated = !!user && !!session;

  // Heartbeat: write last_seen every 2 minutes while user is logged in
  useEffect(() => {
    if (!user?.id) return;
    const ping = () =>
      supabase.from('users').update({ last_seen: new Date().toISOString() }).eq('id', user.id);
    ping();
    const interval = setInterval(ping, 2 * 60 * 1000);
    return () => clearInterval(interval);
  }, [user?.id]);

  // Keep profile state fresh when users row changes externally (admin updates, other tabs)
  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`auth-profile-${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'users',
        filter: `id=eq.${user.id}`,
      }, async () => {
        const p = await fetchProfile(user.id);
        if (p) setProfile(p);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, fetchProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        isAuthenticated,
        isLoading,
        signUp,
        signIn,
        signOut,
        refreshProfile,
        setRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
