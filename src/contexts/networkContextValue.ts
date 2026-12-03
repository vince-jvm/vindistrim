import { createContext } from 'react';
import type { NetworkState } from '@/lib/network/networkMonitor';
import type { DataUsagePreferences } from '@/lib/network/dataUsagePreferences';

export interface NetworkContextValue {
  network: NetworkState;
  preferences: DataUsagePreferences;
  preferencesReady: boolean;
  updatePreferences: (next: DataUsagePreferences) => Promise<void>;
}

export const NetworkContext = createContext<NetworkContextValue | null>(null);
