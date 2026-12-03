import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from './supabase';

export function isNativeMobileApp(): boolean {
  const platform = Capacitor.getPlatform();
  return Capacitor.isNativePlatform() && (platform === 'android' || platform === 'ios');
}

export async function registerMobilePushToken(userId: string): Promise<void> {
  if (!isNativeMobileApp()) {
    throw new Error('Room notifications are available in the VindiStream mobile app.');
  }

  const currentPermission = await PushNotifications.checkPermissions();
  const permission = currentPermission.receive === 'granted'
    ? currentPermission
    : await PushNotifications.requestPermissions();

  if (permission.receive !== 'granted') {
    throw new Error('Allow notifications in your device settings to subscribe to room alerts.');
  }

  const token = await new Promise<string>((resolve, reject) => {
    const listeners: PluginListenerHandle[] = [];
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let settled = false;

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      void Promise.all(listeners.map((listener) => listener.remove()));
      callback();
    };

    void (async () => {
      try {
        listeners.push(await PushNotifications.addListener('registration', ({ value }) => {
          finish(() => resolve(value));
        }));
        listeners.push(await PushNotifications.addListener('registrationError', (error) => {
          finish(() => reject(new Error(error.error || 'Could not register this device for notifications.')));
        }));
        timeout = setTimeout(() => {
          finish(() => reject(new Error('Timed out while registering this device for notifications.')));
        }, 15_000);
        await PushNotifications.register();
      } catch (error) {
        finish(() => reject(error instanceof Error ? error : new Error(String(error))));
      }
    })();
  });

  const { error } = await supabase.from('mobile_push_tokens').upsert({
    user_id: userId,
    token,
    platform: Capacitor.getPlatform(),
    updated_at: new Date().toISOString(),
  }, { onConflict: 'token' });

  if (error) throw error;
}
