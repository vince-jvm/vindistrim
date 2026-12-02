import { supabase } from './supabase';

// VAPID public key — must match the private key configured in the send-push-notification edge function
const VAPID_PUBLIC_KEY: string =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_VAPID_PUBLIC_KEY) ||
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkOs-WO49fJajFlYvheMnBJRkJOi-B7R4QHPBtRRsg';

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer as ArrayBuffer;
}

export function isPushSupported(): boolean {
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  let registration = await navigator.serviceWorker.getRegistration('/');
  if (!registration) {
    registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  }
  await navigator.serviceWorker.ready;
  return registration;
}

export async function getCurrentSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeToPush(userId: string | null): Promise<boolean> {
  if (!isPushSupported()) return false;

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return false;

  const registration = await getServiceWorkerRegistration();

  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });

  const subJson = subscription.toJSON();
  await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId ?? null,
      endpoint: subJson.endpoint!,
      p256dh: subJson.keys?.p256dh ?? '',
      auth: subJson.keys?.auth ?? '',
      user_agent: navigator.userAgent,
    },
    { onConflict: 'endpoint' }
  );

  return true;
}

export async function unsubscribeFromPush(): Promise<boolean> {
  if (!isPushSupported()) return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return true;
    await supabase
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', subscription.endpoint);
    await subscription.unsubscribe();
    return true;
  } catch {
    return false;
  }
}

/**
 * Trigger a push notification via the Supabase edge function.
 * Requires VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY secrets set in the
 * send-push-notification edge function environment.
 */
export async function sendPushNotification(params: {
  userId?: string;
  broadcast?: boolean;
  notification: { title: string; body: string; url?: string; icon?: string; tag?: string };
}): Promise<{ sent: number; failed: number }> {
  const { data, error } = await supabase.functions.invoke('send-push-notification', {
    body: params,
  });
  if (error) throw error;
  return data as { sent: number; failed: number };
}
