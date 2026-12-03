import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';

export type NetworkMode = 'checking' | 'online' | 'slow' | 'unstable' | 'offline';

export interface NetworkState {
  mode: NetworkMode;
  internetAvailable: boolean | null;
  connectionType: string;
  latencyMs: number | null;
  lastCheckedAt: number | null;
}

const initialState: NetworkState = {
  mode: 'checking',
  internetAvailable: null,
  connectionType: 'unknown',
  latencyMs: null,
  lastCheckedAt: null,
};

let state = initialState;
let probeUrl = '';
let apiKey = '';
let failures = 0;
let lastFailureAt = 0;
let stopMonitoring: (() => void) | null = null;
const listeners = new Set<(next: NetworkState) => void>();

const browserConnection = () => (
  navigator as Navigator & {
    connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean; type?: string };
    mozConnection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean; type?: string };
    webkitConnection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean; type?: string };
  }
).connection
  || (navigator as Navigator & { mozConnection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean; type?: string } }).mozConnection
  || (navigator as Navigator & { webkitConnection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean; type?: string } }).webkitConnection;

const estimateMode = (
  connectionType: string,
  latencyMs: number | null,
  internetAvailable = state.internetAvailable,
): NetworkMode => {
  if ((typeof navigator !== 'undefined' && !navigator.onLine) || connectionType === 'none' || internetAvailable === false) return 'offline';
  if (internetAvailable === null) return 'checking';
  if (failures >= 2 && Date.now() - lastFailureAt < 30_000) return 'unstable';

  const connection = browserConnection();
  const effectiveType = connection?.effectiveType?.toLowerCase();
  if (
    effectiveType === 'slow-2g'
    || effectiveType === '2g'
    || (typeof connection?.downlink === 'number' && connection.downlink < 1)
    || (typeof connection?.rtt === 'number' && connection.rtt > 900)
    || (latencyMs !== null && latencyMs > 1800)
  ) return 'slow';

  return 'online';
};

const publish = (next: Partial<NetworkState>) => {
  const merged = { ...state, ...next };
  merged.mode = estimateMode(merged.connectionType, merged.latencyMs, merged.internetAvailable);
  state = merged;
  listeners.forEach((listener) => listener(state));
};

export const configureNetworkProbe = (url: string, key: string) => {
  probeUrl = `${url.replace(/\/$/, '')}/auth/v1/health`;
  apiKey = key;
};

export const getNetworkState = () => state;

export const subscribeNetworkState = (listener: (next: NetworkState) => void) => {
  listeners.add(listener);
  listener(state);
  return () => listeners.delete(listener);
};

export const reportNetworkRequestSuccess = () => {
  failures = 0;
  publish({ internetAvailable: true, lastCheckedAt: Date.now() });
};

export const reportNetworkRequestFailure = (internetUnavailable = false) => {
  failures += 1;
  lastFailureAt = Date.now();
  publish({
    internetAvailable: internetUnavailable ? false : state.internetAvailable,
    lastCheckedAt: Date.now(),
  });
};

export const checkInternetReachability = async (): Promise<void> => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    publish({ internetAvailable: false, connectionType: 'none', lastCheckedAt: Date.now() });
    return;
  }
  if (!probeUrl || typeof fetch === 'undefined') return;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5_000);
  const startedAt = performance.now();

  try {
    const response = await fetch(probeUrl, {
      method: 'GET',
      headers: { apikey: apiKey },
      cache: 'no-store',
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - startedAt);
    if (response.body) void response.body.cancel().catch(() => undefined);
    if (response.status >= 500) {
      reportNetworkRequestFailure();
      publish({ internetAvailable: true, latencyMs, lastCheckedAt: Date.now() });
      return;
    }

    failures = 0;
    publish({
      internetAvailable: true,
      latencyMs,
      connectionType: state.connectionType === 'none' ? 'unknown' : state.connectionType,
      lastCheckedAt: Date.now(),
    });
  } catch {
    reportNetworkRequestFailure(true);
    publish({ latencyMs: null, lastCheckedAt: Date.now() });
  } finally {
    window.clearTimeout(timeout);
  }
};

export const startNetworkMonitoring = async (): Promise<() => void> => {
  if (stopMonitoring) {
    stopMonitoring();
    stopMonitoring = null;
  }

  const onBrowserOnline = () => { void checkInternetReachability(); };
  const onBrowserOffline = () => publish({ internetAvailable: false, connectionType: 'none', lastCheckedAt: Date.now() });
  const browserNetwork = browserConnection();
  const onConnectionChange = () => publish({
    connectionType: browserNetwork?.type || state.connectionType,
    mode: estimateMode(browserNetwork?.type || state.connectionType, state.latencyMs),
  });
  const connection = browserNetwork as (EventTarget & { onchange?: () => void }) | undefined;
  if (browserNetwork?.type) publish({ connectionType: browserNetwork.type });
  window.addEventListener('online', onBrowserOnline);
  window.addEventListener('offline', onBrowserOffline);
  connection?.addEventListener?.('change', onConnectionChange);
  if (connection && 'onchange' in connection) connection.onchange = onConnectionChange;

  let nativeListener: { remove: () => Promise<void> } | undefined;
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await Network.getStatus();
      publish({ connectionType: status.connectionType });
      nativeListener = await Network.addListener('networkStatusChange', (next) => {
        publish({
          connectionType: next.connectionType,
          internetAvailable: next.connected ? state.internetAvailable : false,
        });
        if (next.connected) void checkInternetReachability();
      });
    } catch (error) {
      console.error('Could not initialize native network monitoring:', error);
    }
  }

  let probeTimer = 0;
  const scheduleProbe = () => {
    window.clearTimeout(probeTimer);
    const baseDelay = failures > 0
      ? Math.min(60_000, 5_000 * (2 ** Math.min(failures - 1, 4)))
      : 45_000;
    const delay = Math.round(baseDelay * (0.8 + Math.random() * 0.4));
    probeTimer = window.setTimeout(async () => {
      await checkInternetReachability();
      scheduleProbe();
    }, delay);
  };
  listeners.add(scheduleProbe);
  scheduleProbe();
  const cleanup = () => {
    window.removeEventListener('online', onBrowserOnline);
    window.removeEventListener('offline', onBrowserOffline);
    connection?.removeEventListener?.('change', onConnectionChange);
    if (connection && 'onchange' in connection) connection.onchange = null;
    listeners.delete(scheduleProbe);
    window.clearTimeout(probeTimer);
    void nativeListener?.remove();
  };
  stopMonitoring = cleanup;
  await checkInternetReachability();
  return cleanup;
};
