import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Role } from '../lib/data';
import type { User } from '@supabase/supabase-js';
import { useAuth as useVindiStreamAuth } from '@/contexts/AuthContext';

type UpgradeableRole = Exclude<Role, 'super' | 'student' | 'teacher'>;

interface School {
  id: string;
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  logo_url?: string;
}

interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  school_name: string;
  school_id?: string;
  phone?: string | null;
  avatar_url?: string | null;
  occupation?: string | null;
  bio?: string | null;
}

interface AuthCtx {
  user: User | null;
  profile: Profile | null;
  school: School | null;
  loading: boolean;
  refreshing: boolean;
  profileError: string | null;
  signUp: (email: string, password: string, meta: { full_name: string; role: Role; school_name?: string }) => Promise<{ error?: string; role?: Role }>;
  signIn: (email: string, password: string) => Promise<{ error?: string; role?: Role }>;
  upgradeEducationRole: (role: UpgradeableRole, schoolName?: string) => Promise<{ error?: string; role?: Role }>;
  requestTeacherRole: (schoolId: string, subjects?: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  loadSchoolForAdmin: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const getProfileInitializationMessage = (error: unknown): string => {
  if (error && typeof error === 'object') {
    const detail = error as { code?: unknown; message?: unknown };
    if (
      detail.code === 'PGRST202' ||
      (typeof detail.message === 'string' &&
        detail.message.includes('ensure_vindi_edu_profile') &&
        /could not find|not found|schema cache/i.test(detail.message))
    ) {
      return 'Vindi-Edu account setup is missing from the database. Apply migration 0051_shared_vindistream_education_accounts.sql, then retry.';
    }
    if (typeof detail.message === 'string' && detail.message.trim()) {
      return detail.message;
    }
  }

  return error instanceof Error && error.message
    ? error.message
    : 'Unable to initialize the Vindi-Edu profile.';
};

const Ctx = createContext<AuthCtx>({} as AuthCtx);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { user: vindiStreamUser, profile: vindiStreamProfile, isAuthenticated: vindiStreamAuthenticated, isLoading: vindiStreamLoading, signOut: vindiStreamSignOut } = useVindiStreamAuth();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [school, setSchool] = useState<School | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const initialAuthLoaded = useRef(false);
  const loadedProfileUserId = useRef<string | null>(null);
  const profileErrorRef = useRef<string | null>(null);

  const loadProfile = async (uid: string, authUser?: User): Promise<Profile | null> => {
    setProfileError(null);
    profileErrorRef.current = null;
    const mainProfileName = vindiStreamUser?.id === uid ? vindiStreamProfile?.name : null;
    const mainAvatarUrl = vindiStreamUser?.id === uid ? vindiStreamProfile?.avatar_url : null;
    const metadata = authUser?.user_metadata || {};
    try {
      const { data, error } = await supabase.rpc('ensure_vindi_edu_profile', {
        p_full_name: mainProfileName || metadata.full_name || metadata.name || null,
        p_avatar_url: mainAvatarUrl || metadata.avatar_url || null,
      });

      if (error) throw error;

      if (!data || typeof data !== 'object' || !('id' in data)) {
        throw new Error('Vindi-Edu could not create your student profile. Please try again.');
      }

      const nextProfile = data as Profile;
      setProfile(nextProfile);
      setProfileError(null);
      profileErrorRef.current = null;
      return nextProfile;
    } catch (err) {
      const message = getProfileInitializationMessage(err);
      console.error('Unable to initialize the Vindi-Edu profile:', err);
      setProfile(null);
      setProfileError(message);
      profileErrorRef.current = message;
      return null;
    }
  };

  const refreshProfile = async () => {
    if (!user?.id) return;
    setRefreshing(true);
    try {
      await loadProfile(user.id, user);
    } finally {
      setRefreshing(false);
    }
  };

  const loadSchoolForAdmin = async () => {
    if (!user || profile?.role !== 'admin') return;

    const adminLookup = await supabase.from('schools').select('*').limit(1);
    const supportsAdminId = !adminLookup.error && !adminLookup.data?.some(() => false);

    if (supportsAdminId) {
      const { data, error } = await supabase.from('schools').select('*').eq('admin_id', user.id).maybeSingle();
      if (!error && data) {
        setSchool(data as School);
        return;
      }
    }

    const { data: ownerData, error: ownerError } = await supabase.from('schools').select('*').eq('owner_user_id', user.id).maybeSingle();
    if (!ownerError && ownerData) {
      setSchool(ownerData as School);
      return;
    }

    if (profile?.school_id) {
      const { data: profileSchool, error: profileSchoolError } = await supabase.from('schools').select('*').eq('id', profile.school_id).maybeSingle();
      if (!profileSchoolError && profileSchool) {
        setSchool(profileSchool as School);
        return;
      }
    }

    if (profile?.school_name) {
      const { data: namedSchool, error: namedSchoolError } = await supabase.from('schools').select('*').eq('name', profile.school_name).maybeSingle();
      if (!namedSchoolError && namedSchool) {
        setSchool(namedSchool as School);
        if (!profile.school_id) {
          await supabase.from('profiles').update({ school_id: namedSchool.id }).eq('id', user.id);
          setProfile((prev) => (prev ? { ...prev, school_id: namedSchool.id } : prev));
        }
        return;
      }
    }

    setSchool(null);
  };

  useEffect(() => {
    if (vindiStreamLoading) return;
    if (!initialAuthLoaded.current) setLoading(true);
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error('Unable to read the shared VindiStream session:', error.message);
        setProfileError(error.message);
        setLoading(false);
        initialAuthLoaded.current = true;
        return;
      }

      const u = vindiStreamAuthenticated ? vindiStreamUser : data.session?.user || null;
      setUser((prev) => (prev?.id === u?.id ? prev : u));
      if (u) {
        if (loadedProfileUserId.current === u.id) {
          setLoading(false);
          initialAuthLoaded.current = true;
          return;
        }
        loadProfile(u.id, u)
          .finally(() => {
            loadedProfileUserId.current = u.id;
            setLoading(false);
            initialAuthLoaded.current = true;
          });
      } else {
        setLoading(false);
        initialAuthLoaded.current = true;
      }
    }).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : 'Unable to read the shared VindiStream session';
      console.error(message, err);
      setProfileError(message);
      setLoading(false);
      initialAuthLoaded.current = true;
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const u = session?.user || null;
      // Only an explicit sign-out clears the user; token events and empty initial sessions never do.
      if (!u && event !== 'SIGNED_OUT') return;
      setUser((prev) => (prev?.id === u?.id ? prev : u));
      if (u) {
        if (loadedProfileUserId.current === u.id) return;
        loadProfile(u.id, u).finally(() => {
          loadedProfileUserId.current = u.id;
          if (!initialAuthLoaded.current) {
            setLoading(false);
            initialAuthLoaded.current = true;
          }
        });
      } else {
        loadedProfileUserId.current = null;
        setProfile(null);
        setSchool(null);
        if (!initialAuthLoaded.current) {
          setLoading(false);
          initialAuthLoaded.current = true;
        }
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [vindiStreamAuthenticated, vindiStreamLoading, vindiStreamUser?.id, vindiStreamProfile?.name, vindiStreamProfile?.avatar_url]);

