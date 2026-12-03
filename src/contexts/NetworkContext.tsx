import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { NetworkContext } from '@/contexts/networkContextValue';
import { clearUserOfflineData } from '@/lib/offline/offlineStore';
import {
  configureNetworkProbe,
  getNetworkState,
  startNetworkMonitoring,
  subscribeNetworkState,
} from '@/lib/network/networkMonitor';
import {
  defaultDataUsagePreferences,
  loadDataUsagePreferences,
  saveDataUsagePreferences,
  type DataUsagePreferences,
} from '@/lib/network/dataUsagePreferences';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase';

export const NetworkProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { user } = useAuth();
  const [network, setNetwork] = useState(getNetworkState());
  const [preferences, setPreferences] = useState(defaultDataUsagePreferences);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const previousUserId = useRef<string | null>(null);

  useEffect(() => {
    configureNetworkProbe(SUPABASE_URL!, SUPABASE_ANON_KEY!);
    const unsubscribe = subscribeNetworkState(setNetwork);
    let cleanup: (() => void) | undefined;
    let active = true;
    void startNetworkMonitoring().then((stop) => {
      if (active) cleanup = stop;
      else stop();
    }).catch((error) => console.error('Could not start network monitoring:', error));
    void loadDataUsagePreferences()
      .then(setPreferences)
      .catch((error) => console.error('Could not load data usage preferences:', error))
      .finally(() => setPreferencesReady(true));

    return () => {
      active = false;
      unsubscribe();
      cleanup?.();
    };
  }, []);

  useEffect(() => {
    const previousId = previousUserId.current;
    if (previousId && previousId !== user?.id) {
      void clearUserOfflineData(previousId).catch((error) => {
        console.error('Could not clear offline data for the previous account:', error);
      });
    }
    previousUserId.current = user?.id || null;
  }, [user?.id]);

  const updatePreferences = useCallback(async (next: DataUsagePreferences) => {
    await saveDataUsagePreferences(next);
    setPreferences(next);
  }, []);

  const value = useMemo(() => ({
    network,
    preferences,
    preferencesReady,
    updatePreferences,
  }), [network, preferences, preferencesReady, updatePreferences]);

  return <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>;
};
