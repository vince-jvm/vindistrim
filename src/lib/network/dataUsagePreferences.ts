import { Preferences } from '@capacitor/preferences';

export interface DataUsagePreferences {
  dataSaver: boolean;
  autoplayVideo: boolean;
  loadImages: boolean;
  wifiOnlyDownloads: boolean;
  videoQuality: 'Auto' | '1080p' | '720p' | '480p' | '360p';
}

export const defaultDataUsagePreferences: DataUsagePreferences = {
  dataSaver: false,
  autoplayVideo: true,
  loadImages: true,
  wifiOnlyDownloads: false,
  videoQuality: 'Auto',
};

const preferenceKey = 'vindi-data-usage-preferences';

export const loadDataUsagePreferences = async (): Promise<DataUsagePreferences> => {
  const { value } = await Preferences.get({ key: preferenceKey });
  if (!value) return defaultDataUsagePreferences;

  const parsed = JSON.parse(value) as Partial<DataUsagePreferences>;
  const quality = parsed.videoQuality;
  return {
    dataSaver: Boolean(parsed.dataSaver),
    autoplayVideo: parsed.autoplayVideo !== false,
    loadImages: parsed.loadImages !== false,
    wifiOnlyDownloads: Boolean(parsed.wifiOnlyDownloads),
    videoQuality: quality && ['Auto', '1080p', '720p', '480p', '360p'].includes(quality)
      ? quality
      : defaultDataUsagePreferences.videoQuality,
  };
};

export const saveDataUsagePreferences = async (preferences: DataUsagePreferences): Promise<void> => {
  await Preferences.set({ key: preferenceKey, value: JSON.stringify(preferences) });
};