  useEffect(() => {
    if (profile?.role === 'admin' && user) {
      setRefreshing(true);
      loadSchoolForAdmin().finally(() => setRefreshing(false));
    }
  }, [profile?.role, profile?.school_id, user?.id]);

  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`vindi-edu-profile-${user.id}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'profiles',
        filter: `id=eq.${user.id}`,
      }, (payload) => {
        setProfile(payload.new as Profile);
        setProfileError(null);
      })
      .subscribe();

    return () => { void supabase.removeChannel(channel); };
  }, [user?.id]);

  const signUp: AuthCtx['signUp'] = async (email, password, meta) => {
    // Prevent Super Admin signup
    if (meta.role === 'super') {
      return { error: 'Super Administrator accounts cannot be created through registration.' };
    }

    setRefreshing(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: meta },
      });
      if (error) return { error: error.message };

      if (data.user) {
        let userSession = data.session;

        // If signup did not create a session, sign the user in immediately so RLS policies can use auth.uid().
        if (!userSession) {
          const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
            email,
            password,
          });
          if (signInError) {
            return { error: signInError.message };
          }
          userSession = signInData.session;
        }

        // School signup is persisted by the auth trigger; only load this admin's linked school here.
        let schoolData: School | null = null;
        if (meta.role === 'admin' && meta.school_name && userSession) {
          const schoolFields = 'id, name, address, phone, email, logo_url, status, subscription_plan';
          const { data: adminSchool, error: adminSchoolError } = await supabase.from('schools')
            .select(schoolFields)
            .eq('admin_id', data.user.id)
            .maybeSingle();
          if (adminSchoolError) return { error: adminSchoolError.message };

          if (adminSchool) {
            schoolData = adminSchool as School;
          } else {
            const { data: ownedSchool, error: ownedSchoolError } = await supabase.from('schools')
              .select(schoolFields)
              .eq('owner_user_id', data.user.id)
              .maybeSingle();
            if (ownedSchoolError) return { error: ownedSchoolError.message };
            schoolData = (ownedSchool as School | null) || null;
          }

          if (!schoolData) {
            return { error: 'Your school profile could not be created. Please retry signup or contact support.' };
          }

          if (schoolData?.id) {
            await supabase.from('profiles').update({
              school_id: schoolData.id,
              school_name: meta.school_name,
            }).eq('id', data.user.id);
          }
        }
        const profileData = await loadProfile(data.user.id, data.user);
        if (!profileData) {
          return { error: profileErrorRef.current || 'Your Vindi-Edu profile could not be loaded.' };
        }
        if (meta.role === 'admin' && schoolData) {
          setProfile((prev) => prev ? ({ ...prev, school_id: schoolData.id, school_name: meta.school_name }) : ({
            id: data.user.id,
            email,
            full_name: meta.full_name,
            role: meta.role,
            school_name: meta.school_name,
            school_id: schoolData.id,
          } as Profile));
          setSchool(schoolData);
        }
        return { role: profileData?.role || meta.role };
      }

      return { role: meta.role };
    } finally {
      setRefreshing(false);
    }
  };

  const signIn: AuthCtx['signIn'] = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    if (data.user) {
      const profileData = await loadProfile(data.user.id, data.user);
      return profileData ? { role: profileData.role } : { error: profileErrorRef.current || 'Your Vindi-Edu profile could not be loaded.' };
    }
    return {};
  };

  const upgradeEducationRole: AuthCtx['upgradeEducationRole'] = async (role, schoolName) => {
    if (!user?.id || profile?.role !== 'student') {
      return { error: 'Only signed-in student accounts can upgrade their Vindi-Edu role.' };
    }

    setRefreshing(true);
    setProfileError(null);
    try {
      const { data, error } = await supabase.rpc('upgrade_vindi_edu_role', {
        p_role: role,
        p_school_name: schoolName?.trim() || null,
      });

      if (error) {
        setProfileError(error.message);
        return { error: error.message };
      }

      if (!data || typeof data !== 'object' || !('id' in data)) {
        const message = 'Vindi-Edu could not update your role. Please try again.';
        setProfileError(message);
        return { error: message };
      }

      const nextProfile = data as Profile;
      setProfile(nextProfile);
      return { role: nextProfile.role };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Vindi-Edu could not update your role.';
      setProfileError(message);
      return { error: message };
    } finally {
      setRefreshing(false);
    }
  };

  const requestTeacherRole: AuthCtx['requestTeacherRole'] = async (schoolId, subjects) => {
    if (!user?.id || profile?.role !== 'student') {
      return { error: 'Only signed-in student accounts can request teacher access.' };
    }

    setRefreshing(true);
    setProfileError(null);
    try {
      const { error } = await supabase.rpc('request_vindi_edu_teacher_role', {
        p_school_id: schoolId,
        p_subjects: subjects?.trim() || null,
      });

      if (error) {
        setProfileError(error.message);
        return { error: error.message };
      }

      return {};
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to send the teacher access request.';
      setProfileError(message);
      return { error: message };
    } finally {
      setRefreshing(false);
    }
  };

  const signOut = async () => {
    if (vindiStreamAuthenticated && vindiStreamUser?.id === user?.id) {
      await vindiStreamSignOut();
    } else {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
    setSchool(null);
  };

  return (
    <Ctx.Provider value={{ user, profile, school, loading, refreshing, profileError, signUp, signIn, upgradeEducationRole, requestTeacherRole, signOut, loadSchoolForAdmin, refreshProfile }}>
      {children}
    </Ctx.Provider>
  );
}
